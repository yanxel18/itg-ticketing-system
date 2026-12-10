import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SearchService, SEARCH_INDEX } from '../../src/search/search.service';
import { SearchIndexerService } from '../../src/search/search-indexer.service';
import { createPrismaMock } from '../helpers';

/**
 * The ES Client is mocked so tests never need a running Elasticsearch.
 */
const esMock = {
  ping: vi.fn(),
  index: vi.fn().mockResolvedValue({ result: 'created' }),
  delete: vi.fn().mockResolvedValue({ result: 'deleted' }),
  search: vi.fn(),
  bulk: vi.fn().mockResolvedValue({ errors: false }),
  close: vi.fn().mockResolvedValue(undefined),
  indices: {
    exists: vi.fn().mockResolvedValue(true),
    create: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
  },
};

/** The `node` option the service last handed to the ES Client constructor. */
let mockClientNode: string | undefined;

vi.mock('@elastic/elasticsearch', () => ({
  Client: class {
    constructor(opts: { node?: string }) {
      mockClientNode = opts?.node;
      return esMock;
    }
  },
}));

function makeService(configOverrides: Record<string, string> = {}) {
  const config = {
    get: (key: string) => configOverrides[key],
  };
  return new SearchService(config as any);
}

describe('SearchService (Elasticsearch integration)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    esMock.ping.mockResolvedValue(true);
    esMock.indices.exists.mockResolvedValue(true);
  });

  it('falls back to the default node when ELASTICSEARCH_NODE is empty', async () => {
    // An empty value reaches the process via an injected root .env (and
    // compose's ${ELASTICSEARCH_NODE:-}); "" must not become the client URL.
    mockClientNode = undefined;
    const svc = makeService({ ELASTICSEARCH_NODE: '' });
    await svc.onModuleInit();
    expect(mockClientNode).toBe('http://localhost:9200');
  });

  it('is disabled entirely when ELASTICSEARCH_ENABLED=false', async () => {
    const svc = makeService({ ELASTICSEARCH_ENABLED: 'false' });
    await svc.onModuleInit();
    expect(esMock.ping).not.toHaveBeenCalled();
    await svc.indexDoc({ id: 't1', type: 'ticket', title: 'x', body: '', tags: [], ref: '', createdAt: '' });
    expect(esMock.index).not.toHaveBeenCalled();
    expect(await svc.search('anything', 20, ['ticket'])).toEqual([]);
  });

  it('indexes a document when ES is reachable', async () => {
    const svc = makeService({});
    await svc.onModuleInit();
    await svc.indexDoc({
      id: 't1', type: 'ticket', title: 'VPN down', body: 'split tunnel',
      tags: ['vpn'], ref: 'INC-4106', createdAt: new Date().toISOString(),
    });
    expect(esMock.index).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'ticket:t1',
        document: expect.objectContaining({ title: 'VPN down', ref: 'INC-4106' }),
      }),
    );
  });

  it('indexDoc never throws when ES is down', async () => {
    esMock.ping.mockRejectedValue(new Error('ECONNREFUSED'));
    const svc = makeService({});
    await svc.onModuleInit();
    await expect(
      svc.indexDoc({ id: 't1', type: 'ticket', title: 'x', body: '', tags: [], ref: '', createdAt: '' }),
    ).resolves.toBeUndefined();
    expect(esMock.index).not.toHaveBeenCalled();
  });

  it('search returns [] when ES is unavailable', async () => {
    esMock.ping.mockResolvedValue(false);
    const svc = makeService({});
    await svc.onModuleInit();
    expect(await svc.search('vpn', 20, ['ticket'])).toEqual([]);
  });

  it('search returns [] and marks ES unavailable when the query throws', async () => {
    esMock.search.mockRejectedValue(new Error('ECONNRESET'));
    const svc = makeService({});
    await svc.onModuleInit();
    expect(await svc.search('vpn', 20, ['ticket'])).toEqual([]);
  });

  it('search returns [] without querying ES when no doc types are allowed', async () => {
    const svc = makeService({});
    await svc.onModuleInit();
    expect(await svc.search('vpn', 20, [])).toEqual([]);
    expect(esMock.search).not.toHaveBeenCalled();
  });

  it('search applies the allow-list as an ES-side terms filter on type', async () => {
    esMock.search.mockResolvedValue({ hits: { hits: [] } });
    const svc = makeService({});
    await svc.onModuleInit();
    await svc.search('vpn', 7, ['ticket', 'team']);
    const arg = esMock.search.mock.calls[0][0];
    expect(arg.size).toBe(7);
    expect(arg.query.bool.must[0].multi_match).toMatchObject({ query: 'vpn' });
    // Filtering inside ES keeps `size` = top N permitted hits, not top N then drop.
    expect(arg.query.bool.filter).toEqual([{ terms: { type: ['ticket', 'team'] } }]);
  });

  it('search maps hits with snippets', async () => {
    esMock.search.mockResolvedValue({
      hits: {
        hits: [
          {
            _id: 'ticket:t1',
            _score: 3.2,
            _source: { id: 't1', type: 'ticket', title: 'VPN down', ref: 'INC-4106' },
            highlight: { body: ['split tunnel <em>failure</em>'] },
          },
        ],
      },
    });
    const svc = makeService({});
    await svc.onModuleInit();
    const hits = await svc.search('vpn', 20, ['ticket']);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ id: 't1', type: 'ticket', ref: 'INC-4106', score: 3.2 });
    expect(hits[0].snippet).toBe('split tunnel failure');
  });

  it('unindex ignores 404 (doc never indexed)', async () => {
    const err = Object.assign(new Error('not found'), { statusCode: 404 });
    esMock.delete.mockRejectedValueOnce(err);
    const svc = makeService({});
    await svc.onModuleInit();
    await expect(svc.unindex('ticket', 'gone')).resolves.toBeUndefined();
  });

  it('reindexAll throws when ES is unavailable', async () => {
    esMock.ping.mockResolvedValue(false);
    const svc = makeService({});
    await svc.onModuleInit();
    await expect(svc.reindexAll([])).rejects.toThrow('Elasticsearch is not available');
  });

  it('reindexAll bulk-indexes all loader docs', async () => {
    const svc = makeService({});
    await svc.onModuleInit();
    const count = await svc.reindexAll([
      async () => [{ id: 't1', type: 'ticket' as const, title: 'a', body: '', tags: [], ref: '', createdAt: '' }],
      async () => [{ id: 'u1', type: 'user' as const, title: 'b', body: '', tags: [], ref: '', createdAt: '' }],
    ]);
    expect(count).toBe(2);
    expect(esMock.bulk).toHaveBeenCalledWith(
      expect.objectContaining({ refresh: true, operations: expect.any(Array) }),
    );
  });

  it('reindexAll drops the index first so stale docs cannot survive', async () => {
    // A bulk upsert only writes what the loaders produced; without the drop,
    // docs for entities deleted since the last rebuild (users have no
    // unindex hook) would outlive the rows they point at.
    const svc = makeService({});
    await svc.onModuleInit();
    await svc.reindexAll([
      async () => [{ id: 't1', type: 'ticket' as const, title: 'a', body: '', tags: [], ref: '', createdAt: '' }],
    ]);
    expect(esMock.indices.delete).toHaveBeenCalledWith({ index: SEARCH_INDEX });
    expect(esMock.indices.delete.mock.invocationCallOrder[0]).toBeLessThan(
      esMock.bulk.mock.invocationCallOrder[0],
    );
  });

  it('reindexAll skips the drop and (re)creates the index when it does not exist', async () => {
    esMock.indices.exists.mockResolvedValue(false);
    const svc = makeService({});
    await svc.onModuleInit();
    await svc.reindexAll([]);
    expect(esMock.indices.delete).not.toHaveBeenCalled();
    expect(esMock.indices.create).toHaveBeenCalledWith(
      expect.objectContaining({ index: SEARCH_INDEX }),
    );
  });
});

describe('SearchIndexerService document mapping', () => {
  const prisma = createPrismaMock();

  function makeIndexer() {
    const search = {
      indexDoc: vi.fn().mockResolvedValue(undefined),
      unindex: vi.fn().mockResolvedValue(undefined),
      reindexAll: vi.fn().mockResolvedValue(0),
      ping: vi.fn().mockResolvedValue(true),
    };
    const indexer = new SearchIndexerService(prisma as any, search as any);
    return { indexer, search };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('indexTicket builds a ticket doc with requester/assignee names', async () => {
    prisma.ticket.findUnique.mockResolvedValue({
      id: 't1',
      subject: 'VPN down',
      description: 'details',
      resolutionNotes: null,
      tags: ['vpn'],
      ticketNumber: 'INC-4106',
      status: 'OPEN',
      priority: 'HIGH',
      category: 'NETWORK_VPN',
      assignedTeam: 'NET',
      createdAt: new Date('2026-01-01'),
      requester: { name: 'Dan' },
      assignee: { name: 'Priya' },
    });
    const { indexer, search } = makeIndexer();
    await indexer.indexTicket('t1');
    expect(search.indexDoc).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 't1',
        type: 'ticket',
        title: 'VPN down',
        ref: 'INC-4106',
        requesterName: 'Dan',
        assigneeName: 'Priya',
      }),
    );
  });

  it('indexTicket unindexes when the ticket no longer exists', async () => {
    prisma.ticket.findUnique.mockResolvedValue(null);
    const { indexer, search } = makeIndexer();
    await indexer.indexTicket('gone');
    expect(search.unindex).toHaveBeenCalledWith('ticket', 'gone');
  });
});
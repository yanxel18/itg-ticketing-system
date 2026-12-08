---
slug: /data/search-index
title: Search index
sidebar_position: 3
---

# Search index

Full-text search runs on Elasticsearch. It is an **optional** dependency: the
application is designed to keep working without it.

```mermaid
graph LR
    Q[Search query] --> A{Elasticsearch<br/>reachable?}
    A -- yes --> R[Ranked results]
    A -- no --> F[Database substring match]
    F --> R2[Unranked results]
```

## Degradation, not failure

When Elasticsearch is unreachable:

- Search falls back to a database `contains` match.
- Indexing is skipped on a best-effort basis.
- **No operation fails.** Ticket creation and editing are unaffected.

The result is unranked and slightly less capable, but the queue keeps working.
This is deliberate — a search outage should not become an incident outage.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `ELASTICSEARCH_NODE` | `http://localhost:9200` | Index endpoint |
| `ELASTICSEARCH_ENABLED` | `true` | Set `false` to disable entirely |

Running it locally:

```bash
docker run -d --name ticketing-elasticsearch \
  -p 9200:9200 -e discovery.type=single-node \
  docker.elastic.co/elasticsearch/elasticsearch:8.13.0
```

## What is indexed

Documents are built from Postgres rows, one index per entity type:

| Type | Indexed content |
|---|---|
| Ticket | Subject plus description and resolution notes |
| User | Title, username and base |
| Macro | Macro body |
| Audit | Ticket subject and acting user |

A ticket is indexed from its **current** row, so re-indexing a single ticket
reflects its latest state rather than a stale copy.

## Reindexing

`reindexSearch` performs a full rebuild and returns the document count. It
requires `user.manage`, because it scans every table.

It is the only mutation with a **tighter rate limit** (240/min rather than
600/min) precisely because it is the one operation that reads every table.

## Consistency

Indexing is best-effort and asynchronous relative to writes. Search results can
therefore lag a very recent change. Where exact correctness matters, the queue's
database filtering is authoritative — search is a convenience layered on top.
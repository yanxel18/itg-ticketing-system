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

- The `search` query reports an *unavailable* error instead of an empty hit
  list — "search is down" and "nothing matched" are different answers and the
  API does not conflate them.
- The interface reacts honestly: the results panel stays closed and the
  queue's own database `contains` filtering takes over, so search degrades
  rather than breaking.
- Indexing is skipped on a best-effort basis.
- **No operation fails.** Ticket creation and editing are unaffected.

The result is unranked and slightly less capable, but the queue keeps working.
This is deliberate — a search outage should not become an incident outage.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `ELASTICSEARCH_NODE` | `http://localhost:9200` | Index endpoint |
| `ELASTICSEARCH_ENABLED` | `true` | Set `false` to disable entirely |

`ELASTICSEARCH_NODE` may be left **empty**: an empty value counts as unset and
the default applies. This is not a theoretical case — Docker Compose
interpolates `${ELASTICSEARCH_NODE:-}` to `""` when the variable is absent,
and an empty string must never reach the Elasticsearch client as a URL.

Running it locally:

```bash
docker run -d --name ticketing-elasticsearch \
  -p 9200:9200 -e discovery.type=single-node \
  docker.elastic.co/elasticsearch/elasticsearch:8.13.0
```

The bundled client is 8.15.x; it was also verified against an Elasticsearch
9.2 server (2026-12-09) — the ping/index/bulk/search operations used here are
stable across major versions.

## What is indexed

Documents are built from Postgres rows, one index per entity type:

| Type | Indexed content |
|---|---|
| Ticket | Subject plus description and resolution notes |
| Team | Synthetic doc per distinct team name (ticket assignments + routing rules) |
| User | Title, username and base |
| Routing rule | Category, team, assignee and SLA target |
| Macro | Macro body |
| Reference value | Active status/priority/category/environment labels |
| Audit | Ticket subject and acting user |

There is no Team model — teams are string fields on tickets and routing
rules — so the team doc is synthetic: one document per distinct team name,
aggregating both sources. Archived reference values are excluded; they no
longer apply to new tickets.

A ticket is indexed from its **current** row, so re-indexing a single ticket
reflects its latest state rather than a stale copy.

## Access scoping

The `search` query only requires `ticket.read` to *run*, but each document
type is gated by its own permission, enforced **server-side** against the
caller's effective permissions (role baseline + explicit grants). The mapping
lives in `backend/src/search/search-permissions.ts` and is an allow-list: a
hit is returned only when the caller holds the mapped key.

| Doc type | Permission | Admin | Agent | Requester |
|---|---|---|---|---|
| Ticket | `ticket.read` | ✓ | ✓ | ✓ |
| Team | `ticket.read` | ✓ | ✓ | ✓ |
| Macro | `macro.read` | ✓ | ✓ | ✓ |
| Reference value | `reference.read` | ✓ | ✓ | ✓ |
| Routing rule | `routing.read` | ✓ | ✓ | ✗ |
| Audit | `audit.read` | ✓ | ✓ | ✗ |
| User | `user.manage` | ✓ | ✗ | ✗ |

Team docs are gated on `ticket.read` because a team is not a separate
resource: team names are already visible to every ticket reader in the queue,
so the synthetic doc exposes nothing new.

Implementation notes:

- The filter is applied **inside Elasticsearch** (a `terms` filter on the
  `type` keyword field), so `size` still means "top N hits the caller may
  see" rather than "top N, then drop the forbidden ones".
- A caller whose permission list unlocks no type gets `[]` without querying
  Elasticsearch at all; an unresolvable caller fails closed the same way.
- Types outside the allow-list are never returned to anyone. The vestigial
  `comment` type (emitted by no loader since V3-5) is one example: stale
  comment documents left in an old index become invisible.
- The allow-list is **type-scoped, not row-scoped**: a ticket hit can still
  point at a ticket outside the caller's queue. The results UI therefore
  intersects ticket/audit hits with the tickets the caller can actually
  render, so search never surfaces the title of a ticket the caller cannot
  open.

## Reindexing

`reindexSearch` performs a full rebuild and returns the document count. It
requires `user.manage`, because it scans every table.

The rebuild **drops the index first**, so it is a true rebuild. A bulk write
can only upsert the documents its loaders produced, and per-delete un-index
hooks exist for tickets alone — without the drop, a user, macro, routing rule
or reference value deleted since the last rebuild would keep its document
forever, and the results panel would offer hits that point at nothing. The
drop-and-recreate window lasts seconds and only ever occurs when an
administrator triggers a rebuild; searches inside it report no matches rather
than stale ones.

It is the only mutation with a **tighter rate limit** (240/min rather than
600/min) precisely because it is the one operation that reads every table.

## Consistency

Indexing is best-effort and asynchronous relative to writes. Search results can
therefore lag a very recent change. Where exact correctness matters, the queue's
database filtering is authoritative — search is a convenience layered on top.
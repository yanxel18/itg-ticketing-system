---
slug: /ui/analytics
title: Analytics dashboard
sidebar_position: 5
---

# Analytics dashboard

![Analytics dashboard](/img/screenshots/05-analytics.png)

**Analytics** (分析ダッシュボード) reports on ticket volume, SLA performance and
agent workload over a selectable window (7, 30 or 90 days).

Reading it requires the `analytics.read` permission; without it the request is
refused server-side.

## What is shown

### Headline figures

| Metric | Meaning |
|---|---|
| Total | Tickets created in the window |
| Open / In progress | Current load |
| Resolved / Closed | Outcomes in the window |

### SLA performance

Counts of tickets that met and breached their SLA, presented as a gauge so the
ratio is immediately legible. This is the figure that matters most for
commitment reporting.

### Mix breakdowns

Three donut charts break the population down by:

- **Status** — where work currently sits
- **Priority** — how much of the load is critical or high
- **Category** — which kinds of problem dominate

### Trend

A line chart of created versus resolved tickets per day. The gap between the
two lines is the practical measure of whether the queue is growing or shrinking.

### Resolution statistics

Summary statistics on how long resolution takes, so trends in speed are visible
rather than inferred.

### Agent workload

A bar chart of open tickets per agent, which is how imbalance gets noticed.

## How it is computed

Aggregation happens **in the database**, not in the application. The API issues
grouped counts rather than loading tickets and reducing them in JavaScript, so
the cost does not grow with the number of tickets a client has to move across
the wire.

Because of that, figures reflect committed database state at query time. Results
are cached briefly, so two very closely spaced requests may return the same
numbers.

## Superseded requests

Analytics requests carry an identifier so that a slow response for an older date
range is discarded if a newer one has already arrived. Switching the range
quickly therefore cannot leave stale charts on screen.
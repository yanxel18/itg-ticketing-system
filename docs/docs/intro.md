---
slug: /intro
title: Overview
sidebar_position: 1
---

# Enterprise ITSM Ticketing System

An internal IT service management (ITSM) application for tracking incidents from
report to resolution. Agents work a ticket queue, track service-level agreements
(SLAs), collaborate through comments and subtasks, and measure throughput on an
analytics dashboard.

This documentation covers the system as built: its architecture, every screen an
operator sees, the GraphQL API, the database schema, and how to deploy it.

## What it does

| Capability | Description |
|---|---|
| Ticket lifecycle | Report, triage, assign, resolve and close incidents, with an auditable status history |
| SLA tracking | Per-priority response and resolution targets, with at-risk warnings in the queue |
| Collaboration | Public and internal-only agent notes, plus checkable subtasks |
| Routing rules | Automatic assignment based on ticket attributes, including SLA overrides |
| Macros | Reusable comment-and-status bundles applied in one action |
| Full-text search | Elasticsearch-backed search with a database fallback when it is unavailable |
| Analytics | Volumes, SLA performance, category mix and agent workload, aggregated in the database |
| Email notifications | SMTP settings, editable templates, and an outbox you can inspect |
| Roles and permissions | Three baseline roles with individually grantable permissions |
| Localisation | Full English and Japanese interfaces, with layout tested in both |

## The three roles

| Role | Intended for | Baseline |
|---|---|---|
| `ADMIN` | System administrators | Everything, including user and permission management |
| `AGENT` | Support staff working the queue | Tickets, comments, subtasks, macros, routing, analytics |
| `REQUESTER` | Staff who report issues | Creating tickets and commenting on their own |

Permissions are the unit of authorization. Roles supply a baseline set, and
individual permissions can then be granted to or revoked from a specific user —
see [Permissions](./api/permissions).

## Where to go next

- **You have been given an account** → [Your first steps](./getting-started/first-steps)
- **You are setting accounts up for others** → [Pilot onboarding](./operations/pilot-onboarding)
- **You are deploying it** → [Installation](./operations/installation)
- **You are changing it** → [Development](./operations/development) and [Architecture](./getting-started/architecture)
- **You are using it** → [User interface](./ui/overview)
- **You are integrating with it** → [GraphQL API](./api/graphql)

## Conventions used in these docs

- **Ticket numbers** look like `INC-00042`. The display number is what people
  read; the underlying record is addressed by a UUID. The two are distinct and
  the API is explicit about which it wants.
- **"Internal" notes** are comments visible to agents only. They are never sent
  to a requester.
- **Screens** are named as they appear in the sidebar. The interface is
  available in English and Japanese, so a Japanese label may appear in
  parentheses where it helps.
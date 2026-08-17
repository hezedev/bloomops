# Bloom Ops Database

## Purpose

This document will describe the Bloom Ops data model, migrations, security policies, audit strategy, and operational data lifecycle. The migration history remains the executable source of truth for schema changes.

## Schema overview

_Add an entity overview and relationships as each phase introduces tables._

## Tables and domain models

### Identity and employee profiles

_Document profile fields, roles, status, and the relationship to authentication identities._

### Apartments

_Document apartment fields, operational statuses, status transitions, and constraints._

### Tasks and operational workflows

_Document task, checklist, comment, attachment, housekeeping, and maintenance records._

### Time and attendance

_Document schedules, clock events, timesheets, corrections, approvals, and calculated summaries._

### Reporting and derived data

_Document views, materialized data, or aggregation strategies only when introduced._

## Migrations

_Record migration conventions, ordering, rollback/forward-fix policy, and local validation steps._

## Row Level Security and authorization

_For each exposed table, document enabled RLS, policies by operation and role, ownership rules, and negative tests._

## Audit history

_Document audited actions, actor attribution, before/after values, timestamps, reasons, and retention._

## Constraints and integrity

_Document keys, uniqueness, references, enumerations, valid transitions, and concurrency safeguards._

## Development and demo data

_Document safe seed data, reset behavior, and separation from production data. Do not include real personal data or secrets._

## Data retention and privacy

_Document retention, archival, deletion, and access requirements when agreed._

# Updated SwineSys architecture

```mermaid
flowchart LR
  A["Admin or Staff"] --> UI["React SPA"]
  UI --> API["Express JSON API"]
  UI <--> IDB["IndexedDB owner-scoped queue"]
  UI <--> SW["Workbox service worker"]
  SW --> API
  API --> Auth["JWT and persisted refresh session"]
  API --> Clinical["Batch, assessment and treatment queries"]
  API --> Replay["Receipt and conditional treatment revision"]
  Clinical --> Store[("Prisma and PostgreSQL")]
  Auth --> Store
  Replay --> Store
  API --> Indicators["Recorded weaning indicators"]
  Indicators -. "Optional external service" .-> Model["Configured inference endpoint"]
  Indicators --> Rules["Configured rules"]
  Rules --> Clinical
  Model --> Clinical
```

```mermaid
erDiagram
  FARM_BATCH ||--o{ BATCH_HEALTH_PREDICTION : groups
  FARM_BATCH o|--o{ HEALTH_RECORD : receives
  BATCH_HEALTH_PREDICTION o|--o{ HEALTH_RECORD : informs
  BREEDING_STOCK o|--o{ HEALTH_RECORD : treated_pig
```

The migration in `server/prisma/migrations/202612140001_batch_health_history/migration.sql` creates batch identifiers that can survive removal of their weaning records. Weaning batches retain existing string identifiers. Timeline mortality joins through recorded farrow/litter identifiers, and ambiguous legacy labels are not assigned to a batch automatically. Assessment status is stored as a jointly nullable risk/source pair. Clinical writes verify the selected assessment belongs to the selected batch, and DB foreign keys preserve the references. A treatment's original linked assessment can remain visible when the same batch later receives another classification.

## Runtime and migrations

1. On a staged copy of an existing migration-managed database, take a backup and run Prisma migration deployment. A clean database runs all three tracked migrations. For a legacy database with no migration history, reconcile the staged copy with the updated baselining steps in `DEPLOYMENT.md`. Validate the staged copy before changing any production database.
2. Generate Prisma Client against the checked schema. The Dockerfile generates the client when building. The Docker entrypoint runs `prisma migrate deploy` before serving the app.
3. The production SPA uses same-origin `/api`. The service worker caches eligible reads using the existing session key and excludes history, timeline, account and search/notification response data.
4. Offline mutations replay only after re-authentication and owner verification. A keyed treatment mutation carries the observed revision in `If-Match`. Safe repeat requests can be acknowledged by a completed receipt, and stale or unknown outcomes go to user review. An offline clinical child has to wait for its referenced queued weaning entry when a stable batch number is already available.
5. Existing Render and Compose definitions remain the intended hosting configurations. Local tests used a disposable PostgreSQL 18.3 cluster while deployment remains configured for PostgreSQL 17. No production service or database was changed.

Related files are `server/src/app.ts`, `server/src/routes/healthRoutes.ts`, `server/src/services/batchHealthHistory.ts`, `server/src/middleware/offlineSubmission.ts`, `src/lib/offlineEntries.ts`, `src/sw.ts`, `Dockerfile`, `docker-entrypoint.sh`, and `render.yaml`.

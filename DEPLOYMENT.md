# Deploy SwineSys with Docker and Render

SwineSys uses React, Vite, and Workbox in the browser, and Express, Prisma, and PostgreSQL on the server. The Docker image builds both applications and serves them from one origin. PostgreSQL stores farm records, refresh sessions, and offline submission receipts. The container serves the SPA and PWA assets, binds to `0.0.0.0:$PORT`, and reports database readiness at `/healthz`.

The provided Blueprint provisions one free Docker web service and one free Render Postgres database in Singapore. Render terminates HTTPS. The free web service can spin down, and free PostgreSQL expires after 30 days. Use this deployment for demonstrations and keep independent backups of any data you need to retain. [Render free-instance limits](https://render.com/docs/free).

## Run the same image locally

1. Copy `.env.example` to `.env` at the repository root. Enter a URL-safe random `POSTGRES_PASSWORD`, a random `JWT_SECRET` of at least 32 bytes, and your initial admin email and password. The admin password requires at least 12 characters and at most 72 UTF-8 bytes. Generate a hexadecimal secret with the same Node container used by the app.

   ```sh
   docker run --rm node:24-bookworm-slim node -p "require('node:crypto').randomBytes(32).toString('hex')"
   ```

2. From the repository root, validate the Compose configuration and build the app.

   ```sh
   docker compose config --quiet
   docker compose build
   docker compose up -d
   docker compose logs -f app
   ```

3. Open `http://localhost:8080` (or use `HOST_PORT`). Sign in as `admin` with your configured admin password. Check `/healthz`, then reload a deep link such as `/breeding-stock`. Test PWA installation and offline entry from this origin. Rebuild with `docker compose up -d --build` after changing application code.

   ```sh
   docker compose ps
   curl -fsS http://localhost:8080/healthz
   docker compose down
   ```

The named Compose volume retains farm data when the stack stops. Keep the volume for subsequent runs. For repository tests, run `npm test --prefix server` with a PostgreSQL connection that permits temporary test schemas.

## Deploy a new Render database and web service

1. Push the intended source branch to the Git repository you will connect to Render. Include `Dockerfile`, `render.yaml`, the Prisma migrations, and the frontend and backend source. Keep local environment files, SQL dumps, and farm records out of the branch. If you previously committed live credentials, rotate them before deploying.
2. In the Render Dashboard, select **New → Blueprint**. Connect the repository and select the branch containing `render.yaml`. Preview the changes and verify both services use the **Free** plan.
3. Enter `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` in the Blueprint secret fields. Render generates `JWT_SECRET` and injects the database's internal connection string as `DATABASE_URL`. Apply the Blueprint. [Render Blueprint deployment](https://render.com/docs/infrastructure-as-code).
4. After the service reports **Live**, open its HTTPS URL and check `/healthz`. Sign in as `admin` using your chosen password. The server creates that account only when the database has zero users. The public setup route is disabled in production.
5. For a custom domain, add it in Render and set `FRONTEND_ORIGINS` to the exact `https://` origin. The Render-provided domain is included automatically. The frontend uses the same-origin `/api` URL, and refresh cookies are Secure, HttpOnly, and SameSite. [Render runtime environment variables](https://render.com/docs/environment-variables).

The Docker entrypoint runs `prisma migrate deploy` before starting the server. This also works on the free web service, where Render's separate pre-deploy command is unavailable. [Render deploy lifecycle](https://render.com/docs/deploys).

## Bring an existing farm database

The default Blueprint starts with a new database. For an existing deployment or data import, first take a PostgreSQL backup and test the restore into a separate database. Use PostgreSQL client tools in a Docker container matched to the database major version. Preserve that backup until the new deployment has been verified.

For a database that predates Prisma migration history, apply only its pending SQL files to the restored copy. The earlier files are `server/prisma/refresh-sessions.sql`, `server/prisma/auth-limits-batch-health.sql`, and `server/prisma/system-settings.sql`. The offline receipt table is defined in `server/prisma/migrations/202612130002_offline_submissions/migration.sql`. When adopting the current schema manually, apply the batch health history and policy migrations in order after those prerequisites exist. Review existing tables and constraints before applying any of these files.

After the restored copy matches the current schema, baseline it using the built image. Supply its connection string as `DATABASE_URL` in an ignored file such as `.env.adopt`. The comparison must succeed before recording the migrations. Verify separately that the health history migration's batch backfill and classification check constraint are present before marking it applied.

```sh
docker build -t swinesys:local .
docker run --rm --env-file .env.adopt swinesys:local sh -c '
  ./node_modules/.bin/prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code &&
  ./node_modules/.bin/prisma migrate resolve --applied 202612130001_initial &&
  ./node_modules/.bin/prisma migrate resolve --applied 202612130002_offline_submissions &&
  ./node_modules/.bin/prisma migrate resolve --applied 202612140001_batch_health_history &&
  ./node_modules/.bin/prisma migrate resolve --applied 202612140002_batch_health_policy
'
```

Point the web service at the verified database using its internal Render connection string. This baselining step is for databases with the current schema and no migration history. Deploy already tracked databases with `prisma migrate deploy`. On future releases, add reviewed migrations to the repository. The production entrypoint uses the tracked SQL migrations and stops if a migration fails.

## Verify PWA and offline entry

- On the HTTPS site or on localhost, sign in and open the pages needed in the field so the PWA can cache the application and the session's earlier farm reads.
- Disconnect and save a new farm entry from an open signed-in view. The dashboard reports an entry waiting to sync, and the draft is stored in the browser's IndexedDB. This covers breeding, mating, farrowing, weaning, health treatments, feeding and inventory entry, sales, finance, performance, piglet history, and surveys.
- Reconnect and verify that the entry appears once. Browsers with Background Sync and Web Locks can replay entries through the service worker. In other browsers, the signed-in page submits them when it reconnects or when you select **Sync now**.
- If the dashboard asks you to review a draft, check the server records before resubmitting it. The dashboard lets you download the draft. If an interrupted submission has an uncertain outcome, the server receipt prevents a second creation from the same queued request.

Offline creation also supports versioned treatment edits and confirmed Admin treatment deletions. A new treatment may wait for a queued weaning record when the batch number is already assigned. Other modules' edits and deletions, account operations, and entries that require an unassigned server ID require a connection. Use the same signed-in session and browser profile to work offline and recover drafts. The queue keeps users' entries separate and stores form data locally without storing passwords or bearer tokens.

## Batch health threshold configuration

After applying migrations, an Admin can save the farm-approved fallback thresholds in **Settings → Batch health thresholds**. The application stores the policy, approval reference, and the administrator and time of each change. When the model cannot run and no policy is available, the Dashboard reports configuration required. The optional `BATCH_HEALTH_THRESHOLDS` environment value supports an existing approved policy until it is replaced in Settings. See [indicator definitions and API](README.md#batch-health-assessments).

For a deployment with a verified model, set `BATCH_HEALTH_LSTM_URL` to the inference endpoint and optionally set `BATCH_HEALTH_LSTM_TIMEOUT_MS` (default 2000 milliseconds). Use HTTPS for a remote service or an approved internal endpoint. In Render, set these variables in the service's Environment settings. Check the [request and attribution contract](AI_MODEL_IMPLEMENTATION_STATUS.md) before enabling the service.

## Publish the installation's data privacy notice

Set `PRIVACY_CONTROLLER_NAME` to the operating organization's name, `PRIVACY_CONTACT_EMAIL` to its privacy contact, and `PRIVACY_RETENTION_NOTICE` to the actual retention periods for account records, records containing personal data, security logs, and backups. The public `/privacy` page reads these values from the running server. The sign-in page and Settings both link to the notice. Verify the details on the deployed page before issuing accounts.

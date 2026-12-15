# React + TypeScript + Vite

For Docker Compose, Render, environment variables, and safe database setup, see [Deployment](DEPLOYMENT.md).

## Database setup

For a fresh database or a database managed by Prisma migrations, run these commands from `server/` before starting the API.

```sh
npx prisma migrate deploy
npx prisma generate
```

For an existing database without migration history, follow the [database adoption instructions](DEPLOYMENT.md#bring-an-existing-farm-database). The `/healthz` endpoint checks that the batch health migration is present as well as database connectivity.

## Authentication setup

Access tokens expire after 15 minutes. Refresh cookies rotate on use and have a fixed seven-day session lifetime from login. The first deployment of this change prompts existing users to sign in again.

In production, set `NODE_ENV=production`, a random `JWT_SECRET` of at least 32 bytes shared by API instances, and `FRONTEND_ORIGINS` to the comma-separated list of browser origins allowed to call the API. Serve the frontend and API over HTTPS on the same site so the browser sends the Secure, SameSite refresh cookie. Set `VITE_API_URL` at frontend build time if the API base differs from the local default of `http://localhost:5000/api`. A same-origin deployment can use `VITE_API_URL=/api` and list the public origin in `FRONTEND_ORIGINS`.

### Authentication rate limits

Each prefix accepts a `_MAX` override from 1 to 100,000 and a `_WINDOW_SECONDS` override from 1 to 86,400 in the server environment. Limits are shared across API instances using the same database and signing key.

| Environment variable prefix | Scope | Default requests / window |
| --- | --- | --- |
| `AUTH_LOGIN_IP` | All login requests from a client network | 120 / 300 seconds |
| `AUTH_LOGIN_PAIR` | Failed sign-ins for a username from a client network | 8 / 300 seconds |
| `AUTH_LOGIN_ACCOUNT` | Failed sign-ins for a username across networks | 40 / 300 seconds |
| `AUTH_REFRESH_IP` | Refresh requests from a client network | 120 / 60 seconds |
| `AUTH_REFRESH_SESSION` | Refreshes using current tokens for one session | 30 / 60 seconds |
| `AUTH_ME_IP` | Profile requests from a client network | 300 / 60 seconds |
| `AUTH_LOGOUT_IP` | Logout requests from a client network | 120 / 60 seconds |
| `AUTH_PASSWORD_IP` | Password change requests from a client network | 30 / 300 seconds |
| `AUTH_SETUP_IP` | Setup requests from a client network | 10 / 300 seconds |

Set `AUTH_TRUST_PROXY` only behind a trusted reverse proxy. Supply a comma-separated list of the proxy IPs or CIDRs and configure the proxy to sanitize forwarded client addresses. By default forwarded addresses are ignored. IPv6 clients are grouped by their /64. A throttled request returns HTTP 429 with a `Retry-After` header in seconds. The network limit and the narrower login limits use separate counters so several staff can share a network. [OWASP guidance on login throttling](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#login-throttling).

## Breeding records

The API assigns every new animal a permanent Pig ID when it is saved, such as `SOW-18A4F2C97B05`. Confirming a mating creates a scheduled farrowing record. Enter the farrowing results in that record, then select the corresponding farrowing record when entering weaning results. The linked weaning record keeps its measured results when the source dates are corrected. Open farm views refresh after changes in other tabs in the same browser and when they regain focus.

## Batch health assessments

Open **Dashboard** or **Health & Medication**, select a batch and choose **Check now**. The assessment uses completed weaning records. A configured LSTM service receives the latest 30 complete recorded UTC dates for the selected batch. When the model cannot run, SwineSys uses the approved farm rule policy. The risk trend plots saved classifications over time and identifies their source. The Notifications panel and historical alert details show the model's ranked feature contributions or the triggered farm thresholds.

### When AI cannot run

SwineSys skips inference when no model endpoint is configured or the batch has fewer than 30 distinct dates with complete measurements. If the service is unreachable, retraining, times out, or returns an invalid classification or explanation, SwineSys falls back to the current approved thresholds. When the fallback has no approved policy or lacks required measurements, SwineSys saves the check with no risk classification and shows the reason. The next check can use the model again once it is available. A failed model call never turns into a Low Risk result by default.

The [model integration and verification notes](AI_MODEL_IMPLEMENTATION_STATUS.md) describe what is required to run a trained deployment. The [scope and limitations](SCOPE_AND_LIMITATIONS.md), [farm staff quick reference](public/farm-staff-quick-reference.html), and in-app privacy notice are part of the panel submission.

### Farm thresholds

As an Admin, open **Settings → Batch health thresholds**. Enter a revision and approval or source reference, then save warning and critical limits for all three indicators. Include the feed observation period in the reference so recorded feed and thresholds are comparable. Saved policies apply to new assessments immediately. The page lists the 20 most recent changes, and the database retains each revision and actor.

No numerical defaults are installed. An existing valid, approved `BATCH_HEALTH_THRESHOLDS` environment policy remains usable until an Admin saves a policy. Invalid environment settings do not prevent the server from starting. An environment policy has no recorded update date.

| Required indicator | Calculation | Threshold interpretation |
|---|---|---|
| Mortality percentage | `100 × deaths / (weaned + deaths)` using recorded weaning mortality. | At or above the warning or critical level. Require `0 < warning < critical ≤ 100`. |
| Feed per weaned piglet | Total recorded feed in kg divided by the number weaned. All contributing cohort feed measurements must be present. | At or below the warning or critical level. Require `0 ≤ critical < warning`. |
| Average weaning weight | Mean of each recorded average weight weighted by its number weaned. Positively sized cohorts need a positive recorded weight. | At or below the warning or critical level. Require `0 < critical < warning`. |

The system uses the latest completed non-future record per litter or linked farrowing record. It preserves numeric zero and returns null for missing or unusable measurements. Comparable weight change and linked symptom observations are contextual fields without scoring thresholds. Weight change requires an earlier dated measurement from every contributing weighed cohort.

With a policy and all required indicators, the strongest triggered rule determines **High Risk** or **Moderate Risk**. Measurements within all configured ranges produce **Low Risk**. A missing measurement yields **Insufficient Data** even when another recorded indicator breaches a threshold. The breached rule and missing measurements still appear in the findings. Without a valid policy the status is `configuration_required`, and the risk classification remains `insufficient_data`.

### API

| Method and path | Scope |
|---|---|
| `GET /api/health/batches` | Authenticated batch selector, including previously registered batches. |
| `POST /api/health/batch-predictions` | Authenticated evaluation with JSON `{ "batchNumber": "…" }`. An unknown batch returns 404. |
| `GET /api/health/batch-health-policy` | Admin-only active policy and recent audit entries. |
| `PUT /api/health/batch-health-policy` | Admin-only create a validated policy revision. Payload uses `revision`, `basis`, and the keys `mortalityPercent`, `feedKgPerWeanedPiglet`, `averageWeightKg`, each with numeric `atRisk` and `critical`. Invalid settings return 400. |

Assessment responses identify `predictionMethod` as `lstm` or `rule_based`, and include `modelAvailability`, `assessmentStatus`, `riskClassification`, the most recent `healthIndicators`, `findings`, `recommendations`, `healthObservations`, `policyRevision`, and `assessedAt`. For an unavailable check, `risk` and `source` are null. The `evidence` field stores model history eligibility and the selected method's explanation when available. History callers can continue using `risk`, `source`, `indicators`, `checked_at`, and `recorded_at`. Risk values `NORMAL`, `AT_RISK`, and `CRITICAL` correspond to Low, Moderate, and High Risk.

Run the server tests with `npm test` from `server/` against an isolated PostgreSQL database. Set `TEST_DATABASE_URL` explicitly when running integration tests.

### Rule-based implementation and verification

- Added `server/src/services/batchHealthPolicy.ts`, `src/pages/BatchHealthSettings.tsx`, and `server/prisma/migrations/202612140002_batch_health_policy/migration.sql`. The migration adds the append-only policy audit table. Existing farm and assessment records are preserved.
- Updated `server/prisma/schema.prisma`, `server/src/app.ts`, `server/src/config/batchHealth.ts`, `server/src/routes/healthRoutes.ts`, `server/src/services/batchHealth.ts`, `server/src/services/batchHealthHistory.ts`, `server/tests/batchHealth.test.ts`, and `server/tests/system.test.ts`.
- Updated `src/App.tsx`, `src/pages/Dashboard.tsx`, `src/pages/Settings.tsx`, `src/components/BatchHealthPredictions.tsx`, `src/components/BatchHealthHistory.tsx`, `src/lib/healthAssessment.ts`, and `src/sw.ts`. Health & Medication uses the updated shared assessment panel.
- Updated `.env.example`, `docker-compose.yml`, `DEPLOYMENT.md`, and this README.

For a new checkout, install the root and server dependencies, configure PostgreSQL, and run `npx prisma migrate deploy` and `npx prisma generate` from `server/`. Start the API with `npm run dev` from `server/` and Vite with `npm run dev` from the project root. If Windows locks Prisma's engine DLL during generation, stop the local API and restart it after generation.

On 14 December 2026, the ten-test suite passed in disposable PostgreSQL. Frontend and backend TypeScript builds passed, and Vite built the production SPA, manifest, and service worker. Chrome verified the unconfigured state, the administrator policy save and audit view, and a rule-based Moderate Risk result on Dashboard and Health using only disposable test fixtures. Those fixture thresholds were never saved to the local farm database.


This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

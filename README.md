# React + TypeScript + Vite

For Docker Compose, Render, environment variables, and safe database setup, see [Deployment](DEPLOYMENT.md).

## Authentication setup

For an existing PostgreSQL database, run each pending additive SQL migration once from `server/`, then regenerate the Prisma client before starting the API.

```sh
npx prisma db execute --schema prisma/schema.prisma --file prisma/refresh-sessions.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/auth-limits-batch-health.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/system-settings.sql
npx prisma generate
```

For a new database, `npx prisma db push` creates the full schema, including the refresh-session tables.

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

## Batch health predictions

In **Health & Medication**, select a weaning batch. The screen checks it on selection and once per minute while open. The API tries LSTM inference on each assessment, so successful inference automatically replaces an earlier fallback result. PostgreSQL stores assessment changes with source, input indicators, and either the model version or the fallback evidence and policy revision.

Set the batch-health options in `server/.env` for local development. Restart the API after changing them.

Set `BATCH_HEALTH_LSTM_URL` to the full HTTP(S) inference URL. The API sends a JSON POST with `batchNumber` and `indicators`, whose keys are `mortalityPercent`, `feedKgPerWeanedPiglet`, and `averageWeightKg`. Missing values are sent as JSON `null`. A valid response is `{"status":"ready","risk":"NORMAL","modelVersion":"your-model-version"}`, with `AT_RISK` and `CRITICAL` also accepted. A response with `status: "retraining"` or `status: "unavailable"`, a non-success HTTP response, invalid output, or a timeout triggers fallback. The timeout defaults to 2,000 milliseconds and can be set with `BATCH_HEALTH_LSTM_TIMEOUT_MS`.

Set `BATCH_HEALTH_THRESHOLDS` to a JSON object with this structure. Replace the placeholders with approved settings before use.

```text
{
  "revision": "<approved policy ID>",
  "basis": "<approval or calibration reference and observation period>",
  "mortalityPercent": { "atRisk": <number>, "critical": <number> },
  "feedKgPerWeanedPiglet": { "atRisk": <number>, "critical": <number> },
  "averageWeightKg": { "atRisk": <number>, "critical": <number> }
}
```

The app uses the latest record per identified litter or farrowing record in the batch. It calculates recorded mortality as `100 × deaths ÷ (weaned + deaths)`, feed as `total recorded kilograms ÷ piglets weaned`, and average weaning weight weighted by the number weaned. Enter feed for a consistent observation period across cohorts and approve the feed limits against that same period. Review historical records with farm health staff before enabling thresholds, and record the reference and observation period in `basis`. At startup, the API checks that mortality cutoffs satisfy `0 < atRisk < critical ≤ 100`, feed satisfies `0 ≤ critical < atRisk`, and weight satisfies `0 < critical < atRisk`. A mortality breach is at or above the configured limit. Feed and weight breach at or below their limits. The highest observed severity wins, and **Normal** requires all three indicators. If the model fails and no approved policy is configured, the screen reports that the batch could not be assessed.

### Fallback events

Each evaluation that uses the configured rules writes a JSON `batch_health_fallback` event to the API's standard output. The event records the UTC time, pseudonymous `batchReference`, fallback reason, model availability, method, risk, and the three batch indicators. When the rules lack enough indicators, the risk is `null` and `assessmentStatus` records the reason. If rules are unavailable because the policy is missing, the API writes `batch_health_unavailable` with a null prediction method. When both the model URL and policy are missing, the API logs that configuration warning once per process. Error details include only an allowlisted error code and, for an unsuccessful HTTP response, the status code.

Match a log's `batchReference` to `evidence.batchReference` on the authenticated assessment response or in PostgreSQL. Unclassified assessments return the reference at the top level of the response. The reference is stable across API instances that use the same signing key. Events omit raw batch names, credentials, request and response bodies, service URLs, and stack traces.

### LSTM alert explanations

For **At Risk** and **Critical** predictions, the inference service can include an optional `explanationTrace` in the same `ready` response. The API uses Integrated Gradients to attribute the selected class score to the input features relative to a reference sequence. The health panel shows the largest feature contributions and whether each raised or lowered the score. Rule-based alerts show the policy thresholds that fired. [Integrated Gradients paper](https://proceedings.mlr.press/v70/sundararajan17a.html).

| Trace field | Value |
| --- | --- |
| `targetRisk`, `modelVersion` | Exact matches for the predicted class and model version in the enclosing response |
| `baselineId` | Identifier for the reference sequence or its selection policy, using letters, numbers, periods, underscores, or hyphens |
| `features` | Model column order using distinct keys from `mortalityPercent`, `feedKgPerWeanedPiglet`, and `averageWeightKg` |
| `input`, `baseline` | Matching time-by-feature matrices with 1 to 256 rows, in the trained model's input units |
| `gradients` | Between 17 and 129 matrices of the same shape, ordered from baseline to input at equal intervals and including both endpoints |
| `scoreAtInput`, `scoreAtBaseline` | The selected class's pre-softmax score evaluated at the input and baseline |

The inference service must use the same weights and preprocessing as the prediction, supply the actual input sequence, and choose a reference that makes sense for the batch's production stage. At step `k` of `n` intervals, evaluate the gradient of the selected class score with respect to the model inputs at `baseline + (k/n) × (input - baseline)`. Keep masks and any non-attributed inputs fixed at the prediction values. The API integrates the gradients by the trapezoidal rule, sums each feature's contribution across time, and checks that the total agrees with the score change within 5% or an absolute floor of 0.000001. It stores the validated attribution summary in prediction evidence. Missing, malformed, or inconsistent traces leave the alert valid and its model explanation unavailable. The repo does not contain the trained LSTM or its inference implementation. [TensorFlow gradient examples](https://www.tensorflow.org/tutorials/interpretability/integrated_gradients) and [PyTorch attribution reference](https://captum.ai/api/integrated_gradients.html).

Run `npm test` from `server/` to check authentication, batch health, settings, and record workflows. The integration tests create and remove isolated PostgreSQL schemas using `TEST_DATABASE_URL` or, if unset, `DATABASE_URL`.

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

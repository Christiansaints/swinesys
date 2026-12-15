# Batch health AI integration

SwineSys can call a configured LSTM inference service at `BATCH_HEALTH_LSTM_URL`. The repository has no verified trained model, training data, evaluation report, or verified live model endpoint. Repository tests use synthetic observations and mock responses to exercise the integration. Model installation and validation require the actual research artifacts.

## Input and eligibility

The assessment is for a selected weaning batch. A usable day is a distinct UTC date with complete recorded mortality, feed per weaned piglet, and average weaning weight. Generated drafts, future observations, and dates with missing measurements are excluded. Each date combines completed observations for that date and uses the latest record per cohort. The application sends the latest 30 usable dates in chronological order. Dates may be nonconsecutive. The service must handle the supplied dates using the preprocessing verified for its trained model.

The service receives an HTTP POST with a JSON object containing `schemaVersion: 1` and `observations`. Each observation contains `date` in YYYY-MM-DD format, `mortalityPercent` in percentage points, `feedKgPerWeanedPiglet` in kg per piglet, and `averageWeightKg` in kg. The request contains no account identifiers, batch identifier, or free-text notes.

## Output and explanations

A ready response has `status: "ready"`, a `risk` of `NORMAL`, `AT_RISK`, or `CRITICAL`, and a nonempty `modelVersion`. The service can also respond with `status: "retraining"` or `status: "unavailable"`. For elevated risk, the ready response must include an `explanationTrace` with the following fields.

| Field | Value |
|---|---|
| `targetRisk`, `modelVersion`, `baselineId` | The same class and version as the ready response, plus an identifier for the reference baseline. |
| `features` | All three request feature names, listed once each, in tensor column order. |
| `input`, `baseline` | The raw 30-by-3 observation matrix and its same-shaped reference. Input must match the request. The model can preprocess within the scoring function. |
| `gradients` | 17 to 129 evenly spaced gradient matrices from the baseline to the input, inclusive. Gradients must be with respect to the raw features for the reported risk score. |
| `scoreAtInput`, `scoreAtBaseline` | The reported class score at each end of the path. |

SwineSys validates the trace shapes, input, class and model version. It integrates gradients along the baseline-to-input path, sums across dates, checks the resulting total against the score difference, and orders features by absolute contribution. The signed score contribution indicates which direction a feature moved the class score relative to the baseline. The validation checks the received evidence for consistency. Model accuracy and the choice of meaningful baseline must be established with the deployed model.

## Fallback and recovery

No endpoint, inadequate batch history, retraining, timeouts, connection or HTTP failures, or invalid classifications or alert explanations all select the rule-based path. A complete measurement set and an approved farm policy are required to issue a rule-based risk classification. With incomplete data or missing policy, the latest check records an unavailable classification and explains the cause. An invalid AI result cannot be saved as an AI alert. New checks can use the model when the endpoint recovers.

The dashboard shows saved batch risk classifications over time and distinguishes the two methods. Model alerts show ranked contributions in Notifications, the assessment panel, and history. Rule-based alerts show the saved threshold findings. Legacy alerts without explanation evidence display that limitation.

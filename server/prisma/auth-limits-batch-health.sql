BEGIN;

CREATE TABLE "AuthRateLimit" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "hits" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AuthRateLimit_expires_at_idx" ON "AuthRateLimit"("expires_at");

CREATE TYPE "BatchHealthRisk" AS ENUM ('NORMAL', 'AT_RISK', 'CRITICAL');
CREATE TYPE "BatchHealthSource" AS ENUM ('LSTM', 'RULE_BASED');

CREATE TABLE "BatchHealthPrediction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "batch_number" TEXT NOT NULL,
    "risk" "BatchHealthRisk" NOT NULL,
    "source" "BatchHealthSource" NOT NULL,
    "indicators" JSONB NOT NULL,
    "evidence" JSONB NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "checked_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "BatchHealthPrediction_batch_number_checked_at_idx"
    ON "BatchHealthPrediction"("batch_number", "checked_at");

COMMIT;

CREATE TABLE "FarmBatch" (
    "number" TEXT NOT NULL,
    CONSTRAINT "FarmBatch_pkey" PRIMARY KEY ("number")
);

INSERT INTO "FarmBatch" ("number")
SELECT "batch_number" FROM "WeaningRecord" WHERE btrim("batch_number") <> ''
UNION
SELECT "batch_number" FROM "BatchHealthPrediction";

ALTER TABLE "BatchHealthPrediction"
    ALTER COLUMN "risk" DROP NOT NULL,
    ALTER COLUMN "source" DROP NOT NULL,
    ADD CONSTRAINT "BatchHealthPrediction_batch_number_fkey"
      FOREIGN KEY ("batch_number") REFERENCES "FarmBatch"("number") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "BatchHealthPrediction_classification_check"
      CHECK (("risk" IS NULL) = ("source" IS NULL));

ALTER TABLE "HealthRecord"
    ADD COLUMN "purpose" TEXT,
    ADD COLUMN "comments" TEXT,
    ADD COLUMN "batch_number" TEXT,
    ADD COLUMN "assessment_id" TEXT,
    ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT "HealthRecord_batch_number_fkey"
      FOREIGN KEY ("batch_number") REFERENCES "FarmBatch"("number") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "HealthRecord_assessment_id_fkey"
      FOREIGN KEY ("assessment_id") REFERENCES "BatchHealthPrediction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "HealthRecord_batch_number_treatment_date_idx" ON "HealthRecord"("batch_number", "treatment_date");
CREATE INDEX "HealthRecord_assessment_id_idx" ON "HealthRecord"("assessment_id");

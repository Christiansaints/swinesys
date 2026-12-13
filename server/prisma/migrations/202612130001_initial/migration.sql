-- CreateEnum
CREATE TYPE "BatchHealthRisk" AS ENUM ('NORMAL', 'AT_RISK', 'CRITICAL');

-- CreateEnum
CREATE TYPE "BatchHealthSource" AS ENUM ('LSTM', 'RULE_BASED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "phone_number" TEXT,
    "address" TEXT,
    "profile_image" TEXT,
    "account_status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshSession" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "RefreshSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "token_hash" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "used_at" TIMESTAMP(3),

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "AuthRateLimit" (
    "key" TEXT NOT NULL,
    "hits" INTEGER NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthRateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "BatchHealthPrediction" (
    "id" TEXT NOT NULL,
    "batch_number" TEXT NOT NULL,
    "risk" "BatchHealthRisk" NOT NULL,
    "source" "BatchHealthSource" NOT NULL,
    "indicators" JSONB NOT NULL,
    "evidence" JSONB NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "checked_at" TIMESTAMP(3) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BatchHealthPrediction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BreedingStock" (
    "id" TEXT NOT NULL,
    "pig_id" TEXT NOT NULL,
    "tag_number" TEXT,
    "breed" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "birth_date" TIMESTAMP(3) NOT NULL,
    "age" INTEGER,
    "weight" DOUBLE PRECISION,
    "bloodline" TEXT,
    "breeding_status" TEXT,
    "vaccination_status" TEXT,
    "farm_section" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BreedingStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatingRecord" (
    "id" TEXT NOT NULL,
    "sow_id" TEXT NOT NULL,
    "boar_id" TEXT NOT NULL,
    "heat_date" TIMESTAMP(3),
    "mating_date" TIMESTAMP(3) NOT NULL,
    "mating_method" TEXT,
    "technician" TEXT,
    "expected_farrow_date" TIMESTAMP(3),
    "pregnancy_status" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatingRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FarrowRecord" (
    "id" TEXT NOT NULL,
    "sow_id" TEXT NOT NULL,
    "litter_id" TEXT,
    "boar_id" TEXT,
    "mating_id" TEXT,
    "farrow_date" TIMESTAMP(3) NOT NULL,
    "total_born" INTEGER NOT NULL,
    "born_alive" INTEGER NOT NULL,
    "stillborn" INTEGER NOT NULL,
    "weak_piglets" INTEGER NOT NULL,
    "male_piglets" INTEGER NOT NULL,
    "female_piglets" INTEGER NOT NULL,
    "mortality" INTEGER NOT NULL DEFAULT 0,
    "total_left" INTEGER NOT NULL DEFAULT 0,
    "weaning_due_date" TIMESTAMP(3),
    "complications" TEXT,
    "staff_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FarrowRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeaningRecord" (
    "id" TEXT NOT NULL,
    "sow_id" TEXT NOT NULL,
    "batch_number" TEXT NOT NULL,
    "farrow_id" TEXT,
    "date_born" TIMESTAMP(3),
    "litter_id" TEXT,
    "boar_id" TEXT,
    "weaning_date" TIMESTAMP(3) NOT NULL,
    "piglets_weaned" INTEGER NOT NULL,
    "average_weight" DOUBLE PRECISION NOT NULL,
    "mortality" INTEGER NOT NULL,
    "total_left" INTEGER NOT NULL DEFAULT 0,
    "maturity_due_date" TIMESTAMP(3),
    "current_age" INTEGER NOT NULL DEFAULT 0,
    "feed_consumption" DOUBLE PRECISION,
    "transfer_pen" TEXT,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeaningRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HealthRecord" (
    "id" TEXT NOT NULL,
    "pig_id" TEXT,
    "administered_to" TEXT,
    "illness" TEXT NOT NULL,
    "symptoms" TEXT,
    "diagnosis" TEXT,
    "medication" TEXT,
    "dosage" TEXT,
    "veterinarian" TEXT,
    "treatment_date" TIMESTAMP(3) NOT NULL,
    "recovery_status" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BreedingSchedule" (
    "id" TEXT NOT NULL,
    "pig_id" TEXT NOT NULL,
    "heat_cycle_date" TIMESTAMP(3),
    "planned_mating" TIMESTAMP(3),
    "pregnancy_check" TIMESTAMP(3),
    "expected_farrow" TIMESTAMP(3),
    "weaning_schedule" TIMESTAMP(3),
    "assigned_staff" TEXT,
    "status" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BreedingSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesRecord" (
    "id" TEXT NOT NULL,
    "buyer_name" TEXT NOT NULL,
    "pig_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "price_per_kg" DOUBLE PRECISION NOT NULL,
    "total_amount" DOUBLE PRECISION NOT NULL,
    "payment_status" TEXT NOT NULL,
    "sale_date" TIMESTAMP(3) NOT NULL,
    "delivery_status" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedingSchedule" (
    "id" TEXT NOT NULL,
    "pig_group" TEXT NOT NULL,
    "feed_type" TEXT NOT NULL,
    "feeding_time" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "nutrition_type" TEXT,
    "assigned_staff" TEXT,
    "feeding_status" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedingSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedingCategory" (
    "id" TEXT NOT NULL,
    "category_name" TEXT NOT NULL,
    "quantity_per_pig" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "feed_type" TEXT,
    "manual_pig_count" INTEGER,
    "notes" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedingCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedInventory" (
    "id" TEXT NOT NULL,
    "feed_name" TEXT NOT NULL,
    "stock_quantity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT 'kg',
    "low_stock_threshold" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedInventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerformanceRecord" (
    "id" TEXT NOT NULL,
    "pig_id" TEXT NOT NULL,
    "current_weight" DOUBLE PRECISION NOT NULL,
    "daily_gain" DOUBLE PRECISION,
    "feed_intake" DOUBLE PRECISION,
    "feed_conversion_ratio" DOUBLE PRECISION,
    "growth_rate" TEXT,
    "health_score" INTEGER,
    "reproductive_performance" TEXT,
    "mortality_risk" TEXT,
    "overall_status" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerformanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialRecord" (
    "id" TEXT NOT NULL,
    "transaction_type" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "payment_method" TEXT,
    "transaction_date" TIMESTAMP(3) NOT NULL,
    "staff_id" TEXT,
    "receipt_status" TEXT,
    "notes" TEXT,
    "quantity" DOUBLE PRECISION,
    "unit_price" DOUBLE PRECISION,
    "supplier" TEXT,
    "receipt_number" TEXT,
    "reference_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinancialRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "breedingCycleConfig" JSONB,
    "farmName" TEXT,
    "farmOwner" TEXT,
    "farmLocation" TEXT,
    "farmCapacity" INTEGER,
    "currency" TEXT,
    "timezone" TEXT,
    "notifFarrow" BOOLEAN,
    "notifVaccine" BOOLEAN,
    "notifSales" BOOLEAN,
    "notifHealth" BOOLEAN,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Survey" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "survey_type" TEXT NOT NULL DEFAULT 'general',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "target_audience" TEXT,
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Survey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PigletHistory" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "event_date" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PigletHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "RefreshSession_user_id_expires_at_idx" ON "RefreshSession"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "RefreshToken_session_id_idx" ON "RefreshToken"("session_id");

-- CreateIndex
CREATE INDEX "AuthRateLimit_expires_at_idx" ON "AuthRateLimit"("expires_at");

-- CreateIndex
CREATE INDEX "BatchHealthPrediction_batch_number_checked_at_idx" ON "BatchHealthPrediction"("batch_number", "checked_at");

-- CreateIndex
CREATE UNIQUE INDEX "BreedingStock_pig_id_key" ON "BreedingStock"("pig_id");

-- CreateIndex
CREATE UNIQUE INDEX "FeedingCategory_category_name_key" ON "FeedingCategory"("category_name");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialRecord_reference_id_key" ON "FinancialRecord"("reference_id");

-- AddForeignKey
ALTER TABLE "RefreshSession" ADD CONSTRAINT "RefreshSession_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "RefreshSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatingRecord" ADD CONSTRAINT "MatingRecord_sow_id_fkey" FOREIGN KEY ("sow_id") REFERENCES "BreedingStock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatingRecord" ADD CONSTRAINT "MatingRecord_boar_id_fkey" FOREIGN KEY ("boar_id") REFERENCES "BreedingStock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarrowRecord" ADD CONSTRAINT "FarrowRecord_sow_id_fkey" FOREIGN KEY ("sow_id") REFERENCES "BreedingStock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FarrowRecord" ADD CONSTRAINT "FarrowRecord_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeaningRecord" ADD CONSTRAINT "WeaningRecord_sow_id_fkey" FOREIGN KEY ("sow_id") REFERENCES "BreedingStock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HealthRecord" ADD CONSTRAINT "HealthRecord_pig_id_fkey" FOREIGN KEY ("pig_id") REFERENCES "BreedingStock"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BreedingSchedule" ADD CONSTRAINT "BreedingSchedule_pig_id_fkey" FOREIGN KEY ("pig_id") REFERENCES "BreedingStock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceRecord" ADD CONSTRAINT "PerformanceRecord_pig_id_fkey" FOREIGN KEY ("pig_id") REFERENCES "BreedingStock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialRecord" ADD CONSTRAINT "FinancialRecord_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


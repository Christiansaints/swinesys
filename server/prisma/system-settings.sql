ALTER TABLE "SystemSetting"
    ADD COLUMN "farmName" TEXT,
    ADD COLUMN "farmOwner" TEXT,
    ADD COLUMN "farmLocation" TEXT,
    ADD COLUMN "farmCapacity" INTEGER,
    ADD COLUMN "currency" TEXT,
    ADD COLUMN "timezone" TEXT,
    ADD COLUMN "notifFarrow" BOOLEAN,
    ADD COLUMN "notifVaccine" BOOLEAN,
    ADD COLUMN "notifSales" BOOLEAN,
    ADD COLUMN "notifHealth" BOOLEAN;

CREATE TABLE "BatchHealthPolicyRevision" (
    "id" SERIAL NOT NULL,
    "policy" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_id" TEXT NOT NULL,
    "created_by_username" TEXT NOT NULL,
    CONSTRAINT "BatchHealthPolicyRevision_pkey" PRIMARY KEY ("id")
);

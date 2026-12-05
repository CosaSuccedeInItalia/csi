CREATE TABLE "senato_budget_snapshot" (
    "id" UUID NOT NULL,
    "reference_year" INTEGER NOT NULL,
    "content_sha256" VARCHAR(64) NOT NULL,
    "imported_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payload" JSONB NOT NULL,
    CONSTRAINT "senato_budget_snapshot_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "senato_budget_snapshot_content_sha256_key" ON "senato_budget_snapshot"("content_sha256");
CREATE INDEX "senato_budget_snapshot_reference_year_imported_at_idx" ON "senato_budget_snapshot"("reference_year", "imported_at");

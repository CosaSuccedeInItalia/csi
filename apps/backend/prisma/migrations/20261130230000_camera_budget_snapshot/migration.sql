CREATE TABLE "camera_budget_snapshot" (
    "collected_at" TIMESTAMPTZ(3) NOT NULL,
    "history" JSONB NOT NULL,
    "comparison" JSONB NOT NULL,
    "imported_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "camera_budget_snapshot_pkey" PRIMARY KEY ("collected_at")
);

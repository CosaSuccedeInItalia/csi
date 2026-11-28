-- CreateTable
CREATE TABLE "job_lock" (
    "job_key" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "acquired_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_lock_pkey" PRIMARY KEY ("job_key")
);

-- CreateTable
CREATE TABLE "bootstrap_marker" (
    "id" INTEGER NOT NULL,
    "note" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bootstrap_marker_pkey" PRIMARY KEY ("id")
);

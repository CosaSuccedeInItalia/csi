-- CreateEnum
CREATE TYPE "territory_ripartizione" AS ENUM ('nord_ovest', 'nord_est', 'centro', 'sud', 'isole');

-- CreateEnum
CREATE TYPE "territory_uts_kind" AS ENUM ('provincia', 'provincia_autonoma', 'citta_metropolitana', 'libero_consorzio', 'ex_provincia');

-- CreateTable
CREATE TABLE "territory_region" (
    "id" SERIAL NOT NULL,
    "istat_code" VARCHAR(2) NOT NULL,
    "name" TEXT NOT NULL,
    "ripartizione" "territory_ripartizione" NOT NULL,
    "nuts_1" VARCHAR(3) NOT NULL,

    CONSTRAINT "territory_region_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "territory_uts" (
    "id" SERIAL NOT NULL,
    "istat_code" VARCHAR(3) NOT NULL,
    "name" TEXT NOT NULL,
    "sigla" VARCHAR(2) NOT NULL,
    "kind" "territory_uts_kind" NOT NULL,
    "region_id" INTEGER NOT NULL,
    "nuts_3" VARCHAR(5),

    CONSTRAINT "territory_uts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "territory_comune" (
    "id" SERIAL NOT NULL,
    "istat_code" VARCHAR(6) NOT NULL,
    "catastale_code" VARCHAR(4) NOT NULL,
    "name_it" TEXT NOT NULL,
    "name_other" TEXT,
    "name_normalized" TEXT NOT NULL,
    "uts_id" INTEGER NOT NULL,
    "region_id" INTEGER NOT NULL,
    "is_capoluogo" BOOLEAN NOT NULL,

    CONSTRAINT "territory_comune_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "territory_istat_acquisition" (
    "id" INTEGER NOT NULL,
    "content_sha256" VARCHAR(64) NOT NULL,
    "source_url" TEXT NOT NULL,
    "reference_date" DATE,
    "acquired_at" TIMESTAMPTZ(3) NOT NULL,
    "row_count" INTEGER NOT NULL,

    CONSTRAINT "territory_istat_acquisition_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "territory_region_istat_code_key" ON "territory_region"("istat_code");

-- CreateIndex
CREATE INDEX "territory_region_name_idx" ON "territory_region"("name");

-- CreateIndex
CREATE UNIQUE INDEX "territory_uts_istat_code_key" ON "territory_uts"("istat_code");

-- CreateIndex
CREATE INDEX "territory_uts_region_id_idx" ON "territory_uts"("region_id");

-- CreateIndex
CREATE INDEX "territory_uts_name_idx" ON "territory_uts"("name");

-- CreateIndex
CREATE UNIQUE INDEX "territory_comune_istat_code_key" ON "territory_comune"("istat_code");

-- CreateIndex
CREATE UNIQUE INDEX "territory_comune_catastale_code_key" ON "territory_comune"("catastale_code");

-- CreateIndex
CREATE INDEX "territory_comune_name_it_idx" ON "territory_comune"("name_it");

-- CreateIndex
CREATE INDEX "territory_comune_name_normalized_idx" ON "territory_comune"("name_normalized");

-- CreateIndex
CREATE INDEX "territory_comune_region_id_name_it_idx" ON "territory_comune"("region_id", "name_it");

-- CreateIndex
CREATE INDEX "territory_comune_uts_id_name_it_idx" ON "territory_comune"("uts_id", "name_it");

-- AddForeignKey
ALTER TABLE "territory_uts" ADD CONSTRAINT "territory_uts_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "territory_region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "territory_comune" ADD CONSTRAINT "territory_comune_uts_id_fkey" FOREIGN KEY ("uts_id") REFERENCES "territory_uts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "territory_comune" ADD CONSTRAINT "territory_comune_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "territory_region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


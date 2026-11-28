/**
 * Upsert idempotente del catalogo. I JSON in questa cartella sono la fonte versionata.
 * Agganciato a `prisma db seed` dal campo `prisma.seed` di apps/backend/package.json.
 * Non scarica dati e non inserisce persone.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');

const seedDir = dirname(fileURLToPath(import.meta.url));
const INTERVAL = /^\d+ (day|days|month|months|year|years)$/;

const LICENSE_FIELDS = [
  'code',
  'name',
  'url',
  'requiresAttribution',
  'shareAlike',
  'nonCommercial',
  'reuseStatus',
  'notes',
];

const SOURCE_FIELDS = [
  'slug',
  'name',
  'ownerOrg',
  'ipaCode',
  'officialUrl',
  'docsUrl',
  'termsUrl',
  'defaultRateLimitPerMin',
  'maxConcurrency',
  'contactNote',
  'notes',
];

function readJson(name) {
  return JSON.parse(readFileSync(join(seedDir, name), 'utf8'));
}

function dateOnly(value) {
  if (value == null) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function same(existing, desired, fields) {
  return fields.every((field) => {
    if (field === 'licenseVerifiedAt') {
      return dateOnly(existing[field]) === dateOnly(desired[field]);
    }
    return existing[field] === desired[field];
  });
}

function tally() {
  return { inserted: 0, updated: 0, unchanged: 0 };
}

function mark(summary, kind, outcome) {
  summary[kind][outcome] += 1;
}

async function upsertLicense(tx, row, summary) {
  const data = Object.fromEntries(LICENSE_FIELDS.map((field) => [field, row[field]]));
  const existing = await tx.catalogLicense.findUnique({ where: { code: row.code } });
  if (!existing) {
    await tx.catalogLicense.create({ data });
    mark(summary, 'licenses', 'inserted');
    return;
  }
  if (same(existing, data, LICENSE_FIELDS)) {
    mark(summary, 'licenses', 'unchanged');
    return;
  }
  await tx.catalogLicense.update({ where: { code: row.code }, data });
  mark(summary, 'licenses', 'updated');
}

async function upsertSource(tx, row, summary) {
  const data = Object.fromEntries(SOURCE_FIELDS.map((field) => [field, row[field]]));
  const existing = await tx.catalogSource.findUnique({ where: { slug: row.slug } });
  if (!existing) {
    await tx.catalogSource.create({ data });
    mark(summary, 'sources', 'inserted');
    return;
  }
  if (same(existing, data, SOURCE_FIELDS)) {
    mark(summary, 'sources', 'unchanged');
    return;
  }
  await tx.catalogSource.update({ where: { slug: row.slug }, data });
  mark(summary, 'sources', 'updated');
}

function datasetScalars(row, sourceId, licenseId) {
  return {
    sourceId,
    slug: row.slug,
    title: row.title,
    description: row.description,
    officialUrl: row.officialUrl,
    accessMethod: row.accessMethod,
    dataFormat: row.dataFormat,
    licenseId,
    licenseEvidenceUrl: row.licenseEvidenceUrl,
    licenseVerifiedAt: row.licenseVerifiedAt,
    attributionText: row.attributionText,
    updateFrequencyDeclared: row.updateFrequencyDeclared,
    rawReproducible: row.rawReproducible,
    rawRetentionCount: row.rawRetentionCount,
    geoScope: row.geoScope,
    limitations: row.limitations,
    knownIssues: row.knownIssues,
    integrationStatus: row.integrationStatus,
    enabled: row.enabled,
    connectorKey: row.connectorKey,
    parserSchemaHash: row.parserSchemaHash,
  };
}

const DATASET_COMPARE_FIELDS = [
  'sourceId',
  'title',
  'description',
  'officialUrl',
  'accessMethod',
  'dataFormat',
  'licenseId',
  'licenseEvidenceUrl',
  'licenseVerifiedAt',
  'attributionText',
  'updateFrequencyDeclared',
  'rawReproducible',
  'rawRetentionCount',
  'geoScope',
  'limitations',
  'knownIssues',
  'integrationStatus',
  'enabled',
  'connectorKey',
  'parserSchemaHash',
];

async function stalenessMatches(tx, slug, intervalLiteral) {
  const rows = await tx.$queryRaw`
    SELECT ("expected_max_staleness" = ${intervalLiteral}::interval) AS "same"
    FROM "catalog_dataset"
    WHERE "slug" = ${slug}
  `;
  return rows[0]?.same === true;
}

async function writeDataset(tx, row, sourceId, licenseId) {
  const scalars = datasetScalars(row, sourceId, licenseId);
  return tx.$queryRaw`
    INSERT INTO "catalog_dataset" (
      "source_id",
      "slug",
      "title",
      "description",
      "official_url",
      "access_method",
      "data_format",
      "license_id",
      "license_evidence_url",
      "license_verified_at",
      "attribution_text",
      "update_frequency_declared",
      "expected_max_staleness",
      "raw_reproducible",
      "raw_retention_count",
      "geo_scope",
      "limitations",
      "known_issues",
      "integration_status",
      "enabled",
      "connector_key",
      "parser_schema_hash"
    ) VALUES (
      ${scalars.sourceId},
      ${scalars.slug},
      ${scalars.title},
      ${scalars.description},
      ${scalars.officialUrl},
      ${scalars.accessMethod}::"catalog_access_method",
      ${scalars.dataFormat}::"catalog_data_format",
      ${scalars.licenseId},
      ${scalars.licenseEvidenceUrl},
      ${scalars.licenseVerifiedAt}::date,
      ${scalars.attributionText},
      ${scalars.updateFrequencyDeclared}::"catalog_update_frequency",
      ${row.expectedMaxStaleness}::interval,
      ${scalars.rawReproducible},
      ${scalars.rawRetentionCount},
      ${scalars.geoScope},
      ${scalars.limitations},
      ${scalars.knownIssues},
      ${scalars.integrationStatus}::"catalog_integration_status",
      ${scalars.enabled},
      ${scalars.connectorKey},
      ${scalars.parserSchemaHash}
    )
    ON CONFLICT ("slug") DO UPDATE SET
      "source_id" = EXCLUDED."source_id",
      "title" = EXCLUDED."title",
      "description" = EXCLUDED."description",
      "official_url" = EXCLUDED."official_url",
      "access_method" = EXCLUDED."access_method",
      "data_format" = EXCLUDED."data_format",
      "license_id" = EXCLUDED."license_id",
      "license_evidence_url" = EXCLUDED."license_evidence_url",
      "license_verified_at" = EXCLUDED."license_verified_at",
      "attribution_text" = EXCLUDED."attribution_text",
      "update_frequency_declared" = EXCLUDED."update_frequency_declared",
      "expected_max_staleness" = EXCLUDED."expected_max_staleness",
      "raw_reproducible" = EXCLUDED."raw_reproducible",
      "raw_retention_count" = EXCLUDED."raw_retention_count",
      "geo_scope" = EXCLUDED."geo_scope",
      "limitations" = EXCLUDED."limitations",
      "known_issues" = EXCLUDED."known_issues",
      "integration_status" = EXCLUDED."integration_status",
      "enabled" = EXCLUDED."enabled",
      "connector_key" = EXCLUDED."connector_key",
      "parser_schema_hash" = EXCLUDED."parser_schema_hash"
    RETURNING "id"
  `;
}

async function upsertDataset(tx, row, summary) {
  if (!INTERVAL.test(row.expectedMaxStaleness)) {
    throw new Error(
      `expectedMaxStaleness di ${row.slug} non è un intervallo PostgreSQL ammesso (es. "180 days")`,
    );
  }
  const license = await tx.catalogLicense.findUnique({ where: { code: row.licenseCode } });
  if (!license) {
    throw new Error(`Licenza ${row.licenseCode} assente per il dataset ${row.slug}`);
  }
  const source = await tx.catalogSource.findUnique({ where: { slug: row.sourceSlug } });
  if (!source) {
    throw new Error(`Fonte ${row.sourceSlug} assente per il dataset ${row.slug}`);
  }
  if (row.enabled && license.reuseStatus !== 'approved') {
    throw new Error(`Dataset ${row.slug} enabled con licenza ${row.licenseCode} non approved`);
  }
  if (row.enabled && !row.licenseVerifiedAt) {
    throw new Error(`Dataset ${row.slug} enabled senza licenseVerifiedAt`);
  }

  const desired = datasetScalars(row, source.id, license.id);
  const existing = await tx.catalogDataset.findUnique({ where: { slug: row.slug } });
  if (
    existing &&
    same(existing, desired, DATASET_COMPARE_FIELDS) &&
    (await stalenessMatches(tx, row.slug, row.expectedMaxStaleness))
  ) {
    mark(summary, 'datasets', 'unchanged');
    return existing.id;
  }

  const inserted = !existing;
  const rows = await writeDataset(tx, row, source.id, license.id);
  mark(summary, 'datasets', inserted ? 'inserted' : 'updated');
  return rows[0].id;
}

async function upsertResource(tx, datasetId, row, summary) {
  const existing = await tx.catalogDatasetResource.findFirst({
    where: { datasetId, urlTemplate: row.urlTemplate },
  });
  const data = {
    datasetId,
    kind: row.kind,
    urlTemplate: row.urlTemplate,
    discovery: row.discovery,
    expectedMediaType: row.expectedMediaType,
  };
  if (!existing) {
    await tx.catalogDatasetResource.create({ data });
    mark(summary, 'resources', 'inserted');
    return;
  }
  if (same(existing, data, ['kind', 'urlTemplate', 'discovery', 'expectedMediaType'])) {
    mark(summary, 'resources', 'unchanged');
    return;
  }
  await tx.catalogDatasetResource.update({ where: { id: existing.id }, data });
  mark(summary, 'resources', 'updated');
}

async function main() {
  const prisma = new PrismaClient();
  const summary = {
    licenses: tally(),
    sources: tally(),
    datasets: tally(),
    resources: tally(),
  };
  try {
    await prisma.$transaction(async (tx) => {
      for (const license of readJson('licenses.json')) {
        await upsertLicense(tx, license, summary);
      }
      for (const source of readJson('sources.json')) {
        await upsertSource(tx, source, summary);
      }
      for (const dataset of readJson('datasets.json')) {
        const datasetId = await upsertDataset(tx, dataset, summary);
        for (const resource of dataset.resources) {
          await upsertResource(tx, datasetId, resource, summary);
        }
      }
    });
    console.log(JSON.stringify(summary));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

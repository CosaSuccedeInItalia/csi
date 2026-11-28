import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ISTAT_COMUNI_PROVENANCE } from '@csi/shared';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../prisma/prisma.service';
import { SchedulerService } from '../scheduler/scheduler.service';
import {
  ISTAT_COMUNI_HEARTBEAT_MS,
  ISTAT_COMUNI_JOB_KEY,
  ISTAT_COMUNI_LEASE_MS,
} from './istat-comuni.constants';
import { loadIstatComuniBytes } from './load-istat-comuni';
import { parseIstatComuni, type ParsedIstatComuni } from './parse-istat-comuni';
import { validateIstatCoverage, type RegionCoverage } from './validate-istat-coverage';

export interface IstatImportResult {
  status: 'imported' | 'locked' | 'skipped';
  rowCount: number;
  contentSha256: string;
  referenceDate: string | null;
  acquiredAt: string | null;
}

@Injectable()
export class ImportIstatComuniService {
  private readonly logger = new Logger(ImportIstatComuniService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduler: SchedulerService,
    private readonly config: AppConfigService,
  ) {}

  async importConfigured(options?: { onlyIfEmpty?: boolean }): Promise<IstatImportResult> {
    const bytes = await loadIstatComuniBytes({ filePath: this.config.istatComuniFile });
    const parsed = await parseIstatComuni(bytes);
    const contentSha256 = createHash('sha256').update(bytes).digest('hex');
    let outcome: IstatImportResult | undefined;

    const acquired = await this.scheduler.withJobLock(
      ISTAT_COMUNI_JOB_KEY,
      async () => {
        outcome = await this.persist(parsed, contentSha256, options?.onlyIfEmpty === true);
      },
      { leaseMs: ISTAT_COMUNI_LEASE_MS, heartbeatMs: ISTAT_COMUNI_HEARTBEAT_MS },
    );

    if (!acquired || !outcome) {
      this.logger.warn('Import ISTAT non avviato: lock già detenuto');
      return {
        status: 'locked',
        rowCount: parsed.comuni.length,
        contentSha256,
        referenceDate: parsed.referenceDate,
        acquiredAt: null,
      };
    }
    return outcome;
  }

  private async persist(
    parsed: ParsedIstatComuni,
    contentSha256: string,
    onlyIfEmpty: boolean,
  ): Promise<IstatImportResult> {
    if (onlyIfEmpty) {
      const existing = await this.prisma.territoryComune.count();
      if (existing > 0) {
        this.logger.log(`Import ISTAT saltato: ${existing} comuni già presenti`);
        return {
          status: 'skipped',
          rowCount: existing,
          contentSha256,
          referenceDate: parsed.referenceDate,
          acquiredAt: null,
        };
      }
    }

    const started = Date.now();
    const acquiredAt = await this.prisma.$transaction(
      (tx) => writeSnapshot(tx, parsed, contentSha256),
      {
        timeout: 60_000,
        maxWait: 10_000,
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
    this.logger.log(
      `Import ISTAT: ${parsed.comuni.length} comuni, sha256 ${contentSha256}, riferimento ${parsed.referenceDate ?? 'n/d'}, ${Date.now() - started} ms`,
    );
    return {
      status: 'imported',
      rowCount: parsed.comuni.length,
      contentSha256,
      referenceDate: parsed.referenceDate,
      acquiredAt: acquiredAt.toISOString(),
    };
  }
}

async function writeSnapshot(
  tx: Prisma.TransactionClient,
  parsed: ParsedIstatComuni,
  contentSha256: string,
): Promise<Date> {
  const previous = await tx.$queryRaw<RegionCoverage[]>`
    SELECT region.istat_code AS region_code, COUNT(*)::int AS total
    FROM territory_comune AS comune
    JOIN territory_region AS region ON region.id = comune.region_id
    GROUP BY region.istat_code
  `;
  validateIstatCoverage(parsed, previous);

  const regionsJson = JSON.stringify(parsed.regions);
  const utsJson = JSON.stringify(parsed.uts);
  const comuniJson = JSON.stringify(parsed.comuni);
  await reconcileComuni(tx, comuniJson);
  const referenceDate = parsed.referenceDate
    ? Prisma.sql`${parsed.referenceDate}::date`
    : Prisma.sql`NULL::date`;

  const regionsWritten = await tx.$executeRaw`
    INSERT INTO territory_region (istat_code, name, ripartizione, nuts_1)
    SELECT
      item->>'istatCode',
      item->>'name',
      (item->>'ripartizione')::"territory_ripartizione",
      item->>'nuts1'
    FROM jsonb_array_elements(${regionsJson}::jsonb) AS item
    ON CONFLICT (istat_code) DO UPDATE
    SET name = EXCLUDED.name,
        ripartizione = EXCLUDED.ripartizione,
        nuts_1 = EXCLUDED.nuts_1
  `;
  if (regionsWritten !== parsed.regions.length) {
    throw new Error(
      `Regioni scritte ${regionsWritten}, attese ${parsed.regions.length}. Import annullato`,
    );
  }

  const utsWritten = await tx.$executeRaw`
    INSERT INTO territory_uts (istat_code, name, sigla, kind, region_id, nuts_3)
    SELECT
      item->>'istatCode',
      item->>'name',
      item->>'sigla',
      (item->>'kind')::"territory_uts_kind",
      region.id,
      item->>'nuts3'
    FROM jsonb_array_elements(${utsJson}::jsonb) AS item
    JOIN territory_region AS region ON region.istat_code = item->>'regionCode'
    ON CONFLICT (istat_code) DO UPDATE
    SET name = EXCLUDED.name,
        sigla = EXCLUDED.sigla,
        kind = EXCLUDED.kind,
        region_id = EXCLUDED.region_id,
        nuts_3 = EXCLUDED.nuts_3
  `;
  if (utsWritten !== parsed.uts.length) {
    throw new Error(`Unità sovracomunali scritte ${utsWritten}, attese ${parsed.uts.length}`);
  }

  // Move changing codes out of the six-digit ISTAT namespace before upserting.
  // This also allows two existing comuni to exchange codes without losing their IDs.
  await tx.$executeRaw`
    UPDATE territory_comune AS comune
    SET istat_code = '~' || to_hex(comune.istat_code::integer)
    FROM jsonb_array_elements(${comuniJson}::jsonb) AS item
    WHERE item->>'catastaleCode' = comune.catastale_code
      AND item->>'istatCode' <> comune.istat_code
  `;

  const comuniWritten = await tx.$executeRaw`
    INSERT INTO territory_comune (
      istat_code,
      catastale_code,
      name_it,
      name_other,
      name_normalized,
      uts_id,
      region_id,
      is_capoluogo
    )
    SELECT
      item->>'istatCode',
      item->>'catastaleCode',
      item->>'nameIt',
      NULLIF(item->>'nameOther', ''),
      item->>'nameNormalized',
      uts.id,
      region.id,
      (item->>'isCapoluogo')::boolean
    FROM jsonb_array_elements(${comuniJson}::jsonb) AS item
    JOIN territory_uts AS uts ON uts.istat_code = item->>'utsCode'
    JOIN territory_region AS region ON region.istat_code = item->>'regionCode'
    ON CONFLICT (catastale_code) DO UPDATE
    SET istat_code = EXCLUDED.istat_code,
        name_it = EXCLUDED.name_it,
        name_other = EXCLUDED.name_other,
        name_normalized = EXCLUDED.name_normalized,
        uts_id = EXCLUDED.uts_id,
        region_id = EXCLUDED.region_id,
        is_capoluogo = EXCLUDED.is_capoluogo
  `;
  if (comuniWritten !== parsed.comuni.length) {
    throw new Error(`Comuni scritti ${comuniWritten}, attesi ${parsed.comuni.length}`);
  }

  await tx.$executeRaw`
    DELETE FROM territory_uts AS uts
    WHERE NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(${utsJson}::jsonb) AS item
      WHERE item->>'istatCode' = uts.istat_code
    )
  `;
  await tx.$executeRaw`
    DELETE FROM territory_region AS region
    WHERE NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(${regionsJson}::jsonb) AS item
      WHERE item->>'istatCode' = region.istat_code
    )
  `;

  const stored = await tx.territoryComune.count();
  if (stored !== parsed.comuni.length) {
    throw new Error(`Dopo l'import i comuni sono ${stored}, attesi ${parsed.comuni.length}`);
  }

  const rows = await tx.$queryRaw<Array<{ acquired_at: Date }>>`
    INSERT INTO territory_istat_acquisition (
      id,
      content_sha256,
      source_url,
      reference_date,
      acquired_at,
      row_count
    )
    VALUES (
      1,
      ${contentSha256},
      ${ISTAT_COMUNI_PROVENANCE.sourceUrl},
      ${referenceDate},
      NOW(),
      ${parsed.comuni.length}
    )
    ON CONFLICT (id) DO UPDATE
    SET content_sha256 = EXCLUDED.content_sha256,
        source_url = EXCLUDED.source_url,
        reference_date = EXCLUDED.reference_date,
        acquired_at = NOW(),
        row_count = EXCLUDED.row_count
    RETURNING acquired_at
  `;
  const acquiredAt = rows[0]?.acquired_at;
  if (!acquiredAt) {
    throw new Error('Acquisizione ISTAT non registrata');
  }
  return acquiredAt;
}

async function reconcileComuni(tx: Prisma.TransactionClient, comuniJson: string): Promise<void> {
  // Stable cadastral codes match first. A stable ISTAT code can match only
  // when the incoming cadastral code is not already owned by another comune.
  const changed = await tx.$queryRaw<Array<{ istat_code: string; new_catastale: string | null }>>`
    WITH incoming AS (
      SELECT item->>'istatCode' AS istat_code, item->>'catastaleCode' AS catastale_code
      FROM jsonb_array_elements(${comuniJson}::jsonb) AS item
    )
    SELECT stored.istat_code,
           CASE WHEN current_owner.id IS NULL THEN by_istat.catastale_code END AS new_catastale
    FROM territory_comune AS stored
    LEFT JOIN incoming AS by_catastale ON by_catastale.catastale_code = stored.catastale_code
    LEFT JOIN incoming AS by_istat ON by_istat.istat_code = stored.istat_code
    LEFT JOIN territory_comune AS current_owner
      ON current_owner.catastale_code = by_istat.catastale_code
    WHERE by_catastale.catastale_code IS NULL
    ORDER BY stored.istat_code
  `;
  const missing = changed.find((comune) => comune.new_catastale === null);
  if (missing) {
    throw new Error(`Comune ISTAT ${missing.istat_code} non riconciliato con il nuovo elenco`);
  }
  if (changed.length > 0) {
    await tx.$executeRaw`
      UPDATE territory_comune AS comune
      SET catastale_code = item->>'new_catastale'
      FROM jsonb_array_elements(${JSON.stringify(changed)}::jsonb) AS item
      WHERE comune.istat_code = item->>'istat_code'
    `;
  }
}

import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { importQuirinale } from '../../import-quirinale-preview';
import { prepareQuirinale, QUIRINALE_V10_SHA256 } from '../../quirinale-preview-data';
import { QuirinaleBudgetController } from './quirinale-budget.module';
import { PrismaService } from '../../prisma/prisma.service';

const localFile = process.env.CSI_QUIRINALE_V10_TEST_FILE;
const localV9 = process.env.CSI_QUIRINALE_V9_TEST_FILE;
const localDescribe = localFile && localV9 ? describe : describe.skip;

localDescribe('mapping del file v10 approvato (solo locale)', () => {
  it('conserva copertura, precedenza, valori, classificazioni e fonti', async () => {
    const raw = readFileSync(localFile!);
    const data = prepareQuirinale(raw);
    expect(data.contentSha256).toBe(QUIRINALE_V10_SHA256);
    expect(data.years).toHaveLength(11);
    type Entry = {
      direction: string;
      title: string;
      amountCents: number | null;
      plannedCashCents: number | null;
      source: { page: number | null };
    };
    type Chapter = {
      direction: string;
      code: string;
      titleNumber: number | null;
      categoryNumber: number | null;
      classificationSource: { page: number } | null;
      subitems: Array<{ evidence: string; source: { page: number } }>;
    };
    const details = data.years.map(
      (year) =>
        year.detail as unknown as {
          year: number;
          chapters: Chapter[];
          outsideChapterItems: Entry[];
        },
    );
    expect(details.reduce((sum, year) => sum + year.chapters.length, 0)).toBe(627);
    const e2017 = details.find((entry) => entry.year === 2017)!;
    expect(
      e2017.outsideChapterItems.find((item) => item.title === 'fondo iniziale di cassa'),
    ).toEqual(
      expect.objectContaining({
        amountCents: null,
        plannedCashCents: 3675685189,
        source: expect.objectContaining({ page: 5 }),
      }),
    );
    for (const year of [2024, 2025]) {
      const detail = details.find((entry) => entry.year === year)!;
      const cash = detail.outsideChapterItems.find(
        (item) => item.title === 'fondo iniziale di cassa',
      )!;
      expect(cash.amountCents).toBe(0);
      expect(cash.source.page).toBe(2);
      const chapter = detail.chapters.find(
        (item) => item.direction === 'spese' && item.code === '10',
      )!;
      expect([
        chapter.titleNumber,
        chapter.categoryNumber,
        chapter.classificationSource?.page,
      ]).toEqual([1, 1, 6]);
      expect(chapter.subitems).toHaveLength(7);
      expect(
        chapter.subitems.every(
          (item) => item.evidence === 'verificato_visivamente' && item.source.page === 6,
        ),
      ).toBe(true);
    }
    const records = new Map<string, { id: string; importedAt: Date }>();
    const tx = {
      quirinaleSnapshot: {
        findUnique: async ({ where }: { where: { contentSha256: string } }) =>
          records.get(where.contentSha256) ?? null,
        create: async ({ data }: { data: { contentSha256: string } }) => {
          const result = { id: data.contentSha256, importedAt: new Date('2026-01-01') };
          records.set(data.contentSha256, result);
          return result;
        },
      },
    };
    const prisma = {
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) => cb(tx),
    } as unknown as PrismaClient;
    expect((await importQuirinale(prisma, readFileSync(localV9!))).status).toBe('imported');
    const first = await importQuirinale(prisma, raw);
    const repeat = await importQuirinale(prisma, raw);
    expect(repeat).toEqual({ ...first, status: 'unchanged' });
    expect(records.size).toBe(2);
    expect((await importQuirinale(prisma, readFileSync(localV9!))).status).toBe('unchanged');
    const findMany = jest.fn().mockResolvedValue([]);
    const controller = new QuirinaleBudgetController({
      quirinaleSnapshot: tx.quirinaleSnapshot,
      quirinaleYear: { findMany },
    } as unknown as PrismaService);
    await controller.history();
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { snapshotId: QUIRINALE_V10_SHA256 } }),
    );
  });
});

import type { QuirinaleYearDetail } from './quirinale-contract';
import { quirinaleSourceHref } from './quirinale-guide';

export type QuirinaleStaffSpendingRow = {
  code: string;
  label: string;
  amount: number | null;
  href?: string;
};

const staffChapters = [
  { code: '10', label: 'Retribuzioni e indennità' },
  { code: '11', label: 'Contributi a carico del Quirinale' },
] as const;

const pensionChapter = { code: '20', label: 'Pensioni e reversibilità' } as const;

function chapterRow(snapshot: QuirinaleYearDetail | null, code: string, fallback: string) {
  const chapter = snapshot?.payload.chapters.find(
    (item) => item.direction === 'spese' && item.code === code,
  );
  return {
    code,
    label: `${code} · ${chapter?.shortTitle ?? fallback}`,
    amount: chapter?.plannedAccrualCents ?? null,
    ...(chapter ? { href: quirinaleSourceHref(chapter.source) } : {}),
  } satisfies QuirinaleStaffSpendingRow;
}

export function quirinaleStaffSpending(snapshot: QuirinaleYearDetail | null) {
  return {
    personnel: staffChapters.map(({ code, label }) => chapterRow(snapshot, code, label)),
    pensions: [chapterRow(snapshot, pensionChapter.code, pensionChapter.label)],
  };
}

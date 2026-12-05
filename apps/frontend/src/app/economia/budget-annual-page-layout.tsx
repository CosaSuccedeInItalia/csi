import { cn } from 'cn';
import type { ReactNode } from 'react';

import { AnnualBudgetOverview } from './annual-summary';

type BudgetAnnualPageLayoutProps = {
  className?: string;
  header: ReactNode;
  people?: ReactNode;
  flows?: ReactNode;
  summary?: ReactNode;
  chart?: ReactNode;
  closing?: ReactNode;
  sources?: ReactNode;
  comparisons?: ReactNode;
  expenses?: ReactNode;
  income?: ReactNode;
  details?: ReactNode;
};

export function BudgetAnnualPageLayout({
  className,
  header,
  people,
  flows,
  summary,
  chart,
  closing,
  sources,
  comparisons,
  expenses,
  income,
  details,
}: BudgetAnnualPageLayoutProps) {
  return (
    <div className={cn('camera-budget', className)}>
      <div className="grid gap-2">
        {header}
        {people}
      </div>
      {flows}
      {summary && chart ? (
        <AnnualBudgetOverview summary={summary} chart={chart} closing={closing} />
      ) : (
        <>
          {summary}
          {chart}
          {closing}
        </>
      )}
      {sources}
      {comparisons}
      {expenses}
      {income}
      {details}
    </div>
  );
}

export function BudgetInstitutionOverviewLayout({
  className,
  header,
  people,
  notices,
  table,
  details,
}: {
  className?: string;
  header: ReactNode;
  people?: ReactNode;
  notices?: ReactNode;
  table: ReactNode;
  details?: ReactNode;
}) {
  return (
    <div className={cn('camera-budget', className)}>
      {header}
      {people}
      {notices}
      {table}
      {details}
    </div>
  );
}

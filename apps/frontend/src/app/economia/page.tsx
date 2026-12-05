import type { Metadata } from 'next';

import { BudgetInstitutionOverviewLayout } from './budget-annual-page-layout';
import { BudgetPageHeader } from './budget-comparison';
import { BudgetGuide } from './budget-guide';
import { getCameraStandardBudgetYear, loadCameraSnapshot } from './camera-data';
import { CameraStaff } from './camera-staff';
import { StandardBudgetHistory } from './standard-budget';

export const metadata: Metadata = {
  title: 'Bilancio della Camera dei deputati',
  description: 'Dieci anni di previsioni e pagamenti della Camera dei deputati.',
};

// For 2015 the same activities were grouped under titles I and II.
const base2015 = {
  year: 2015,
  plannedSpending: { cents: 112599172154 },
  paid: { cents: 96469586012 },
};

export const dynamic = 'force-dynamic';

export default async function EconomiaPage() {
  const snapshot = await loadCameraSnapshot();
  const latest = snapshot.history.at(-1);
  return (
    <BudgetInstitutionOverviewLayout
      header={
        <BudgetPageHeader
          title="Come spende la Camera dei deputati"
          description="Spesa prevista, pagamenti effettivi e fonti ufficiali."
          guide={<BudgetGuide snapshot={snapshot} />}
        />
      }
      people={latest && <CameraStaff entry={latest} overview />}
      table={
        <StandardBudgetHistory
          rows={snapshot.history.map(getCameraStandardBudgetYear)}
          reference={base2015}
        />
      }
    />
  );
}

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SenatoBudgetFlow } from './senato-budget-flow';
import { SenatoClosedBudget } from './senato-closed-budget';
import { SenatoYearClosing } from './senato-closing';
import type { SenatoAnnualSeriesRecord, SenatoDocument } from './senato-data';
import { getSenatoOrdinaryEndowment } from './senato-model';
import { SenatoPayments } from './senato-payments';

const pdf = (id: string, page?: number) =>
  `https://www.senato.it/service/PDF/PDFServer/BGT/${id}.pdf${page ? `#page=${page}` : ''}`;
const report2023: SenatoAnnualSeriesRecord = {
  esercizio: 2023,
  fonte_url: pdf('1435880'),
  pagina_pdf: 22,
  consuntivo_spese_titoli_I_II_lordo_risparmi_euro: '488276069.69',
  consuntivo_spese_titoli_I_II_netto_risparmi_euro: '488276069.69',
};

function document(): SenatoDocument {
  return {
    esercizio: 2024,
    capitoli: {
      entrate: [
        {
          codice: '1.1',
          denominazione: 'Dotazione ordinaria',
          tipo: 'entrata_effettiva',
          consuntivo_centesimi: 50_536_050_000,
          fonte: { url: pdf('1487093'), pagine_pdf: [7] },
        },
      ],
      spese: [],
    },
    quadrature_generali: { entrate_effettive_centesimi: 53_623_820_490 },
    capitoli_storici: {
      capitoli: [
        {
          esercizio: 2015,
          direzione: 'entrate',
          titolo_bilancio: 1,
          codice: '1.01',
          denominazione: 'Dotazione ordinaria',
          consuntivo_euro: '505360500.00',
          confronto_automatico_ammesso: true,
          fonte_url: pdf('983153'),
          pagina_pdf: 21,
        },
      ],
    },
    serie_annuale: { consuntivi: [report2023] },
  };
}

afterEach(cleanup);

describe('Senato funding and payment provenance', () => {
  it('displays the State funding under actual receipts with a distinct documented amount', () => {
    render(<SenatoBudgetFlow document={document()} />);
    expect(screen.getByText(/536\.238\.204,90\s*€/)).toBeTruthy();
    expect(screen.getByText(/505\.360\.500,00\s*€/)).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Fonte PDF · Dotazione ordinaria dello Stato' })
        .getAttribute('href'),
    ).toBe(pdf('1487093', 7));
  });

  it('uses the verified historic chapter and leaves unavailable years empty', () => {
    expect(getSenatoOrdinaryEndowment(document(), 2015)).toEqual({
      amount: 50_536_050_000,
      source: pdf('983153', 21),
    });
    expect(getSenatoOrdinaryEndowment(document(), 2016)).toEqual({ amount: null, source: null });
  });

  it('preserves a reported zero and links its own page in an imported report', () => {
    const report: SenatoDocument = {
      ...document(),
      esercizio: 2025,
      tipo_documento: 'rendiconto',
      quadrature_generali: { dotazione_annuale_centesimi: 0 },
      fonti_quadrature: { dotazione_annuale_centesimi: { url: pdf('1500000'), pagina_pdf: 9 } },
    };
    expect(getSenatoOrdinaryEndowment(report, 2025)).toEqual({
      amount: 0,
      source: pdf('1500000', 9),
    });
  });

  it('shows both PDF inputs beside the reconstructed 2023 payment at year end', () => {
    render(<SenatoYearClosing document={document()} year={2023} record={report2023} />);
    const paid = screen.getByRole('region', { name: 'Pagamenti effettivi' });
    expect(within(paid).getByText(/487\.145\.339,73\s*€/)).toBeTruthy();
    expect(
      within(paid).getByRole('link', { name: 'Rendiconto 2023 · PDF' }).getAttribute('href'),
    ).toBe(pdf('1435880', 5));
    expect(
      within(paid).getByRole('link', { name: 'Resoconto d’Aula · base 2022' }).getAttribute('href'),
    ).toBe(pdf('01391924', 6));
  });

  it('includes both PDF inputs next to the explanation in the payment detail', () => {
    render(<SenatoPayments document={document()} year={2023} />);
    const note = screen.getByText(/I pagamenti 2023 sono ricostruiti/).parentElement!;
    expect(
      within(note).getByRole('link', { name: 'Rendiconto 2023 · PDF' }).getAttribute('href'),
    ).toBe(pdf('1435880', 5));
    expect(
      within(note).getByRole('link', { name: 'Resoconto d’Aula · base 2022' }).getAttribute('href'),
    ).toBe(pdf('01391924', 6));
  });

  it('carries both inputs into the next year’s payment comparison', () => {
    const data = document();
    data.serie_annuale?.consuntivi?.push({ esercizio: 2024 });
    render(<SenatoClosedBudget document={data} year={2024} annual={null} />);
    const card = screen.getByRole('heading', { name: /Pagamenti effettivi/ }).closest('article')!;
    fireEvent.click(
      within(card).getByRole('button', { name: /Spiegazione di Pagamenti effettivi/ }),
    );
    const previous = screen.getByText(/2023 · Ricostruiti da fonti ufficiali/);
    expect(
      within(previous).getByRole('link', { name: 'Rendiconto 2023 · PDF' }).getAttribute('href'),
    ).toBe(pdf('1435880', 5));
    expect(
      within(previous)
        .getByRole('link', { name: 'Resoconto d’Aula · base 2022' })
        .getAttribute('href'),
    ).toBe(pdf('01391924', 6));
  });
});

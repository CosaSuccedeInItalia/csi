import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';

export const QUIRINALE_SHA256 = 'e3d26c4242a077e1baa71f7a6e0c99e1ace8ac9826fa0d51b6755a21544777d0';
export const QUIRINALE_V10_SHA256 =
  'a2c1d6e3c8a57d48e9f64fed0651af4f358643462d0735c0a84e14fa0e1fedef';
export const QUIRINALE_V11_SHA256 =
  'f1d2b176ff7234782c2c58450d6ddfd758c704b99cbe4999e3f8685d02e2c176';
const QUIRINALE_V12_SHA256 = 'c7c0df80cf4dd482431618e3e16aa61fb3076b8752ff0b9d3c23cf1124a90246';
// In ordine di preferenza crescente; aggiungere nuove revisioni solo dopo verifica e approvazione.
export const APPROVED_QUIRINALE_REVISIONS: readonly string[] = [
  QUIRINALE_SHA256,
  QUIRINALE_V10_SHA256,
  QUIRINALE_V11_SHA256,
  QUIRINALE_V12_SHA256,
];
type Obj = Record<string, unknown>;
const object = (v: unknown): Obj => {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    throw new Error('Oggetto Quirinale mancante');
  return v as Obj;
};
const array = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error('Elenco Quirinale mancante');
  return v;
};
const text = (v: unknown): string => {
  if (typeof v !== 'string' || !v.trim()) throw new Error('Testo Quirinale mancante');
  return v;
};
const amount = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v))
    throw new Error('Importo Quirinale non valido');
  return v;
};
const optionalAmount = (v: unknown): number | null => (v == null ? null : amount(v));
const optionalIndex = (v: unknown): number | null => {
  if (v == null) return null;
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Indice non valido');
  return n;
};
const source = (v: unknown, page: unknown, label: string) => {
  const url = text(v);
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'https:' ||
    !['www.quirinale.it', 'documenti.camera.it'].includes(parsed.hostname)
  )
    throw new Error('Fonte non istituzionale');
  const fragmentPage = /^#page=(\d+)$/.exec(parsed.hash)?.[1];
  return { label, url, page: optionalIndex(page ?? fragmentPage) };
};

const cashSource = (value: unknown) => {
  if (value == null) return {};
  const document = object(value);
  return {
    cashSource: source(document.url, document.pagina_pdf, 'Cassa e residui del preventivo'),
  };
};

export function chapter(
  value: unknown,
  forcedDirection?: string,
  additional?: unknown[],
  additionalEvidence?: string,
) {
  const c = object(value);
  const prov = c.provenienza || c.fonte ? object(c.provenienza ?? c.fonte) : {};
  const money =
    c.preventivo_centesimi || c.centesimi ? object(c.preventivo_centesimi ?? c.centesimi) : {};
  const direction = forcedDirection ?? text(c.direzione);
  if (direction !== 'entrate' && direction !== 'spese') throw new Error('Direzione non valida');
  const url = c.url ?? prov.url;
  const page = c.pagina_pdf ?? prov.pagina_pdf;
  const src = source(url, page, 'Bilancio di previsione');
  const title = text(c.titolo_pdf ?? c.denominazione_indicizzata ?? c.denominazione ?? c.nome);
  const sub = additional ?? array(c.sottovoci ?? []);
  return {
    direction,
    code: text(c.codice),
    title,
    shortTitle: text(c.nome_breve_storico ?? c.nome ?? title),
    description: text(c.spiegazione_storica ?? c.spiegazione ?? title),
    titleNumber: optionalIndex(c.titolo_numero ?? c.titolo),
    categoryNumber: optionalIndex(c.categoria_numero ?? c.categoria),
    classificationSource: c.classificazione_fonte
      ? source(
          object(c.classificazione_fonte).url,
          object(c.classificazione_fonte).pagina_pdf,
          'Classificazione capitolo',
        )
      : null,
    plannedAccrualCents: amount(money.competenza ?? c.competenza_centesimi),
    plannedCashCents: optionalAmount(money.cassa ?? c.cassa_centesimi),
    plannedResidualCents: optionalAmount(money.residui ?? c.residui_centesimi),
    consuntivoCents: null,
    paidCents: null,
    source: src,
    ...cashSource(c.fonte_cassa_e_residui),
    subitems: sub.map((value) => {
      const s = object(value);
      const sm =
        s.preventivo_centesimi || s.centesimi ? object(s.preventivo_centesimi ?? s.centesimi) : {};
      const sp = s.provenienza || s.fonte ? object(s.provenienza ?? s.fonte) : {};
      return {
        title: String(
          s.titolo_pdf ??
            s.denominazione_indicizzata ??
            s.denominazione ??
            s.titolo_ocr ??
            s.nome ??
            '',
        ),
        plannedAccrualCents: optionalAmount(sm.competenza ?? s.competenza_centesimi),
        plannedCashCents: optionalAmount(sm.cassa ?? s.cassa_centesimi),
        plannedResidualCents: optionalAmount(sm.residui ?? s.residui_centesimi),
        source: source(
          s.url ?? sp.url ?? url,
          s.pagina_pdf ?? sp.pagina_pdf ?? page,
          'Bilancio di previsione',
        ),
        ...cashSource(s.fonte_cassa_e_residui),
        evidence: additional
          ? additionalEvidence
          : (s.stato ?? s.nota ?? c.sottovoci_stato ?? 'fonte_istituzionale'),
        sourceMethod: sp.metodo ?? null,
        sourceSymbols: s.simboli_fonte ?? null,
      };
    }),
    evidence: c.sottovoci_stato ?? c.stato ?? null,
  };
}

export function prepareQuirinale(raw: Buffer) {
  const contentSha256 = createHash('sha256').update(raw).digest('hex');
  if (!APPROVED_QUIRINALE_REVISIONS.includes(contentSha256))
    throw new Error('SHA256 Quirinale non autorizzato');
  const root = object(JSON.parse(raw.toString('utf8')) as unknown);
  if (
    root.schema_version !== '2.0' ||
    object(root.istituzione).id !== 'quirinale' ||
    root.unita !== 'centesimi_interi'
  )
    throw new Error('Schema Quirinale non valido');
  const retrieved = text(root.data_consultazione);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(retrieved)) throw new Error('Data fonte non valida');
  const entries = array(root.esercizi);
  if (entries.length !== 11) throw new Error('Esercizi incompleti');
  let count = 0;
  const years = entries.map((item, index) => {
    const e = object(item);
    const year = amount(e.esercizio);
    if (year !== 2016 + index) throw new Error('Esercizi duplicati o incompleti');
    const p = object(e.preventivo);
    const annual = object(e.riepilogo_annuale_preventivo);
    if (annual.esercizio !== year) throw new Error('Riepilogo di altro esercizio');
    const annualTotal = amount(annual.competenza_entrate_e_spese_centesimi);
    const surplus = e.avanzo_definitivo_citato == null ? null : object(e.avanzo_definitivo_citato);
    const sum = {
      year,
      context: 'internal_preview',
      sourceRetrievedAt: retrieved,
      plannedRevenueCents: annualTotal,
      plannedExpenseCents: annualTotal,
      comparablePlannedExpenseCents: optionalAmount(
        annual.spesa_prevista_perimetro_confrontabile_centesimi,
      ),
      plannedRevenueCashCents:
        year === 2017
          ? amount(
              object(
                object(object(object(p.annuale_ricostruito).riepilogo).entrate)
                  .totali_generali_centesimi,
              ).cassa,
            )
          : optionalAmount(annual.cassa_entrate_centesimi),
      plannedExpenseCashCents:
        year === 2026
          ? optionalAmount(
              object(object(object(p.spese).totale_generale).preventivo_centesimi).cassa,
            )
          : year === 2017
            ? amount(
                object(
                  object(object(object(p.annuale_ricostruito).riepilogo).spese)
                    .totali_generali_centesimi,
                ).cassa,
              )
            : year === 2020
              ? amount(
                  object(
                    object(
                      object(object(object(p.fonte_annuale_sottovoci).riepilogo).spese).pubblicato,
                    ).centesimi,
                  ).cassa,
                )
              : p.totali_previsionali
                ? optionalAmount(object(object(p.totali_previsionali).spese).cassa_centesimi)
                : null,
      finalSurplusCents: surplus ? amount(surplus.centesimi) : null,
    };
    let rows: ReturnType<typeof chapter>[];
    if (year === 2026)
      rows = ['entrate', 'spese'].flatMap((direction) =>
        array(object(p[direction]).capitoli).map((c) => chapter(c, direction)),
      );
    else {
      const container = p.triennale_competenza ?? p.annuale_ricostruito;
      const input = container
        ? array(object(container).capitoli)
        : array(p.capitoli_testo_indicizzato ?? p.capitoli_verificati);
      const separate = p.sottovoci_doppio_ocr_separate
        ? array(object(p.sottovoci_doppio_ocr_separate).capitoli)
        : [];
      rows = input.map((v) => {
        const c = object(v);
        const match = separate.find((x) => {
          const s = object(x);
          return s.direzione === c.direzione && s.codice === c.codice;
        });
        const direct = array(c.sottovoci ?? []);
        const ocr = match && direct.length === 0 ? array(object(match).sottovoci) : undefined;
        return chapter(
          v,
          undefined,
          ocr,
          ocr ? text(object(p.sottovoci_doppio_ocr_separate).stato) : undefined,
        );
      });
    }
    const keys = new Set(rows.map((c) => `${c.direction}:${c.code}`));
    if (keys.size !== rows.length || rows.length === 0)
      throw new Error('Capitoli duplicati o assenti');
    count += rows.length;
    const primary = object(e.fonte_preventivo);
    const sources = [
      source(primary.url, null, 'Bilancio di previsione'),
      source(annual.competenza_fonte, null, 'Totale preventivo'),
      source(annual.spesa_prevista_fonte, null, 'Perimetro confrontabile'),
    ];
    if (annual.cassa_entrate_fonte)
      sources.push(source(annual.cassa_entrate_fonte, null, 'Cassa prevista entrate'));
    if (year === 2017 || year === 2020)
      sources.push(source(primary.url, year === 2017 ? null : 11, 'Cassa prevista spese'));
    if (year === 2024 || year === 2025)
      sources.push(
        source(
          primary.url,
          object(object(p.totali_previsionali).spese).pagina_pdf,
          'Cassa prevista spese',
        ),
      );
    if (year === 2026)
      sources.push(
        source(
          object(object(object(p.spese).totale_generale).prospetto_analitico).url,
          11,
          'Cassa prevista spese',
        ),
      );
    const finalSurplusSource = surplus
      ? source(surplus.url, null, 'Avanzo definitivo citato')
      : null;
    const outsideChapterItems =
      year === 2026
        ? ['entrate', 'spese'].flatMap((direction) =>
            array(object(p[direction]).altre_poste).map((value) => {
              const entry = object(value);
              const provenance = object(entry.provenienza);
              const amounts = object(entry.preventivo_centesimi);
              return {
                direction,
                title: text(entry.nome),
                amountCents: amount(amounts.competenza),
                plannedCashCents: optionalAmount(amounts.cassa),
                plannedResidualCents: optionalAmount(amounts.residui),
                source: source(provenance.url, provenance.pagina_pdf, 'Bilancio di previsione'),
                evidence: entry.stato ?? null,
                sourceMethod: provenance.metodo ?? null,
              };
            }),
          )
        : historicalOutsideChapterItems(p);
    const detail = {
      ...sum,
      sources,
      chapters: rows,
      outsideChapterItems,
      evidence: text(p.nota ?? p.stato ?? root.stato),
      finalSurplusSource,
      consuntivoCents: null,
      paidCents: null,
      receivedCents: null,
      limits: root.limiti,
      stateTransfer: {
        plannedCents: optionalAmount(e.dotazione_statale_preventivata_centesimi),
        sourceUrl: e.fonte_dotazione ?? null,
      },
      stateTransferPaid: object(root.fonti_e_ricerche)[`trasferimento_statale_${year}`] ?? null,
    };
    return {
      year,
      summary: sum as Prisma.InputJsonObject,
      detail: detail as Prisma.InputJsonObject,
    };
  });
  if (count !== 627) throw new Error('Copertura capitoli non valida');
  return { contentSha256, source: root as Prisma.InputJsonObject, years };
}

export function historicalOutsideChapterItems(p: Obj) {
  if (p.altre_poste) {
    const groups = object(p.altre_poste);
    return ['entrate', 'spese'].flatMap((direction) =>
      array(groups[direction]).map((value) => {
        const entry = object(value);
        const amounts = object(entry.valori_centesimi);
        const provenance = object(entry.fonte);
        return {
          direction,
          title: text(entry.denominazione),
          amountCents: optionalAmount(amounts.competenza),
          plannedCashCents: optionalAmount(amounts.cassa),
          plannedResidualCents: optionalAmount(amounts.residui),
          source: source(provenance.url, provenance.pagina_pdf, 'Bilancio di previsione'),
          evidence: text(entry.stato),
          sourceMethod: provenance.metodo ?? null,
          sourceSymbols: entry.simboli_fonte ?? null,
        };
      }),
    );
  }
  const input = p.triennale_competenza ?? p.annuale_ricostruito ?? p.fonte_annuale_sottovoci;
  if (!input) return [];
  const doc = object(input);
  const summary = object(doc.riepilogo);
  const url = doc.fonte_pdf ?? doc.url;
  return ['entrate', 'spese'].flatMap((direction) => {
    const side = object(summary[direction]);
    if (side.poste_fuori_capitoli_centesimi) {
      const amounts = object(side.poste_fuori_capitoli_centesimi);
      return [
        {
          direction,
          title: 'Totale poste fuori capitolo',
          amountCents: amount(amounts.competenza),
          plannedCashCents: optionalAmount(amounts.cassa),
          plannedResidualCents: optionalAmount(amounts.residui),
          source: source(url, null, 'Bilancio di previsione'),
          evidence: 'totale_aggregato_non_dettagliato',
        },
      ];
    }
    return array(side.poste_fuori_capitoli ?? []).map((value) => {
      const entry = array(value);
      if (entry.length !== 3) throw new Error('Posta fuori capitolo non valida');
      const figures = entry[2];
      const amounts = Array.isArray(figures)
        ? { competenza: figures[0], cassa: null, residui: null }
        : object(figures);
      return {
        direction,
        title: text(entry[1]),
        amountCents: amount(amounts.competenza),
        plannedCashCents: optionalAmount(amounts.cassa),
        plannedResidualCents: optionalAmount(amounts.residui),
        source: source(url, entry[0], 'Bilancio di previsione'),
        evidence: Array.isArray(figures) ? 'preventivo_triennale_primo_anno' : 'preventivo_annuale',
      };
    });
  });
}

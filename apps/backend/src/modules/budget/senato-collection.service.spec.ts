import { prepareSenatoSnapshot } from './senato-collection.service';

const sourceUrl = 'https://www.senato.it/service/PDF/PDFServer/DF/100003.pdf';
const chapter = {
  codice: '1.1',
  denominazione: 'Voce di verifica',
  tipo: 'spesa_corrente',
  previsione_iniziale_centesimi: 123,
  fonte: { url: sourceUrl, pagina_pdf: 2 },
};
const document = {
  schemaVersion: 2,
  istituzione: 'Senato della Repubblica',
  tipo_documento: 'preventivo',
  esercizio: 2026,
  fonti: [{ id: 'preventivo', url: sourceUrl, sha256: 'a'.repeat(64) }],
  capitoli: {
    spese: [chapter],
    entrate: [{ ...chapter, tipo: 'entrata' }],
  },
  quadrature_generali: { preventivo_iniziale_spese_titoli_1_2_centesimi: 123 },
};

describe('validazione import automatico del Senato', () => {
  it('genera un’identità stabile a parità di contenuto', () => {
    const snapshot = prepareSenatoSnapshot(document);
    expect(snapshot.referenceYear).toBe(2026);
    expect(snapshot.contentSha256).toBe(prepareSenatoSnapshot(document).contentSha256);
    const restored = prepareSenatoSnapshot(document, 'b'.repeat(64));
    expect(restored.contentSha256).not.toBe(snapshot.contentSha256);
    expect(restored.payload.precedente_raccolta_sha256).toBe('b'.repeat(64));
  });

  it('blocca importi mancanti, capitoli duplicati e documenti estranei', () => {
    expect(() => prepareSenatoSnapshot({ ...document, esercizio: 2027 })).toThrow();
    expect(() =>
      prepareSenatoSnapshot({
        ...document,
        capitoli: { ...document.capitoli, spese: [chapter, chapter] },
      }),
    ).toThrow();
    expect(() =>
      prepareSenatoSnapshot({
        ...document,
        capitoli: {
          ...document.capitoli,
          spese: [{ ...chapter, previsione_iniziale_centesimi: null }],
        },
      }),
    ).toThrow();
  });
});

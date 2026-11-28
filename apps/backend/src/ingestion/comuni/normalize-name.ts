/**
 * Chiave di ricerca: minuscolo, senza accenti, spazi interni compressi.
 * Gli apostrofi restano. Non serve l'estensione unaccent.
 */
export function normalizeName(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

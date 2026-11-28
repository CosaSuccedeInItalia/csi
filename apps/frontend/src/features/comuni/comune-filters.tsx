import type { Provincia, Regione } from '@csi/shared';
import { useId } from 'react';

export function ComuneFilters({
  regione,
  provincia,
  regioni,
  province,
  onRegioneChange,
  onProvinciaChange,
}: {
  regione: string;
  provincia: string;
  regioni: Regione[];
  province: Provincia[];
  onRegioneChange: (regione: string) => void;
  onProvinciaChange: (provincia: string) => void;
}) {
  const regioneId = useId();
  const provinciaId = useId();
  const provinceDellaRegione = province.filter((item) => item.regioneCodice === regione);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <label htmlFor={regioneId} className="font-medium">
          Regione
        </label>
        <select
          id={regioneId}
          name="regione"
          value={regione}
          onChange={(event) => onRegioneChange(event.target.value)}
          className="min-h-12 rounded-lg border border-input bg-card px-3 text-base"
        >
          <option value="">Tutte le regioni</option>
          {regioni.map((regione) => (
            <option key={regione.codice} value={regione.codice}>
              {regione.nome}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={provinciaId} className="font-medium">
          Provincia
        </label>
        <select
          id={provinciaId}
          name="provincia"
          value={provincia}
          disabled={regione === ''}
          onChange={(event) => onProvinciaChange(event.target.value)}
          className="min-h-12 rounded-lg border border-input bg-card px-3 text-base disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">
            {regione === '' ? 'Scegli prima una regione' : 'Tutte le province'}
          </option>
          {provinceDellaRegione.map((provincia) => (
            <option key={provincia.codice} value={provincia.codice}>
              {provincia.nome} ({provincia.sigla})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

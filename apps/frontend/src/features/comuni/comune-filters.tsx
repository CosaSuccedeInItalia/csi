import { Select } from '@base-ui/react/select';
import type { Provincia, Regione } from '@csi/shared';
import { useId } from 'react';

const ALL_REGIONS = '__all_regions__';
const ALL_PROVINCES = '__all_provinces__';

export function FilterSelect({
  label,
  id,
  value,
  emptyValue,
  placeholder,
  disabled,
  options,
  onChange,
  hiddenName,
  includeEmptyOption = true,
  leadingIcon,
  fieldClassName,
}: {
  label: string;
  id: string;
  value: string;
  emptyValue: string;
  placeholder: string;
  disabled?: boolean;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  hiddenName?: string;
  includeEmptyOption?: boolean;
  leadingIcon?: string;
  fieldClassName?: string;
}) {
  return (
    <div className={`comune-filter-field ${fieldClassName ?? ''}`}>
      <Select.Root
        value={value || emptyValue}
        onValueChange={(next) => onChange(!next || next === emptyValue ? '' : next)}
        disabled={disabled}
      >
        <Select.Label className="comune-filter-label">{label}</Select.Label>
        <Select.Trigger id={id} className="comune-select-trigger">
          {leadingIcon ? (
            <span className="comune-select-leading-icon" aria-hidden="true">
              {leadingIcon}
            </span>
          ) : null}
          <Select.Value className="comune-select-value" placeholder={placeholder}>
            {(selected) =>
              options.find((option) => option.value === selected)?.label ?? placeholder
            }
          </Select.Value>
          <Select.Icon className="comune-select-chevron" aria-hidden="true">
            ⌄
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner
            className="comune-select-positioner"
            side="bottom"
            align="start"
            sideOffset={4}
            alignItemWithTrigger={false}
          >
            <Select.Popup className="comune-select-popup">
              <Select.List>
                {includeEmptyOption ? (
                  <Select.Item value={emptyValue} className="comune-select-item">
                    <Select.ItemText>{placeholder}</Select.ItemText>
                    <Select.ItemIndicator className="comune-select-check" aria-hidden="true">
                      ✓
                    </Select.ItemIndicator>
                  </Select.Item>
                ) : null}
                {options.map((option) => (
                  <Select.Item
                    key={option.value}
                    value={option.value}
                    className="comune-select-item"
                  >
                    <Select.ItemText>{option.label}</Select.ItemText>
                    <Select.ItemIndicator className="comune-select-check" aria-hidden="true">
                      ✓
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
      {hiddenName ? <input type="hidden" name={hiddenName} value={value} /> : null}
    </div>
  );
}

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
  const id = useId();
  const provinceDellaRegione = province.filter((item) => item.regioneCodice === regione);

  return (
    <div className="comune-filter-grid">
      <FilterSelect
        id={`${id}-regione`}
        label="Regione"
        value={regione}
        emptyValue={ALL_REGIONS}
        placeholder="Tutte le regioni"
        options={regioni.map((item) => ({ value: item.codice, label: item.nome }))}
        onChange={(value) => {
          onRegioneChange(value);
          onProvinciaChange('');
        }}
        hiddenName="regione"
      />
      <FilterSelect
        id={`${id}-provincia`}
        label="Provincia"
        value={provincia}
        emptyValue={ALL_PROVINCES}
        placeholder={regione ? 'Tutte le province' : 'Scegli prima una regione'}
        disabled={!regione}
        options={provinceDellaRegione.map((item) => ({
          value: item.codice,
          label: `${item.nome} (${item.sigla})`,
        }))}
        onChange={onProvinciaChange}
        hiddenName="provincia"
      />
    </div>
  );
}

'use client';

import { Select } from '@base-ui/react/select';
import { useRouter } from 'next/navigation';

import { comuniHref, type ComuniQuery } from '@/lib/comuni-query';

export function ComunePageSizeSelect({ query }: { query: ComuniQuery }) {
  const router = useRouter();
  const options = [...new Set([5, 10, 20, 50, 100, query.pageSize])].sort((a, b) => a - b);
  return (
    <Select.Root
      value={String(query.pageSize)}
      onValueChange={(next) => {
        if (next) router.push(comuniHref({ ...query, pageSize: Number(next), page: 1 }));
      }}
    >
      <Select.Trigger className="comune-page-size-trigger" aria-labelledby="page-size-label">
        <Select.Value /> <Select.Icon aria-hidden="true">⌄</Select.Icon>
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
              {options.map((size) => (
                <Select.Item key={size} value={String(size)} className="comune-select-item">
                  <Select.ItemText>{size}</Select.ItemText>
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
  );
}

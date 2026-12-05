'use client';

import { Popover } from '@base-ui/react/popover';
import type { ReactNode } from 'react';

export function ExplanationTooltip({ label, text }: { label: string; text: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        openOnHover
        delay={200}
        closeDelay={100}
        aria-label={`Spiegazione di ${label}`}
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted data-popup-open:text-foreground"
      >
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5m0-8h.01" />
        </svg>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={6} collisionPadding={12} className="z-[100]">
          <Popover.Popup
            aria-label={`Dettaglio: ${label}`}
            className="max-w-[min(20rem,calc(100vw-1.5rem))] rounded-lg border border-border bg-popover px-3 py-2.5 text-sm leading-relaxed text-popover-foreground shadow-lg"
          >
            {text}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

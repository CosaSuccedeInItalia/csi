'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const icons = {
  search: 'M17 17l4 4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  list: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v6H4zM14 15h6v6h-6z',
  map: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  pulse: 'M3 12h4l3-7 4 14 3-7h4',
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  );
}

export function PortalNavigation() {
  const pathname = usePathname();
  const items = [
    {
      href: '/comuni',
      label: 'Elenco comuni',
      icon: 'list',
      active: pathname === '/' || pathname === '/comuni',
    },
    {
      href: '/comuni/015146',
      label: 'Mappa di Milano',
      icon: 'map',
      active: pathname === '/comuni/015146',
    },
    { href: '/stato', label: 'Stato dei servizi', icon: 'pulse', active: pathname === '/stato' },
  ] as const;

  return (
    <header className="fleet-rail">
      <div className="fleet-rail-group">
        <Link
          href="/"
          className="fleet-icon-link fleet-brand"
          aria-label="CosaSuccedeInItalia, pagina iniziale"
          title="CosaSuccedeInItalia"
        >
          <span aria-hidden="true">CSI</span>
        </Link>
        <Link
          href="/"
          className="fleet-icon-link"
          aria-label="Cerca un comune"
          title="Cerca un comune"
        >
          <Icon name="search" />
        </Link>
      </div>
      <nav aria-label="Sezioni" className="fleet-rail-group fleet-rail-sections">
        {items.map(({ href, label, icon, active }) => (
          <Link
            key={href}
            href={href}
            className="fleet-icon-link"
            aria-label={label}
            title={label}
            aria-current={active ? 'page' : undefined}
          >
            <Icon name={icon} />
          </Link>
        ))}
      </nav>
    </header>
  );
}

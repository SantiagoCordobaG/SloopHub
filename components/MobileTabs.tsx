'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './ui';

const TABS = [
  { label: 'Inicio', href: '/', icon: 'home' },
  { label: 'Buscar', href: '/library', icon: 'search' },
  { label: 'Tu biblioteca', href: '/library/lists', icon: 'library' },
];

export default function MobileTabs() {
  const pathname = usePathname() ?? '/';
  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/library') return pathname.startsWith('/library') && !pathname.startsWith('/library/lists');
    return pathname.startsWith('/library/lists');
  };
  return (
    <nav className="mtabs" aria-label="Navegación móvil">
      {TABS.map((tab) => {
        const active = isActive(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`mtabs__tab ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon name={tab.icon} size={22} />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

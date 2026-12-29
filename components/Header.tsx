'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from './ui';

const NAV = [
  { label: 'LIBRARY', href: '/library', match: (p: string) => p.startsWith('/library') || p.startsWith('/song/') },
  { label: 'EXPLORE', href: '/explore', match: (p: string) => p.startsWith('/explore') || p.startsWith('/u/') },
  { label: 'UPLOAD', href: '/upload', match: (p: string) => p.startsWith('/upload') },
  { label: 'HELP', href: '/help', match: (p: string) => p.startsWith('/help') },
];

export default function Header() {
  const pathname = usePathname() ?? '/';
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <div className="topbar__left">
          <Logo />
          <span className="topbar__logo-mobile">
            <Logo compact />
          </span>
        </div>
        <nav className="topnav" aria-label="Navegación principal">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`topnav__link ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="topbar__right">
          <span className="solo-chip" title="SloopHub es de solo lectura mientras llegan las cuentas">
            Solo lectura
          </span>
        </div>
      </div>
    </header>
  );
}

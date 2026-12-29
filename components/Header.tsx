'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Avatar, Logo } from './ui';

const NAV = [
  { label: 'LIBRARY', href: '/library', match: (p: string) => p.startsWith('/library') || p.startsWith('/song/') },
  { label: 'EXPLORE', href: '/explore', match: (p: string) => p.startsWith('/explore') || p.startsWith('/u/') },
  { label: 'UPLOAD', href: '/upload', match: (p: string) => p.startsWith('/upload') },
  { label: 'HELP', href: '/help', match: (p: string) => p.startsWith('/help') },
];

export default function Header() {
  const pathname = usePathname() ?? '/';
  const { user, status, openAuth, logout } = useAuth();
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
          {status === 'loading' ? (
            <span className="topbar__placeholder" aria-hidden="true" />
          ) : user ? (
            <>
              <Link
                href={`/u/${user.username}`}
                className="account-link"
                aria-label={`Tu perfil: @${user.username}`}
              >
                <Avatar seed={user.avatarSeed} size={28} />
                <span className="account-link__name">@{user.username}</span>
              </Link>
              <button
                type="button"
                className="btn btn--outline btn--sm account-logout"
                onClick={() => void logout()}
              >
                SALIR
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => openAuth('login')}
            >
              ENTRAR
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, Icon, Logo } from './ui';

const NAV = [
  { label: 'LIBRARY', to: '/library', match: (p: string) => p.startsWith('/library') || p.startsWith('/song/') },
  { label: 'EXPLORE', to: '/explore', match: (p: string) => p.startsWith('/explore') || p.startsWith('/u/') },
  { label: 'UPLOAD', to: '/upload', match: (p: string) => p.startsWith('/upload') },
  { label: 'HELP', to: '/help', match: (p: string) => p.startsWith('/help') },
];

export default function Header() {
  const { user, loading, openAuth, logout } = useAuth();
  const { toast } = useToast();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const onLogout = async () => {
    setMenuOpen(false);
    try {
      await logout();
      toast('Sesión cerrada.', 'info');
    } catch {
      toast('No se pudo cerrar la sesión.', 'error');
    }
  };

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
            const active = item.match(location.pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`topnav__link ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="topbar__right">
          {loading ? (
            <span className="topbar__placeholder" aria-hidden="true" />
          ) : user ? (
            <>
              <div className="usermenu" ref={menuRef}>
                <button
                  type="button"
                  className="usermenu__trigger"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((v) => !v)}
                >
                  <Avatar seed={user.avatarSeed} size={28} />
                  <span className="usermenu__name">{user.username}</span>
                  <Icon name="caret_down" size={16} />
                </button>
                {menuOpen && (
                  <div className="usermenu__panel" role="menu">
                    <Link role="menuitem" to={`/u/${user.username}`} onClick={() => setMenuOpen(false)}>
                      <Icon name="person" size={16} /> Perfil
                    </Link>
                    <Link role="menuitem" to="/library/lists" onClick={() => setMenuOpen(false)}>
                      <Icon name="library" size={16} /> Tu biblioteca
                    </Link>
                    <button type="button" role="menuitem" onClick={onLogout}>
                      <Icon name="arrow_right" size={16} /> Cerrar sesión
                    </button>
                  </div>
                )}
              </div>
              <Link className="topbar__mobile-user" to={`/u/${user.username}`} aria-label={`Perfil de ${user.username}`}>
                <Avatar seed={user.avatarSeed} size={34} />
              </Link>
            </>
          ) : (
            <>
              <button type="button" className="btn btn--primary btn--sm" onClick={() => openAuth('login')}>
                ENTRAR
              </button>
              <button type="button" className="topbar__register" onClick={() => openAuth('register')}>
                Crear cuenta
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

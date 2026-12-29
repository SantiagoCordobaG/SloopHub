import { Link, useLocation } from 'react-router-dom';
import { Icon } from './ui';

const TABS = [
  { label: 'Inicio', to: '/', icon: 'home' },
  { label: 'Buscar', to: '/library', icon: 'search' },
  { label: 'Tu biblioteca', to: '/library/lists', icon: 'library' },
];

export default function MobileTabs() {
  const { pathname } = useLocation();
  const isActive = (to: string) => {
    if (to === '/') return pathname === '/';
    if (to === '/library') return pathname.startsWith('/library') && !pathname.startsWith('/library/lists');
    return pathname.startsWith('/library/lists');
  };
  return (
    <nav className="mtabs" aria-label="Navegación móvil">
      {TABS.map((tab) => {
        const active = isActive(tab.to);
        return (
          <Link
            key={tab.to}
            to={tab.to}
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

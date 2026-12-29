import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <p>
        SloopHub · comunidad no oficial del FM-1 · iconos Fukiai (HPL 1.0) · tipo Terminus (OFL) ·{' '}
        <Link to="/help">Ayuda y créditos</Link>
      </p>
    </footer>
  );
}

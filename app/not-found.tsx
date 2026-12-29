import Link from 'next/link';
import { EmptyPanel } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="page">
      <h1 className="sr-only">Página no encontrada</h1>
      <EmptyPanel
        icon="help"
        title="404 · Página no encontrada"
        text="La dirección no existe o ha cambiado. Vuelve al inicio o busca en la biblioteca."
      >
        <div className="modal__actions">
          <Link href="/" className="btn btn--primary">
            Inicio
          </Link>
          <Link href="/library" className="btn btn--outline">
            Biblioteca
          </Link>
        </div>
      </EmptyPanel>
    </div>
  );
}

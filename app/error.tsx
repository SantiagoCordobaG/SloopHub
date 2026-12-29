'use client';

import { ErrorPanel } from '@/components/ui';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="page">
      <h1 className="sr-only">Error</h1>
      <ErrorPanel message="No se pudo cargar esta página. Revisa la conexión con la base de datos e inténtalo de nuevo." onRetry={reset} />
    </div>
  );
}

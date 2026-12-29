import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Subir canción',
  description: 'La subida de archivos .sloopsong llegará a SloopHub cuando conectemos las cuentas de usuario.',
};

export default function UploadPage() {
  return (
    <div className="page page--upload">
      <p className="breadcrumb">
        <span className="breadcrumb__root">UPLOAD</span> / PRÓXIMAMENTE
      </p>
      <h1 className="page-title">Subir canción</h1>
      <p className="page-lead">
        Publicar tu proyecto <code>.sloopsong</code> llegará cuando conectemos las cuentas de usuario. Todavía no hay
        formulario de subida: la biblioteca es de solo lectura.
      </p>

      <div className="soon-grid">
        <section className="soon-panel" aria-labelledby="soon-title">
          <div className="soon-drop">
            <Icon name="upload" size={28} />
            <strong id="soon-title">Próximamente</strong>
            <span>
              Estamos preparando la subida de canciones con cuentas, validación de archivos y vistas previas. Los
              requisitos ya están definidos y se validarán en cuanto se abra.
            </span>
          </div>
          <ul className="soon-list">
            <li>
              <Icon name="checkmark" size={14} />
              <span>
                Archivo <code>.sloopsong</code> en formato <strong>FUN6</strong> (SLOOP 2.6 o superior), verificado con
                CRC32 y checksum FNV-1a.
              </span>
            </li>
            <li>
              <Icon name="checkmark" size={14} />
              <span>
                De cada proyecto se leen el <strong>BPM</strong>, la tonalidad, las pistas, los pasos, las secciones y
                la duración estimada.
              </span>
            </li>
            <li>
              <Icon name="checkmark" size={14} />
              <span>
                Título (2–80 caracteres), género de la lista y descripción opcional; etiquetas opcionales.
              </span>
            </li>
            <li>
              <Icon name="checkmark" size={14} />
              <span>
                Portada opcional (JPEG, PNG o WebP; si falta se genera una) y audio de vista previa opcional (MP3, OGG,
                WAV o M4A).
              </span>
            </li>
            <li>
              <Icon name="info" size={14} />
              <span>
                El navegador no reproduce <code>.sloopsong</code>: la vista previa web es una aproximación del patrón,
                no el sonido del FM-1.
              </span>
            </li>
          </ul>
          <div>
            <Link href="/library" className="btn btn--primary btn--lg">
              <Icon name="disc" size={18} /> EXPLORAR LA BIBLIOTECA
            </Link>
          </div>
        </section>

        <aside className="soon-side" aria-labelledby="soon-status">
          <h2 id="soon-status">ESTADO DE LA MIGRACIÓN</h2>
          <div className="upload-proof">
            <p>
              <strong>Ahora disponible:</strong> escuchar vistas previas, explorar la biblioteca, descargar los
              archivos <code>.sloopsong</code>, ver perfiles y listas públicas.
            </p>
            <p>
              <strong>Con las cuentas:</strong> me gusta, listas personales y subida de canciones con almacenamiento
              en Cloudflare R2.
            </p>
            <p>
              Mientras tanto puedes visitar la <Link href="/help">ayuda</Link> o volver a la{' '}
              <Link href="/library">biblioteca</Link>.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

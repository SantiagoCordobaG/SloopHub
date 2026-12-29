import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Ayuda',
  description: 'Cómo funciona SloopHub en su fase pública de solo lectura, créditos y qué llegará con las cuentas.',
};

export default function HelpPage() {
  return (
    <div className="page page--help">
      <p className="breadcrumb">
        <span className="breadcrumb__root">HELP</span> / AYUDA
      </p>
      <h1 className="page-title">Ayuda</h1>
      <p className="page-lead">
        SloopHub es una biblioteca comunitaria y no oficial para compartir canciones en formato <code>.sloopsong</code>{' '}
        del sintetizador FM-1. Esta etapa es de <strong>solo lectura</strong>: no hay cuentas ni formularios de subida.
      </p>

      <div className="help-grid">
        <section className="panel help-card">
          <h2>
            <Icon name="disc" size={18} /> Qué puedes hacer ahora
          </h2>
          <ul>
            <li>Escuchar las vistas previas de las canciones desde cualquier tarjeta, ficha o reproductor.</li>
            <li>
              Explorar la <Link href="/library">biblioteca</Link> con búsqueda, filtros de género, BPM, firmware y
              orden por populares o recientes.
            </li>
            <li>Descargar el archivo original <code>.sloopsong</code> desde la ficha de cada canción.</li>
            <li>
              Ver <Link href="/explore">tendencias</Link>, perfiles de creadores y las listas públicas de la comunidad.
            </li>
            <li>Usar el reproductor persistente: sigue sonando al navegar entre páginas.</li>
          </ul>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="lock" size={18} /> Qué llegará con las cuentas
          </h2>
          <p>Pronto podrás iniciar sesión para participar en la comunidad. Llegarán entonces:</p>
          <ul>
            <li>Los me gusta por usuario (ahora los contadores son datos estáticos).</li>
            <li>Las listas personales, públicas o privadas.</li>
            <li>
              La subida de canciones desde <Link href="/upload">Subir canción</Link>, con portada y audio de vista
              previa opcionales.
            </li>
          </ul>
          <p>
            Mientras tanto, las listas que ves en <Link href="/library/lists">Tu biblioteca</Link> son solo las públicas
            de la comunidad.
          </p>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="upload" size={18} /> El formato .sloopsong
          </h2>
          <p>
            El archivo contiene el proyecto del secuenciador: BPM, tonalidad, pistas, pasos y secciones (A–D). SloopHub
            lo valida y extrae esos datos para mostrar la ficha y el patrón.
          </p>
          <p>
            <strong>El navegador no reproduce <code>.sloopsong</code>.</strong> Por eso las canciones pueden incluir un
            audio de vista previa opcional.
          </p>
          <p>
            La vista previa web es una síntesis aproximada del patrón; <strong>no es el sonido del motor FM-1</strong>.
            Los archivos <code>.sloopsong</code> sí son reales y se pueden descargar.
          </p>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="speaker_wave_2" size={18} /> Reproductor
          </h2>
          <p>
            Al pulsar play en una tarjeta o ficha se crea una cola con las canciones visibles. El reproductor sigue
            sonando al navegar: barra inferior en escritorio y mini-reproductor sobre las pestañas en móvil.
          </p>
          <p>
            La barra espaciadora alterna play/pausa cuando no estás escribiendo en un campo ni hay un diálogo abierto. El
            volumen y el silencio se recuerdan en este navegador.
          </p>
        </section>
      </div>

      <section className="panel help-credits">
        <h2>Datos demo, tecnología y créditos</h2>
        <p>
          Las canciones, creadores, portadas y audios de demostración son <strong>datos ficticios</strong> generados
          localmente para probar la interfaz. Las cuentas y contraseñas de la entrega anterior ya no existen.
        </p>
        <p>
          SloopHub está construido con <strong>Next.js 16</strong>, <strong>PostgreSQL (Supabase)</strong> y
          almacenamiento <strong>R2-ready</strong>, con PGlite como base local de desarrollo y pruebas.
        </p>
        <ul>
          <li>
            Iconos: <strong>Fukiai</strong>, licencia HPL 1.0 (incluida en <code>public/fukiai/</code>). El icono de
            corazón es propio de SloopHub.
          </li>
          <li>
            Tipografía: <strong>Terminus</strong>, licencia SIL Open Font License 1.1 (incluida en{' '}
            <code>public/fonts/terminus/</code>).
          </li>
          <li>
            Formato <code>.sloopsong</code>: referencia al proyecto SLOOP; SloopHub no copia código GPL del mismo.
          </li>
        </ul>
        <p className="muted">
          SloopHub · comunidad no oficial del FM-1 · iconos Fukiai (HPL 1.0) · tipo Terminus (OFL)
        </p>
      </section>

      <p className="footer-mobile-credits">
        SloopHub · iconos Fukiai (HPL 1.0) · tipo Terminus (OFL) · datos demo ficticios
      </p>
    </div>
  );
}

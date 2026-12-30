import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Ayuda',
  description:
    'Cómo funcionan las cuentas y la subida de canciones .sloopsong en SloopHub, límites de archivos, descargas y créditos.',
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
        del sintetizador FM-1. Ya puedes <strong>crear una cuenta</strong>, entrar y <strong>subir tus canciones</strong>{' '}
        desde <Link href="/upload">Subir canción</Link>.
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
            <li>
              <strong>Crear una cuenta</strong> o iniciar sesión desde la cabecera y <strong>publicar canciones</strong>{' '}
              en <Link href="/upload">Subir canción</Link>.
            </li>
          </ul>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="person" size={18} /> Cuentas y sesión
          </h2>
          <ul>
            <li>
              Pulsa <strong>ENTRAR</strong> en la cabecera para iniciar sesión o cambia a la pestaña{' '}
              <strong>CREAR CUENTA</strong> para registrarte.
            </li>
            <li>
              El usuario tiene 3–24 caracteres (<code>a–z</code>, <code>0–9</code> y <code>_</code>), el nombre visible
              es opcionalmente corto y la contraseña debe tener al menos 8 caracteres.
            </li>
            <li>
              Al entrar verás tu <code>@usuario</code> en la cabecera (enlaza a tu perfil) y el botón <strong>SALIR</strong>.
            </li>
            <li>La sesión se guarda en una cookie <code>HttpOnly</code> de 30 días; las contraseñas se almacenan con hash scrypt.</li>
            <li>Los perfiles demo son ficticios y no tienen contraseña: las cuentas nuevas se crean desde la web.</li>
          </ul>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="upload" size={18} /> Subir una canción
          </h2>
          <p>
            Entra con tu cuenta y abre <Link href="/upload">Subir canción</Link>. El formulario pide:
          </p>
          <ul>
            <li>
              Un archivo <code>.sloopsong</code> <strong>obligatorio</strong> de hasta <strong>6 MB</strong> (formato
              FUN6, SLOOP 2.6 o superior). SloopHub valida el archivo y extrae BPM, tonalidad, pistas, pasos y secciones.
            </li>
            <li>Título (2–80 caracteres), género de la lista, descripción opcional (≤ 500) y hasta 6 etiquetas (≤ 24 caracteres cada una).</li>
            <li>
              Portada <strong>opcional</strong> JPEG, PNG o WebP de hasta <strong>3 MB</strong> y mínimo <strong>200×200 px</strong>;
              se convierte automáticamente a <strong>WebP</strong> y se ajusta a <strong>600×600 px</strong> como máximo para
              reducir su peso. Si no adjuntas una, se genera automáticamente una portada con la paleta del género.
            </li>
            <li>
              <strong>Cuotas:</strong> hasta <strong>50 canciones</strong> y <strong>500 MB</strong> por cuenta, con un
              límite global de 1000 canciones y 8 GB. Si una subida supera la cuota se rechaza sin guardar archivos.
            </li>
          </ul>
          <p>
            La ficha reproduce el <code>.sloopsong</code> directamente con el <strong>motor nativo SLOOP 2.8.5</strong>
            en el navegador; no hace falta subir ningún audio de vista previa adicional.
          </p>
          <p>
            SloopHub <strong>guarda el archivo original</strong> que subiste y la descarga devuelve exactamente ese mismo
            archivo, byte a byte, con el nombre <code>&lt;slug&gt;.sloopsong</code>.
          </p>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="warning" size={18} /> Protección anti-abuso
          </h2>
          <ul>
            <li>
              Hay límites de intentos para entrar, crear cuenta y subir canciones; si se superan verás un aviso e
              intenta de nuevo más tarde.
            </li>
            <li>
              Cuando la <strong>verificación anti-bots</strong> (Cloudflare Turnstile) está activa, aparece un recuadro
              en los formularios de acceso y de subida que debes completar antes de enviar.
            </li>
            <li>
              Los límites protegen los planes gratuitos de la infraestructura y se aplican por cuenta y de forma global.
            </li>
          </ul>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="lock" size={18} /> Qué llegará en la siguiente fase
          </h2>
          <p>Todavía quedan pendientes:</p>
          <ul>
            <li>Los <strong>me gusta interactivos</strong> por usuario (ahora los contadores son datos de la comunidad).</li>
            <li>Las <strong>listas personales</strong>, públicas o privadas, y «Tu biblioteca» personal.</li>
            <li>La <strong>recuperación de contraseña</strong> por email.</li>
            <li>
              La <strong>exportación directa desde la FM-1</strong>: conectar el dispositivo al navegador para armar
              el <code>.sloopsong</code> y subirlo desde la propia página en un solo paso, sin descargar antes el archivo.
            </li>
          </ul>
          <p>
            Mientras tanto, las listas que ves en <Link href="/library/lists">Tu biblioteca</Link> son las públicas de la
            comunidad.
          </p>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="info" size={18} /> El formato .sloopsong
          </h2>
          <p>
            El archivo contiene el proyecto del secuenciador: BPM, tonalidad, pistas, pasos y secciones (A–D). SloopHub
            lo valida (estructura, CRC32 y proyecto FUN6) y extrae esos datos para mostrar la ficha y el patrón.
          </p>
          <p>
            La ficha reproduce el archivo con el <strong>motor real del firmware SLOOP 2.8.5 compilado a WebAssembly</strong>{' '}
            (sin FM-1 física): respeta notas, motores, presets, batería, BPM, mezclador y secciones, y permite exportar
            la selección a WAV. Un <code>.sloopsong</code> solo contiene el loop, las secciones no vacías y su orden:
            no incluye samples de usuario USR1–USR4, parches FM6 de usuario ni kits SYN, y la ficha lo avisa si el
            proyecto los referencia. El archivo original se puede descargar sin modificar.
          </p>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="speaker_wave_2" size={18} /> Reproductor
          </h2>
          <p>
            Toda la reproducción (tarjetas, filas, destacado, barra global y ficha) usa el <strong>motor nativo SLOOP</strong>{' '}
            sobre el archivo <code>.sloopsong</code> original; no hay reproductor MP3. Al pulsar play en una tarjeta o
            ficha se crea una cola con las canciones visibles y el reproductor sigue sonando al navegar: barra inferior
            en escritorio y mini-reproductor sobre las pestañas en móvil. La barra se oculta en la ficha de la canción
            actual para no duplicar controles.
          </p>
          <p>
            La barra espaciadora alterna play/pausa cuando no estás escribiendo en un campo ni hay un diálogo abierto. El
            volumen y el silencio se recuerdan en este navegador. La barra de progreso no permite saltar a un punto
            arbitrario: el motor nativo no soporta búsqueda (seek).
          </p>
          <p>
            En la ficha, el reproductor nativo permite elegir Loop, una sección A–D o la canción completa, silenciar o
            aislar canales (Mute/Solo), ver el piano roll y la rejilla de batería sincronizados y exportar un WAV
            (44,1 kHz, estéreo, 16 bits). El motor necesita audio a 44,1 kHz; si el dispositivo no lo ofrece se muestra
            un error.
          </p>
        </section>
      </div>

      <section className="panel help-credits">
        <h2>Datos demo, tecnología y créditos</h2>
        <p>
          Las canciones, creadores y portadas de demostración son <strong>datos ficticios</strong> generados
          localmente para probar la interfaz. Los perfiles demo <strong>no tienen contraseña</strong>: las cuentas
          nuevas se crean desde la web y se guardan en la base de datos.
        </p>
        <p>
          SloopHub está construido con <strong>Next.js 16</strong>, <strong>PostgreSQL (Supabase)</strong> y
          almacenamiento en <strong>Cloudflare R2</strong> (o local en <code>data/uploads</code>), con PGlite como base
          local de desarrollo y pruebas.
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
            Motor musical y formato <code>.sloopsong</code>: <strong>SLOOP / Felucca</strong> 2.8.5 (
            <code>github.com/isod89/sloop-fm1</code>, commit <code>bac9c05</code>), licencia{' '}
            <strong>GPL-3.0-only</strong>; SloopHub se distribuye bajo GPL-3.0-only con su código fuente y avisos en{' '}
            <code>LICENSE</code>, <code>THIRD_PARTY.md</code> y <code>public/sloop/NOTICE.txt</code>. Incluye msfa
            (Apache-2.0), modelos DaisySP/Rings (MIT), CrispyZebra (GPL-3.0) y samples internos CC0 (VSCO-2 CE, VCSL,
            Sonic Pi).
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

import { Link } from 'react-router-dom';
import { Icon } from '../components/ui';

export default function Help() {
  return (
    <div className="page page--help">
      <p className="breadcrumb">
        <span className="breadcrumb__root">HELP</span> / AYUDA
      </p>
      <h1 className="page-title">Ayuda</h1>
      <p className="page-lead">
        SloopHub es una biblioteca comunitaria y no oficial para compartir canciones en formato <code>.sloopsong</code>{' '}
        del sintetizador FM-1.
      </p>

      <div className="help-grid">
        <section className="panel help-card">
          <h2>
            <Icon name="upload" size={18} /> Cómo subir una canción
          </h2>
          <ol>
            <li>Entra con tu cuenta y abre <Link to="/upload">Subir canción</Link>.</li>
            <li>Elige un archivo <code>.sloopsong</code> compatible con FM-1 (formato FUN6, SLOOP 2.6 o superior).</li>
            <li>Completa título y género; descripción y etiquetas son opcionales.</li>
            <li>Si quieres, añade una portada y un audio de vista previa.</li>
            <li>Pulsa «Publicar canción»: el servidor valida el archivo y te lleva a su ficha.</li>
          </ol>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="disc" size={18} /> El formato .sloopsong
          </h2>
          <p>
            El archivo contiene el proyecto del secuenciador: BPM, tonalidad, pistas, pasos y secciones (A–D). SloopHub
            lo valida y extrae esos datos para mostrar la ficha y el patrón.
          </p>
          <p>
            <strong>El navegador no reproduce <code>.sloopsong</code>.</strong> Por eso las canciones pueden incluir un
            audio de vista previa opcional. Sin él, la canción se publica sin vista previa reproducible.
          </p>
          <p>
            La vista previa web es una aproximación del patrón; no es el sonido del motor FM-1.
          </p>
        </section>

        <section className="panel help-card">
          <h2>
            <Icon name="person" size={18} /> Cuenta, me gusta y listas
          </h2>
          <p>
            Puedes registrarte con un usuario (3–24 caracteres: letras minúsculas, números y <code>_</code>), un nombre
            visible y una contraseña de al menos 8 caracteres. La cuenta demo es <code>santi_c</code> /{' '}
            <code>sloophub-demo</code>.
          </p>
          <p>
            El corazón guarda un «me gusta» por usuario y canción. Las listas sirven para organizar canciones; son
            privadas por defecto y puedes hacerlas públicas para que aparezcan en tu perfil.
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
        <h2>Datos demo y créditos</h2>
        <p>
          Las canciones, creadores, portadas y audios de demostración son <strong>datos ficticios</strong> generados
          localmente para probar la interfaz. La cuenta demo y sus listas («Techno», «Quiero hacerlas», «Para cover»)
          también son de ejemplo.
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
    </div>
  );
}

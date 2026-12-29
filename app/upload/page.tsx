import type { Metadata } from 'next';
import UploadForm from '@/components/UploadForm';

export const metadata: Metadata = {
  title: 'Subir canción',
  description:
    'Sube tu proyecto .sloopsong a SloopHub con tu cuenta: portada y audio de vista previa opcionales, y descarga exacta del archivo original.',
};

export default function UploadPage() {
  return (
    <div className="page page--upload">
      <p className="breadcrumb">
        <span className="breadcrumb__root">UPLOAD</span> / NUEVA CANCIÓN
      </p>
      <h1 className="page-title">Subir canción</h1>
      <p className="page-lead">
        Publica un proyecto <code>.sloopsong</code> compatible con FM-1. SloopHub extrae BPM, pistas, secciones y
        patrón directamente del archivo y guarda el original para su descarga exacta.
      </p>
      <UploadForm />
    </div>
  );
}

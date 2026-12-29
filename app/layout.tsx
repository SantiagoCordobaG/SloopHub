import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import MobileTabs from '@/components/MobileTabs';
import PlayerBar from '@/components/PlayerBar';
import { AuthProvider } from '@/context/AuthContext';
import { PlayerProvider } from '@/context/PlayerContext';
import { ToastProvider } from '@/context/ToastContext';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'SloopHub — Biblioteca de la comunidad FM-1',
    template: '%s — SloopHub',
  },
  description:
    'Biblioteca web para la comunidad del FM-1: canciones .sloopsong, listas públicas y perfiles de creadores.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <ToastProvider>
          <AuthProvider>
            <PlayerProvider>
              <a className="skip-link" href="#contenido">
                Saltar al contenido
              </a>
              <Header />
              <main id="contenido" className="app-main" tabIndex={-1}>
                {children}
              </main>
              <Footer />
              <PlayerBar />
              <MobileTabs />
            </PlayerProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}

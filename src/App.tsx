import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import AuthModal from './components/AuthModal';
import Footer from './components/Footer';
import Header from './components/Header';
import MobileTabs from './components/MobileTabs';
import PlayerBar from './components/PlayerBar';
import { AuthProvider } from './context/AuthContext';
import { PlayerProvider } from './context/PlayerContext';
import { ToastProvider } from './context/ToastContext';
import Explore from './pages/Explore';
import Help from './pages/Help';
import Home from './pages/Home';
import Library from './pages/Library';
import ListDetail from './pages/ListDetail';
import Lists from './pages/Lists';
import NotFound from './pages/NotFound';
import Song from './pages/Song';
import Upload from './pages/Upload';
import UserProfile from './pages/UserProfile';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <PlayerProvider>
          <a className="skip-link" href="#contenido">
            Saltar al contenido
          </a>
          <ScrollToTop />
          <Header />
          <main id="contenido" className="app-main" tabIndex={-1}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/library" element={<Library />} />
              <Route path="/library/lists" element={<Lists />} />
              <Route path="/library/lists/:id" element={<ListDetail />} />
              <Route path="/song/:id" element={<Song />} />
              <Route path="/upload" element={<Upload />} />
              <Route path="/explore" element={<Explore />} />
              <Route path="/u/:username" element={<UserProfile />} />
              <Route path="/help" element={<Help />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>
          <Footer />
          <PlayerBar />
          <MobileTabs />
          <AuthModal />
        </PlayerProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

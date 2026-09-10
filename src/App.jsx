import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { useTheme } from './lib/theme';
import { Login } from './pages/Login';
import { Services } from './pages/Services';
import { ServiceDetail } from './pages/ServiceDetail';
import { Clients } from './pages/Clients';
import { ClientDetail } from './pages/ClientDetail';
import { PamphletEditor } from './pages/PamphletEditor';
import { SlideshowMaker } from './pages/SlideshowMaker';
import { Settings } from './pages/Settings';

export default function App() {
  // Only so the toasts follow the switch in Settings. sonner's own theme="system" reads
  // prefers-color-scheme, which stops being the truth the moment the theme is a toggle.
  const [theme] = useTheme();

  return (
    // reducedMotion="user" makes every motion component below honour the OS setting; the
    // CSS keyframes are covered separately by the media query in index.css.
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Toaster richColors position="top-right" theme={theme} />
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Services />} />
              <Route path="/services/:id" element={<ServiceDetail />} />
              <Route path="/services/:id/slideshow" element={<SlideshowMaker />} />
              <Route path="/clients" element={<Clients />} />
              <Route path="/clients/:id" element={<ClientDetail />} />
              <Route path="/pamphlets/:id/edit" element={<PamphletEditor />} />
              <Route path="/settings" element={<Settings />} />
            </Route>
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}

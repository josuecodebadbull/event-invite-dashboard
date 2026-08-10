import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from './components/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import Events from './pages/Events';
import StaffEventsPage from './pages/StaffEventsPage';
import GuestsPage from './pages/GuestsPage';
import TablesPage from './pages/TablesPage';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import InvitePage from './pages/InvitePage';
import CreateEventChatPage from './pages/CreateEventChatPage';
import EditEventChatPage from './pages/EditEventChatPage';
import DesignStudioPage from './pages/DesignStudioPage';
import PricingPage from './pages/PricingPage';
import CheckoutReturnPage from './pages/CheckoutReturnPage';
import ScanPage from './pages/ScanPage';
import GalleryPage from './pages/GalleryPage';
import GalleryKioskPage from './pages/GalleryKioskPage';
import AdminUsersPage from './pages/AdminUsersPage';
import { AuthProvider, useAuth } from './context/AuthContext';

// "/" muestra un panel distinto según el rol: quien tiene rol "staff" nunca
// organiza eventos propios, solo ve los eventos donde lo invitaron a escanear.
function HomeRoute() {
  const { role } = useAuth();
  return role === 'staff' ? <StaffEventsPage /> : <Events />;
}

// El flujo de creación de eventos (manual o con IA) es exclusivo de
// organizadores/admins; "staff" nunca debería llegar aquí, pero por si
// alguien teclea la URL directamente, lo mandamos de vuelta a su panel.
function OrganizerOnlyRoute({ children }: { children: ReactNode }) {
  const { role } = useAuth();
  return role === 'staff' ? <Navigate to="/" replace /> : children;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Micrositio del invitado: público, sin cuenta, protegido solo por el código. */}
          <Route path="/invite/:eventId/:code" element={<InvitePage />} />

          {/* Galería colaborativa y modo kiosko: públicos, como un álbum compartido por enlace. */}
          <Route path="/events/:eventId/gallery" element={<GalleryPage />} />
          <Route path="/events/:eventId/gallery/kiosk" element={<GalleryKioskPage />} />

          {/* Rutas públicas: GuestRoute redirige a "/" si ya hay sesión activa */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>

          {/* Rutas privadas: ProtectedRoute redirige a /login si no hay sesión */}
          <Route element={<ProtectedRoute />}>
            {/* Pago obligatorio antes de crear cualquier evento. */}
            <Route
              path="/events/new"
              element={
                <OrganizerOnlyRoute>
                  <PricingPage />
                </OrganizerOnlyRoute>
              }
            />
            <Route
              path="/events/new/checkout"
              element={
                <OrganizerOnlyRoute>
                  <CheckoutReturnPage />
                </OrganizerOnlyRoute>
              }
            />
            {/* Pantalla completa, sin el layout del dashboard: es la experiencia central de la app. */}
            <Route
              path="/events/create"
              element={
                <OrganizerOnlyRoute>
                  <CreateEventChatPage />
                </OrganizerOnlyRoute>
              }
            />
            {/* El escáner también va sin el layout del dashboard: se usa en móvil, en la puerta del evento. */}
            <Route path="/events/:eventId/scan" element={<ScanPage />} />
            <Route
              path="/events/:eventId/design"
              element={
                <OrganizerOnlyRoute>
                  <DesignStudioPage />
                </OrganizerOnlyRoute>
              }
            />
            <Route
              path="/events/:eventId/edit"
              element={
                <OrganizerOnlyRoute>
                  <EditEventChatPage />
                </OrganizerOnlyRoute>
              }
            />

            <Route element={<DashboardLayout />}>
              <Route path="/" element={<HomeRoute />} />
              <Route
                path="/events/:eventId/guests"
                element={
                  <OrganizerOnlyRoute>
                    <GuestsPage />
                  </OrganizerOnlyRoute>
                }
              />
              <Route
                path="/events/:eventId/tables"
                element={
                  <OrganizerOnlyRoute>
                    <TablesPage />
                  </OrganizerOnlyRoute>
                }
              />
              {/* AdminUsersPage decide su propio contenido según el rol: si
                  todavía no hay ningún admin, ofrece un botón para que la
                  cuenta actual se convierta en el primero. */}
              <Route path="/admin/users" element={<AdminUsersPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

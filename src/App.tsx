import { BrowserRouter, Routes, Route } from 'react-router-dom';
import DashboardLayout from './components/DashboardLayout';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import Events from './pages/Events';
import GuestsPage from './pages/GuestsPage';
import TablesPage from './pages/TablesPage';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import InvitePage from './pages/InvitePage';
import { AuthProvider } from './context/AuthContext';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Micrositio del invitado: público, sin cuenta, protegido solo por el código. */}
          <Route path="/invite/:eventId/:code" element={<InvitePage />} />

          {/* Rutas públicas: GuestRoute redirige a "/" si ya hay sesión activa */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>

          {/* Rutas privadas: ProtectedRoute redirige a /login si no hay sesión */}
          <Route element={<ProtectedRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/" element={<Events />} />
              <Route path="/events/:eventId/guests" element={<GuestsPage />} />
              <Route path="/events/:eventId/tables" element={<TablesPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

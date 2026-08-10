import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, LogOut, Menu, X, ShieldCheck } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase'; // Asegúrate de que la ruta sea correcta
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { role } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Invitados, Mesas, Plantillas y Configuración todavía no tienen una vista
  // "global" (siempre son por evento o no existen aún), así que por ahora el
  // único destino del menú lateral es la lista de eventos. Desde ahí, cada
  // tarjeta de evento tiene su propio acceso a Invitados/Mesas.
  const menuItems = [
    { name: 'Mis Eventos', path: '/', icon: CalendarDays },
    ...(role === 'admin' ? [{ name: 'Administración', path: '/admin/users', icon: ShieldCheck }] : []),
  ];

  const handleLogout = async () => {
    try {
      await signOut(auth);
      // Al cerrar sesión, forzamos la navegación al login
      navigate('/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  return (
    <div className="flex h-screen bg-zinc-950 overflow-hidden">
      {/* Barra superior móvil: solo visible por debajo de lg, abre el menú como cajón. */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 flex items-center justify-between px-4 h-14 bg-zinc-900 border-b border-zinc-800">
        <button
          onClick={() => setSidebarOpen(true)}
          aria-label="Abrir menú"
          className="text-zinc-400 hover:text-zinc-100 transition-colors -ml-1 p-1"
        >
          <Menu size={22} />
        </button>
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500">
            <span className="text-xs font-extrabold text-white">E</span>
          </div>
          <span className="text-sm font-semibold text-zinc-50">Event AI</span>
        </div>
        <div className="w-8" />
      </div>

      {/* Fondo oscuro detrás del cajón, solo en móvil mientras está abierto. */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Barra Lateral: cajón deslizable en móvil, fija en escritorio. */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-72 sm:w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col shrink-0 transform transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 shadow-lg shadow-purple-950/40">
              <span className="text-sm font-extrabold text-white">E</span>
            </div>
            <h2 className="text-lg font-semibold text-zinc-50">Event AI</h2>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar menú"
            className="lg:hidden text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;

            return (
              <Link
                key={item.name}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-500/15 via-purple-500/15 to-pink-500/10 text-purple-300 font-medium border border-purple-500/30'
                    : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100 border border-transparent'
                }`}
              >
                <Icon size={20} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-800">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2 w-full text-zinc-400 hover:bg-red-500/10 hover:text-red-400 rounded-md transition-colors"
          >
            <LogOut size={20} />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Área de Trabajo Principal */}
      <main className="flex-1 overflow-y-auto p-4 pt-[4.5rem] sm:p-6 sm:pt-[4.5rem] lg:p-8">
        <Outlet /> {/* Aquí se renderizarán las pantallas hijas */}
      </main>
    </div>
  );
}

import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, LogOut } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase'; // Asegúrate de que la ruta sea correcta

export default function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();

  // Invitados, Mesas, Plantillas y Configuración todavía no tienen una vista
  // "global" (siempre son por evento o no existen aún), así que por ahora el
  // único destino del menú lateral es la lista de eventos. Desde ahí, cada
  // tarjeta de evento tiene su propio acceso a Invitados/Mesas.
  const menuItems = [{ name: 'Mis Eventos', path: '/', icon: CalendarDays }];

  const handleLogout = async () => {
    try {
      await signOut(auth);
      // Al cerrar sesión, forzamos la navegación al login
      navigate('/login');
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }
  };

  return (
    <div className="flex h-screen bg-zinc-950">
      {/* Barra Lateral */}
      <aside className="w-64 bg-zinc-900 border-r border-zinc-800 flex flex-col">
        <div className="p-6 border-b border-zinc-800 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 border border-indigo-500/20">
            <span className="text-sm font-bold text-indigo-400">E</span>
          </div>
          <h2 className="text-lg font-semibold text-zinc-50">Event AI</h2>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;

            return (
              <Link
                key={item.name}
                to={item.path}
                className={`flex items-center gap-3 px-3 py-2 rounded-md transition-colors ${
                  isActive
                    ? 'bg-indigo-500/10 text-indigo-400 font-medium border border-indigo-500/20'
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
      <main className="flex-1 overflow-y-auto p-8">
        <Outlet /> {/* Aquí se renderizarán las pantallas hijas */}
      </main>
    </div>
  );
}

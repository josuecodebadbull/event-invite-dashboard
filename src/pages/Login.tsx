import { useState, type FormEvent } from 'react';
import { signInWithPopup, signInWithEmailAndPassword, GoogleAuthProvider } from 'firebase/auth';
import { Link, useNavigate } from 'react-router-dom';
import { auth } from '../firebase'; // Asegúrate de que esta ruta sea correcta
import AuthLayout from '../components/AuthLayout';
import PasswordField from '../components/PasswordField';
import { getAuthErrorMessage } from '../utils/authErrors';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const navigate = useNavigate();

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate('/');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      // Esto abre el popup de Google para iniciar sesión
      await signInWithPopup(auth, provider);
      // Si el login es exitoso, mandamos al usuario al Dashboard
      navigate('/');
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const busy = loading || googleLoading;

  return (
    <AuthLayout
      title="Event AI"
      subtitle="Inicia sesión para organizar tus eventos"
      footer={
        <>
          ¿No tienes cuenta?{' '}
          <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-medium">
            Crear cuenta
          </Link>
        </>
      }
    >
      <form onSubmit={handleEmailLogin} className="space-y-4 text-left" noValidate>
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-zinc-300 mb-1.5">
            Correo electrónico
          </label>
          <input
            id="email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tucorreo@ejemplo.com"
            autoComplete="email"
            required
            className="w-full bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2.5 text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-zinc-300">
              Contraseña
            </label>
            <Link to="/forgot-password" className="text-xs text-indigo-400 hover:text-indigo-300">
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <PasswordField
            id="password"
            label=""
            value={password}
            onChange={setPassword}
            placeholder="••••••••"
            autoComplete="current-password"
          />
        </div>

        {error && (
          <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white px-4 py-2.5 rounded-lg transition font-semibold shadow-lg shadow-purple-950/50 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? 'Iniciando sesión...' : 'Iniciar sesión'}
        </button>
      </form>

      <div className="flex items-center gap-3 my-6">
        <div className="h-px flex-1 bg-zinc-800" />
        <span className="text-xs text-zinc-500">O continúa con</span>
        <div className="h-px flex-1 bg-zinc-800" />
      </div>

      <button
        onClick={handleGoogleLogin}
        disabled={busy}
        className="w-full flex items-center justify-center gap-3 bg-zinc-50 text-zinc-900 px-4 py-3 rounded-lg hover:bg-zinc-200 transition-colors font-medium shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="Google" className="w-5 h-5" />
        {googleLoading ? 'Conectando...' : 'Continuar con Google'}
      </button>
    </AuthLayout>
  );
}

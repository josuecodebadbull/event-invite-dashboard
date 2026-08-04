import type { ReactNode } from 'react';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export default function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Resplandor decorativo de fondo */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-indigo-500/10 blur-3xl" />

      <div className="relative w-full max-w-md">
        <div className="bg-zinc-900/80 backdrop-blur-xl p-6 sm:p-8 rounded-2xl shadow-2xl shadow-black/40 border border-zinc-800">
          <div className="text-center mb-6">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
              <span className="text-xl font-bold text-indigo-400">E</span>
            </div>
            <h1 className="text-2xl font-semibold text-zinc-50 mb-1">{title}</h1>
            <p className="text-zinc-400 text-sm">{subtitle}</p>
          </div>

          {children}
        </div>

        {footer && <div className="mt-6 text-center text-sm text-zinc-500">{footer}</div>}

        <p className="mt-6 text-center text-xs text-zinc-600">
          © {new Date().getFullYear()} Event AI. Todos los derechos reservados.
        </p>
      </div>
    </div>
  );
}

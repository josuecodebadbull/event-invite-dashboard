import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { Loader2, CheckCircle2, AlertCircle, Sparkles, FileEdit } from 'lucide-react';
import { db } from '../firebase';
import type { EventTier } from '../types/tier';

interface OrderSnapshot {
  status: string;
  tier: EventTier;
}

export default function CheckoutReturnPage() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('orderId') || '';

  const [order, setOrder] = useState<OrderSnapshot | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) {
      setError('Falta el identificador de la orden.');
      return;
    }
    const unsubscribe = onSnapshot(
      doc(db, 'orders', orderId),
      (snap) => {
        if (!snap.exists()) {
          setError('No encontramos esa orden.');
          return;
        }
        const data = snap.data();
        setOrder({ status: data.status, tier: data.tier });
      },
      (err) => {
        console.error('Error al escuchar la orden:', err);
        setError('No se pudo confirmar el estado del pago.');
      }
    );
    return () => unsubscribe();
  }, [orderId]);

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-40 -left-32 h-96 w-96 rounded-full bg-purple-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-32 h-96 w-96 rounded-full bg-pink-600/15 blur-3xl" />

      <div className="relative w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
        {error ? (
          <>
            <AlertCircle size={22} className="text-red-400 mx-auto mb-3" />
            <p className="text-zinc-200 font-medium mb-1">Hubo un problema</p>
            <p className="text-zinc-500 text-sm mb-4">{error}</p>
            <Link to="/events/new" className="text-indigo-400 hover:text-indigo-300 text-sm">
              Volver a intentar
            </Link>
          </>
        ) : order?.status === 'approved' ? (
          <>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500">
              <CheckCircle2 size={22} className="text-white" />
            </div>
            <p className="text-zinc-50 font-semibold text-lg mb-1">¡Pago confirmado!</p>
            <p className="text-zinc-500 text-sm mb-6">¿Cómo quieres crear tu evento?</p>
            <div className="flex flex-col gap-3">
              <Link
                to={`/events/create?orderId=${orderId}`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white font-semibold shadow-lg shadow-purple-950/50 transition"
              >
                <Sparkles size={18} />
                Crear con IA
              </Link>
              <Link
                to={`/?orderId=${orderId}`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 font-medium transition-colors"
              >
                <FileEdit size={18} />
                Formulario rápido
              </Link>
            </div>
          </>
        ) : order?.status === 'rejected' ? (
          <>
            <AlertCircle size={22} className="text-red-400 mx-auto mb-3" />
            <p className="text-zinc-200 font-medium mb-1">El pago fue rechazado</p>
            <p className="text-zinc-500 text-sm mb-4">Intenta con otro método de pago.</p>
            <Link to="/events/new" className="text-indigo-400 hover:text-indigo-300 text-sm">
              Volver a intentar
            </Link>
          </>
        ) : (
          <>
            <Loader2 size={22} className="text-purple-400 mx-auto mb-3 animate-spin" />
            <p className="text-zinc-200 font-medium mb-1">Confirmando tu pago...</p>
            <p className="text-zinc-500 text-sm">Esto puede tardar unos segundos.</p>
          </>
        )}
      </div>
    </div>
  );
}

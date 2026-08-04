import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
  const navigate = useNavigate();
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

  useEffect(() => {
    if (order?.status !== 'approved') return;
    const method = sessionStorage.getItem('eventai_pending_method');
    sessionStorage.removeItem('eventai_pending_method');
    if (method === 'ai') {
      navigate(`/events/create?orderId=${orderId}`, { replace: true });
    } else if (method === 'form') {
      navigate(`/?orderId=${orderId}`, { replace: true });
    }
    // Si no sabemos el método preferido, nos quedamos en esta pantalla y
    // dejamos que el organizador elija abajo.
  }, [order?.status, orderId, navigate]);

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center">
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
            <CheckCircle2 size={22} className="text-emerald-400 mx-auto mb-3" />
            <p className="text-zinc-200 font-medium mb-1">¡Pago confirmado!</p>
            <p className="text-zinc-500 text-sm mb-6">¿Cómo quieres crear tu evento?</p>
            <div className="flex flex-col gap-3">
              <Link
                to={`/events/create?orderId=${orderId}`}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors"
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
            <Loader2 size={22} className="text-indigo-400 mx-auto mb-3 animate-spin" />
            <p className="text-zinc-200 font-medium mb-1">Confirmando tu pago...</p>
            <p className="text-zinc-500 text-sm">Esto puede tardar unos segundos.</p>
          </>
        )}
      </div>
    </div>
  );
}

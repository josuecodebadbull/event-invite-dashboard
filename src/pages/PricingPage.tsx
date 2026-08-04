import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { ArrowLeft, Check, Loader2, AlertCircle } from 'lucide-react';
import { functions } from '../firebase';
import { TIER_FEATURES, TIER_LABELS, TIER_PRICES, type EventTier } from '../types/tier';

const TIERS: EventTier[] = ['basico', 'medio', 'premium'];

const callCreatePaymentPreference = httpsCallable<{ tier: EventTier }, { orderId: string; checkoutUrl: string }>(
  functions,
  'createPaymentPreference'
);

export default function PricingPage() {
  const [searchParams] = useSearchParams();
  const method = searchParams.get('method') === 'form' ? 'form' : 'ai';

  const [loadingTier, setLoadingTier] = useState<EventTier | null>(null);
  const [error, setError] = useState(
    searchParams.get('status') === 'failure' ? 'El pago no se completó. Puedes intentarlo de nuevo.' : ''
  );

  async function handleChoose(tier: EventTier) {
    setError('');
    setLoadingTier(tier);
    try {
      sessionStorage.setItem('eventai_pending_method', method);
      const result = await callCreatePaymentPreference({ tier });
      window.location.href = result.data.checkoutUrl;
    } catch (err) {
      console.error('Error al crear la preferencia de pago:', err);
      setError('No se pudo iniciar el pago. Intenta de nuevo.');
      setLoadingTier(null);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950">
      <div className="flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-zinc-800">
        <Link to="/" className="text-zinc-500 hover:text-zinc-300 transition-colors" aria-label="Volver">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <h1 className="text-sm font-semibold text-zinc-50">Elige tu plan</h1>
          <p className="text-xs text-zinc-500">El pago se hace una sola vez por evento</p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        {error && (
          <div className="mb-6 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TIERS.map((tier) => (
            <div
              key={tier}
              className={`flex flex-col rounded-2xl border p-6 ${
                tier === 'premium' ? 'border-amber-500/40 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900'
              }`}
            >
              <h2 className="text-lg font-semibold text-zinc-50">{TIER_LABELS[tier]}</h2>
              <p className="mt-1 text-3xl font-bold text-zinc-50">
                ${TIER_PRICES[tier]} <span className="text-sm font-normal text-zinc-500">MXN</span>
              </p>

              <ul className="mt-5 flex-1 space-y-2.5">
                {TIER_FEATURES[tier].map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm text-zinc-300">
                    <Check size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                    {feature}
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleChoose(tier)}
                disabled={loadingTier !== null}
                className={`mt-6 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                  tier === 'premium'
                    ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                {loadingTier === tier ? <Loader2 size={18} className="animate-spin" /> : null}
                {loadingTier === tier ? 'Redirigiendo...' : `Elegir ${TIER_LABELS[tier]}`}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

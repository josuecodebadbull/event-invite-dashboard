import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { ArrowLeft, Check, Loader2, AlertCircle, Sparkles } from 'lucide-react';
import { functions } from '../firebase';
import { TIER_FEATURES, TIER_LABELS, TIER_PRICES, type EventTier } from '../types/tier';

const TIERS: EventTier[] = ['basico', 'medio', 'premium'];

const callCreatePaymentPreference = httpsCallable<{ tier: EventTier }, { orderId: string; checkoutUrl: string }>(
  functions,
  'createPaymentPreference'
);

export default function PricingPage() {
  const [searchParams] = useSearchParams();

  const [loadingTier, setLoadingTier] = useState<EventTier | null>(null);
  const [error, setError] = useState(
    searchParams.get('status') === 'failure' ? 'El pago no se completó. Puedes intentarlo de nuevo.' : ''
  );

  async function handleChoose(tier: EventTier) {
    setError('');
    setLoadingTier(tier);
    try {
      const result = await callCreatePaymentPreference({ tier });
      window.location.href = result.data.checkoutUrl;
    } catch (err) {
      console.error('Error al crear la preferencia de pago:', err);
      setError('No se pudo iniciar el pago. Intenta de nuevo.');
      setLoadingTier(null);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-40 -left-32 h-96 w-96 rounded-full bg-purple-600/20 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 -right-32 h-96 w-96 rounded-full bg-pink-600/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-1/3 h-96 w-96 rounded-full bg-indigo-600/15 blur-3xl" />

      <div className="relative flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-zinc-800/80">
        <Link to="/" className="text-zinc-500 hover:text-zinc-300 transition-colors" aria-label="Volver">
          <ArrowLeft size={20} />
        </Link>
        <div>
          <h1 className="text-sm font-semibold text-zinc-50">Event AI</h1>
          <p className="text-xs text-zinc-500">El pago se hace una sola vez por evento</p>
        </div>
      </div>

      <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="text-center mb-10 sm:mb-14">
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
            Elige tu plan
          </h2>
          <p className="mt-3 text-zinc-400 text-sm sm:text-base max-w-md mx-auto">
            Cada plan desbloquea más herramientas para armar y administrar tu evento.
          </p>
        </div>

        {error && (
          <div className="mb-8 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm max-w-lg mx-auto">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          {TIERS.map((tier) => {
            const isPremium = tier === 'premium';
            return (
              <div
                key={tier}
                className={`relative flex flex-col rounded-2xl border p-6 transition-transform ${
                  isPremium
                    ? 'md:scale-105 border-transparent bg-gradient-to-b from-purple-500/10 via-zinc-900 to-zinc-900 shadow-2xl shadow-purple-950/40 ring-1 ring-purple-500/40'
                    : 'border-zinc-800 bg-zinc-900'
                }`}
              >
                {isPremium && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white shadow-lg shadow-purple-950/50">
                    <Sparkles size={12} />
                    Recomendado
                  </span>
                )}

                <h3 className="text-lg font-semibold text-zinc-50">{TIER_LABELS[tier]}</h3>
                <p className="mt-1 text-3xl font-extrabold text-zinc-50">
                  ${TIER_PRICES[tier]} <span className="text-sm font-normal text-zinc-500">MXN</span>
                </p>

                <ul className="mt-5 flex-1 space-y-2.5">
                  {TIER_FEATURES[tier].map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-zinc-300">
                      <Check
                        size={16}
                        className={`shrink-0 mt-0.5 ${isPremium ? 'text-pink-400' : 'text-emerald-400'}`}
                      />
                      {feature}
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => handleChoose(tier)}
                  disabled={loadingTier !== null}
                  className={`mt-6 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed ${
                    isPremium
                      ? 'bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white shadow-lg shadow-purple-950/50'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100'
                  }`}
                >
                  {loadingTier === tier ? <Loader2 size={18} className="animate-spin" /> : null}
                  {loadingTier === tier ? 'Redirigiendo...' : `Elegir ${TIER_LABELS[tier]}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

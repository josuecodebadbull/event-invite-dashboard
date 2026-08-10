import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { ArrowLeft, Send, Wand2, Loader2, Check, AlertCircle } from 'lucide-react';
import { db, functions } from '../firebase';
import { useAuth } from '../context/AuthContext';
import DesignStyleSelector from '../components/DesignStyleSelector';
import DesignPaletteSelector from '../components/DesignPaletteSelector';
import DesignPreview from '../components/DesignPreview';
import { EMPTY_DESIGN, type PremiumDesign, type DesignStyle, type PaletteProposal } from '../types/design';
import type { EventType } from '../types/event';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface DesignAssistantResponse {
  reply: string;
  design: PremiumDesign | null;
}

interface StudioEvent {
  title: string;
  date: string;
  type: EventType;
  time: string;
  venueName: string;
  address: string;
  dressCode: string;
  giftRegistry: string;
  welcomeMessage: string;
  coverImageUrl: string;
}

const EMPTY_EVENT: StudioEvent = {
  title: '',
  date: '',
  type: 'Otro',
  time: '',
  venueName: '',
  address: '',
  dressCode: '',
  giftRegistry: '',
  welcomeMessage: '',
  coverImageUrl: '',
};

const callDesignAssistant = httpsCallable<{ eventId: string; messages: ChatMessage[] }, DesignAssistantResponse>(
  functions,
  'designInvitation'
);

type WizardPhase = 'style' | 'palette' | 'chat' | 'done';

export default function DesignStudioPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loadingEvent, setLoadingEvent] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [event, setEvent] = useState<StudioEvent>(EMPTY_EVENT);

  const [wizardPhase, setWizardPhase] = useState<WizardPhase>('style');
  const [selectedStyle, setSelectedStyle] = useState<DesignStyle | null>(null);
  const [selectedPalette, setSelectedPalette] = useState<PaletteProposal | null>(null);
  const [customPrimaryColor, setCustomPrimaryColor] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const [design, setDesign] = useState<PremiumDesign>(EMPTY_DESIGN);
  const [ready, setReady] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || !eventId) return;
    let cancelled = false;

    async function fetchEvent(uid: string, id: string) {
      setLoadingEvent(true);
      setLoadError('');
      try {
        const snap = await getDoc(doc(db, 'events', id));
        if (!snap.exists() || snap.data()?.ownerId !== uid) {
          if (!cancelled) setLoadError('No tienes acceso a este evento.');
          return;
        }
        const data = snap.data();
        if (cancelled) return;
        setEvent({
          title: data.title ?? '',
          date: data.date ?? '',
          type: data.type ?? 'Otro',
          time: data.time ?? '',
          venueName: data.venueName ?? '',
          address: data.address ?? '',
          dressCode: data.dressCode ?? '',
          giftRegistry: data.giftRegistry ?? '',
          welcomeMessage: data.welcomeMessage ?? '',
          coverImageUrl: data.coverImageUrl ?? '',
        });
        if (data.premiumDesign) {
          setDesign(data.premiumDesign);
          setReady(Boolean(data.premiumDesign.ready));
        }
      } catch (err) {
        console.error('Error al cargar el evento:', err);
        if (!cancelled) setLoadError('No se pudo cargar el evento.');
      } finally {
        if (!cancelled) setLoadingEvent(false);
      }
    }

    fetchEvent(user.uid, eventId);
    return () => {
      cancelled = true;
    };
  }, [user, eventId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  function handleStyleSelect(style: DesignStyle) {
    setSelectedStyle(style);
    setWizardPhase('palette');
  }

  function handlePaletteSelect(palette: PaletteProposal) {
    setSelectedPalette(palette);
    const newDesign: PremiumDesign = {
      primaryColor: customPrimaryColor || palette.primaryColor,
      backgroundColor: palette.backgroundColor,
      textColor: palette.textColor,
      headingFont: palette.headingFont,
      bodyFont: palette.bodyFont,
      layoutVariant: palette.layoutVariant,
      animationStyle: palette.animationStyle,
      backgroundTreatment: palette.backgroundTreatment,
      heroTagline: '',
      sceneDescription: '',
      style: selectedStyle || undefined,
      ready: false,
    };
    setDesign(newDesign);
    setWizardPhase('chat');
    setMessages([
      {
        role: 'assistant',
        content: `¡Perfecto! Has elegido el estilo "${selectedStyle}" con la paleta "${palette.name}". Ahora cuéntame más sobre tu evento: ¿qué tipo de escena imaginas? ¿Hay un tema especial, colores adicionales, o una atmósfera particular que quieras transmitir?`,
      },
    ]);
  }

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending || !eventId) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');
    setChatError('');
    setSending(true);

    try {
      const result = await callDesignAssistant({ eventId, messages: nextMessages });
      const { reply, design: update } = result.data;
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
      if (update) {
        setDesign(update);
        setReady(Boolean(update.ready));
      }
    } catch (err) {
      console.error('Error al hablar con el diseñador:', err);
      setChatError('No se pudo contactar al diseñador IA. Intenta de nuevo.');
    } finally {
      setSending(false);
    }
  }

  async function handleSave() {
    if (!eventId || !ready) return;
    setSaving(true);
    setSaveError('');
    try {
      await updateDoc(doc(db, 'events', eventId), { premiumDesign: design });
      setSaved(true);
    } catch (err) {
      console.error('Error al guardar el diseño:', err);
      setSaveError('No se pudo guardar el diseño. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle size={22} className="text-red-400 mx-auto mb-3" />
          <p className="text-zinc-300">{loadError}</p>
          <Link to="/" className="text-indigo-400 hover:text-indigo-300 text-sm mt-3 inline-block">
            Volver a mis eventos
          </Link>
        </div>
      </div>
    );
  }

  const showWizard = wizardPhase === 'style' || wizardPhase === 'palette';

  return (
    <div className="min-h-screen lg:h-screen bg-zinc-950 flex flex-col relative overflow-hidden">
      <div className="pointer-events-none absolute -top-40 -left-32 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />
      <div className="pointer-events-none absolute top-1/2 -right-32 h-96 w-96 rounded-full bg-orange-500/10 blur-3xl" />
      <div className="relative flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-zinc-800/80 shrink-0">
        <Link
          to={`/events/${eventId}/guests`}
          className="text-zinc-500 hover:text-zinc-300 transition-colors"
          aria-label="Volver"
        >
          <ArrowLeft size={20} />
        </Link>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 shadow-lg shadow-amber-950/40 shrink-0">
          <Wand2 size={16} className="text-zinc-950" />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-zinc-50">Diseñador Premium (IA)</h1>
          <p className="text-xs text-zinc-500 truncate">
            {wizardPhase === 'style' && 'Elige tu estilo visual'}
            {wizardPhase === 'palette' && 'Selecciona tu paleta de colores'}
            {wizardPhase === 'chat' && 'Refina los detalles con IA'}
            {wizardPhase === 'done' && 'Tu diseño está listo'}
          </p>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-2 lg:min-h-0">
        {/* Left Panel - Wizard or Chat */}
        <div className="flex flex-col h-[65vh] lg:h-auto lg:min-h-0 border-b lg:border-b-0 lg:border-r border-zinc-800">
          {showWizard ? (
            // Wizard Phases
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-8">
              {wizardPhase === 'style' && selectedStyle === null && (
                <DesignStyleSelector selectedStyle={selectedStyle} onSelectStyle={handleStyleSelect} />
              )}

              {wizardPhase === 'palette' && selectedStyle && (
                <DesignPaletteSelector
                  style={selectedStyle}
                  selectedPalette={selectedPalette}
                  onSelectPalette={handlePaletteSelect}
                  customPrimaryColor={customPrimaryColor}
                  onCustomPrimaryColorChange={setCustomPrimaryColor}
                />
              )}
            </div>
          ) : (
            // Chat Phase
            <>
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-3">
                {messages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-lg rounded-lg px-4 py-2.5 text-sm ${
                        msg.role === 'user'
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950 font-medium'
                          : 'bg-zinc-800/60 text-zinc-200 border border-zinc-800'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                ))}

                {sending && (
                  <div className="flex justify-start">
                    <div className="flex items-center gap-2 bg-zinc-800/60 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm text-zinc-400">
                      <Loader2 size={14} className="animate-spin" />
                      Diseñando...
                    </div>
                  </div>
                )}

                {chatError && (
                  <div className="max-w-lg text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                    {chatError}
                  </div>
                )}

                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={sendMessage}
                className="flex items-center gap-2 px-4 sm:px-6 py-4 border-t border-zinc-800 shrink-0"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Escribe tu mensaje..."
                  disabled={sending}
                  autoFocus
                  className="flex-1 bg-zinc-800/50 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition-colors disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Enviar"
                  className="flex items-center justify-center h-10 w-10 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-zinc-950 transition disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
                >
                  <Send size={16} />
                </button>
              </form>
            </>
          )}
        </div>

        {/* Right Panel - Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:min-h-0">
          {loadingEvent ? (
            <div className="flex items-center justify-center py-12 text-zinc-500">
              <Loader2 className="animate-spin mr-2" size={20} />
              Cargando evento...
            </div>
          ) : (
            <>
              <DesignPreview design={design} event={event} isPremium={true} guestName="Invitado de ejemplo" />

              <div className="mt-4 space-y-3">
                {saveError && (
                  <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                    {saveError}
                  </div>
                )}
                {saved && (
                  <div className="flex items-center gap-2 text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
                    <Check size={16} />
                    Diseño guardado. Así lo verán tus invitados.
                  </div>
                )}
                {wizardPhase === 'chat' && (
                  <button
                    onClick={handleSave}
                    disabled={!ready || saving}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 hover:brightness-110 text-zinc-950 font-semibold shadow-lg shadow-amber-950/40 transition disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {saving ? <Loader2 size={18} className="animate-spin" /> : <Wand2 size={18} />}
                    {ready ? (saving ? 'Guardando...' : 'Guardar diseño') : 'Sigue conversando para completar el diseño'}
                  </button>
                )}
                {ready && (
                  <button
                    onClick={() => navigate(`/events/${eventId}/guests`)}
                    className="w-full text-center text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    Volver sin guardar
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

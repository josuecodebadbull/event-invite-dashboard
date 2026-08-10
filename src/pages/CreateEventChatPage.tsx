import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { ArrowLeft, Send, Sparkles, Loader2 } from 'lucide-react';
import { functions, storage } from '../firebase';
import { useAuth } from '../context/AuthContext';
import InvitationPreview, { type InvitationDraft } from '../components/InvitationPreview';
import type { EventType } from '../types/event';
import type { EventTier } from '../types/tier';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface InvitationUpdate extends InvitationDraft {
  welcomeMessage: string;
  ready: boolean;
}

interface ChatAssistantResponse {
  reply: string;
  invitation: InvitationUpdate | null;
}

const EMPTY_INVITATION: InvitationDraft = {
  title: '',
  date: '',
  type: '',
  time: '',
  venueName: '',
  address: '',
  dressCode: '',
  giftRegistry: '',
};

const MAX_COVER_SIZE_BYTES = 5 * 1024 * 1024;

const callChatAssistant = httpsCallable<{ messages: ChatMessage[] }, ChatAssistantResponse>(
  functions,
  'chatAssistant'
);

const callCreatePaidEvent = httpsCallable<
  {
    orderId: string;
    title: string;
    date: string;
    type: EventType;
    time?: string;
    venueName?: string;
    address?: string;
    dressCode?: string;
    giftRegistry?: string;
    welcomeMessage?: string;
    coverImageUrl?: string;
  },
  { eventId: string; tier: EventTier }
>(functions, 'createPaidEvent');

export default function CreateEventChatPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('orderId') || '';

  useEffect(() => {
    if (!orderId) {
      navigate('/events/new', { replace: true });
    }
  }, [orderId, navigate]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const [invitation, setInvitation] = useState<InvitationDraft>(EMPTY_INVITATION);
  const [ready, setReady] = useState(false);
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [welcomeMessageEdited, setWelcomeMessageEdited] = useState(false);

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [coverError, setCoverError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [creating, setCreating] = useState(false);
  const [creationError, setCreationError] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');
    setChatError('');
    setSending(true);

    try {
      const result = await callChatAssistant({ messages: nextMessages });
      const { reply, invitation: update } = result.data;
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
      if (update) {
        setInvitation({
          title: update.title,
          date: update.date,
          type: update.type,
          time: update.time,
          venueName: update.venueName,
          address: update.address,
          dressCode: update.dressCode,
          giftRegistry: update.giftRegistry,
        });
        setReady(update.ready);
        if (!welcomeMessageEdited && update.welcomeMessage) {
          setWelcomeMessage(update.welcomeMessage);
        }
      }
    } catch (err) {
      console.error('Error al hablar con el asistente:', err);
      setChatError('No se pudo contactar al asistente. Intenta de nuevo.');
    } finally {
      setSending(false);
    }
  }

  function handleCoverChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverError('');

    if (!file.type.startsWith('image/')) {
      setCoverError('Selecciona un archivo de imagen.');
      return;
    }
    if (file.size > MAX_COVER_SIZE_BYTES) {
      setCoverError('La imagen debe pesar menos de 5 MB.');
      return;
    }

    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
  }

  async function handleConfirm() {
    if (!ready || !user || !orderId) return;

    let coverImageUrl: string | undefined;
    if (coverFile) {
      setUploadingPhoto(true);
      setCoverError('');
      try {
        const path = `event-covers/${user.uid}/${Date.now()}-${coverFile.name}`;
        const fileRef = storageRef(storage, path);
        await uploadBytes(fileRef, coverFile);
        coverImageUrl = await getDownloadURL(fileRef);
      } catch (err) {
        console.error('Error al subir la foto:', err);
        setCoverError('No se pudo subir la foto. Puedes continuar sin ella o intentar de nuevo.');
        setUploadingPhoto(false);
        return;
      }
      setUploadingPhoto(false);
    }

    setCreating(true);
    setCreationError('');
    try {
      const result = await callCreatePaidEvent({
        orderId,
        title: invitation.title,
        date: invitation.date,
        // ready === true ya garantiza (validado en el servidor) que type no está vacío.
        type: invitation.type as EventType,
        time: invitation.time,
        venueName: invitation.venueName,
        address: invitation.address,
        dressCode: invitation.dressCode,
        giftRegistry: invitation.giftRegistry,
        welcomeMessage: welcomeMessage.trim(),
        coverImageUrl,
      });
      // El plan Premium incluye el Diseñador con IA: llevamos ahí directo en
      // vez de a "Mis Eventos", donde el organizador tendría que descubrir el
      // botón por su cuenta.
      const { eventId, tier } = result.data;
      navigate(tier === 'premium' ? `/events/${eventId}/design` : '/');
    } catch (err) {
      console.error('Error al crear el evento:', err);
      setCreationError('No se pudo crear el evento. Intenta de nuevo.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen lg:h-screen bg-zinc-950 flex flex-col">
      <div className="flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-zinc-800 shrink-0">
        <Link to="/" className="text-zinc-500 hover:text-zinc-300 transition-colors" aria-label="Volver">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 shadow-lg shadow-purple-950/40 shrink-0">
          <Sparkles size={16} className="text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-zinc-50">Nueva invitación con IA</h1>
          <p className="text-xs text-zinc-500 truncate">Conversa con el asistente y observa tu invitación tomar forma</p>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-2 lg:min-h-0">
        {/* Altura acotada en móvil (para que el input del chat quede siempre a la
            vista); en pantallas lg+ llena la columna y usa su propio scroll. */}
        <div className="flex flex-col h-[65vh] lg:h-auto lg:min-h-0 border-b lg:border-b-0 lg:border-r border-zinc-800">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-3">
            {messages.length === 0 && (
              <div className="max-w-lg text-sm text-zinc-400 bg-zinc-800/40 border border-zinc-800 rounded-lg p-4">
                ¡Hola! Cuéntame de tu evento (por ejemplo: "quiero organizar la boda de Ana y Luis el 20 de
                diciembre en el Salón Jardín Las Rosas") y te voy guiando por lugar, hora, código de
                vestimenta, mesa de regalos y un mensaje de bienvenida. Verás tu invitación armarse a la
                derecha, en vivo.
              </div>
            )}

            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-lg rounded-lg px-4 py-2.5 text-sm ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white'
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
                  Pensando...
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

          <form onSubmit={sendMessage} className="flex items-center gap-2 px-4 sm:px-6 py-4 border-t border-zinc-800 shrink-0">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu mensaje..."
              disabled={sending || ready}
              autoFocus
              className="flex-1 bg-zinc-800/50 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || ready}
              aria-label="Enviar"
              className="flex items-center justify-center h-10 w-10 rounded-lg bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white transition disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
            >
              <Send size={16} />
            </button>
          </form>
        </div>

        <InvitationPreview
          invitation={invitation}
          ready={ready}
          welcomeMessage={welcomeMessage}
          onWelcomeMessageChange={(value) => {
            setWelcomeMessage(value);
            setWelcomeMessageEdited(true);
          }}
          coverPreviewUrl={coverPreviewUrl}
          onCoverChange={handleCoverChange}
          coverError={coverError}
          onConfirm={handleConfirm}
          creating={creating}
          uploadingPhoto={uploadingPhoto}
          creationError={creationError}
        />
      </div>
    </div>
  );
}

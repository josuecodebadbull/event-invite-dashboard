import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { ArrowLeft, Send, Pencil, Loader2, AlertCircle } from 'lucide-react';
import { db, functions, storage } from '../firebase';
import { useAuth } from '../context/AuthContext';
import InvitationPreview, { type InvitationDraft } from '../components/InvitationPreview';
import type { EventType } from '../types/event';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface InvitationUpdate extends InvitationDraft {
  welcomeMessage: string;
  ready: boolean;
}

interface EditChatResponse {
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

const callEditEventChat = httpsCallable<{ eventId: string; messages: ChatMessage[] }, EditChatResponse>(
  functions,
  'editEventChat'
);

export default function EditEventChatPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loadingEvent, setLoadingEvent] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const [invitation, setInvitation] = useState<InvitationDraft>(EMPTY_INVITATION);
  const [ready, setReady] = useState(false);
  const [welcomeMessage, setWelcomeMessage] = useState('');

  const [existingCoverUrl, setExistingCoverUrl] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [coverError, setCoverError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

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
        setInvitation({
          title: data.title ?? '',
          date: data.date ?? '',
          type: (data.type as EventType) ?? '',
          time: data.time ?? '',
          venueName: data.venueName ?? '',
          address: data.address ?? '',
          dressCode: data.dressCode ?? '',
          giftRegistry: data.giftRegistry ?? '',
        });
        setWelcomeMessage(data.welcomeMessage ?? '');
        setExistingCoverUrl(data.coverImageUrl ?? '');
        setReady(true);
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

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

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
      const result = await callEditEventChat({ eventId, messages: nextMessages });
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
        setWelcomeMessage(update.welcomeMessage);
      }
      setSaved(false);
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
    setSaved(false);
  }

  async function handleSave() {
    if (!ready || !user || !eventId) return;

    let coverImageUrl = existingCoverUrl;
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

    setSaving(true);
    setSaveError('');
    try {
      await updateDoc(doc(db, 'events', eventId), {
        title: invitation.title,
        date: invitation.date,
        type: invitation.type as EventType,
        time: invitation.time,
        venueName: invitation.venueName,
        address: invitation.address,
        dressCode: invitation.dressCode,
        giftRegistry: invitation.giftRegistry,
        welcomeMessage: welcomeMessage.trim(),
        coverImageUrl: coverImageUrl || undefined,
      });
      setExistingCoverUrl(coverImageUrl);
      setSaved(true);
    } catch (err) {
      console.error('Error al guardar los cambios:', err);
      setSaveError('No se pudieron guardar los cambios. Intenta de nuevo.');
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

  return (
    <div className="min-h-screen lg:h-screen bg-zinc-950 flex flex-col">
      <div className="flex items-center gap-3 px-4 sm:px-6 py-4 border-b border-zinc-800 shrink-0">
        <Link
          to={`/events/${eventId}/guests`}
          className="text-zinc-500 hover:text-zinc-300 transition-colors"
          aria-label="Volver"
        >
          <ArrowLeft size={20} />
        </Link>
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 shadow-lg shadow-purple-950/40 shrink-0">
          <Pencil size={16} className="text-white" />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-zinc-50">Editar evento con IA</h1>
          <p className="text-xs text-zinc-500 truncate">
            Dile al asistente qué quieres cambiar y observa la invitación actualizarse
          </p>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:grid lg:grid-cols-2 lg:min-h-0">
        <div className="flex flex-col h-[65vh] lg:h-auto lg:min-h-0 border-b lg:border-b-0 lg:border-r border-zinc-800">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-3">
            {messages.length === 0 && !loadingEvent && (
              <div className="max-w-lg text-sm text-zinc-400 bg-zinc-800/40 border border-zinc-800 rounded-lg p-4">
                ¿Qué te gustaría cambiar de "{invitation.title || 'tu evento'}"? Por ejemplo: "cambia la hora a
                las 6:00 PM" o "actualiza la mesa de regalos a regalos.com/miboda". Puedes pedir varios cambios,
                uno a la vez.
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
              disabled={sending || loadingEvent}
              autoFocus
              className="flex-1 bg-zinc-800/50 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || loadingEvent}
              aria-label="Enviar"
              className="flex items-center justify-center h-10 w-10 rounded-lg bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:brightness-110 text-white transition disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
            >
              <Send size={16} />
            </button>
          </form>
        </div>

        {loadingEvent ? (
          <div className="flex items-center justify-center py-12 text-zinc-500">
            <Loader2 className="animate-spin mr-2" size={20} />
            Cargando evento...
          </div>
        ) : (
          <div className="lg:h-full lg:overflow-y-auto">
            <InvitationPreview
              invitation={invitation}
              ready={ready}
              welcomeMessage={welcomeMessage}
              onWelcomeMessageChange={(value) => {
                setWelcomeMessage(value);
                setSaved(false);
              }}
              coverPreviewUrl={coverPreviewUrl || existingCoverUrl}
              onCoverChange={handleCoverChange}
              coverError={coverError}
              onConfirm={handleSave}
              creating={saving}
              uploadingPhoto={uploadingPhoto}
              creationError={saveError}
              confirmLabel="Guardar cambios"
              incompleteLabel="Completa la conversación para continuar"
              busyLabel="Guardando..."
            />
            {saved && (
              <div className="px-4 sm:px-6 pb-6 -mt-2">
                <div className="max-w-md mx-auto flex items-center gap-2 text-sm text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
                  Cambios guardados.
                </div>
              </div>
            )}
            <div className="px-4 sm:px-6 pb-6 -mt-2">
              <button
                onClick={() => navigate(`/events/${eventId}/guests`)}
                className="max-w-md mx-auto w-full block text-center text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                Volver sin guardar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

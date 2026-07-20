import { useEffect, useRef, useState, type FormEvent } from 'react';
import { httpsCallable } from 'firebase/functions';
import { X, Send, Sparkles, Loader2, CalendarDays } from 'lucide-react';
import { functions } from '../firebase';
import type { EventType } from '../types/event';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface EventDraft {
  title: string;
  date: string;
  type: EventType;
}

interface ChatAssistantResponse {
  reply: string;
  eventData: EventDraft | null;
}

interface EventChatAssistantProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (data: EventDraft) => Promise<void> | void;
  creating: boolean;
  creationError: string;
}

const callChatAssistant = httpsCallable<{ messages: ChatMessage[] }, ChatAssistantResponse>(
  functions,
  'chatAssistant'
);

export default function EventChatAssistant({
  open,
  onClose,
  onConfirm,
  creating,
  creationError,
}: EventChatAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [pendingEvent, setPendingEvent] = useState<EventDraft | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setMessages([]);
      setInput('');
      setChatError('');
      setPendingEvent(null);
    }
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, pendingEvent]);

  if (!open) return null;

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');
    setChatError('');
    setSending(true);
    setPendingEvent(null);

    try {
      const result = await callChatAssistant({ messages: nextMessages });
      const { reply, eventData } = result.data;
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
      if (eventData) setPendingEvent(eventData);
    } catch (err) {
      console.error('Error al hablar con el asistente:', err);
      setChatError('No se pudo contactar al asistente. Intenta de nuevo.');
    } finally {
      setSending(false);
    }
  }

  async function handleConfirm() {
    if (!pendingEvent) return;
    await onConfirm(pendingEvent);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl shadow-black/40 flex flex-col h-[32rem]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 border border-indigo-500/20">
              <Sparkles size={16} className="text-indigo-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-50">Crear evento con IA</h2>
              <p className="text-xs text-zinc-500">Cuéntame de tu evento y lo armamos juntos</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {messages.length === 0 && (
            <div className="text-sm text-zinc-400 bg-zinc-800/40 border border-zinc-800 rounded-lg p-3">
              ¡Hola! Cuéntame qué evento quieres crear (por ejemplo: "quiero organizar la boda de Ana y Luis
              para el 20 de diciembre") y yo me encargo del resto.
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-zinc-800/60 text-zinc-200 border border-zinc-800'
                }`}
              >
                {msg.content}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="flex items-center gap-2 bg-zinc-800/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-400">
                <Loader2 size={14} className="animate-spin" />
                Pensando...
              </div>
            </div>
          )}

          {pendingEvent && (
            <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                <CalendarDays size={16} className="text-indigo-400" />
                {pendingEvent.title}
              </div>
              <div className="text-xs text-zinc-400">
                {pendingEvent.date} &middot; {pendingEvent.type}
              </div>

              {creationError && (
                <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-md p-2">
                  {creationError}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingEvent(null)}
                  disabled={creating}
                  className="flex-1 px-3 py-2 rounded-md border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors text-sm font-medium disabled:opacity-60"
                >
                  Seguir editando
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={creating}
                  className="flex-1 px-3 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white transition-colors text-sm font-medium disabled:opacity-60"
                >
                  {creating ? 'Creando...' : 'Confirmar y crear'}
                </button>
              </div>
            </div>
          )}

          {chatError && (
            <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3">
              {chatError}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <form onSubmit={sendMessage} className="flex items-center gap-2 px-4 py-3 border-t border-zinc-800">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribe tu mensaje..."
            disabled={sending || !!pendingEvent}
            className="flex-1 bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending || !input.trim() || !!pendingEvent}
            aria-label="Enviar"
            className="flex items-center justify-center h-9 w-9 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}

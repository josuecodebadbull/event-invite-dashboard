import { useEffect, useRef, useState, type FormEvent } from 'react';
import { httpsCallable } from 'firebase/functions';
import { X, Send, Sparkles, Loader2 } from 'lucide-react';
import { functions } from '../firebase';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AskAssistantResponse {
  reply: string;
}

interface AskAssistantModalProps {
  open: boolean;
  onClose: () => void;
  eventId: string;
}

const askEventAssistant = httpsCallable<{ eventId: string; messages: ChatMessage[] }, AskAssistantResponse>(
  functions,
  'askEventAssistant'
);

const SUGGESTIONS = [
  '¿Cuántos invitados han confirmado?',
  '¿Quién falta por responder?',
  '¿Alguien tiene alguna restricción alimenticia?',
];

export default function AskAssistantModal({ open, onClose, eventId }: AskAssistantModalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setMessages([]);
      setInput('');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  if (!open) return null;

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setError('');
    setSending(true);

    try {
      const result = await askEventAssistant({ eventId, messages: nextMessages });
      setMessages((prev) => [...prev, { role: 'assistant', content: result.data.reply }]);
    } catch (err) {
      console.error('Error al consultar al asistente:', err);
      const message = err instanceof Error ? err.message : 'No se pudo contactar al asistente. Intenta de nuevo.';
      setError(message);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendMessage(input);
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
              <h2 className="text-sm font-semibold text-zinc-50">Preguntar a la IA</h2>
              <p className="text-xs text-zinc-500">Consulta tus datos de invitados en lenguaje natural</p>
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
            <div className="space-y-3">
              <div className="text-sm text-zinc-400 bg-zinc-800/40 border border-zinc-800 rounded-lg p-3">
                Pregúntame lo que quieras saber sobre tus invitados, confirmaciones, dietas o mesas.
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => sendMessage(s)}
                    className="text-xs px-3 py-1.5 rounded-full border border-zinc-700 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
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

          {error && (
            <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-3">
              {error}
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 px-4 py-3 border-t border-zinc-800">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribe tu pregunta..."
            disabled={sending}
            className="flex-1 bg-zinc-800/50 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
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

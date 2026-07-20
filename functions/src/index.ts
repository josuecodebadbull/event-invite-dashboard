import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import * as functionsV1 from 'firebase-functions/v1';
import * as admin from 'firebase-admin';
import Anthropic from '@anthropic-ai/sdk';

admin.initializeApp();
const db = admin.firestore();

type UserRole = 'organizer' | 'admin';
const DEFAULT_ROLE: UserRole = 'organizer';

/**
 * Asigna el rol "organizer" a todo usuario nuevo. Se usa un trigger v1 porque
 * las funciones v2 no exponen un equivalente a auth.user().onCreate.
 */
export const assignDefaultRole = functionsV1.auth.user().onCreate(async (user) => {
  await admin.auth().setCustomUserClaims(user.uid, { role: DEFAULT_ROLE });
});

/**
 * Asigna un rol a un usuario. Solo un admin puede llamarla, EXCEPTO cuando
 * todavía no existe ningún admin en el proyecto (arranque inicial): en ese
 * caso cualquier usuario autenticado puede auto-asignarse admin una sola vez.
 * En cuanto exista un admin, esta puerta de arranque se cierra sola.
 */
export const setUserRole = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }

  const { targetUid, role } = request.data ?? {};
  if (typeof targetUid !== 'string' || !targetUid) {
    throw new HttpsError('invalid-argument', 'targetUid es requerido.');
  }
  if (role !== 'organizer' && role !== 'admin') {
    throw new HttpsError('invalid-argument', 'role debe ser "organizer" o "admin".');
  }

  const callerRole = (request.auth.token as { role?: UserRole }).role;
  if (callerRole !== 'admin') {
    const anyAdminExists = await hasAnyAdmin();
    if (anyAdminExists) {
      throw new HttpsError('permission-denied', 'Solo un administrador puede asignar roles.');
    }
    if (targetUid !== request.auth.uid) {
      throw new HttpsError(
        'permission-denied',
        'Sin un admin existente, solo puedes asignarte el rol a ti mismo.'
      );
    }
  }

  await admin.auth().setCustomUserClaims(targetUid, { role });
  return { success: true };
});

async function hasAnyAdmin(): Promise<boolean> {
  const { users } = await admin.auth().listUsers(1000);
  return users.some((u) => (u.customClaims as { role?: UserRole } | undefined)?.role === 'admin');
}

const anthropicApiKey = defineSecret('ANTHROPIC_API_KEY');

const EVENT_TYPES = ['Boda', 'XV Años', 'Graduación', 'Otro'] as const;
type EventType = (typeof EVENT_TYPES)[number];

const MODEL = 'claude-haiku-4-5-20251001';
const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 2000;
const DAILY_MESSAGE_LIMIT = 40;

const SYSTEM_PROMPT = `Eres el asistente de onboarding de "Event AI", una plataforma para organizar bodas, XV años y graduaciones.

Tu único objetivo es ayudar al organizador a crear un nuevo evento reuniendo, en una conversación breve y cálida en español, estos tres datos:
- título del evento (ej. "Boda de Ana y Luis")
- fecha exacta en formato YYYY-MM-DD
- tipo: uno de Boda, XV Años, Graduación u Otro

Reglas:
- Haz una sola pregunta a la vez. Sé breve, natural y amigable.
- Si el usuario da una fecha relativa o incompleta ("en marzo", "el 20 de diciembre"), pide o infiere el año más próximo razonable a partir de la fecha actual y confírmalo con el usuario antes de continuar.
- En cuanto tengas los tres datos confirmados por el usuario, llama a la herramienta create_event. No sigas conversando de más.
- Nunca inventes datos que el usuario no haya proporcionado.`;

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface EventDraft {
  title: string;
  date: string;
  type: EventType;
}

function validateMessages(input: unknown): ChatMessage[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new HttpsError('invalid-argument', 'Se requiere un arreglo de mensajes no vacío.');
  }
  if (input.length > MAX_MESSAGES) {
    throw new HttpsError('invalid-argument', 'La conversación es demasiado larga.');
  }

  return input.map((raw) => {
    const role = (raw as { role?: unknown })?.role;
    const content = (raw as { content?: unknown })?.content;

    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
      throw new HttpsError('invalid-argument', 'Formato de mensaje inválido.');
    }
    if (content.length === 0 || content.length > MAX_MESSAGE_LENGTH) {
      throw new HttpsError('invalid-argument', 'Mensaje vacío o demasiado largo.');
    }
    return { role, content };
  });
}

function extractEventDraft(block: Anthropic.Messages.ToolUseBlock): EventDraft | null {
  const input = block.input as Partial<Record<keyof EventDraft, unknown>>;
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 200) : '';
  const date = typeof input.date === 'string' ? input.date.trim() : '';
  const type = typeof input.type === 'string' ? input.type : '';

  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const isValidType = (EVENT_TYPES as readonly string[]).includes(type);

  if (!title || !isValidDate || !isValidType) return null;

  return { title, date, type: type as EventType };
}

async function checkAndIncrementDailyUsage(uid: string): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const usageRef = db.collection('aiUsage').doc(`${uid}_${today}`);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(usageRef);
    const count = snap.exists ? (snap.data()?.count as number) ?? 0 : 0;

    if (count >= DAILY_MESSAGE_LIMIT) {
      throw new HttpsError(
        'resource-exhausted',
        'Alcanzaste el límite diario de mensajes con el asistente. Intenta de nuevo mañana.'
      );
    }

    tx.set(usageRef, { uid, count: count + 1, date: today }, { merge: true });
  });
}

export const chatAssistant = onCall(
  { secrets: [anthropicApiKey], region: 'us-central1', cors: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesión para usar el asistente.');
    }

    const messages = validateMessages(request.data?.messages);
    await checkAndIncrementDailyUsage(request.auth.uid);

    const anthropic = new Anthropic({ apiKey: anthropicApiKey.value() });

    let response;
    try {
      response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 512,
        system: SYSTEM_PROMPT,
        messages,
        tools: [
          {
            name: 'create_event',
            description:
              'Crea el evento una vez que el título, la fecha y el tipo fueron confirmados por el organizador.',
            input_schema: {
              type: 'object',
              properties: {
                title: { type: 'string', description: "Título del evento, ej. 'Boda de Ana y Luis'" },
                date: { type: 'string', description: 'Fecha del evento en formato YYYY-MM-DD' },
                type: { type: 'string', enum: [...EVENT_TYPES] },
              },
              required: ['title', 'date', 'type'],
            },
          },
        ],
      });
    } catch (err) {
      logger.error('Error llamando a la API de Anthropic', err);
      throw new HttpsError('internal', 'El asistente no está disponible en este momento.');
    }

    let reply = '';
    let eventData: EventDraft | null = null;

    for (const block of response.content) {
      if (block.type === 'text') {
        reply += block.text;
      } else if (block.type === 'tool_use' && block.name === 'create_event') {
        eventData = extractEventDraft(block);
      }
    }

    if (eventData && !reply) {
      reply = `¡Perfecto! Aquí está el resumen: "${eventData.title}", ${eventData.date}, ${eventData.type}.`;
    }

    return { reply, eventData };
  }
);

const RSVP_STATUSES = ['confirmed', 'declined'] as const;
const MAX_DIETARY_NOTES_LENGTH = 300;

/**
 * Lectura pública del micrositio de un invitado. No requiere autenticación:
 * el "código de invitado" (aleatorio, 8 caracteres) hace de credencial, igual
 * que un enlace para compartir. Por eso las reglas de Firestore NO exponen la
 * colección de invitados; esta función usa el Admin SDK para hacer la
 * búsqueda y solo devuelve los campos que el micrositio necesita mostrar.
 */
export const getInvite = onCall({ region: 'us-central1', cors: true }, async (request) => {
  const { eventId, code } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId || typeof code !== 'string' || !code) {
    throw new HttpsError('invalid-argument', 'eventId y code son requeridos.');
  }

  const eventSnap = await db.doc(`events/${eventId}`).get();
  if (!eventSnap.exists) {
    throw new HttpsError('not-found', 'No encontramos esta invitación.');
  }

  const guestsSnap = await db
    .collection(`events/${eventId}/guests`)
    .where('inviteCode', '==', code)
    .limit(1)
    .get();
  if (guestsSnap.empty) {
    throw new HttpsError('not-found', 'No encontramos esta invitación.');
  }

  const event = eventSnap.data()!;
  const guest = guestsSnap.docs[0].data();

  return {
    event: { title: event.title, date: event.date, type: event.type },
    guest: {
      fullName: guest.fullName,
      groupName: guest.groupName,
      passesAssigned: guest.passesAssigned,
      rsvpStatus: guest.rsvpStatus,
      dietaryNotes: guest.dietaryNotes ?? '',
    },
  };
});

/**
 * Confirmación/rechazo de RSVP desde el micrositio público. Misma lógica de
 * acceso que getInvite: el código hace de credencial, sin cuenta de Firebase.
 */
export const submitRsvp = onCall({ region: 'us-central1', cors: true }, async (request) => {
  const { eventId, code, rsvpStatus, dietaryNotes } = request.data ?? {};

  if (typeof eventId !== 'string' || !eventId || typeof code !== 'string' || !code) {
    throw new HttpsError('invalid-argument', 'eventId y code son requeridos.');
  }
  if (!RSVP_STATUSES.includes(rsvpStatus)) {
    throw new HttpsError('invalid-argument', 'rsvpStatus debe ser "confirmed" o "declined".');
  }
  if (dietaryNotes !== undefined && typeof dietaryNotes !== 'string') {
    throw new HttpsError('invalid-argument', 'dietaryNotes debe ser texto.');
  }
  if (typeof dietaryNotes === 'string' && dietaryNotes.length > MAX_DIETARY_NOTES_LENGTH) {
    throw new HttpsError('invalid-argument', 'dietaryNotes es demasiado largo.');
  }

  const guestsSnap = await db
    .collection(`events/${eventId}/guests`)
    .where('inviteCode', '==', code)
    .limit(1)
    .get();
  if (guestsSnap.empty) {
    throw new HttpsError('not-found', 'No encontramos esta invitación.');
  }

  const notes = (dietaryNotes ?? '').trim();
  await guestsSnap.docs[0].ref.update({
    rsvpStatus,
    dietaryNotes: notes ? notes : admin.firestore.FieldValue.delete(),
  });

  return { success: true };
});

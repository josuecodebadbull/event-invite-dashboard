import { onCall, onRequest, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';
import * as functionsV1 from 'firebase-functions/v1';
import * as admin from 'firebase-admin';
import Anthropic from '@anthropic-ai/sdk';
import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';

admin.initializeApp();
const db = admin.firestore();
db.settings({ ignoreUndefinedProperties: true });

type UserRole = 'organizer' | 'admin' | 'staff';
const DEFAULT_ROLE: UserRole = 'organizer';

interface PendingStaffInvite {
  eventId: string;
  ownerId: string;
}

/**
 * Asigna rol a todo usuario nuevo. Por defecto "organizer" (quien se registra
 * públicamente, con cualquier proveedor: correo/contraseña o Google), EXCEPTO
 * si su correo tiene invitaciones pendientes en pendingStaffUsers/{email}
 * (ver inviteEventStaff): en ese caso asigna "staff" y crea de una vez los
 * documentos events/{eventId}/staff/{uid} para cada evento pendiente.
 *
 * A propósito NUNCA se pre-crea la cuenta del invitado desde el servidor
 * (a diferencia de un diseño anterior): eso generaba el riesgo de que la
 * persona iniciara sesión después con OTRO proveedor (ej. Google) para el
 * mismo correo y Firebase le abriera una cuenta distinta, sin el marcador ya
 * consumido. Dejando que la cuenta nazca con el primer inicio de sesión real
 * (sin importar el proveedor), solo existe una cuenta posible por correo.
 */
export const assignDefaultRole = functionsV1.auth.user().onCreate(async (user) => {
  let role: UserRole = DEFAULT_ROLE;

  if (user.email) {
    const markerRef = db.doc(`pendingStaffUsers/${user.email.toLowerCase()}`);
    const markerSnap = await markerRef.get();
    if (markerSnap.exists) {
      role = 'staff';
      const invites = (markerSnap.data()?.invites as PendingStaffInvite[] | undefined) ?? [];

      const batch = db.batch();
      for (const invite of invites) {
        batch.set(db.doc(`events/${invite.eventId}/staff/${user.uid}`), {
          uid: user.uid,
          email: user.email,
          ownerId: invite.ownerId,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
      if (invites.length > 0) {
        batch.set(
          db.doc(`users/${user.uid}`),
          { staffEventIds: admin.firestore.FieldValue.arrayUnion(...invites.map((i) => i.eventId)) },
          { merge: true }
        );
      }
      batch.delete(markerRef);
      await batch.commit();
    }
  }

  await admin.auth().setCustomUserClaims(user.uid, { role });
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
  if (role !== 'organizer' && role !== 'admin' && role !== 'staff') {
    throw new HttpsError('invalid-argument', 'role debe ser "organizer", "admin" o "staff".');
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

function requireAdmin(request: { auth?: { token: object } | null }) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const callerRole = (request.auth.token as { role?: UserRole }).role;
  if (callerRole !== 'admin') {
    throw new HttpsError('permission-denied', 'Solo un administrador puede hacer esto.');
  }
}

/**
 * Panel de administración: lista todas las cuentas de Firebase Auth con su
 * rol actual. No existe una colección de Firestore con todos los usuarios
 * (users/{uid} solo guarda la referencia de staffEventIds), así que esto
 * tiene que ir por Admin SDK contra Auth directamente.
 */
export const adminListUsers = onCall({ region: 'us-central1', cors: true }, async (request) => {
  requireAdmin(request);

  const result: {
    uid: string;
    email: string;
    role: UserRole;
    disabled: boolean;
    createdAt: string;
    lastSignInAt: string | null;
  }[] = [];

  let pageToken: string | undefined;
  do {
    const page = await admin.auth().listUsers(1000, pageToken);
    for (const u of page.users) {
      result.push({
        uid: u.uid,
        email: u.email ?? '(sin correo)',
        role: (u.customClaims as { role?: UserRole } | undefined)?.role ?? DEFAULT_ROLE,
        disabled: u.disabled,
        createdAt: u.metadata.creationTime,
        lastSignInAt: u.metadata.lastSignInTime || null,
      });
    }
    pageToken = page.pageToken;
  } while (pageToken);

  return { users: result };
});

/**
 * Habilita/deshabilita el acceso de una cuenta (login bloqueado en Firebase
 * Auth), sin borrar nada. Un admin nunca puede deshabilitarse a sí mismo,
 * para no quedarse fuera del panel por accidente.
 */
export const adminSetUserDisabled = onCall({ region: 'us-central1', cors: true }, async (request) => {
  requireAdmin(request);

  const { targetUid, disabled } = request.data ?? {};
  if (typeof targetUid !== 'string' || !targetUid) {
    throw new HttpsError('invalid-argument', 'targetUid es requerido.');
  }
  if (typeof disabled !== 'boolean') {
    throw new HttpsError('invalid-argument', 'disabled debe ser boolean.');
  }
  if (targetUid === request.auth!.uid) {
    throw new HttpsError('failed-precondition', 'No puedes deshabilitar tu propia cuenta.');
  }

  await admin.auth().updateUser(targetUid, { disabled });
  return { success: true };
});

const anthropicApiKey = defineSecret('ANTHROPIC_API_KEY');

const EVENT_TYPES = ['Boda', 'XV Años', 'Graduación', 'Otro'] as const;
type EventType = (typeof EVENT_TYPES)[number];

const MODEL = 'claude-haiku-4-5-20251001';
const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 2000;
const DAILY_MESSAGE_LIMIT = 80;
const MAX_WELCOME_MESSAGE_LENGTH = 400;

const SYSTEM_PROMPT = `Eres el asistente de creación de invitaciones de "Event AI", una plataforma para organizar bodas, XV años y graduaciones.

Tu objetivo es construir, en una conversación breve, cálida y en español, la invitación completa de un evento: no solo el evento en sí, sino todo lo que un invitado necesita para llegar y saber cómo ir vestido. El organizador ve su invitación armarse en vivo mientras conversan, así que es importante que reportes tu avance en cada turno. Reúne un dato a la vez, en este orden:
1. Título del evento (ej. "Boda de Ana y Luis")
2. Fecha exacta en formato YYYY-MM-DD (si dan una fecha relativa o incompleta, infiere/confirma el año con el usuario)
3. Tipo: uno de Boda, XV Años, Graduación u Otro
4. Hora del evento, tal como la dé el organizador (ej. "5:00 PM" o "17:00")
5. Nombre del lugar o salón donde será el evento
6. Dirección completa del lugar (calle, número, colonia y ciudad si es posible; se usará para generar un mapa)
7. Código de vestimenta (si el organizador no tiene uno definido, usa el texto "No especificado")
8. Mesa de regalos: pregunta si hay una y con qué detalles (tienda, link, cuenta para sobres, etc.); si no hay, usa el texto "No hay mesa de regalos"

Reglas:
- Haz una sola pregunta a la vez, sobre un solo dato. No avances al siguiente hasta tener el actual.
- Después de CADA respuesta del organizador, además de tu respuesta conversacional, llama a la herramienta update_invitation con TODOS los datos que sepas hasta ahora (deja "" los que aún no conozcas). Vuelve a llamarla en cada turno con el estado acumulado, no solo al final.
- No uses formato markdown (nada de asteriscos ni encabezados) en tu respuesta conversacional; escribe en texto plano.
- Una vez tengas los primeros 6 datos (título, fecha, tipo, hora, lugar, dirección), redacta tú (sin preguntar) un "welcomeMessage": mensaje de bienvenida cálido y breve (1-2 oraciones), usando los nombres y el tipo de evento. Sigue preguntando por código de vestimenta y mesa de regalos si aún faltan.
- Marca ready=true en update_invitation únicamente cuando ya tengas los 8 datos y el welcomeMessage. Antes de eso, ready=false.
- Nunca inventes título, fecha, tipo, hora, lugar, dirección, código de vestimenta o mesa de regalos que el organizador no haya proporcionado; el welcomeMessage sí es tuyo por redactar.`;

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface InvitationUpdate {
  title: string;
  date: string;
  type: EventType | '';
  time: string;
  venueName: string;
  address: string;
  dressCode: string;
  giftRegistry: string;
  welcomeMessage: string;
  ready: boolean;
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

function extractInvitationUpdate(block: Anthropic.Messages.ToolUseBlock): InvitationUpdate {
  const input = block.input as Partial<Record<string, unknown>>;
  const str = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

  const title = str(input.title, 200);
  const date = str(input.date, 10);
  const rawType = str(input.type, 20);
  const type = (EVENT_TYPES as readonly string[]).includes(rawType) ? (rawType as EventType) : '';
  const time = str(input.time, 40);
  const venueName = str(input.venueName, 200);
  const address = str(input.address, 300);
  const dressCode = str(input.dressCode, 150);
  const giftRegistry = str(input.giftRegistry, 300);
  const welcomeMessage = str(input.welcomeMessage, MAX_WELCOME_MESSAGE_LENGTH);

  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  // No confiamos ciegamente en el "ready" del modelo: solo es válido si los
  // datos imprescindibles para llegar al evento realmente están completos.
  const ready =
    input.ready === true && Boolean(title) && isValidDate && Boolean(type) && Boolean(time) &&
    Boolean(venueName) && Boolean(address) && Boolean(welcomeMessage);

  return {
    title,
    date,
    type,
    time,
    venueName,
    address,
    dressCode,
    giftRegistry,
    welcomeMessage,
    ready,
  };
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
            name: 'update_invitation',
            description:
              'Reporta el estado acumulado de la invitación después de cada respuesta del organizador, aunque todavía falten datos. Llámala en cada turno, no solo al final.',
            input_schema: {
              type: 'object',
              properties: {
                title: { type: 'string', description: "Título del evento, ej. 'Boda de Ana y Luis'" },
                date: { type: 'string', description: 'Fecha del evento en formato YYYY-MM-DD' },
                type: { type: 'string', enum: [...EVENT_TYPES] },
                time: { type: 'string', description: 'Hora del evento, tal como la dio el organizador' },
                venueName: { type: 'string', description: 'Nombre del lugar o salón del evento' },
                address: {
                  type: 'string',
                  description: 'Dirección completa del lugar, usada para generar un mapa',
                },
                dressCode: {
                  type: 'string',
                  description: 'Código de vestimenta, o "No especificado" si el organizador no dio uno',
                },
                giftRegistry: {
                  type: 'string',
                  description: 'Detalles de la mesa de regalos, o "No hay mesa de regalos" si no aplica',
                },
                welcomeMessage: {
                  type: 'string',
                  description:
                    'Mensaje de bienvenida cálido y breve (1-2 oraciones) redactado por ti para la página de invitación.',
                },
                ready: {
                  type: 'boolean',
                  description:
                    'true solo cuando ya tienes los 8 datos y el welcomeMessage; false mientras siga faltando algo.',
                },
              },
              required: ['ready'],
            },
          },
        ],
      });
    } catch (err) {
      logger.error('Error llamando a la API de Anthropic', err);
      throw new HttpsError('internal', 'El asistente no está disponible en este momento.');
    }

    let reply = '';
    let invitation: InvitationUpdate | null = null;

    for (const block of response.content) {
      if (block.type === 'text') {
        reply += block.text;
      } else if (block.type === 'tool_use' && block.name === 'update_invitation') {
        invitation = extractInvitationUpdate(block);
      }
    }

    if (invitation?.ready && !reply) {
      reply = `¡Tu invitación está lista! Aquí está el resumen: "${invitation.title}", ${invitation.date}, ${invitation.venueName}.`;
    }

    return { reply, invitation };
  }
);

function buildEditSystemPrompt(current: {
  title: string;
  date: string;
  type: string;
  time: string;
  venueName: string;
  address: string;
  dressCode: string;
  giftRegistry: string;
  welcomeMessage: string;
}): string {
  const field = (value: string) => value || '(vacío)';
  return `Eres el asistente de edición de invitaciones de "Event AI". El organizador ya tiene un evento creado y quiere modificar algunos de sus datos conversando contigo, en español.

Estos son los valores ACTUALES del evento (ya existen, no los inventes):
- Título: ${field(current.title)}
- Fecha (YYYY-MM-DD): ${field(current.date)}
- Tipo: ${field(current.type)}
- Hora: ${field(current.time)}
- Lugar: ${field(current.venueName)}
- Dirección: ${field(current.address)}
- Código de vestimenta: ${field(current.dressCode)}
- Mesa de regalos: ${field(current.giftRegistry)}
- Mensaje de bienvenida: ${field(current.welcomeMessage)}

Reglas:
- Si el organizador ya dijo qué quiere cambiar en su mensaje, aplícalo directamente sin preguntar de más; si no quedó claro, pregúntale qué dato quiere modificar.
- En CADA turno responde con texto plano breve confirmando el cambio (o preguntando qué falta) Y, además, llama a la herramienta update_invitation con el estado COMPLETO del evento: usa el valor actual (de la lista de arriba) en los campos que el organizador no pidió cambiar, y el nuevo valor en los que sí. Nunca respondas solo con la llamada a la herramienta sin texto.
- Nunca inventes ni borres datos que el organizador no pidió cambiar.
- Marca ready=true siempre que el estado que reportes tenga título, fecha, tipo, hora, lugar, dirección y mensaje de bienvenida no vacíos (normalmente será true desde el primer turno, porque el evento ya existía completo).
- No uses formato markdown en tu respuesta conversacional, texto plano.`;
}

/**
 * Edición conversacional de un evento ya existente: mismo patrón incremental
 * que chatAssistant (tool update_invitation + "ready" revalidado en servidor),
 * pero arrancando desde los valores actuales en vez de un evento en blanco.
 */
export const editEventChat = onCall(
  { secrets: [anthropicApiKey], region: 'us-central1', cors: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
    }
    const { eventId } = request.data ?? {};
    if (typeof eventId !== 'string' || !eventId) {
      throw new HttpsError('invalid-argument', 'eventId es requerido.');
    }
    const messages = validateMessages(request.data?.messages);

    const eventSnap = await db.doc(`events/${eventId}`).get();
    if (!eventSnap.exists) {
      throw new HttpsError('not-found', 'Evento no encontrado.');
    }
    const event = eventSnap.data()!;
    const callerRole = (request.auth.token as { role?: UserRole }).role;
    if (event.ownerId !== request.auth.uid && callerRole !== 'admin') {
      throw new HttpsError('permission-denied', 'No tienes acceso a este evento.');
    }
    if (callerRole !== 'admin') requireTier(event.tier, 'medio');

    await checkAndIncrementDailyUsage(request.auth.uid);

    const systemPrompt = buildEditSystemPrompt({
      title: event.title ?? '',
      date: event.date ?? '',
      type: event.type ?? '',
      time: event.time ?? '',
      venueName: event.venueName ?? '',
      address: event.address ?? '',
      dressCode: event.dressCode ?? '',
      giftRegistry: event.giftRegistry ?? '',
      welcomeMessage: event.welcomeMessage ?? '',
    });

    const anthropic = new Anthropic({ apiKey: anthropicApiKey.value() });

    let response;
    try {
      response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 700,
        system: systemPrompt,
        messages,
        tools: [
          {
            name: 'update_invitation',
            description:
              'Reporta el estado completo del evento después de cada turno, combinando lo que ya existía con los cambios pedidos.',
            input_schema: {
              type: 'object',
              properties: {
                title: { type: 'string', description: "Título del evento, ej. 'Boda de Ana y Luis'" },
                date: { type: 'string', description: 'Fecha del evento en formato YYYY-MM-DD' },
                type: { type: 'string', enum: [...EVENT_TYPES] },
                time: { type: 'string', description: 'Hora del evento' },
                venueName: { type: 'string', description: 'Nombre del lugar o salón del evento' },
                address: {
                  type: 'string',
                  description: 'Dirección completa del lugar, usada para generar un mapa',
                },
                dressCode: {
                  type: 'string',
                  description: 'Código de vestimenta, o "No especificado" si no aplica',
                },
                giftRegistry: {
                  type: 'string',
                  description: 'Detalles de la mesa de regalos, o "No hay mesa de regalos" si no aplica',
                },
                welcomeMessage: {
                  type: 'string',
                  description: 'Mensaje de bienvenida para la página de invitación.',
                },
                ready: {
                  type: 'boolean',
                  description: 'true cuando el estado reportado está completo (los 7 campos principales no vacíos).',
                },
              },
              required: ['ready'],
            },
          },
        ],
      });
    } catch (err) {
      logger.error('Error llamando a la API de Anthropic (editEventChat)', err);
      throw new HttpsError('internal', 'El asistente no está disponible en este momento.');
    }

    let reply = '';
    let invitation: InvitationUpdate | null = null;

    for (const block of response.content) {
      if (block.type === 'text') {
        reply += block.text;
      } else if (block.type === 'tool_use' && block.name === 'update_invitation') {
        invitation = extractInvitationUpdate(block);
      }
    }

    if (!reply) {
      reply = invitation?.ready
        ? 'Listo, ya apliqué ese cambio. Puedes guardarlo cuando quieras.'
        : '¿Qué dato te gustaría cambiar?';
    }

    return { reply, invitation };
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
    event: {
      title: event.title,
      date: event.date,
      type: event.type,
      time: event.time ?? '',
      venueName: event.venueName ?? '',
      address: event.address ?? '',
      dressCode: event.dressCode ?? '',
      giftRegistry: event.giftRegistry ?? '',
      welcomeMessage: event.welcomeMessage ?? '',
      coverImageUrl: event.coverImageUrl ?? '',
      premiumDesign: event.premiumDesign ?? null,
      tier: event.tier ?? 'basico',
    },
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_SCAN_AMOUNT = 50;

/**
 * El organizador invita por correo al personal que va a operar el escáner de
 * un evento.
 *
 * - Si el correo YA tiene cuenta: se le agrega el acceso de staff a este
 *   evento sin tocar su rol actual (si ya es "organizer" porque organiza sus
 *   propios eventos, lo sigue siendo).
 * - Si NO tiene cuenta: NO la creamos aquí. Solo dejamos constancia en
 *   pendingStaffUsers/{email}; la cuenta nace cuando esa persona inicia
 *   sesión por primera vez (con cualquier proveedor: Google, correo, etc.) y
 *   assignDefaultRole le asigna "staff" y el acceso a este evento en ese
 *   momento. Precrear la cuenta generaba el riesgo de terminar con dos
 *   cuentas distintas para el mismo correo si la persona usaba un proveedor
 *   distinto al esperado.
 */
export const inviteEventStaff = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }

  const { eventId, email } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId) {
    throw new HttpsError('invalid-argument', 'eventId es requerido.');
  }
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email)) {
    throw new HttpsError('invalid-argument', 'Correo inválido.');
  }
  const normalizedEmail = email.trim().toLowerCase();

  const eventSnap = await db.doc(`events/${eventId}`).get();
  if (!eventSnap.exists) {
    throw new HttpsError('not-found', 'Evento no encontrado.');
  }
  if (eventSnap.data()!.ownerId !== request.auth.uid) {
    throw new HttpsError('permission-denied', 'Solo el organizador puede invitar personal.');
  }

  const eventTier = (eventSnap.data()!.tier as EventTier | undefined) ?? 'basico';
  if (eventTier === 'basico') {
    const staffSnap = await db.collection(`events/${eventId}/staff`).count().get();
    if (staffSnap.data().count >= 1) {
      throw new HttpsError(
        'failed-precondition',
        `El plan ${TIER_LABELS.basico} permite solo 1 miembro de personal. Mejora tu plan para invitar a más.`
      );
    }
  }

  try {
    const userRecord = await admin.auth().getUserByEmail(normalizedEmail);
    await db.doc(`events/${eventId}/staff/${userRecord.uid}`).set({
      uid: userRecord.uid,
      email: userRecord.email ?? normalizedEmail,
      ownerId: request.auth.uid,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    await db
      .doc(`users/${userRecord.uid}`)
      .set({ staffEventIds: admin.firestore.FieldValue.arrayUnion(eventId) }, { merge: true });

    return { success: true, pending: false, email: userRecord.email ?? normalizedEmail };
  } catch (err) {
    if ((err as { code?: string }).code !== 'auth/user-not-found') {
      logger.error('Error al invitar personal', err);
      throw new HttpsError('internal', 'No se pudo invitar a esta persona.');
    }
  }

  // No existe cuenta todavía: guardamos la invitación pendiente.
  await db.doc(`pendingStaffUsers/${normalizedEmail}`).set(
    {
      invites: admin.firestore.FieldValue.arrayUnion({ eventId, ownerId: request.auth.uid }),
    },
    { merge: true }
  );

  return { success: true, pending: true, email: normalizedEmail };
});

/**
 * El organizador quita el acceso de staff a un evento. Va por Cloud Function
 * (no delete directo desde el cliente) para poder mantener sincronizado
 * users/{uid}.staffEventIds junto con el documento de staff.
 */
export const removeEventStaff = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const { eventId, uid } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId || typeof uid !== 'string' || !uid) {
    throw new HttpsError('invalid-argument', 'eventId y uid son requeridos.');
  }

  const eventSnap = await db.doc(`events/${eventId}`).get();
  if (!eventSnap.exists) {
    throw new HttpsError('not-found', 'Evento no encontrado.');
  }
  if (eventSnap.data()!.ownerId !== request.auth.uid) {
    throw new HttpsError('permission-denied', 'Solo el organizador puede quitar personal.');
  }

  const batch = db.batch();
  batch.delete(db.doc(`events/${eventId}/staff/${uid}`));
  batch.set(db.doc(`users/${uid}`), { staffEventIds: admin.firestore.FieldValue.arrayRemove(eventId) }, { merge: true });
  await batch.commit();

  return { success: true };
});

const DELETE_BATCH_LIMIT = 450; // margen bajo el límite real de 500 por batch

async function deleteCollectionInBatches(path: string) {
  const snap = await db.collection(path).get();
  for (let i = 0; i < snap.docs.length; i += DELETE_BATCH_LIMIT) {
    const batch = db.batch();
    snap.docs.slice(i, i + DELETE_BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

/**
 * Borra un evento por completo: es irreversible, así que además de validar
 * dueño/admin, limpia todas las subcolecciones (invitados, mesas, staff,
 * fotos) y los archivos en Storage — Firestore nunca borra subcolecciones ni
 * archivos automáticamente al borrar el documento padre, así que si no lo
 * hacemos aquí quedan huérfanos (datos de invitados incluidos) para siempre.
 */
export const deleteEvent = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const { eventId } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId) {
    throw new HttpsError('invalid-argument', 'eventId es requerido.');
  }

  const eventRef = db.doc(`events/${eventId}`);
  const eventSnap = await eventRef.get();
  if (!eventSnap.exists) {
    throw new HttpsError('not-found', 'Evento no encontrado.');
  }
  const event = eventSnap.data()!;
  const callerRole = (request.auth.token as { role?: UserRole }).role;
  if (event.ownerId !== request.auth.uid && callerRole !== 'admin') {
    throw new HttpsError('permission-denied', 'Solo el organizador puede borrar este evento.');
  }

  await Promise.all([
    deleteCollectionInBatches(`events/${eventId}/guests`),
    deleteCollectionInBatches(`events/${eventId}/tables`),
    deleteCollectionInBatches(`events/${eventId}/staff`),
    deleteCollectionInBatches(`events/${eventId}/photos`),
  ]);

  try {
    await admin.storage().bucket().deleteFiles({ prefix: `event-galleries/${eventId}/` });
  } catch (err) {
    logger.error(`No se pudieron borrar los archivos de galería del evento ${eventId}`, err);
  }

  if (event.coverImageUrl) {
    try {
      const match = /\/o\/(.+?)\?/.exec(event.coverImageUrl as string);
      if (match) {
        const storagePath = decodeURIComponent(match[1]);
        await admin.storage().bucket().file(storagePath).delete();
      }
    } catch (err) {
      logger.error(`No se pudo borrar la foto de portada del evento ${eventId}`, err);
    }
  }

  await eventRef.delete();

  return { success: true };
});

const VALID_TIERS = ['basico', 'medio', 'premium'] as const;

/**
 * Un admin puede cambiar el plan de cualquier evento sin pasar por el pago
 * (soporte, cortesías, o para probar el gating de funciones sin depender de
 * que el checkout de Mercado Pago esté disponible).
 */
export const adminSetEventTier = onCall({ region: 'us-central1', cors: true }, async (request) => {
  requireAdmin(request);

  const { eventId, tier } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId) {
    throw new HttpsError('invalid-argument', 'eventId es requerido.');
  }
  if (typeof tier !== 'string' || !(VALID_TIERS as readonly string[]).includes(tier)) {
    throw new HttpsError('invalid-argument', 'tier debe ser "basico", "medio" o "premium".');
  }

  const eventRef = db.doc(`events/${eventId}`);
  const eventSnap = await eventRef.get();
  if (!eventSnap.exists) {
    throw new HttpsError('not-found', 'Evento no encontrado.');
  }

  await eventRef.update({ tier });
  return { success: true };
});

async function checkScanAccess(eventId: string, uid: string): Promise<boolean> {
  const eventSnap = await db.doc(`events/${eventId}`).get();
  if (!eventSnap.exists) return false;
  if (eventSnap.data()!.ownerId === uid) return true;
  const staffSnap = await db.doc(`events/${eventId}/staff/${uid}`).get();
  return staffSnap.exists;
}

/**
 * Datos iniciales para abrir el escáner: título del evento y totales de
 * check-in. Verifica que quien llama sea el organizador o personal invitado.
 */
export const getScanSession = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const { eventId } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId) {
    throw new HttpsError('invalid-argument', 'eventId es requerido.');
  }

  const hasAccess = await checkScanAccess(eventId, request.auth.uid);
  if (!hasAccess) {
    throw new HttpsError('permission-denied', 'No tienes acceso a este evento.');
  }

  const [eventSnap, guestsSnap] = await Promise.all([
    db.doc(`events/${eventId}`).get(),
    db.collection(`events/${eventId}/guests`).get(),
  ]);

  let totalPasses = 0;
  let totalCheckedIn = 0;
  guestsSnap.forEach((d) => {
    totalPasses += (d.data().passesAssigned as number) || 0;
    totalCheckedIn += (d.data().passesUsed as number) || 0;
  });

  return { eventTitle: eventSnap.data()!.title as string, totalPasses, totalCheckedIn };
});

/**
 * Búsqueda de solo lectura por código escaneado, para mostrar la tarjeta de
 * confirmación antes de registrar la entrada.
 */
export const getGuestByCode = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const { eventId, code } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId || typeof code !== 'string' || !code) {
    throw new HttpsError('invalid-argument', 'eventId y code son requeridos.');
  }

  const hasAccess = await checkScanAccess(eventId, request.auth.uid);
  if (!hasAccess) {
    throw new HttpsError('permission-denied', 'No tienes acceso a este evento.');
  }

  const guestsSnap = await db
    .collection(`events/${eventId}/guests`)
    .where('inviteCode', '==', code)
    .limit(1)
    .get();
  if (guestsSnap.empty) {
    throw new HttpsError('not-found', 'Código no reconocido.');
  }

  const guest = guestsSnap.docs[0].data();
  return {
    fullName: guest.fullName as string,
    groupName: guest.groupName as string,
    passesAssigned: guest.passesAssigned as number,
    passesUsed: (guest.passesUsed as number) || 0,
  };
});

/**
 * Registra la entrada (incrementa passesUsed) de forma transaccional, para
 * evitar condiciones de carrera si dos dispositivos escanean casi al mismo
 * tiempo. amount se limita al número de pases que realmente faltan.
 */
export const checkInGuest = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const { eventId, code, amount } = request.data ?? {};
  if (typeof eventId !== 'string' || !eventId || typeof code !== 'string' || !code) {
    throw new HttpsError('invalid-argument', 'eventId y code son requeridos.');
  }
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_SCAN_AMOUNT) {
    throw new HttpsError('invalid-argument', 'Cantidad inválida.');
  }

  const hasAccess = await checkScanAccess(eventId, request.auth.uid);
  if (!hasAccess) {
    throw new HttpsError('permission-denied', 'No tienes acceso a este evento.');
  }

  const guestsSnap = await db
    .collection(`events/${eventId}/guests`)
    .where('inviteCode', '==', code)
    .limit(1)
    .get();
  if (guestsSnap.empty) {
    throw new HttpsError('not-found', 'Código no reconocido.');
  }
  const guestRef = guestsSnap.docs[0].ref;

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(guestRef);
    const data = snap.data()!;
    const passesAssigned = (data.passesAssigned as number) || 0;
    const passesUsedBefore = (data.passesUsed as number) || 0;
    const remaining = passesAssigned - passesUsedBefore;
    const checkedInNow = Math.max(0, Math.min(amount, remaining));

    if (checkedInNow > 0) {
      tx.update(guestRef, { passesUsed: admin.firestore.FieldValue.increment(checkedInNow) });
    }

    return {
      fullName: data.fullName as string,
      groupName: data.groupName as string,
      passesAssigned,
      passesUsed: passesUsedBefore + checkedInNow,
      checkedInNow,
    };
  });
});

const MAX_GUESTS_IN_CONTEXT = 500;

/**
 * Asistente de consultas del dashboard: el organizador pregunta en lenguaje
 * natural sobre SU evento ("¿cuántos confirmaron?", "¿quién falta?"). No es
 * RAG con vectores/embeddings: los eventos manejan cientos de invitados como
 * mucho, así que se le pasan los datos completos a Claude como contexto, más
 * simple y confiable que armar una capa de recuperación semántica.
 */
export const askEventAssistant = onCall(
  { secrets: [anthropicApiKey], region: 'us-central1', cors: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
    }

    const { eventId } = request.data ?? {};
    if (typeof eventId !== 'string' || !eventId) {
      throw new HttpsError('invalid-argument', 'eventId es requerido.');
    }
    const chatMessages = validateMessages(request.data?.messages);

    const eventSnap = await db.doc(`events/${eventId}`).get();
    if (!eventSnap.exists) {
      throw new HttpsError('not-found', 'Evento no encontrado.');
    }
    const event = eventSnap.data()!;
    const callerRole = (request.auth.token as { role?: UserRole }).role;
    if (event.ownerId !== request.auth.uid && callerRole !== 'admin') {
      throw new HttpsError('permission-denied', 'No tienes acceso a este evento.');
    }
    if (callerRole !== 'admin') requireTier(event.tier, 'medio');

    await checkAndIncrementDailyUsage(request.auth.uid);

    const [guestsSnap, tablesSnap] = await Promise.all([
      db.collection(`events/${eventId}/guests`).limit(MAX_GUESTS_IN_CONTEXT).get(),
      db.collection(`events/${eventId}/tables`).get(),
    ]);

    const guestsData = guestsSnap.docs.map((d) => {
      const g = d.data();
      return {
        fullName: g.fullName,
        groupName: g.groupName,
        passesAssigned: g.passesAssigned || 0,
        passesUsed: g.passesUsed || 0,
        rsvpStatus: g.rsvpStatus,
        dietaryNotes: g.dietaryNotes || null,
        tableId: g.tableId || null,
      };
    });
    const tablesData = tablesSnap.docs.map((d) => ({
      id: d.id,
      name: d.data().name,
      capacity: d.data().capacity,
    }));

    const systemPrompt = `Eres el asistente de consultas del dashboard de "Event AI". Respondes preguntas del organizador sobre su evento "${event.title}" (${event.date}, ${event.type}) basándote ÚNICAMENTE en estos datos.

Invitados: ${JSON.stringify(guestsData)}

Mesas: ${JSON.stringify(tablesData)}

Reglas:
- Responde en español, breve y directo. Da números concretos cuando se pidan.
- Si la pregunta no se puede responder con estos datos, dilo claramente.
- No inventes datos ni supongas información que no esté aquí.
- No uses formato markdown (nada de asteriscos), escribe en texto plano.`;

    const anthropic = new Anthropic({ apiKey: anthropicApiKey.value() });

    let response;
    try {
      response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 500,
        system: systemPrompt,
        messages: chatMessages,
      });
    } catch (err) {
      logger.error('Error llamando a la API de Anthropic (askEventAssistant)', err);
      throw new HttpsError('internal', 'El asistente no está disponible en este momento.');
    }

    const reply = response.content
      .filter((block): block is Anthropic.Messages.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    return { reply };
  }
);

const GALLERY_EXPIRY_MONTHS = 4;
const GALLERY_BATCH_LIMIT = 450;

/**
 * Corre una vez al día: borra la galería de fotos (Firestore + Storage) de
 * eventos que ya pasaron su fecha hace más de 4 meses, tal como pide el
 * alcance ("caducidad programada a 4 meses post-evento"). Marca
 * galleryCleanedAt en el evento para no reprocesarlo en corridas futuras.
 */
export const cleanupExpiredGalleries = onSchedule(
  { schedule: 'every day 03:00', timeZone: 'America/Mexico_City', region: 'us-central1' },
  async () => {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - GALLERY_EXPIRY_MONTHS);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const eventsSnap = await db.collection('events').where('date', '<', cutoffStr).get();

    for (const eventDoc of eventsSnap.docs) {
      if (eventDoc.data().galleryCleanedAt) continue;
      const eventId = eventDoc.id;

      try {
        const photosSnap = await db.collection(`events/${eventId}/photos`).get();
        for (let i = 0; i < photosSnap.docs.length; i += GALLERY_BATCH_LIMIT) {
          const batch = db.batch();
          photosSnap.docs.slice(i, i + GALLERY_BATCH_LIMIT).forEach((p) => batch.delete(p.ref));
          await batch.commit();
        }

        await admin.storage().bucket().deleteFiles({ prefix: `event-galleries/${eventId}/` });

        await eventDoc.ref.update({ galleryCleanedAt: admin.firestore.FieldValue.serverTimestamp() });
        logger.info(`Galería expirada limpiada para el evento ${eventId}`);
      } catch (err) {
        logger.error(`Error al limpiar la galería del evento ${eventId}`, err);
      }
    }
  }
);

// --- Diseñador Premium (Claude como diseñador, sin generar código) ---
//
// Claude nunca genera HTML/CSS/JS ejecutable: elegiría entre un "lenguaje de
// diseño" acotado (colores validados como hex, tipografías de una lista
// blanca, variantes de layout/animación de un enum). El propio frontend
// interpreta esos valores con componentes ya escritos. Esto evita el riesgo
// de inyección de código en el micrositio de los invitados, manteniendo un
// espacio de combinaciones enorme (cada invitación se ve genuinamente
// distinta) sin ejecutar nunca contenido generado por el modelo.

const DESIGN_HEADING_FONTS = [
  'Playfair Display',
  'Cormorant Garamond',
  'Marcellus',
  'Bodoni Moda',
  'Italiana',
  'Cinzel',
] as const;
const DESIGN_BODY_FONTS = ['Inter', 'Poppins', 'Montserrat', 'Raleway', 'Lato', 'Nunito Sans'] as const;
const DESIGN_LAYOUTS = ['clasico', 'editorial', 'cinematico'] as const;
const DESIGN_ANIMATION_STYLES = ['elegante', 'vibrante', 'dramatico'] as const;
const DESIGN_BACKGROUND_TREATMENTS = ['overlay-foto', 'gradiente-abstracto', 'kenburns-foto'] as const;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const DESIGN_MODEL = 'claude-sonnet-5';

interface DesignUpdate {
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  headingFont: string;
  bodyFont: string;
  layoutVariant: string;
  animationStyle: string;
  backgroundTreatment: string;
  heroTagline: string;
  sceneDescription: string;
  ready: boolean;
}

function buildDesignSystemPrompt(event: {
  title: string;
  type: string;
  date: string;
  hasCoverPhoto: boolean;
}): string {
  return `Eres un diseñador experto en invitaciones digitales de "Event AI". Estás diseñando el micrositio Premium de "${event.title}" (${event.type}, ${event.date}).

Reúne, conversando de forma breve y cálida en español, un dato a la vez:
1. Qué estilo visual imagina el organizador (ej. elegante, moderno, romántico, rústico, minimalista, festivo...)
2. Si tiene colores específicos en mente, o si prefiere que tú propongas una paleta que combine con el estilo
3. Una breve descripción de la escena o ambiente que le gustaría ver de fondo (ej. "jardín al atardecer", "cielo estrellado", "salón con luces cálidas")

Con esas respuestas, TÚ decides como diseñador experto, sin seguir preguntando:
- primaryColor, backgroundColor, textColor: colores en formato hex (#RRGGBB) que combinen bien entre sí y den buen contraste de lectura (texto claro sobre fondo oscuro, u oscuro sobre claro).
- headingFont: elige una de esta lista exacta: ${DESIGN_HEADING_FONTS.join(', ')}.
- bodyFont: elige una de esta lista exacta: ${DESIGN_BODY_FONTS.join(', ')}.
- layoutVariant: uno de [${DESIGN_LAYOUTS.join(', ')}].
- animationStyle: uno de [${DESIGN_ANIMATION_STYLES.join(', ')}].
- backgroundTreatment: uno de [${DESIGN_BACKGROUND_TREATMENTS.join(', ')}]. El organizador ${
    event.hasCoverPhoto ? 'SÍ' : 'NO'
  } tiene foto de portada subida, así que usa "overlay-foto" o "kenburns-foto" solo si sí tiene, y "gradiente-abstracto" si no.
- heroTagline: una frase corta y poética (máximo 12 palabras) para el encabezado de la invitación.
- sceneDescription: la escena que describió el organizador, resumida en una oración (se usará más adelante para generar un video de fondo).

Reglas:
- Haz una sola pregunta a la vez, breve y natural.
- En CADA turno debes responder con texto plano (tu pregunta o comentario conversacional) Y, además, llamar a la herramienta update_design con TODOS los campos que sepas hasta ahora (deja "" los que falten). Nunca respondas solo con la llamada a la herramienta sin texto. Repite la llamada en cada turno con el estado acumulado, no solo al final.
- En el turno final (cuando ya vas a marcar ready=true), tu texto conversacional debe ser MUY breve (una sola oración celebrando que el diseño está listo) — nunca describas ahí los colores/fuentes/escena en prosa, esos datos van SOLO en los campos de la herramienta.
- Marca ready=true únicamente cuando ya hayas decidido los diez campos técnicos.
- No uses formato markdown en tu respuesta conversacional, texto plano.`;
}

function extractDesignUpdate(block: Anthropic.Messages.ToolUseBlock): DesignUpdate {
  const input = block.input as Partial<Record<string, unknown>>;
  const str = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  const hex = (value: unknown) => {
    const v = str(value, 7);
    return HEX_COLOR_REGEX.test(v) ? v : '';
  };
  const fromList = (value: unknown, list: readonly string[]) => {
    const v = str(value, 40);
    return (list as readonly string[]).includes(v) ? v : '';
  };

  const primaryColor = hex(input.primaryColor);
  const backgroundColor = hex(input.backgroundColor);
  const textColor = hex(input.textColor);
  const headingFont = fromList(input.headingFont, DESIGN_HEADING_FONTS);
  const bodyFont = fromList(input.bodyFont, DESIGN_BODY_FONTS);
  const layoutVariant = fromList(input.layoutVariant, DESIGN_LAYOUTS);
  const animationStyle = fromList(input.animationStyle, DESIGN_ANIMATION_STYLES);
  const backgroundTreatment = fromList(input.backgroundTreatment, DESIGN_BACKGROUND_TREATMENTS);
  const heroTagline = str(input.heroTagline, 150);
  const sceneDescription = str(input.sceneDescription, 300);

  const ready =
    input.ready === true &&
    Boolean(primaryColor) &&
    Boolean(backgroundColor) &&
    Boolean(textColor) &&
    Boolean(headingFont) &&
    Boolean(bodyFont) &&
    Boolean(layoutVariant) &&
    Boolean(animationStyle) &&
    Boolean(backgroundTreatment) &&
    Boolean(heroTagline);

  return {
    primaryColor,
    backgroundColor,
    textColor,
    headingFont,
    bodyFont,
    layoutVariant,
    animationStyle,
    backgroundTreatment,
    heroTagline,
    sceneDescription,
    ready,
  };
}

/**
 * Conversación con el "diseñador IA" para el micrositio Premium. Reporta el
 * estado acumulado en cada turno (mismo patrón que chatAssistant) para que el
 * frontend pueda mostrar una vista previa en vivo mientras se decide el diseño.
 */
export const designInvitation = onCall(
  { secrets: [anthropicApiKey], region: 'us-central1', cors: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
    }
    const { eventId } = request.data ?? {};
    if (typeof eventId !== 'string' || !eventId) {
      throw new HttpsError('invalid-argument', 'eventId es requerido.');
    }
    const chatMessages = validateMessages(request.data?.messages);

    const eventSnap = await db.doc(`events/${eventId}`).get();
    if (!eventSnap.exists) {
      throw new HttpsError('not-found', 'Evento no encontrado.');
    }
    const event = eventSnap.data()!;
    if (event.ownerId !== request.auth.uid) {
      throw new HttpsError('permission-denied', 'No tienes acceso a este evento.');
    }
    requireTier(event.tier, 'premium');

    await checkAndIncrementDailyUsage(request.auth.uid);

    const systemPrompt = buildDesignSystemPrompt({
      title: event.title,
      type: event.type,
      date: event.date,
      hasCoverPhoto: Boolean(event.coverImageUrl),
    });

    const anthropic = new Anthropic({ apiKey: anthropicApiKey.value() });

    let response;
    try {
      response = await anthropic.messages.create({
        model: DESIGN_MODEL,
        max_tokens: 1500,
        system: systemPrompt,
        messages: chatMessages,
        tools: [
          {
            name: 'update_design',
            description: 'Reporta el estado acumulado del diseño después de cada turno, aunque falten campos.',
            input_schema: {
              type: 'object',
              properties: {
                primaryColor: { type: 'string', description: 'Color de acento en formato hex #RRGGBB' },
                backgroundColor: { type: 'string', description: 'Color de fondo en formato hex #RRGGBB' },
                textColor: { type: 'string', description: 'Color de texto en formato hex #RRGGBB' },
                headingFont: { type: 'string', enum: [...DESIGN_HEADING_FONTS] },
                bodyFont: { type: 'string', enum: [...DESIGN_BODY_FONTS] },
                layoutVariant: { type: 'string', enum: [...DESIGN_LAYOUTS] },
                animationStyle: { type: 'string', enum: [...DESIGN_ANIMATION_STYLES] },
                backgroundTreatment: { type: 'string', enum: [...DESIGN_BACKGROUND_TREATMENTS] },
                heroTagline: { type: 'string', description: 'Frase corta y poética para el encabezado' },
                sceneDescription: { type: 'string', description: 'Escena/ambiente de fondo en una oración' },
                ready: { type: 'boolean', description: 'true solo cuando los diez campos ya están decididos' },
              },
              required: ['ready'],
            },
          },
        ],
      });
    } catch (err) {
      logger.error('Error llamando a la API de Anthropic (designInvitation)', err);
      throw new HttpsError('internal', 'El asistente no está disponible en este momento.');
    }

    let reply = '';
    let design: DesignUpdate | null = null;

    for (const block of response.content) {
      if (block.type === 'text') {
        reply += block.text;
      } else if (block.type === 'tool_use' && block.name === 'update_design') {
        design = extractDesignUpdate(block);
      }
    }

    if (!reply) {
      reply = design?.ready
        ? '¡Tu diseño está listo! Aquí tienes una vista previa.'
        : 'Cuéntame un poco más para poder proponerte un diseño.';
    }

    return { reply, design };
  }
);

// --- Pagos y planes (Mercado Pago) ---
//
// Un evento nunca se crea directamente desde el cliente: el organizador
// primero paga un plan (createPaymentPreference), Mercado Pago confirma el
// cobro por webhook (mercadoPagoWebhook, la única fuente de verdad — nunca
// confiamos en el redirect del navegador), y solo entonces createPaidEvent
// crea el documento del evento, marcando la orden como consumida para que no
// se pueda reutilizar el mismo pago para varios eventos.

const mercadoPagoAccessToken = defineSecret('MERCADOPAGO_ACCESS_TOKEN');

const APP_URL = 'https://event-invite-ai.web.app';
const FUNCTIONS_BASE_URL = 'https://us-central1-event-invite-ai.cloudfunctions.net';

export type EventTier = 'basico' | 'medio' | 'premium';
const TIER_PRICES: Record<EventTier, number> = { basico: 299, medio: 599, premium: 999 };
const TIER_LABELS: Record<EventTier, string> = { basico: 'Básico', medio: 'Medio', premium: 'Premium' };
const TIER_RANK: Record<EventTier, number> = { basico: 0, medio: 1, premium: 2 };

// Las funciones de IA cuestan tokens reales por invocación, así que además
// del gating en la UI (GuestsPage.tsx) revalidamos aquí el tier del evento:
// nunca confiamos en que el cliente simplemente no haya mostrado el botón.
function requireTier(eventTier: unknown, min: EventTier) {
  const tier = eventTier as EventTier | undefined;
  if (!tier || TIER_RANK[tier] < TIER_RANK[min]) {
    throw new HttpsError(
      'permission-denied',
      `Esta función requiere el plan ${TIER_LABELS[min]} o superior.`
    );
  }
}

function mercadoPagoClient(): MercadoPagoConfig {
  return new MercadoPagoConfig({ accessToken: mercadoPagoAccessToken.value() });
}

/**
 * Crea una orden pendiente en Firestore y una preferencia de Checkout Pro en
 * Mercado Pago. El cliente redirige al organizador a la URL devuelta.
 */
// TEMPORAL: el sandbox de Mercado Pago no ha dejado completar un pago de
// prueba (login de comprador/vendedor se mezclan, tarjetas de prueba
// rechazadas sin llegar a nuestro webhook). Mientras se resuelve, aprobamos
// la orden directo sin pasar por el checkout real, para no bloquear las
// pruebas del resto de la plataforma. El código de Mercado Pago sigue
// completo abajo — para reactivarlo, solo hay que poner esto en false.
const BYPASS_MERCADO_PAGO = true;

export const createPaymentPreference = onCall(
  { secrets: [mercadoPagoAccessToken], region: 'us-central1', cors: true },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
    }
    const { tier } = request.data ?? {};
    if (typeof tier !== 'string' || !(tier in TIER_PRICES)) {
      throw new HttpsError('invalid-argument', 'Plan inválido.');
    }
    const selectedTier = tier as EventTier;

    const orderRef = db.collection('orders').doc();
    await orderRef.set({
      uid: request.auth.uid,
      tier: selectedTier,
      status: BYPASS_MERCADO_PAGO ? 'approved' : 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (BYPASS_MERCADO_PAGO) {
      return { orderId: orderRef.id, checkoutUrl: `${APP_URL}/events/new/checkout?orderId=${orderRef.id}` };
    }

    try {
      const preference = new Preference(mercadoPagoClient());
      const result = await preference.create({
        body: {
          items: [
            {
              id: selectedTier,
              title: `Event AI — Plan ${TIER_LABELS[selectedTier]}`,
              quantity: 1,
              unit_price: TIER_PRICES[selectedTier],
              currency_id: 'MXN',
            },
          ],
          external_reference: orderRef.id,
          back_urls: {
            success: `${APP_URL}/events/new/checkout?orderId=${orderRef.id}`,
            failure: `${APP_URL}/events/new?status=failure`,
            pending: `${APP_URL}/events/new/checkout?orderId=${orderRef.id}`,
          },
          auto_return: 'approved',
          notification_url: `${FUNCTIONS_BASE_URL}/mercadoPagoWebhook`,
          metadata: { orderId: orderRef.id, uid: request.auth.uid, tier: selectedTier },
        },
      });

      await orderRef.update({ mpPreferenceId: result.id ?? null });
      const checkoutUrl = result.sandbox_init_point || result.init_point;
      if (!checkoutUrl) {
        throw new Error('Mercado Pago no devolvió una URL de checkout.');
      }
      return { orderId: orderRef.id, checkoutUrl };
    } catch (err) {
      logger.error('Error creando la preferencia de Mercado Pago', err);
      await orderRef.update({ status: 'error' });
      throw new HttpsError('internal', 'No se pudo iniciar el pago. Intenta de nuevo.');
    }
  }
);

/**
 * Webhook público de Mercado Pago. Nunca confiamos en el estado que venga en
 * el cuerpo de la notificación: siempre volvemos a consultar el pago por su
 * id directamente contra la API de Mercado Pago antes de actualizar la orden.
 */
export const mercadoPagoWebhook = onRequest(
  { secrets: [mercadoPagoAccessToken], region: 'us-central1' },
  async (req, res) => {
    try {
      const type = (req.query.type as string) || req.body?.type;
      const paymentId = (req.query['data.id'] as string) || req.body?.data?.id;

      if (type !== 'payment' || !paymentId) {
        res.status(200).send('ignored');
        return;
      }

      const payment = new Payment(mercadoPagoClient());
      const result = await payment.get({ id: String(paymentId) });

      const orderId = result.external_reference;
      if (!orderId) {
        res.status(200).send('no external_reference');
        return;
      }

      await db.doc(`orders/${orderId}`).set(
        {
          status: result.status ?? 'unknown',
          mpPaymentId: result.id ?? null,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).send('ok');
    } catch (err) {
      logger.error('Error en mercadoPagoWebhook', err);
      res.status(500).send('error');
    }
  }
);

/**
 * Permite al frontend saber si una orden ya fue aprobada (se consulta en la
 * pantalla de regreso del checkout, mientras se espera al webhook).
 */
export const getOrderStatus = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const { orderId } = request.data ?? {};
  if (typeof orderId !== 'string' || !orderId) {
    throw new HttpsError('invalid-argument', 'orderId es requerido.');
  }

  const snap = await db.doc(`orders/${orderId}`).get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Orden no encontrada.');
  }
  const order = snap.data()!;
  if (order.uid !== request.auth.uid) {
    throw new HttpsError('permission-denied', 'No tienes acceso a esta orden.');
  }

  return {
    status: order.status as string,
    tier: order.tier as EventTier,
    consumedEventId: (order.consumedEventId as string) ?? null,
  };
});

/**
 * Único camino para crear un evento: valida que la orden sea del organizador,
 * esté aprobada y no se haya usado antes, y crea el evento con el tier de la
 * orden ya embebido. Las reglas de Firestore bloquean la creación directa de
 * eventos desde el cliente (ver firestore.rules), así que este es el único
 * lugar donde un documento de "events" puede nacer.
 */
export const createPaidEvent = onCall({ region: 'us-central1', cors: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Debes iniciar sesión.');
  }
  const data = request.data ?? {};
  const { orderId, title, date, type, time, venueName, address, dressCode, giftRegistry, welcomeMessage, coverImageUrl } = data;

  if (typeof orderId !== 'string' || !orderId) {
    throw new HttpsError('invalid-argument', 'orderId es requerido.');
  }
  if (typeof title !== 'string' || !title || typeof date !== 'string' || !date) {
    throw new HttpsError('invalid-argument', 'Título y fecha son requeridos.');
  }
  if (typeof type !== 'string' || !(EVENT_TYPES as readonly string[]).includes(type)) {
    throw new HttpsError('invalid-argument', 'Tipo de evento inválido.');
  }

  const orderRef = db.doc(`orders/${orderId}`);
  const eventRef = db.collection('events').doc();
  let orderTier: EventTier = 'basico';

  await db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      throw new HttpsError('not-found', 'Orden no encontrada.');
    }
    const order = orderSnap.data()!;
    if (order.uid !== request.auth!.uid) {
      throw new HttpsError('permission-denied', 'No tienes acceso a esta orden.');
    }
    if (order.status !== 'approved') {
      throw new HttpsError('failed-precondition', 'El pago de esta orden aún no se ha confirmado.');
    }
    if (order.consumedEventId) {
      throw new HttpsError('failed-precondition', 'Esta orden ya se usó para crear un evento.');
    }

    orderTier = order.tier as EventTier;
    tx.set(eventRef, {
      title,
      date,
      type,
      ownerId: request.auth!.uid,
      status: 'draft',
      tier: orderTier,
      time: time || undefined,
      venueName: venueName || undefined,
      address: address || undefined,
      dressCode: dressCode || undefined,
      giftRegistry: giftRegistry || undefined,
      welcomeMessage: welcomeMessage || undefined,
      coverImageUrl: coverImageUrl || undefined,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    tx.update(orderRef, { consumedEventId: eventRef.id });
  });

  return { eventId: eventRef.id, tier: orderTier };
});

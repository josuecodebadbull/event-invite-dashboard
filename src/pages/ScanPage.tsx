import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import jsQR from 'jsqr';
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Users,
  Loader2,
  ScanLine,
  Minus,
  Plus,
} from 'lucide-react';
import { functions } from '../firebase';
import { extractInviteCode } from '../utils/qrScan';

interface ScanSession {
  eventTitle: string;
  totalPasses: number;
  totalCheckedIn: number;
}

interface GuestLookup {
  fullName: string;
  groupName: string;
  passesAssigned: number;
  passesUsed: number;
}

interface CheckInResult extends GuestLookup {
  checkedInNow: number;
}

const getScanSession = httpsCallable<{ eventId: string }, ScanSession>(functions, 'getScanSession');
const getGuestByCode = httpsCallable<{ eventId: string; code: string }, GuestLookup>(functions, 'getGuestByCode');
const checkInGuest = httpsCallable<{ eventId: string; code: string; amount: number }, CheckInResult>(
  functions,
  'checkInGuest'
);

export default function ScanPage() {
  const { eventId } = useParams<{ eventId: string }>();

  const [eventTitle, setEventTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [totalPasses, setTotalPasses] = useState(0);
  const [totalCheckedIn, setTotalCheckedIn] = useState(0);

  const [cameraError, setCameraError] = useState('');
  const [scanNotice, setScanNotice] = useState('');
  const [lookingUp, setLookingUp] = useState(false);

  const [scannedGuest, setScannedGuest] = useState<GuestLookup | null>(null);
  const [scannedCode, setScannedCode] = useState('');
  const [checkInAmount, setCheckInAmount] = useState(0);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInError, setCheckInError] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const noticeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    busyRef.current = lookingUp || !!scannedGuest;
  }, [lookingUp, scannedGuest]);

  // Sesión inicial: valida acceso (organizador o personal invitado) y trae totales.
  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;

    getScanSession({ eventId })
      .then((result) => {
        if (cancelled) return;
        setEventTitle(result.data.eventTitle);
        setTotalPasses(result.data.totalPasses);
        setTotalCheckedIn(result.data.totalCheckedIn);
      })
      .catch((err) => {
        console.error('Error al abrir la sesión de escaneo:', err);
        const message =
          err instanceof Error && err.message ? err.message : 'No se pudo abrir el escáner. Intenta de nuevo.';
        if (!cancelled) setLoadError(message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  // Cámara + bucle de decodificación de QR.
  useEffect(() => {
    if (!eventId || loadError) return;
    let cancelled = false;

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        scanLoop();
      } catch (err) {
        console.error('Error al acceder a la cámara:', err);
        setCameraError('No pudimos acceder a la cámara. Revisa los permisos del navegador.');
      }
    }

    function scanLoop() {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
        rafRef.current = requestAnimationFrame(scanLoop);
        return;
      }

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        rafRef.current = requestAnimationFrame(scanLoop);
        return;
      }

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(imageData.data, imageData.width, imageData.height);

      // Mientras se muestra/procesa un resultado, no lanzamos más búsquedas.
      if (result && !busyRef.current && eventId) {
        handleDecodedText(result.data, eventId);
      }

      rafRef.current = requestAnimationFrame(scanLoop);
    }

    startCamera();

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, loadError]);

  async function handleDecodedText(text: string, currentEventId: string) {
    const code = extractInviteCode(text, currentEventId);
    if (!code) {
      showTransientNotice('Este código no pertenece a este evento.');
      return;
    }

    busyRef.current = true;
    setLookingUp(true);
    setCheckInError('');
    try {
      const result = await getGuestByCode({ eventId: currentEventId, code });
      setScannedGuest(result.data);
      setScannedCode(code);
      setCheckInAmount(Math.max(0, result.data.passesAssigned - result.data.passesUsed));
    } catch (err) {
      console.error('Error al buscar el código:', err);
      showTransientNotice('Código no reconocido.');
    } finally {
      setLookingUp(false);
    }
  }

  function showTransientNotice(message: string) {
    setScanNotice(message);
    if (noticeTimeoutRef.current) clearTimeout(noticeTimeoutRef.current);
    noticeTimeoutRef.current = setTimeout(() => setScanNotice(''), 2500);
  }

  function dismissResult() {
    setScannedGuest(null);
    setScannedCode('');
    setCheckInError('');
  }

  async function handleConfirmCheckIn() {
    if (!scannedGuest || !eventId || checkInAmount <= 0) return;
    setCheckingIn(true);
    setCheckInError('');
    try {
      const result = await checkInGuest({ eventId, code: scannedCode, amount: checkInAmount });
      setTotalCheckedIn((n) => n + result.data.checkedInNow);
      dismissResult();
    } catch (err) {
      console.error('Error al registrar la entrada:', err);
      const message =
        err instanceof Error && err.message ? err.message : 'No se pudo registrar la entrada. Intenta de nuevo.';
      setCheckInError(message);
    } finally {
      setCheckingIn(false);
    }
  }

  const remaining = scannedGuest ? scannedGuest.passesAssigned - scannedGuest.passesUsed : 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-500">
        <Loader2 className="animate-spin mr-2" size={20} />
        Cargando...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <div className="flex items-center gap-2 p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
          <AlertCircle size={18} />
          {loadError}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="text-zinc-500 hover:text-zinc-300 transition-colors shrink-0" aria-label="Volver">
            <ArrowLeft size={20} />
          </Link>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-zinc-50 truncate">{eventTitle}</h1>
            <p className="text-xs text-zinc-500">Escáner de acceso</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-sm text-zinc-300 shrink-0">
          <Users size={16} className="text-indigo-400" />
          {totalCheckedIn} / {totalPasses}
        </div>
      </div>

      <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
        <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
        <canvas ref={canvasRef} className="hidden" />

        {!scannedGuest && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-64 h-64 border-2 border-white/60 rounded-2xl" />
          </div>
        )}

        {cameraError && (
          <div className="absolute inset-x-4 top-4 flex items-center gap-2 p-3 bg-red-500/90 text-white rounded-lg text-sm">
            <AlertCircle size={18} />
            {cameraError}
          </div>
        )}

        {lookingUp && !scannedGuest && (
          <div className="absolute inset-x-4 bottom-4 flex items-center gap-2 p-3 bg-zinc-900/90 border border-zinc-700 text-zinc-200 rounded-lg text-sm">
            <Loader2 size={18} className="animate-spin" />
            Buscando...
          </div>
        )}

        {scanNotice && !scannedGuest && !lookingUp && (
          <div className="absolute inset-x-4 bottom-4 flex items-center gap-2 p-3 bg-zinc-900/90 border border-zinc-700 text-zinc-200 rounded-lg text-sm">
            <ScanLine size={18} />
            {scanNotice}
          </div>
        )}

        {scannedGuest && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
            <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-zinc-50">{scannedGuest.fullName}</h2>
                <p className="text-sm text-zinc-500">{scannedGuest.groupName}</p>
              </div>

              <div
                className={`flex items-center gap-2 text-sm rounded-lg px-3 py-2 border ${
                  remaining > 0
                    ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-300'
                    : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                }`}
              >
                <CheckCircle2 size={16} />
                {scannedGuest.passesUsed} / {scannedGuest.passesAssigned} pases registrados
              </div>

              {remaining > 0 ? (
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Pases a registrar ahora
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setCheckInAmount((n) => Math.max(0, n - 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors"
                    >
                      <Minus size={16} />
                    </button>
                    <span className="text-xl font-semibold text-zinc-50 w-10 text-center">
                      {checkInAmount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCheckInAmount((n) => Math.min(remaining, n + 1))}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors"
                    >
                      <Plus size={16} />
                    </button>
                    <span className="text-xs text-zinc-500">de {remaining} restantes</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-zinc-400">Este grupo ya completó su registro de entrada.</p>
              )}

              {checkInError && (
                <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-md p-2">
                  {checkInError}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={dismissResult}
                  className="flex-1 px-4 py-2.5 rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800 transition-colors font-medium"
                >
                  {remaining > 0 ? 'Cancelar' : 'Escanear siguiente'}
                </button>
                {remaining > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmCheckIn}
                    disabled={checkingIn || checkInAmount <= 0}
                    className="flex-1 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors font-medium disabled:opacity-60"
                  >
                    {checkingIn ? 'Registrando...' : 'Registrar entrada'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

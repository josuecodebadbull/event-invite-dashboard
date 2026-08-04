import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Camera, ImagePlus, Loader2, MonitorPlay, X, AlertCircle } from 'lucide-react';
import { db, storage } from '../firebase';
import type { PhotoDoc } from '../types/photo';

const MAX_PHOTO_SIZE_BYTES = 8 * 1024 * 1024;

export default function GalleryPage() {
  const { eventId } = useParams<{ eventId: string }>();

  const [photos, setPhotos] = useState<PhotoDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });
  const [uploadError, setUploadError] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!eventId) return;
    const photosQuery = query(collection(db, 'events', eventId, 'photos'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(
      photosQuery,
      (snap) => {
        setPhotos(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PhotoDoc)));
        setLoading(false);
      },
      (err) => {
        console.error('Error al cargar la galería:', err);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [eventId]);

  async function handleFilesSelected(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length || !eventId) return;

    setUploadError('');
    const valid = files.filter((f) => f.type.startsWith('image/') && f.size <= MAX_PHOTO_SIZE_BYTES);
    if (valid.length < files.length) {
      setUploadError('Algunas fotos se omitieron (solo imágenes de hasta 8 MB).');
    }
    if (!valid.length) return;

    setUploading(true);
    setUploadProgress({ done: 0, total: valid.length });

    for (const file of valid) {
      try {
        const path = `event-galleries/${eventId}/${Date.now()}-${Math.random().toString(36).slice(2)}-${file.name}`;
        const fileRef = storageRef(storage, path);
        await uploadBytes(fileRef, file);
        const url = await getDownloadURL(fileRef);
        await addDoc(collection(db, 'events', eventId, 'photos'), {
          url,
          storagePath: path,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Error al subir foto:', err);
        setUploadError('No se pudo subir una de las fotos. Intenta de nuevo.');
      } finally {
        setUploadProgress((p) => ({ ...p, done: p.done + 1 }));
      }
    }

    setUploading(false);
  }

  return (
    <div className="min-h-screen bg-zinc-950">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Camera size={20} className="text-indigo-400 shrink-0" />
          <h1 className="text-sm font-semibold text-zinc-50 truncate">Galería del evento</h1>
        </div>
        <Link
          to={`/events/${eventId}/gallery/kiosk`}
          className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors shrink-0"
        >
          <MonitorPlay size={14} />
          Modo kiosko
        </Link>
      </div>

      <div className="px-4 sm:px-6 py-6 max-w-5xl mx-auto">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFilesSelected}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-zinc-700 hover:border-indigo-500/50 rounded-lg py-6 mb-6 cursor-pointer transition-colors text-zinc-400 disabled:opacity-60"
        >
          {uploading ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              Subiendo {uploadProgress.done}/{uploadProgress.total}...
            </>
          ) : (
            <>
              <ImagePlus size={18} />
              Subir fotos
            </>
          )}
        </button>

        {uploadError && (
          <div className="mb-6 flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
            <AlertCircle size={18} />
            {uploadError}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-24 text-zinc-500">
            <Loader2 className="animate-spin mr-2" size={20} />
            Cargando galería...
          </div>
        ) : photos.length === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20">
              <Camera size={22} className="text-indigo-400" />
            </div>
            <p className="text-zinc-300 font-medium mb-1">Todavía no hay fotos.</p>
            <p className="text-zinc-500 text-sm">Sé el primero en compartir un recuerdo del evento.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
            {photos.map((photo) => (
              <button
                key={photo.id}
                onClick={() => setLightboxUrl(photo.url)}
                className="aspect-square rounded-lg overflow-hidden bg-zinc-900 border border-zinc-800"
              >
                <img src={photo.url} alt="" className="w-full h-full object-cover" loading="lazy" />
              </button>
            ))}
          </div>
        )}
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl('')}
        >
          <button
            onClick={() => setLightboxUrl('')}
            aria-label="Cerrar"
            className="absolute top-4 right-4 text-zinc-300 hover:text-white transition-colors"
          >
            <X size={28} />
          </button>
          <img src={lightboxUrl} alt="" className="max-w-full max-h-full object-contain rounded-lg" />
        </div>
      )}
    </div>
  );
}

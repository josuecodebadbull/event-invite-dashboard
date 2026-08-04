import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { Camera } from 'lucide-react';
import { db } from '../firebase';
import type { PhotoDoc } from '../types/photo';

const SLIDE_DURATION_MS = 6000;

export default function GalleryKioskPage() {
  const { eventId } = useParams<{ eventId: string }>();

  const [photos, setPhotos] = useState<PhotoDoc[]>([]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!eventId) return;
    const photosQuery = query(collection(db, 'events', eventId, 'photos'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(photosQuery, (snap) => {
      setPhotos(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PhotoDoc)));
    });
    return () => unsubscribe();
  }, [eventId]);

  useEffect(() => {
    if (photos.length < 2) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % photos.length);
    }, SLIDE_DURATION_MS);
    return () => clearInterval(timer);
  }, [photos.length]);

  useEffect(() => {
    // Si la galería se achica (o llegan fotos nuevas), evita quedar fuera de rango.
    if (index >= photos.length) setIndex(0);
  }, [photos.length, index]);

  const current = photos[index];

  return (
    <div className="h-screen w-screen bg-black flex items-center justify-center overflow-hidden">
      {!current ? (
        <div className="flex flex-col items-center gap-3 text-zinc-600">
          <Camera size={40} />
          <p className="text-sm">Esperando las primeras fotos...</p>
        </div>
      ) : (
        <img
          key={current.id}
          src={current.url}
          alt=""
          className="max-w-full max-h-full object-contain animate-[fadeIn_0.8s_ease-in]"
        />
      )}
    </div>
  );
}

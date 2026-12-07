import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';

/** Escuta uma coleção do Firestore em tempo real. */
export function useCollection<T = any>(name: string, enabled = true) {
  const [items, setItems] = useState<(T & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    const unsub = onSnapshot(
      collection(db, name),
      (snap) => { setItems(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }))); setLoading(false); },
      (e) => { console.warn(`Firestore (${name}):`, e.message); setLoading(false); }
    );
    return () => unsub();
  }, [name, enabled]);
  return { items, loading };
}

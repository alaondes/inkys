import { collection, onSnapshot, QuerySnapshot, DocumentData } from 'firebase/firestore';
import { db } from '../../lib/firebase';

/**
 * Uma única escuta do Firestore por coleção, compartilhada entre as telas do painel.
 * Antes, cada tela abria a sua própria escuta e relia a coleção inteira (ex.: todos os pedidos) a cada
 * navegação, o que estourava a cota diária gratuita. Agora a escuta continua viva por alguns minutos
 * depois que a última tela sai, e quem chega depois recebe o último resultado sem nova leitura.
 */
type Cb = (snap: QuerySnapshot<DocumentData>) => void;
type ErrCb = (e: Error) => void;
interface Entry { subs: Set<{ cb: Cb; err?: ErrCb }>; last: QuerySnapshot<DocumentData> | null; unsub: (() => void) | null; timer: any; }

const LINGER_MS = 5 * 60 * 1000;
const entries = new Map<string, Entry>();

export function subscribeShared(name: string, cb: Cb, err?: ErrCb): () => void {
  let e = entries.get(name);
  if (!e) {
    e = { subs: new Set(), last: null, unsub: null, timer: null };
    entries.set(name, e);
  }
  const entry = e;
  if (entry.timer) { clearTimeout(entry.timer); entry.timer = null; }
  const sub = { cb, err };
  entry.subs.add(sub);

  if (!entry.unsub) {
    entry.unsub = onSnapshot(
      collection(db, name),
      (snap) => { entry.last = snap; entry.subs.forEach(s => s.cb(snap)); },
      (error) => {
        // Se falhou, libera para tentar de novo na próxima vez.
        entry.subs.forEach(s => s.err?.(error));
        entry.unsub = null; entry.last = null;
      }
    );
  } else if (entry.last) {
    cb(entry.last);
  }

  return () => {
    entry.subs.delete(sub);
    if (entry.subs.size === 0 && !entry.timer) {
      entry.timer = setTimeout(() => {
        entry.unsub?.(); entry.unsub = null; entry.last = null; entry.timer = null;
        entries.delete(name);
      }, LINGER_MS);
    }
  };
}

import { addDoc, collection } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';

/** Registra quem fez o quê no painel. Nunca atrapalha a ação principal (falha em silêncio). */
export function logAudit(action: string, target: string, detail = '') {
  try {
    addDoc(collection(db, 'audit_logs'), {
      at: new Date().toISOString(),
      user: auth.currentUser?.email || 'desconhecido',
      action,
      target,
      detail: String(detail).slice(0, 300)
    }).catch(e => console.warn('Histórico não gravado:', e?.message));
  } catch {
    /* ignora */
  }
}

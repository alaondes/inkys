import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAuth } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
// Cache em disco (IndexedDB): ao reabrir o painel o Firestore só lê o que mudou, em vez de reler tudo.
// Isso reduz muito as leituras diárias (cota grátis). Se o navegador não suportar, segue sem cache em disco.
function makeDb() {
  try {
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
    }, firebaseConfig.firestoreDatabaseId);
  } catch (e) {
    console.warn('Cache em disco do Firestore indisponível:', e);
    return initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      experimentalForceLongPolling: true
    }, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = makeDb();
export const storage = getStorage(app);
export const auth = getAuth(app);


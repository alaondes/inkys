// Shared helpers for the Vercel functions (the "_lib" folder is not exposed as an address).
// Needs FIREBASE_SERVICE_ACCOUNT in Vercel (already used by the Asaas webhook).

import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const PROJECT_ID = 'inkys-1ce80';
const DATABASE_ID = 'ai-studio-inkyscatlogo-4cbfc1a5-15ef-4f8c-8f9d-c3d7b22d0d15';

function app() {
  if (getApps().length === 0) {
    const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT não configurada na Vercel');
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const serviceAccount = JSON.parse(json);
    initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id || PROJECT_ID });
  }
  return getApps()[0];
}

export const getDb = () => getFirestore(app(), DATABASE_ID);

/**
 * Checks the "Authorization: Bearer <Firebase ID token>" header and confirms the person is a panel user
 * (a document in admin_users) with the admin role or the orders / pos permission.
 * Returns the e-mail, or null when the request must be refused.
 */
export async function requirePanelUser(req: any): Promise<string | null> {
  const header = String(req.headers?.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  try {
    const decoded = await getAuth(app()).verifyIdToken(token);
    const email = String(decoded.email || '').toLowerCase();
    if (!email) return null;
    const snap = await getDb().collection('admin_users').doc(email).get();
    if (!snap.exists) return null;
    const data: any = snap.data() || {};
    if (data.role === 'admin' || data.permissions?.orders === true || data.permissions?.pos === true) return email;
    return null;
  } catch {
    return null;
  }
}

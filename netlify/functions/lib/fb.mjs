// Firebase Admin for the functions, and the role check shared by every admin action.
// FIREBASE_SERVICE_ACCOUNT (Netlify environment variable) holds the service-account JSON, or the same in base64.
import admin from 'firebase-admin';
export const BOOT_OWNERS = (process.env.OWNER_EMAILS || 'nyakach@crowdol.com').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
let ready = null;
export function fb() {
  if (ready) return ready;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  const cred = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(cred) });
  ready = { db: admin.firestore(), auth: admin.auth(), FieldValue: admin.firestore.FieldValue, Timestamp: admin.firestore.Timestamp };
  return ready;
}
export const ROLE_CAN = {
  owner: ['write', 'publish', 'pages', 'media', 'newsletter', 'enquiries', 'team', 'owners', 'settings'],
  admin: ['write', 'publish', 'pages', 'media', 'newsletter', 'enquiries', 'team', 'settings'],
  editor: ['write', 'publish', 'pages', 'media'], author: ['write', 'media'], marketer: ['newsletter', 'enquiries', 'media']
};
/** Who is calling, from the Firebase sign-in token, and whether their role allows `need`. Throws { code, message }. */
export async function caller(req, need) {
  const F = fb(); if (!F) throw Object.assign(new Error('The website is not connected to Firebase yet (FIREBASE_SERVICE_ACCOUNT in Netlify).'), { code: 503 });
  let t;
  try { t = await F.auth.verifyIdToken((req.headers.get('authorization') || '').replace(/^Bearer /, '')); }
  catch (e) { console.error('caller: sign-in not accepted:', String(e.code || e.message).slice(0, 200)); throw Object.assign(new Error('Please sign in again.'), { code: 401 }); }
  if (!t.email || (!t.email_verified && t.firebase?.sign_in_provider !== 'google.com')) throw Object.assign(new Error('Please confirm your email address first.'), { code: 401 });
  const email = t.email.toLowerCase();
  let role = BOOT_OWNERS.includes(email) ? 'owner' : 'none';
  if (role === 'none') { const d = await F.db.doc('team/' + email).get(); role = d.exists ? d.data().role : 'none'; }
  if (need && !(ROLE_CAN[role] || []).includes(need)) throw Object.assign(new Error('Your role does not allow this.'), { code: 403 });
  return { uid: t.uid, email, role, name: t.name || email };
}

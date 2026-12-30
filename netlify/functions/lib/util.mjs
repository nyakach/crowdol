// Small helpers for the functions: replies, hashes, signed links and a simple rate limit.
import crypto from 'node:crypto';
export const SITE = (process.env.SITE_URL || 'https://crowdol.com').replace(/\/$/, '');
export const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
export const redirect = to => new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store' } });
export const fail = (e, fallback = 'Something went wrong. Please try again.') => { const code = e && e.code >= 400 && e.code < 600 ? e.code : 500; if (code === 500) console.error(e); return json(code, { error: code === 500 ? fallback : e.message }); };
export const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
export const subIdOf = email => sha(String(email).trim().toLowerCase()).slice(0, 40);
const key = () => { const k = process.env.NEWSLETTER_SECRET || ''; if (k.length < 32) throw Object.assign(new Error('The newsletter is not set up: add NEWSLETTER_SECRET in Netlify (README).'), { code: 503 }); return k; };
/** A signed token for confirm and unsubscribe links: purpose, subscriber id, and an HMAC so nobody can forge one. */
export const sign = (purpose, id) => crypto.createHmac('sha256', key()).update(purpose + ':' + id).digest('base64url').slice(0, 32);
export const verify = (purpose, id, t) => { if (!id || !t) return false; const a = Buffer.from(sign(purpose, id)), b = Buffer.from(String(t)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
export const validEmail = e => /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/.test(String(e || '').trim()) && String(e).length <= 200;
export const clip = (s, n) => String(s ?? '').trim().slice(0, n);
export async function body(req) {
  const ct = req.headers.get('content-type') || '';
  if (ct.includes('application/json')) { try { return await req.json(); } catch (e) { return {}; } }
  if (ct.includes('form')) { const f = await req.formData(); return Object.fromEntries(f.entries()); }
  return {};
}
/** At most `max` calls per `windowMin` minutes from one address for one action. */
export async function limited(F, req, action, max, windowMin = 10) {
  const ip = req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'unknown';
  const slot = Math.floor(Date.now() / (windowMin * 60e3));
  const ref = F.db.doc(`rate/${action}_${sha(ip).slice(0, 16)}_${slot}`);
  const n = await F.db.runTransaction(async t => { const d = await t.get(ref); const c = (d.exists ? d.data().n : 0) + 1; t.set(ref, { n: c, at: F.Timestamp.now() }); return c; });
  return n > max;
}

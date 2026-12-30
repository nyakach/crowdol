// POST /.netlify/functions/resend-webhook — delivery, open, click, bounce and spam events from Resend.
// Resend > Webhooks > Add endpoint (this address), events: delivered, opened, clicked, bounced, complained.
// RESEND_WEBHOOK_SECRET (whsec_…) checks the signature, so nobody else can post fake events.
import crypto from 'node:crypto';
import { fb } from './lib/fb.mjs';
function verified(raw, h) {
  const secret = process.env.RESEND_WEBHOOK_SECRET || ''; if (!secret.startsWith('whsec_')) return false;
  const id = h.get('svix-id'), ts = h.get('svix-timestamp'), sig = h.get('svix-signature') || '';
  if (!id || !ts || Math.abs(Date.now() / 1000 - +ts) > 600) return false;
  const want = crypto.createHmac('sha256', Buffer.from(secret.slice(6), 'base64')).update(`${id}.${ts}.${raw}`).digest('base64');
  return sig.split(' ').some(p => { const v = p.split(',')[1] || ''; return v.length === want.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(want)); });
}
const FIELD = { 'email.delivered': 'delivered', 'email.opened': 'opened', 'email.clicked': 'clicked', 'email.bounced': 'bounced', 'email.complained': 'complained' };
export default async (req) => {
  const raw = await req.text();
  if (!verified(raw, req.headers)) return new Response('Signature not valid', { status: 401 });
  let e; try { e = JSON.parse(raw); } catch (_) { return new Response('Bad JSON', { status: 400 }); }
  const field = FIELD[e.type]; if (!field) return new Response('ignored');
  const F = fb(), tags = e.data?.tags || {}, tagOf = k => Array.isArray(tags) ? (tags.find(t => t.name === k) || {}).value : tags[k];
  const camp = tagOf('campaign'), sub = tagOf('sub');
  if (!camp || !sub) return new Response('no campaign');
  // count each person once per event type, however many times they open or click
  const evRef = F.db.doc(`emailEvents/${camp}_${sub}_${field}`);
  const first = await F.db.runTransaction(async t => { const d = await t.get(evRef); if (d.exists) return false; t.set(evRef, { at: F.Timestamp.now(), type: field, link: e.data?.click?.link || null }); return true; });
  if (first) await F.db.doc('campaigns/' + camp).update({ ['stats.' + field]: F.FieldValue.increment(1) }).catch(() => { });
  if (field === 'bounced' && e.data?.bounce?.type !== 'Transient') await F.db.doc('subscribers/' + sub).update({ status: 'bounced', bouncedAt: F.Timestamp.now() }).catch(() => { });
  if (field === 'complained') await F.db.doc('subscribers/' + sub).update({ status: 'complained', complainedAt: F.Timestamp.now() }).catch(() => { });
  return new Response('ok');
};

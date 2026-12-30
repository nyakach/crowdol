// POST /.netlify/functions/subscribe  { email, name?, source?, tags?, website (must be empty), elapsed }
// Newsletter signup with double opt-in: the person is "pending" until they click the link in the email we send.
// The same answer is given whether or not the address is already on the list, so the form reveals nothing.
import { fb } from './lib/fb.mjs';
import { json, redirect, fail, body, validEmail, clip, subIdOf, sign, limited, SITE } from './lib/util.mjs';
import { sendOne, layout } from './lib/mail.mjs';

export async function startSubscription(F, { email, name = '', source = 'website', tags = [] }) {
  const id = subIdOf(email), ref = F.db.doc('subscribers/' + id), now = F.Timestamp.now();
  const d = await ref.get(), cur = d.exists ? d.data() : null;
  if (cur && cur.status === 'subscribed') { if (tags.length) await ref.update({ tags: F.FieldValue.arrayUnion(...tags) }); return { already: true }; }
  if (cur && cur.status === 'complained') return { blocked: true };   // never email someone who marked us as spam
  await ref.set({ email: email.toLowerCase(), name: name || cur?.name || '', status: 'pending', source: cur?.source || source, tags: [...new Set([...(cur?.tags || []), ...tags])], at: cur?.at || now, askedAt: now,
    consent: { text: 'Subscribed on ' + source + ' to receive Crowdol’s newsletter; confirmed by email (double opt-in).', at: now } }, { merge: true });
  const link = `${SITE}/.netlify/functions/confirm?s=${id}&t=${sign('confirm', id)}`;
  await sendOne({ to: email, subject: 'Please confirm your subscription to Crowdol', reply_to: 'hello@crowdol.com',
    html: layout({ html: `<p>Hello${name ? ' ' + name.split(' ')[0].replace(/[<>&"]/g, '') : ''},</p><p>Thank you for signing up for Crowdol’s newsletter: practical ideas on communication, PR, marketing and storytelling, at most once a month.</p><p><a href="${link}">Yes, subscribe me</a></p><p>If you did not sign up, ignore this email and you will not hear from us.</p>`, preheader: 'One click to confirm.', reason: 'You are receiving this one email because someone entered this address on crowdol.com.' }),
    text: `Confirm your subscription to Crowdol's newsletter: ${link}\n\nIf you did not sign up, ignore this email.` });
  return { sent: true };
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  const b = await body(req), isForm = !(req.headers.get('content-type') || '').includes('json');
  const done = msg => isForm ? redirect(`${SITE}/newsletter/check-your-email/`) : json(200, { message: msg });
  try {
    if (b.website) return done('Almost done: check your inbox and confirm your subscription.');   // a bot filled the hidden field
    if (!isForm && +b.elapsed > 0 && +b.elapsed < 1500) return done('Almost done: check your inbox and confirm your subscription.');
    const email = clip(b.email, 200).toLowerCase();
    if (!validEmail(email)) return json(400, { error: 'Please enter a valid email address.' });
    const F = fb(); if (!F) return json(503, { error: 'The newsletter is not connected yet. Please email hello@crowdol.com.' });
    if (await limited(F, req, 'sub', 8)) return json(429, { error: 'Too many attempts. Please try again in a few minutes.' });
    const tags = String(b.tags || '').split(',').map(t => t.trim().toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean).slice(0, 5);
    await startSubscription(F, { email, name: clip(b.name, 120), source: clip(b.source || 'website', 60), tags });
    return done('Almost done: check your inbox and confirm your subscription.');
  } catch (e) { return fail(e, 'We could not sign you up just now. Please try again, or email hello@crowdol.com.'); }
};

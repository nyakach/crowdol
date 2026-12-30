// POST /.netlify/functions/subscribers  (marketing, admins, owners)
//   { action: 'add', email, name, tags, confirm }   one person who asked to subscribe
//   { action: 'import', people: [{ email, name, tags }], confirm }   up to 200 at a time, from a CSV the team exported
// confirm = true sends the double opt-in email; otherwise they are recorded as subscribed with the team member's word.
import { fb, caller } from './lib/fb.mjs';
import { json, fail, body, validEmail, clip, subIdOf } from './lib/util.mjs';
import { startSubscription } from './subscribe.mjs';
const tagsOf = t => (Array.isArray(t) ? t : String(t || '').split(',')).map(x => String(x).trim().toLowerCase().replace(/[^a-z0-9-]/g, '')).filter(Boolean).slice(0, 10);
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    const who = await caller(req, 'newsletter'), F = fb(), b = await body(req);
    const people = b.action === 'add' ? [b] : b.action === 'import' ? (Array.isArray(b.people) ? b.people.slice(0, 200) : []) : null;
    if (!people) return json(400, { error: 'Unknown action.' });
    let added = 0, skipped = 0;
    for (const p of people) {
      const email = clip(p.email, 200).toLowerCase(); if (!validEmail(email)) { skipped++; continue; }
      const ref = F.db.doc('subscribers/' + subIdOf(email)), d = await ref.get();
      if (d.exists && ['subscribed', 'unsubscribed', 'complained'].includes(d.data().status)) { skipped++; continue; }   // never re-add someone who left
      if (b.confirm) await startSubscription(F, { email, name: clip(p.name, 120), source: b.action === 'add' ? 'added by ' + who.email : 'import by ' + who.email, tags: tagsOf(p.tags) });
      else await ref.set({ email, name: clip(p.name, 120), status: 'subscribed', source: b.action === 'add' ? 'added by ' + who.email : 'import by ' + who.email, tags: tagsOf(p.tags), at: F.Timestamp.now(), confirmedAt: F.Timestamp.now(),
        consent: { text: `Recorded by ${who.email}, who confirmed the person agreed to receive Crowdol emails.`, at: F.Timestamp.now() } }, { merge: true });
      added++;
    }
    return json(200, { added, skipped, message: b.action === 'add' ? (added ? (b.confirm ? 'Added. They have been asked to confirm by email.' : 'Added.') : 'That address is already on the list, or unsubscribed earlier.') : `${added} added.` });
  } catch (e) { return fail(e); }
};

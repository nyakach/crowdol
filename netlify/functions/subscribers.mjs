// POST /.netlify/functions/subscribers  (marketing, admins, owners)
//   { action: 'add', email, name, tags, confirm }   one person who asked to subscribe
//   { action: 'import', people: [{ email, name, tags }], confirm }   up to 200 at a time (the admin sends 100), from a CSV the team exported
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
    // 1.13: one read for the whole batch and one batched write, so an import of 100 people finishes well inside Netlify's 10-second limit.
    // With confirmation emails each person needs an email, so it stops after about 7 seconds and says how far it got (`done`); the admin sends the rest.
    let added = 0, skipped = 0, done = 0; const start = Date.now(), seen = new Set();
    const list = people.map(p => ({ ...p, email: clip(p.email, 200).toLowerCase() }));
    const refs = list.map(p => F.db.doc('subscribers/' + subIdOf(validEmail(p.email) ? p.email : 'invalid@invalid.invalid')));
    const snaps = refs.length ? await F.db.getAll(...refs) : [];
    const batch = F.db.batch(); let writes = 0;
    for (let i = 0; i < list.length; i++) {
      if (b.confirm && Date.now() - start > 7000) break;
      const p = list[i], d = snaps[i]; done = i + 1;
      if (!validEmail(p.email) || seen.has(p.email)) { skipped++; continue; }
      seen.add(p.email);
      if (d.exists && ['subscribed', 'unsubscribed', 'complained'].includes(d.data().status)) { skipped++; continue; }   // never re-add someone who left
      const source = b.action === 'add' ? 'added by ' + who.email : 'import by ' + who.email;
      if (b.confirm) await startSubscription(F, { email: p.email, name: clip(p.name, 120), source, tags: tagsOf(p.tags) });
      else { batch.set(refs[i], { email: p.email, name: clip(p.name, 120), status: 'subscribed', source, tags: tagsOf(p.tags), at: F.Timestamp.now(), confirmedAt: F.Timestamp.now(),
        consent: { text: `Recorded by ${who.email}, who confirmed the person agreed to receive Crowdol emails.`, at: F.Timestamp.now() } }, { merge: true }); writes++; }
      added++;
    }
    if (writes) await batch.commit();
    return json(200, { added, skipped, done, message: b.action === 'add' ? (added ? (b.confirm ? 'Added. They have been asked to confirm by email.' : 'Added.') : 'That address is already on the list, or unsubscribed earlier.') : `${added} added.` });
  } catch (e) { return fail(e); }
};

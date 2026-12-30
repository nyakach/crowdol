// POST /.netlify/functions/newsletter  (marketing, admins, owners)
//   { action: 'test', id, to: [emails] }  — a test copy, marked [Test], to up to 5 addresses
//   { action: 'send', id, at }            — schedule for `at`, or send now (the first part goes at once)
//   { action: 'cancel', id }              — stop a scheduled campaign
import { fb, caller } from './lib/fb.mjs';
import { json, fail, body, validEmail } from './lib/util.mjs';
import { sendOne } from './lib/mail.mjs';
import { message, audience, work } from './lib/sender.mjs';
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    const who = await caller(req, 'newsletter'), F = fb(), b = await body(req);
    const ref = F.db.doc('campaigns/' + String(b.id || '').replace(/[^\w-]/g, '')), d = await ref.get();
    if (!d.exists) return json(404, { error: 'Campaign not found. Save it first.' });
    const c = { id: d.id, ...d.data() };
    const settings = (await F.db.doc('settings/site').get()).data() || {}; c.footer = settings.newsletter?.footer || '';
    if (!c.subject || !c.html) return json(400, { error: 'Add a subject and some content first.' });
    if (b.action === 'test') {
      const to = (b.to || []).map(x => String(x).trim().toLowerCase()).filter(validEmail).slice(0, 5);
      if (!to.length) return json(400, { error: 'Add at least one valid email address.' });
      for (const e of to) await sendOne(message(c, { id: 'test', email: e, name: who.name }, { test: true }));
      return json(200, { message: `Test sent to ${to.join(', ')}.` });
    }
    if (b.action === 'cancel') {
      if (c.status !== 'scheduled') return json(400, { error: 'Only a scheduled campaign can be cancelled.' });
      await ref.update({ status: 'cancelled', cancelledBy: who.email }); return json(200, { message: 'Cancelled.' });
    }
    if (b.action === 'send') {
      if (!['draft', 'scheduled', 'cancelled'].includes(c.status)) return json(400, { error: 'This campaign has already been sent.' });
      const n = (await audience(F, c)).length; if (!n) return json(400, { error: 'Nobody would receive it: there are no confirmed subscribers in that audience.' });
      const at = b.at ? new Date(b.at) : new Date(); if (isNaN(at)) return json(400, { error: 'That time could not be read.' });
      await ref.update({ status: 'scheduled', sendAt: F.Timestamp.fromDate(at), scheduledBy: who.email, cursor: '', stats: { sent: 0, delivered: 0, opened: 0, clicked: 0, bounced: 0, complained: 0, unsubscribed: 0 } });
      if (at <= new Date(Date.now() + 30e3)) { const sent = await work(F, c.id, 15000); return json(200, { message: `Sending to ${n} subscribers. ${sent} sent so far; the rest follow within minutes.` }); }
      return json(200, { message: `Scheduled for ${at.toLocaleString('en-GB', { timeZone: 'Africa/Nairobi' })} (Nairobi time), to ${n} subscribers.` });
    }
    return json(400, { error: 'Unknown action.' });
  } catch (e) { return fail(e); }
};

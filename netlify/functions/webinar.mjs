// POST /.netlify/functions/webinar  { name, email, organisation, role, phone, orgType, message, episode, news, website (empty) }
// Webinar registration: saved to Enquiries (type "webinar") in the admin, a confirmation email with a calendar file goes
// to the person, and the team is told. One registration per email per episode.
import { fb } from './lib/fb.mjs';
import { json, fail, body, validEmail, clip, limited, subIdOf, SITE } from './lib/util.mjs';
import { sendOne, layout, mailOn } from './lib/mail.mjs';
import { startSubscription } from './subscribe.mjs';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  const b = await body(req);
  const ok = 'You are registered. Check your inbox for the details; the Google Meet link follows the day before.';
  try {
    if (b.website) return json(200, { message: ok });
    const r = { name: clip(b.name, 120), email: clip(b.email, 200).toLowerCase(), organisation: clip(b.organisation, 160), role: clip(b.role, 120), phone: clip(b.phone, 40), orgType: clip(b.orgType, 80), message: clip(b.message, 2000), episode: clip(b.episode || 'Episode 01', 60) };
    if (!r.name) return json(400, { error: 'Please add your name.' });
    if (!validEmail(r.email)) return json(400, { error: 'Please enter a valid email address.' });
    if (+b.elapsed > 0 && +b.elapsed < 2500) return json(200, { message: ok });
    const F = fb(); if (!F) return json(503, { error: 'Registration is not connected yet. Please email hello@crowdol.com.' });
    if (await limited(F, req, 'webinar', 6)) return json(429, { error: 'Too many attempts. Please try again later.' });
    const id = 'webinar_' + r.episode.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '_' + subIdOf(r.email).slice(0, 20);
    const ref = F.db.doc('enquiries/' + id), had = (await ref.get()).exists;
    await ref.set({ ...r, type: 'webinar', service: 'Webinar Series: ' + r.episode, status: had ? 'updated' : 'registered', at: F.Timestamp.now() }, { merge: true });
    if (mailOn()) {
      const ics = await fetch(SITE + '/webinar-series/episode.ics').then(x => x.ok ? x.text() : '').catch(() => '');
      const first = r.name.split(' ')[0];
      await sendOne({ to: r.email, reply_to: 'hello@crowdol.com', subject: `You are registered: Crowdol Webinar Series ${r.episode}`,
        html: layout({ html: `<p>Hello ${esc(first)},</p><p>Thank you for registering for the Crowdol Webinar Series, ${esc(r.episode)}: <b>Closing the Communications Gap</b>.</p><p><b>When:</b> Tuesday 19 January 2027, 10:00–11:30am EAT (Nairobi time)<br><b>Where:</b> online, on Google Meet<br><b>Cost:</b> free</p><p>We will email you the Google Meet link the day before, and again an hour before we start. The calendar file attached adds the session to your calendar.</p><p>Questions? Reply to this email.</p><p>The Crowdol team</p>`, preheader: 'Tuesday 19 January 2027, 10am EAT, on Google Meet.', reason: 'You are receiving this because you registered for a Crowdol webinar on crowdol.com.' }),
        text: `Thank you for registering for Crowdol Webinar Series ${r.episode}: Closing the Communications Gap.\nTuesday 19 January 2027, 10:00-11:30am EAT, on Google Meet. Free.\nWe will email the Google Meet link the day before.`,
        ...(ics ? { attachments: [{ filename: 'crowdol-webinar.ics', content: Buffer.from(ics).toString('base64') }] } : {}) }).catch(e => console.error('webinar mail', e.message));
      if (!had) await sendOne({ to: (process.env.ENQUIRIES_EMAIL || 'hello@crowdol.com').split(',').map(x => x.trim()), reply_to: r.email, subject: `Webinar registration: ${r.name}${r.organisation ? ' (' + r.organisation + ')' : ''}`,
        html: `<p><b>${esc(r.name)}</b>${r.role ? ', ' + esc(r.role) : ''}${r.organisation ? ', ' + esc(r.organisation) : ''}<br>${esc(r.email)}${r.phone ? ' · ' + esc(r.phone) : ''}<br>${esc(r.orgType)}</p>${r.message ? `<p>${esc(r.message)}</p>` : ''}<p style="color:#666">${esc(r.episode)}. All registrations are in the admin under Enquiries.</p>`,
        text: `${r.name} ${r.organisation} ${r.email} ${r.phone}\n${r.message}` }).catch(e => console.error('webinar notify', e.message));
    }
    if (b.news) await startSubscription(F, { email: r.email, name: r.name, source: 'webinar registration', tags: ['webinar'] }).catch(e => console.error('webinar subscribe', e.message));
    return json(200, { message: had ? 'You were already registered; we have updated your details.' : ok });
  } catch (e) { return fail(e, 'Your registration did not go through. Please email hello@crowdol.com.'); }
};

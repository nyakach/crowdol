// POST /.netlify/functions/contact  { name, email, organisation?, phone?, message, service?, page?, news?, website (empty) }
// Contact and service request forms: saved to Enquiries in the admin and emailed to ENQUIRIES_EMAIL.
import { fb } from './lib/fb.mjs';
import { json, fail, body, validEmail, clip, limited } from './lib/util.mjs';
import { sendOne, mailOn } from './lib/mail.mjs';
import { startSubscription } from './subscribe.mjs';
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  const b = await body(req);
  try {
    if (b.website) return json(200, { message: 'Thank you. We will reply within one working day.' });
    const e = { name: clip(b.name, 120), email: clip(b.email, 200).toLowerCase(), organisation: clip(b.organisation, 160), phone: clip(b.phone, 40), message: clip(b.message, 4000), service: clip(b.service, 160), page: clip(b.page, 200) };
    if (!e.name || !e.message) return json(400, { error: 'Please add your name and a message.' });
    if (!validEmail(e.email)) return json(400, { error: 'Please enter a valid email address.' });
    if (+b.elapsed > 0 && +b.elapsed < 2500) return json(200, { message: 'Thank you. We will reply within one working day.' });
    const F = fb(); if (!F) return json(503, { error: 'The form is not connected yet. Please email hello@crowdol.com.' });
    if (await limited(F, req, 'contact', 5)) return json(429, { error: 'Too many messages. Please try again later or email hello@crowdol.com.' });
    const ref = await F.db.collection('enquiries').add({ ...e, status: 'new', at: F.Timestamp.now() });
    if (mailOn()) await sendOne({ to: (process.env.ENQUIRIES_EMAIL || 'hello@crowdol.com').split(',').map(x => x.trim()), reply_to: e.email,
      subject: `${e.service ? 'Service request: ' + e.service : 'New message'} from ${e.name}${e.organisation ? ' (' + e.organisation + ')' : ''}`,
      html: `<p><b>${esc(e.name)}</b>${e.organisation ? ', ' + esc(e.organisation) : ''}<br>${esc(e.email)}${e.phone ? ' · ' + esc(e.phone) : ''}</p><p>${esc(e.message).replace(/\n/g, '<br>')}</p><p style="color:#666">From ${esc(e.page || 'crowdol.com')}. Reply to this email to answer them. Also in the admin under Enquiries (${ref.id}).</p>`,
      text: `${e.name} ${e.organisation}\n${e.email} ${e.phone}\n\n${e.message}\n\nFrom ${e.page}` }).catch(err => console.error('contact mail', err.message));
    if (b.news) await startSubscription(F, { email: e.email, name: e.name, source: 'contact form', tags: e.service ? ['enquiry'] : [] }).catch(err => console.error('contact subscribe', err.message));
    return json(200, { message: b.news ? 'Thank you. We will reply within one working day. Check your inbox to confirm the newsletter.' : 'Thank you. We will reply within one working day.' });
  } catch (err) { return fail(err, 'Your message did not go through. Please email hello@crowdol.com.'); }
};

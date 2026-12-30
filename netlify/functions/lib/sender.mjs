// Sends a campaign in batches of up to 100 emails (Resend's batch limit), picking up where the last run stopped,
// so a scheduled run (every 5 minutes) or the "Send now" call can each do part of a large list safely.
import { sign, SITE } from './util.mjs';
import { sendBatch, layout, toText, fromWith } from './mail.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const personal = (html, s) => String(html || '').replace(/\{\{\s*name\s*\}\}/g, (s.name || '').split(' ')[0].replace(/[<>&"]/g, '') || 'there');
export async function audience(F, c) {
  const snap = await F.db.collection('subscribers').where('status', '==', 'subscribed').get();
  const tags = c.audience?.tags || [];
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => !tags.length || (s.tags || []).some(t => tags.includes(t))).sort((a, b) => a.id.localeCompare(b.id));
}
const attr = v => String(v || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** The campaign's main image (1.14), at the top of the email; only site paths or https addresses, so nothing odd ends up in the email. */
export function banner(c) {
  const u = c.image && String(c.image.url || ''); if (!u || !/^(\/[^\s"<>]*|https:\/\/[^\s"<>]+)$/.test(u)) return '';
  const link = /^https?:\/\/[^\s"<>]+$/.test(c.image.link || '') ? c.image.link : '';
  const im = `<img src="${attr(u)}" alt="${attr(c.image.alt)}" width="544">`;
  return `<p>${link ? `<a href="${attr(link)}">${im}</a>` : im}</p>`;
}
export function message(c, s, opts = {}) {
  const unsub = `${SITE}/.netlify/functions/unsubscribe?s=${s.id}&t=${sign('unsub', s.id)}&c=${encodeURIComponent(c.id)}`;
  const html = layout({ html: banner(c) + personal(c.html, s), preheader: c.preheader, footer: c.footer, unsubscribe: unsub });
  return { from: fromWith(c.fromName), to: s.email, reply_to: c.replyTo || 'hello@crowdol.com', subject: (opts.test ? '[Test] ' : '') + c.subject, html, text: toText(personal(c.html, s)) + `\n\nUnsubscribe: ${unsub}`,
    headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    tags: opts.test ? [{ name: 'kind', value: 'test' }] : [{ name: 'campaign', value: String(c.id).replace(/[^\w-]/g, '_') }, { name: 'sub', value: s.id }] };
}
/** Sends the next part of a campaign that is due. Returns how many were sent in this run. */
export async function work(F, id, budgetMs = 20000) {
  const ref = F.db.doc('campaigns/' + id), started = Date.now();
  // claim the campaign for this run, so two runs never send the same part
  const c = await F.db.runTransaction(async t => {
    const d = await t.get(ref); if (!d.exists) return null; const x = { id: d.id, ...d.data() };
    const due = (x.status === 'scheduled' && x.sendAt && x.sendAt.toMillis() <= Date.now()) || x.status === 'sending';
    const free = !x.lockUntil || x.lockUntil.toMillis() < Date.now();
    if (!due || !free) return null;
    t.update(ref, { status: 'sending', lockUntil: F.Timestamp.fromMillis(Date.now() + budgetMs + 15000), ...(x.status === 'scheduled' ? { startedAt: F.Timestamp.now() } : {}) });
    return x;
  });
  if (!c) return 0;
  const list = await audience(F, c), after = c.cursor || '';
  const todo = list.filter(s => s.id > after);
  let sent = 0, last = after;
  try {
    for (let i = 0; i < todo.length && Date.now() - started < budgetMs; i += 100) {
      const part = todo.slice(i, i + 100);
      await sendBatch(part.map(s => message(c, s)));
      sent += part.length; last = part[part.length - 1].id;
      await ref.update({ cursor: last, 'stats.sent': F.FieldValue.increment(part.length) });
      await sleep(600);   // stay under Resend's rate limit
    }
    const done = !todo.length || last === todo[todo.length - 1].id;
    await ref.update({ lockUntil: null, ...(done ? { status: 'sent', sentAt: F.Timestamp.now(), recipients: list.length } : {}) });
  } catch (e) { await ref.update({ lockUntil: null, lastError: String(e.message).slice(0, 300) }); throw e; }
  return sent;
}

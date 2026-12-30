// Newsletter: subscribers (double opt-in), lists by tag, campaigns written in the same editor, test sends,
// scheduled sending through the server (Resend), and results from delivery, open and click events.
import { S, db, fs, el, toast, field, select, modal, confirmBox, can, email, api, table, pill, fdate, ftime, friendly, ts, bodyOf } from './core.js';
import { richEditor, pickMedia, cleanHtml } from './editor.js';
const { collection, doc, getDocs, getDoc, setDoc, updateDoc, query, orderBy, limit, serverTimestamp, writeBatch } = fs;

const SUB = { pending: ['Waiting for confirmation', 'warn'], subscribed: ['Subscribed', 'ok'], unsubscribed: ['Unsubscribed', ''], bounced: ['Bounced', 'bad'], complained: ['Marked as spam', 'bad'] };
const CAMP = { draft: ['Draft', ''], scheduled: ['Scheduled', 'info'], sending: ['Sending', 'warn'], sent: ['Sent', 'ok'], cancelled: ['Cancelled', ''] };
const subPill = s => pill(...(SUB[s] || [s, ''])), campPill = s => pill(...(CAMP[s] || [s, '']));
export const subId = async e => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e.trim().toLowerCase())))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
const valid = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const csvCell = c => { let s = c == null ? '' : String(c); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
function download(name, text) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: name }); document.body.append(a); a.click(); setTimeout(() => a.remove(), 500); }
export function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

// ---------- subscribers ----------
export async function subscribersView(main) {
  let subs = [];
  try { subs = (await getDocs(collection(db, 'subscribers'))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { return main.replaceChildren(el('p', { class: 'msg', text: friendly(e) })); }
  const q = el('input', { type: 'search', placeholder: 'Email, name or tag' }), st = select(Object.entries(SUB).map(([k, v]) => [k, v[0]]), 'subscribed', 'Every status');
  const box = el('div', {});
  const tags = [...new Set(subs.flatMap(s => s.tags || []))].sort();
  const pick = () => subs.filter(s => (!st.value || s.status === st.value) && (!q.value || [s.email, s.name, ...(s.tags || [])].join(' ').toLowerCase().includes(q.value.toLowerCase())));
  const draw = () => { const L = pick().sort((a, b) => ts(b.at) - ts(a.at));
    box.replaceChildren(el('p', { class: 'hint', text: `${L.length} shown. ${subs.filter(s => s.status === 'subscribed').length} subscribed, ${subs.filter(s => s.status === 'pending').length} waiting to confirm.` }),
      table([['Email', s => s.email], ['Name', s => s.name || ''], ['Status', s => subPill(s.status)], ['Tags', s => (s.tags || []).join(', ')], ['Joined', s => fdate(s.confirmedAt || s.at)], ['Source', s => s.source || ''],
        ['', s => el('button', { type: 'button', class: 'link', text: 'Edit', onclick: () => edit(s) }), 'right']], L.slice(0, 500), 'No subscribers match.')); };
  q.oninput = draw; st.onchange = draw;
  const edit = async s => {
    const t = el('input', { type: 'text', value: (s.tags || []).join(', ') }), status = select(Object.entries(SUB).map(([k, v]) => [k, v[0]]), s.status), nm = el('input', { type: 'text', value: s.name || '' });
    const ok = await modal(s.email, el('div', {}, field('Name', nm), field('Tags (lists)', t, 'Separate with commas, for example: ngo, webinar, kisumu'), field('Status', status, 'Only mark someone subscribed if they asked to be.')), [{ label: 'Save' }]);
    if (!ok) return;
    try { await updateDoc(doc(db, 'subscribers', s.id), { name: nm.value.trim(), tags: t.value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean), status: status.value, updatedBy: email(), updatedAt: serverTimestamp() }); Object.assign(s, { name: nm.value.trim(), tags: t.value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean), status: status.value }); draw(); toast('Saved'); }
    catch (e) { toast(friendly(e), true); }
  };
  const add = async () => {
    const e = el('input', { type: 'email' }), n = el('input', { type: 'text' }), t = el('input', { type: 'text' }), consent = el('input', { type: 'checkbox' }), confirmMail = el('input', { type: 'checkbox', checked: true });
    const ok = await modal('Add a subscriber', el('div', {}, field('Email', e), field('Name', n), field('Tags', t), el('label', { class: 'check' }, consent, ' This person asked to receive the newsletter'), el('label', { class: 'check' }, confirmMail, ' Send them a confirmation email (recommended)')),
      [{ label: 'Add', run: () => { if (!valid(e.value.trim())) { toast('Enter a valid email.', true); return false; } if (!consent.checked) { toast('Only add people who asked to receive it.', true); return false; } return true; } }]);
    if (!ok) return;
    try { const r = await api('subscribers', { action: 'add', email: e.value.trim(), name: n.value.trim(), tags: t.value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean), confirm: confirmMail.checked }); toast(r.message || 'Added'); subscribersView(main); }
    catch (err) { toast(err.message, true); }
  };
  const imp = async () => {
    const file = el('input', { type: 'file', accept: '.csv,text/csv' }), t = el('input', { type: 'text', placeholder: 'imported' }), consent = el('input', { type: 'checkbox' }), confirmMail = el('input', { type: 'checkbox' });
    const ok = await modal('Import subscribers from a CSV file', el('div', {}, el('p', { class: 'hint', text: 'The file needs an email column; name and tags columns are used if present. Export it from your old newsletter tool.' }), file, field('Add this tag to everyone', t),
      el('label', { class: 'check' }, consent, ' Everyone in this file agreed to receive Crowdol emails (Kenya Data Protection Act)'), el('label', { class: 'check' }, confirmMail, ' Ask them to confirm again by email (use this if you are not sure)')),
      [{ label: 'Import', run: () => { if (!file.files[0]) { toast('Choose a file.', true); return false; } if (!consent.checked) { toast('Only import people who agreed to receive emails.', true); return false; } return true; } }]);
    if (!ok) return;
    const rows = parseCsv(await file.files[0].text()); const head = rows[0].map(h => h.trim().toLowerCase());
    const ei = head.findIndex(h => /e-?mail/.test(h)), ni = head.findIndex(h => /name/.test(h)), ti = head.findIndex(h => /tag|list|group/.test(h));
    if (ei < 0) return toast('No email column found in the file.', true);
    const people = rows.slice(1).map(r => ({ email: (r[ei] || '').trim(), name: ni >= 0 ? (r[ni] || '').trim() : '', tags: [...(ti >= 0 ? (r[ti] || '').split(/[|,]/) : []), t.value].map(x => x.trim().toLowerCase()).filter(Boolean) })).filter(p => valid(p.email));
    if (!people.length) return toast('No valid email addresses found in the file.', true);
    // 1.13: sends 100 at a time (20 when confirmation emails go out) and carries on from where the server stopped
    let added = 0, i = 0; const size = confirmMail.checked ? 20 : 100;
    try {
      while (i < people.length) {
        toast(`Importing… ${i} of ${people.length}`);
        const r = await api('subscribers', { action: 'import', people: people.slice(i, i + size), confirm: confirmMail.checked });
        added += r.added || 0; i += Math.max(1, r.done || Math.min(size, people.length - i));
      }
      toast(`${added} added, ${people.length - added} were already on the list or left it earlier.`); subscribersView(main);
    } catch (err) { toast(`${err.message} ${added} were added before it stopped; import the same file again to add the rest.`, true); subscribersView(main); }
  };
  const exp = () => download(`crowdol-subscribers-${new Date().toISOString().slice(0, 10)}.csv`, [['email', 'name', 'status', 'tags', 'joined', 'source'], ...pick().map(s => [s.email, s.name, s.status, (s.tags || []).join('|'), fdate(s.confirmedAt || s.at), s.source])].map(r => r.map(csvCell).join(',')).join('\r\n'));
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Subscribers' }), el('div', { class: 'row' }, el('button', { type: 'button', text: 'Add a subscriber', onclick: add }), el('button', { type: 'button', class: 'ghost', text: 'Import CSV', onclick: imp }), el('button', { type: 'button', class: 'ghost', text: 'Download CSV', onclick: exp }))),
    el('p', { class: 'hint', text: 'People join through the forms on crowdol.com and confirm by email (double opt-in). Every email has an unsubscribe link, and anyone who unsubscribes is never emailed again.' + (tags.length ? ' Lists in use: ' + tags.join(', ') + '.' : '') }),
    el('div', { class: 'row filters' }, field('Search', q), field('Status', st)), box);
  draw();
}

// ---------- campaigns ----------
export async function campaignsView(main, go) {
  let L = [];
  try { L = (await getDocs(collection(db, 'campaigns'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ts(b.updatedAt || b.createdAt) - ts(a.updatedAt || a.createdAt)); } catch (e) { return main.replaceChildren(el('p', { class: 'msg', text: friendly(e) })); }
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Campaigns' }), el('a', { class: 'btn', href: '#/campaigns/new', text: 'New campaign' })),
    table([['Subject', c => el('a', { href: '#/campaigns/' + c.id, text: c.subject || '(no subject)' })], ['Status', c => campPill(c.status)], ['Audience', c => c.audience?.tags?.length ? c.audience.tags.join(', ') : 'Everyone subscribed'],
      ['Sent', c => c.stats?.sent ? String(c.stats.sent) : '—', 'num'], ['Opened', c => c.stats?.sent ? pct(c.stats.opened, c.stats.sent) : '—', 'num'], ['Clicked', c => c.stats?.sent ? pct(c.stats.clicked, c.stats.sent) : '—', 'num'], ['When', c => ftime(c.sentAt || c.sendAt || c.updatedAt)]], L, 'No campaigns yet. Write your first one.'));
}
const pct = (a, b) => `${Math.round((a || 0) / b * 100)}% (${a || 0})`;

export async function campaignEdit(main, id, go, uploadImage) {
  const isNew = !id || id.startsWith('new');
  let c = { id: 'c' + Date.now().toString(36), subject: '', preheader: '', html: '', audience: { tags: [] }, status: 'draft', fromName: (S.site?.newsletter?.fromName) || 'Crowdol', replyTo: S.site?.newsletter?.replyTo || 'hello@crowdol.com' };
  if (!isNew) { const d = await getDoc(doc(db, 'campaigns', id)); if (!d.exists()) return main.replaceChildren(el('p', { text: 'Campaign not found.' })); c = { id: d.id, ...d.data() }; }
  const fromPost = new URLSearchParams(location.hash.split('?')[1] || '').get('post');
  if (isNew && fromPost) { const p = S.posts.find(x => x.id === fromPost); if (p) { const h = await bodyOf(p); c.subject = p.title; c.preheader = p.ai?.summary?.slice(0, 120) || p.seo?.description || '';
    c.html = `${p.image ? `<p><img src="${/^https?:/.test(p.image) ? p.image : 'https://crowdol.com' + p.image}" alt="${p.imageAlt || ''}"></p>` : ''}<h2>${p.title}</h2><p>${p.ai?.summary || p.seo?.description || ''}</p><p><a href="https://crowdol.com/${p.slug}/">Read the full article on crowdol.com</a></p>`; c.postId = p.id; } }
  const locked = ['sending', 'sent'].includes(c.status);
  const subj = el('input', { type: 'text', value: c.subject, maxlength: 150 }), pre = el('input', { type: 'text', value: c.preheader || '', maxlength: 150 });
  const fromName = el('input', { type: 'text', value: c.fromName || 'Crowdol', maxlength: 60 }), reply = el('input', { type: 'email', value: c.replyTo || 'hello@crowdol.com' });
  const ed = richEditor(c.html, { pickImage: () => pickMedia(uploadImage) });
  // 1.14: a main image at the top of the email (a banner or poster), chosen from Media or uploaded, with an optional link
  let img = c.image && c.image.url ? { ...c.image } : null;
  const imgLink = el('input', { type: 'url', value: img?.link || '', placeholder: 'https://crowdol.com/…' });
  const imgBox = el('div', { class: 'camp-img' });
  const drawImg = () => imgBox.replaceChildren(img ? el('img', { src: img.url, alt: img.alt || '', style: 'max-width:100%;height:auto;display:block;border-radius:6px;margin:0 0 8px' }) : el('p', { class: 'hint', text: 'No main image. It appears at the top of the email, above the text.' }),
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'ghost sm', text: img ? 'Change image' : 'Attach image', onclick: async () => { const m = await pickMedia(uploadImage); if (m) { img = { url: m.url, alt: m.alt || '' }; drawImg(); } } }),
      img ? el('button', { type: 'button', class: 'link danger', text: 'Remove', onclick: () => { img = null; drawImg(); } }) : null));
  drawImg();
  let subs = []; try { subs = (await getDocs(collection(db, 'subscribers'))).docs.map(d => d.data()).filter(s => s.status === 'subscribed'); } catch (e) { }
  const tags = [...new Set(subs.flatMap(s => s.tags || []))].sort();
  const tagBox = el('div', { class: 'checklist' }, tags.length ? tags.map(t => el('label', {}, el('input', { type: 'checkbox', value: t, checked: (c.audience?.tags || []).includes(t) ? true : null, onchange: () => drawCount() }), ` ${t} (${subs.filter(s => (s.tags || []).includes(t)).length})`)) : el('p', { class: 'hint', text: 'No lists yet: the campaign goes to everyone subscribed.' }));
  const countEl = el('p', { class: 'hint' });
  const chosen = () => [...tagBox.querySelectorAll('input:checked')].map(x => x.value);
  const drawCount = () => { const t = chosen(); countEl.textContent = `Goes to ${t.length ? subs.filter(s => (s.tags || []).some(x => t.includes(x))).length : subs.length} confirmed subscribers.`; };
  drawCount();
  const sendAt = el('input', { type: 'datetime-local' });
  const data = () => ({ subject: subj.value.trim(), preheader: pre.value.trim(), fromName: fromName.value.trim() || 'Crowdol', replyTo: reply.value.trim(), html: cleanHtml(ed.get()), image: img ? { url: img.url, alt: (img.alt || '').slice(0, 200), link: /^https?:\/\//.test(imgLink.value.trim()) ? imgLink.value.trim().slice(0, 500) : '' } : null, audience: { tags: chosen() }, postId: c.postId || null, updatedBy: email(), updatedAt: serverTimestamp() });
  const save = async (quiet) => { if (!subj.value.trim()) { toast('Add a subject line.', true); return false; }
    try { await setDoc(doc(db, 'campaigns', c.id), { ...data(), status: c.status === 'scheduled' ? 'scheduled' : 'draft', createdBy: c.createdBy || email(), createdAt: c.createdAt || serverTimestamp() }, { merge: true }); if (!quiet) toast('Saved'); if (isNew) history.replaceState(null, '', '#/campaigns/' + c.id); return true; }
    catch (e) { toast(friendly(e), true); return false; } };
  const test = async () => { if (!await save(true)) return; const to = el('input', { type: 'text', value: email() });
    const ok = await modal('Send a test', field('Send to (separate with commas, up to 5)', to), [{ label: 'Send test' }]); if (!ok) return;
    try { const r = await api('newsletter', { action: 'test', id: c.id, to: to.value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 5) }); toast(r.message || 'Test sent'); } catch (e) { toast(e.message, true); } };
  const send = async (later) => { if (!await save(true)) return;
    const when = later ? new Date(sendAt.value) : new Date(); if (later && !(when > new Date())) return toast('Choose a time in the future.', true);
    if (!await confirmBox(later ? 'Schedule this campaign?' : 'Send this campaign now?', `${countEl.textContent} ${later ? 'It will start at ' + when.toLocaleString('en-GB') + '.' : ''} You cannot take it back once it has gone.`, later ? 'Schedule' : 'Send now', false)) return;
    try { const r = await api('newsletter', { action: 'send', id: c.id, at: when.toISOString() }); toast(r.message || 'Sending'); go('#/campaigns'); } catch (e) { toast(e.message, true); } };
  const cancel = async () => { try { await api('newsletter', { action: 'cancel', id: c.id }); toast('Cancelled'); go('#/campaigns'); } catch (e) { toast(e.message, true); } };
  const st = c.stats || {};
  main.replaceChildren(el('div', { class: 'head' }, el('a', { href: '#/campaigns', text: '‹ All campaigns' }), el('h1', { text: isNew ? 'New campaign' : c.subject || 'Campaign' }), campPill(c.status)),
    c.status === 'sent' || c.status === 'sending' ? el('section', { class: 'panel stats' }, el('h2', { text: 'Results' }), el('dl', { class: 'kv' },
      ...[['Sent', st.sent || 0], ['Delivered', st.delivered || 0], ['Opened', st.sent ? pct(st.opened, st.sent) : '—'], ['Clicked', st.sent ? pct(st.clicked, st.sent) : '—'], ['Bounced', st.bounced || 0], ['Unsubscribed', st.unsubscribed || 0], ['Marked as spam', st.complained || 0]].flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: String(v) })])),
      el('p', { class: 'hint', text: 'Opens are approximate: some email apps block the tracking image, and others open every email automatically.' })) : null,
    el('div', { class: 'edit-grid' }, el('div', { class: 'edit-main' }, field('Subject line', subj, 'Under 60 characters reads best on phones.'), field('Preview text', pre, 'Shown after the subject in most inboxes.'),
      el('section', { class: 'panel' }, el('h2', { text: 'Main image' }), imgBox, field('Image links to (optional)', imgLink, 'Where people go when they tap the image.')),
      ed.node,
      el('p', { class: 'hint', text: 'Every email gets the Crowdol header, your address in Kisumu, why the person is receiving it and an unsubscribe link automatically. Write {{name}} to greet people by name.' })),
      el('aside', { class: 'side-panels' }, el('section', { class: 'panel' }, el('h2', { text: 'Sending' }),
        field('From name', fromName), field('Replies go to', reply), el('h3', { text: 'Who gets it' }), tagBox, countEl,
        locked ? el('p', { class: 'hint', text: c.status === 'sent' ? 'Sent ' + ftime(c.sentAt) + '.' : 'Sending now.' }) : el('div', { class: 'stack' },
          el('button', { type: 'button', class: 'ghost', text: 'Save draft', onclick: () => save() }), el('button', { type: 'button', class: 'ghost', text: 'Send a test', onclick: test }),
          el('button', { type: 'button', text: 'Send now', onclick: () => send(false) }), field('Or send later', sendAt), el('button', { type: 'button', class: 'ghost', text: 'Schedule', onclick: () => send(true) }),
          c.status === 'scheduled' ? el('button', { type: 'button', class: 'link danger', text: 'Cancel the schedule', onclick: cancel }) : null)))));
  if (locked) main.querySelectorAll('.camp-img button').forEach(x => { x.disabled = true; });
  if (locked) main.querySelectorAll('input, textarea, .rte-area').forEach(x => { x.disabled = true; x.contentEditable = 'false'; });
}

// ---------- signup forms and settings ----------
export function formsView(main) {
  const code = `<form action="https://crowdol.com/.netlify/functions/subscribe" method="post">\n  <input type="email" name="email" required placeholder="Your email">\n  <input type="hidden" name="source" value="partner-site">\n  <input type="hidden" name="tags" value="">\n  <button type="submit">Subscribe</button>\n</form>`;
  const fromName = el('input', { type: 'text', value: S.site?.newsletter?.fromName || 'Crowdol' }), reply = el('input', { type: 'email', value: S.site?.newsletter?.replyTo || 'hello@crowdol.com' });
  const footer = el('textarea', { rows: 3 }); footer.value = S.site?.newsletter?.footer || 'You are receiving this because you subscribed to Crowdol’s newsletter on crowdol.com.';
  const saveBtn = el('button', { type: 'button', text: 'Save', onclick: async () => { try { await setDoc(doc(db, 'settings', 'site'), { newsletter: { fromName: fromName.value.trim(), replyTo: reply.value.trim(), footer: footer.value.trim() } }, { merge: true }); S.site.newsletter = { fromName: fromName.value.trim(), replyTo: reply.value.trim(), footer: footer.value.trim() }; toast('Saved'); } catch (e) { toast(friendly(e), true); } } });
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Signup forms and settings' })),
    el('section', { class: 'panel' }, el('h2', { text: 'Where people sign up' }), el('p', { text: 'A signup form is already on every page of crowdol.com (in the footer), at the end of every article, and on the home page. New subscribers get an email asking them to confirm; only confirmed subscribers receive campaigns.' }),
      el('p', { text: 'To add a form to another website or a landing page, paste this code. Fill in a tag to put everyone who signs up there on a list.' }), el('pre', { class: 'code', text: code })),
    can('settings') ? el('section', { class: 'panel' }, el('h2', { text: 'Defaults for new campaigns' }), field('From name', fromName), field('Replies go to', reply), field('Footer line', footer), saveBtn) : null);
}

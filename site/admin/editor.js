// The writing screen for posts, pages and newsletters: a visual editor with an HTML view, the SEO and AI-search
// panel with live checks, and the publishing workflow (draft → review → published, or scheduled).
import { S, db, fs, el, $, toast, field, select, modal, confirmBox, can, email, slugify, api, bodyOf, statusPill, fdate, friendly, ts, loginOf } from './core.js';
import { seoCheck } from './seo.js';
const { doc, setDoc, serverTimestamp } = fs;

// ---------- the visual editor ----------
const CLEAN_TAGS = 'p,h2,h3,h4,ul,ol,li,a,strong,em,u,s,blockquote,figure,figcaption,img,table,thead,tbody,tr,th,td,br,hr,code,pre,iframe,dl,dt,dd,sup,sub';
export function richEditor(html, { onChange, pickImage } = {}) {
  const area = el('div', { class: 'rte-area prose', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Text', html: html || '<p></p>' });
  const src = el('textarea', { class: 'rte-src', 'aria-label': 'HTML', spellcheck: 'false', hidden: true });
  const exec = (c, v) => { area.focus(); document.execCommand(c, false, v); changed(); };
  const changed = () => onChange && onChange(get());
  const block = t => exec('formatBlock', t);
  const btn = (label, title, fn) => el('button', { type: 'button', class: 'tb', title, 'aria-label': title, text: label, onmousedown: e => e.preventDefault(), onclick: fn });
  let srcMode = false;
  const bar = el('div', { class: 'rte-bar', role: 'toolbar', 'aria-label': 'Formatting' },
    btn('P', 'Paragraph', () => block('p')), btn('H2', 'Heading', () => block('h2')), btn('H3', 'Subheading', () => block('h3')),
    btn('B', 'Bold', () => exec('bold')), btn('I', 'Italic', () => exec('italic')),
    btn('• List', 'Bulleted list', () => exec('insertUnorderedList')), btn('1. List', 'Numbered list', () => exec('insertOrderedList')), btn('Quote', 'Quotation', () => block('blockquote')),
    btn('Link', 'Add a link', async () => { const sel = window.getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0) : null; const u = await ask('Link address', 'https://… or /page-address/'); if (!u) return; if (range) { sel.removeAllRanges(); sel.addRange(range); } exec('createLink', u); area.querySelectorAll('a[href^="http"]').forEach(a => { if (!/crowdol\.com/.test(a.href)) a.rel = 'noopener'; }); }),
    btn('Unlink', 'Remove link', () => exec('unlink')),
    btn('Image', 'Insert an image', async () => { const sel = window.getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0) : null; const m = pickImage && await pickImage(); if (!m) return; if (range) { sel.removeAllRanges(); sel.addRange(range); } exec('insertHTML', `<figure><img src="${attr(m.url)}" alt="${attr(m.alt || '')}"${m.width ? ` width="${m.width}" height="${m.height}"` : ''}>${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure><p></p>`); }),
    btn('Table', 'Insert a table', () => exec('insertHTML', '<table><thead><tr><th>Heading</th><th>Heading</th></tr></thead><tbody><tr><td>Text</td><td>Text</td></tr><tr><td>Text</td><td>Text</td></tr></tbody></table><p></p>')),
    btn('Video', 'Embed a YouTube video', async () => { const u = await ask('YouTube address', 'https://www.youtube.com/watch?v=…'); const m = u && u.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/); if (!m) return u && toast('That is not a YouTube address.', true); exec('insertHTML', `<figure><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="YouTube video" allowfullscreen></iframe></figure><p></p>`); }),
    btn('Line', 'Divider', () => exec('insertHorizontalRule')),
    btn('Clear', 'Remove formatting', () => exec('removeFormat')),
    btn('HTML', 'Edit the HTML', () => { srcMode = !srcMode; if (srcMode) { src.value = area.innerHTML; src.hidden = false; area.hidden = true; } else { area.innerHTML = cleanHtml(src.value); src.hidden = true; area.hidden = false; changed(); } }));
  area.addEventListener('input', changed);
  src.addEventListener('input', changed);
  // paste: keep the structure, drop the styles that come from Word, Google Docs and web pages
  area.addEventListener('paste', e => { const h = e.clipboardData.getData('text/html'); if (!h) return; e.preventDefault(); document.execCommand('insertHTML', false, cleanHtml(h)); changed(); });
  area.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); bar.children[8].click(); } });
  const get = () => cleanHtml(srcMode ? src.value : area.innerHTML);
  return { node: el('div', { class: 'rte' }, bar, area, src), get, set: h => { area.innerHTML = h; src.value = h; } };
}
export function cleanHtml(h) {
  const tpl = document.createElement('template'); tpl.innerHTML = String(h || '');
  const ok = new Set(CLEAN_TAGS.split(','));
  const walk = n => {
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 8) { c.remove(); continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName.toLowerCase();
      if (['script', 'style', 'meta', 'link', 'object', 'embed', 'form', 'input', 'button'].includes(t)) { c.remove(); continue; }
      walk(c);
      if (t === 'b') { replaceTag(c, 'strong'); continue; } if (t === 'i') { replaceTag(c, 'em'); continue; } if (t === 'h1') { replaceTag(c, 'h2'); continue; }
      if (t === 'div' || t === 'section') { if ([...c.childNodes].some(x => x.nodeType === 1 && /^(P|H\d|UL|OL|TABLE|FIGURE|BLOCKQUOTE)$/.test(x.tagName))) c.replaceWith(...c.childNodes); else replaceTag(c, 'p'); continue; }
      if (!ok.has(t)) { c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) {
        const keep = (t === 'a' && ['href', 'title', 'rel', 'target'].includes(a.name)) || (t === 'img' && ['src', 'alt', 'width', 'height'].includes(a.name)) || (t === 'iframe' && ['src', 'title', 'allowfullscreen'].includes(a.name)) || (['td', 'th'].includes(t) && ['colspan', 'rowspan'].includes(a.name));
        if (!keep) c.removeAttribute(a.name);
      }
      if (t === 'a' && /^\s*javascript:/i.test(c.getAttribute('href') || '')) c.removeAttribute('href');
      if (t === 'iframe' && !/^https:\/\/(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com)\//.test(c.getAttribute('src') || '')) c.remove();
    }
  };
  const replaceTag = (c, t) => { const n = document.createElement(t); n.append(...c.childNodes); c.replaceWith(n); };
  walk(tpl.content);
  return tpl.innerHTML.replace(/<p>(\s|&nbsp;|<br>)*<\/p>/g, '').trim();
}
const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = s => esc(s).replace(/"/g, '&quot;');
async function ask(label, ph) { const i = el('input', { type: 'text', placeholder: ph }); const r = await modal(label, field(label, i), [{ label: 'Insert', run: () => i.value.trim() || false }]); return typeof r === 'string' ? r : null; }

// ---------- media picker ----------
export async function pickMedia(uploadFn) {
  return new Promise(res => {
    let chosen = null;
    const q = el('input', { type: 'search', placeholder: 'Search images' });
    const grid = el('div', { class: 'media-grid' });
    const draw = () => { grid.replaceChildren(...S.media.filter(m => /\.(jpe?g|png|webp|gif|svg|avif)(\?|$)/i.test(m.url) && (!q.value || (m.title + ' ' + m.alt + ' ' + m.url).toLowerCase().includes(q.value.toLowerCase()))).slice(0, 120)
      .map(m => el('button', { type: 'button', class: 'media-pick', title: m.title || m.url, onclick: e => { chosen = m; grid.querySelectorAll('.on').forEach(x => x.classList.remove('on')); e.currentTarget.classList.add('on'); alt.value = m.alt || ''; } }, el('img', { src: m.url, alt: '', loading: 'lazy' })))); };
    q.oninput = draw;
    const alt = el('input', { type: 'text', placeholder: 'What the image shows' }), cap = el('input', { type: 'text' });
    const up = el('input', { type: 'file', accept: 'image/*' });
    up.onchange = async () => { if (!up.files[0]) return; try { const m = await uploadFn(up.files[0]); chosen = m; S.media.unshift(m); draw(); toast('Uploaded'); } catch (e) { toast(friendly(e), true); } };
    draw();
    modal('Choose an image', el('div', {}, el('div', { class: 'row' }, q, el('label', { class: 'btn ghost' }, 'Upload new', up)), grid, field('Alt text (describe the image)', alt, 'Needed for accessibility and search.'), field('Caption (optional)', cap)),
      [{ label: 'Use this image', run: () => { if (!chosen) { toast('Choose an image first.', true); return false; } return { ...chosen, alt: alt.value.trim(), caption: cap.value.trim() }; } }]).then(r => res(r && typeof r === 'object' ? r : null));
  });
}

// ---------- post and page editing ----------
export async function editItem(main, kind, id, { go, uploadImage }) {
  const list = kind === 'post' ? S.posts : S.pages;
  const isNew = !id || id === 'new';
  const base = isNew ? { id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: kind, status: 'draft', title: '', slug: '', html: '', excerpt: '', categories: [], tags: [], image: '', imageAlt: '', author: S.me?.login || loginOf(email()), authorUid: S.user.uid, seo: {}, ai: { summary: '', faqs: [] }, date: new Date().toISOString() }
    : list.find(x => x.id === id);
  if (!base) { main.replaceChildren(el('p', { text: 'This item was not found.' })); return; }
  const it = JSON.parse(JSON.stringify(base)); it.seo = it.seo || {}; it.ai = it.ai || { summary: '', faqs: [] }; it.ai.faqs = it.ai.faqs || [];
  it.html = await bodyOf(base);
  const mine = !base.authorUid || base.authorUid === S.user.uid;
  const editable = can('publish') || (kind === 'post' && can('write') && base.authorUid === S.user.uid && ['draft', 'review', 'changes'].includes(base.status || 'draft')) || (isNew && can('write') && kind === 'post');
  if (kind === 'page' && !can('pages')) { main.replaceChildren(el('p', { text: 'Only editors can change pages.' })); return; }
  const oldSlug = base.slug;
  let dirty = false; const mark = () => { dirty = true; check(); };

  const title = el('input', { type: 'text', class: 'big', value: it.title, placeholder: kind === 'post' ? 'Title of the article' : 'Page title', maxlength: 200 });
  const slug = el('input', { type: 'text', value: it.slug, placeholder: 'web-address', pattern: '[a-z0-9-]*' });
  let slugTouched = !!it.slug;
  title.oninput = () => { it.title = title.value; if (!slugTouched && !base.wpId) { slug.value = slugify(title.value); it.slug = slug.value; } mark(); };
  slug.oninput = () => { slugTouched = true; slug.value = slugify(slug.value); it.slug = slug.value; mark(); };
  const ed = richEditor(it.html, { onChange: h => { it.html = h; mark(); }, pickImage: () => pickMedia(uploadImage) });
  const excerpt = el('textarea', { rows: 2, maxlength: 300 }); excerpt.value = it.excerpt || ''; excerpt.oninput = () => { it.excerpt = excerpt.value; mark(); };

  // SEO and AI
  const seoTitle = el('input', { type: 'text', value: it.seo.title || '', maxlength: 90, placeholder: it.title });
  const desc = el('textarea', { rows: 3, maxlength: 220 }); desc.value = it.seo.description || '';
  const kw = el('input', { type: 'text', value: it.seo.keyword || '', maxlength: 80 });
  const canon = el('input', { type: 'url', value: it.seo.canonical || '', placeholder: 'Only if this content first appeared elsewhere' });
  const noindex = el('input', { type: 'checkbox', checked: !!it.seo.noindex });
  const summary = el('textarea', { rows: 4, maxlength: 700 }); summary.value = it.ai.summary || '';
  const faqBox = el('div', { class: 'faqs' });
  const drawFaqs = () => faqBox.replaceChildren(...it.ai.faqs.map((f, i) => el('div', { class: 'faq-row' },
    el('input', { type: 'text', value: f.q, placeholder: 'A question people ask', oninput: e => { f.q = e.target.value; mark(); } }),
    el('textarea', { rows: 2, placeholder: 'A short, direct answer (one to three sentences)', oninput: e => { f.a = e.target.value; mark(); } }, f.a),
    el('button', { type: 'button', class: 'link danger', text: 'Remove', onclick: () => { it.ai.faqs.splice(i, 1); drawFaqs(); mark(); } }))),
    el('button', { type: 'button', class: 'ghost sm', text: 'Add a question', onclick: () => { it.ai.faqs.push({ q: '', a: '' }); drawFaqs(); } }));
  drawFaqs();
  const count = (inp, lo, hi, unit = 'characters') => { const c = el('small', { class: 'count' }); const f = () => { const n = unit === 'words' ? (inp.value.trim().match(/\S+/g) || []).length : inp.value.length; c.textContent = `${n} ${unit} · aim for ${lo} to ${hi}`; c.className = 'count ' + (n >= lo && n <= hi ? 'ok' : n ? 'warn' : ''); }; inp.addEventListener('input', f); f(); return c; };
  for (const [inp, k] of [[seoTitle, 'title'], [desc, 'description'], [kw, 'keyword'], [canon, 'canonical']]) inp.addEventListener('input', () => { it.seo[k] = inp.value.trim(); mark(); });
  noindex.onchange = () => { it.seo.noindex = noindex.checked; mark(); };
  summary.oninput = () => { it.ai.summary = summary.value.trim(); mark(); };
  const serp = el('div', { class: 'serp' }), checks = el('ul', { class: 'checks' }), scoreEl = el('div', { class: 'score' });
  const check = () => {
    const r = seoCheck({ ...it, html: it.html });
    scoreEl.replaceChildren(el('b', { text: r.score }), el('span', { text: ` ${r.label} · ${r.words} words` })); scoreEl.className = 'score ' + (r.score >= 80 ? 'ok' : r.score >= 55 ? 'warn' : 'bad');
    checks.replaceChildren(...r.checks.map(c => el('li', { class: c.ok ? 'ok' : 'no' }, el('span', { class: 'dot', 'aria-hidden': 'true' }), el('span', {}, el('b', { text: c.ok ? 'Done: ' : 'To do: ' }), c.text, c.ok ? '' : el('small', { text: ' ' + c.tip })))));
    serp.replaceChildren(el('span', { class: 'u', text: `crowdol.com › ${it.slug || ''}` }), el('span', { class: 't', text: (it.seo.title || it.title || 'Title') + (String(it.seo.title || it.title).includes('Crowdol') ? '' : ' | Crowdol') }), el('span', { class: 'd', text: it.seo.description || it.excerpt || 'Add a meta description: this is what people read under your title in search results.' }));
  };

  // details
  const cats = S.terms.filter(t => t.kind === 'category').sort((a, b) => a.name.localeCompare(b.name));
  const catBox = el('div', { class: 'checklist' }, cats.map(t => el('label', {}, el('input', { type: 'checkbox', value: t.slug, checked: (it.categories || []).includes(t.slug) ? true : null, onchange: e => { it.categories = [...catBox.querySelectorAll('input:checked')].map(x => x.value); mark(); } }), ' ' + t.name)));
  const tagIn = el('input', { type: 'text', value: (it.tags || []).map(s => (S.terms.find(t => t.kind === 'tag' && t.slug === s) || { name: s }).name).join(', '), placeholder: 'social media, PR, Kenya' });
  tagIn.onchange = () => { it.tags = tagIn.value.split(',').map(x => slugify(x)).filter(Boolean); it.newTags = tagIn.value.split(',').map(x => x.trim()).filter(Boolean); mark(); };
  const authorSel = select(S.people.map(p => [p.login, p.name]), it.author); authorSel.disabled = !can('publish'); authorSel.onchange = () => { it.author = authorSel.value; mark(); };
  const when = el('input', { type: 'datetime-local', value: localDT(it.date) }); when.onchange = () => { it.date = new Date(when.value).toISOString(); mark(); };
  const imgPrev = el('div', { class: 'img-prev' }); const drawImg = () => imgPrev.replaceChildren(it.image ? el('img', { src: it.image, alt: it.imageAlt || '' }) : el('span', { class: 'hint', text: 'No featured image' }));
  drawImg();
  const imgBtn = el('button', { type: 'button', class: 'ghost sm', text: 'Choose image', onclick: async () => { const m = await pickMedia(uploadImage); if (m) { it.image = m.url; it.imageAlt = m.alt; drawImg(); mark(); } } });
  const imgDel = el('button', { type: 'button', class: 'link', text: 'Remove', onclick: () => { it.image = ''; drawImg(); mark(); } });

  // saving
  const save = async (status, note) => {
    if (!it.title.trim()) return toast('Add a title first.', true);
    if (it.slug === '' && !(kind === 'page' && base.slug === '')) return toast('Add a web address.', true);
    const clash = [...S.posts, ...S.pages].find(x => x.slug === it.slug && x.id !== it.id && x.status !== 'trash');
    if (clash && it.slug) return toast(`The address /${it.slug}/ is already used by “${clash.title}”.`, true);
    if ((status === 'published' || status === 'scheduled') && !can('publish')) return toast('Only editors can publish. Send it for review instead.', true);
    const data = { ...it, html: ed.get(), status, type: kind, modified: new Date().toISOString(), updatedBy: email(), updatedAt: serverTimestamp() };
    if (status === 'scheduled' && new Date(data.date) <= new Date()) return toast('Choose a date in the future to schedule.', true);
    if (status === 'published' && base.status !== 'published' && new Date(data.date) > new Date()) data.date = new Date().toISOString();
    delete data.fromSeed; delete data.saved; delete data.hasHtml; delete data.newTags;
    if (note) data.reviewNote = note;
    try {
      const batch = fs.writeBatch(db);
      batch.set(doc(db, kind === 'post' ? 'posts' : 'pages', it.id), data);
      // a new tag becomes a term; a changed address keeps the old one working
      for (const name of (it.newTags || [])) { const s = slugify(name); if (s && !S.terms.find(t => t.kind === 'tag' && t.slug === s)) { batch.set(doc(db, 'terms', 'tag_' + s), { kind: 'tag', slug: s, name }); S.terms.push({ id: 'tag_' + s, kind: 'tag', slug: s, name }); } }
      if (oldSlug && it.slug !== oldSlug && base.status === 'published' && can('publish')) batch.set(doc(db, 'redirects', 'r_' + slugify(oldSlug)), { from: `/${oldSlug}/`, to: `/${it.slug}/`, code: 301, auto: true, by: email(), at: serverTimestamp() });
      await batch.commit();
      Object.assign(base, data, { saved: true }); if (!list.includes(base)) list.unshift(base);
      dirty = false;
      if (status === 'published' || status === 'scheduled' || base.status === 'published') {
        try { const r = await api('publish', { reason: `${status === 'scheduled' ? 'Scheduled' : 'Published'}: ${it.title}` }); toast(r.message || 'Saved. The site is being rebuilt; changes are live in about a minute.'); }
        catch (e) { toast('Saved, but the site could not be rebuilt: ' + e.message, true); }
      } else toast(status === 'review' ? 'Sent for review. An editor will publish it.' : 'Draft saved');
      if (isNew) go(`#/${kind}s/${it.id}`);
      else drawActions();
    } catch (e) { toast(friendly(e), true); }
  };
  const actions = el('div', { class: 'actions' });
  const drawActions = () => {
    const st = base.status || 'draft';
    actions.replaceChildren(el('p', { class: 'state' }, statusPill(isNew ? 'draft' : st), base.reviewNote && st === 'changes' ? el('small', { text: ' ' + base.reviewNote }) : ''));
    if (!editable) { actions.append(el('p', { class: 'hint', text: can('write') ? 'This was published or written by someone else, so only an editor can change it.' : 'You can read this, but not change it.' })); return; }
    if (can('publish')) {
      actions.append(el('button', { type: 'button', text: st === 'published' ? 'Update' : 'Publish', onclick: () => save('published') }),
        el('button', { type: 'button', class: 'ghost', text: 'Schedule', onclick: () => save('scheduled') }),
        el('button', { type: 'button', class: 'ghost', text: st === 'published' ? 'Unpublish (back to draft)' : 'Save draft', onclick: () => save('draft') }));
      if (st === 'review') actions.append(el('button', { type: 'button', class: 'ghost', text: 'Ask for changes', onclick: async () => { const n = await ask('What should change?', 'Tell the author what to fix'); if (n) save('changes', n); } }));
    } else actions.append(el('button', { type: 'button', text: 'Send for review', onclick: () => save('review') }), el('button', { type: 'button', class: 'ghost', text: 'Save draft', onclick: () => save(st === 'changes' ? 'changes' : 'draft') }));
    actions.append(el('button', { type: 'button', class: 'ghost', text: 'Preview', onclick: () => preview({ ...it, html: ed.get() }) }));
    if (kind === 'post' && can('newsletter') && st === 'published') actions.append(el('button', { type: 'button', class: 'ghost', text: 'Send to subscribers', onclick: () => go(`#/campaigns/new?post=${encodeURIComponent(it.id)}`) }));
    if (!isNew && (can('publish') || (mine && st !== 'published'))) actions.append(el('button', { type: 'button', class: 'link danger', text: 'Move to bin', onclick: async () => { if (await confirmBox('Move to the bin?', st === 'published' ? 'It comes off the website at the next rebuild. Its address will show “page not found” unless you add a redirect.' : 'You can restore it from the bin later.', 'Move to bin')) save('trash'); } }));
  };
  drawActions();

  const seoPanel = el('section', { class: 'panel' }, el('h2', { text: 'Search and AI answers' }), scoreEl, serp,
    field('SEO title', seoTitle, 'Shown as the blue link in Google. Leave blank to use the title.'), count(seoTitle, 30, 60),
    field('Meta description', desc), count(desc, 120, 160),
    field('Focus keyword', kw, 'The phrase people search for.'),
    field('AI summary (“In brief”)', summary, 'Two or three sentences that answer the main question directly. Shown at the top of the article and used by ChatGPT, Gemini, Perplexity and Google AI Overviews.'), count(summary, 25, 90, 'words'),
    el('h3', { text: 'Questions people ask' }), el('p', { class: 'hint', text: 'Each question and answer is shown at the end of the article and added as FAQ data for search and AI answers.' }), faqBox,
    el('details', {}, el('summary', { text: 'Advanced' }), field('Canonical address', canon), el('label', { class: 'check' }, noindex, ' Hide from search engines (noindex)')),
    el('h3', { text: 'Checklist' }), checks);
  const side = el('aside', { class: 'side-panels' }, el('section', { class: 'panel' }, el('h2', { text: kind === 'post' ? 'Publishing' : 'Page' }), actions,
    field(kind === 'post' ? 'Publish date' : 'Date', when, 'For scheduling, choose a future date and press Schedule.'),
    kind === 'post' ? field('Author', authorSel) : null,
    el('div', { class: 'field' }, el('label', { text: 'Featured image' }), imgPrev, el('div', { class: 'row' }, imgBtn, imgDel))),
    kind === 'post' ? el('section', { class: 'panel' }, el('h2', { text: 'Categories and tags' }), catBox, field('Tags (separate with commas)', tagIn)) : null,
    seoPanel);
  window.onbeforeunload = () => dirty ? true : undefined;
  main.replaceChildren(el('div', { class: 'head' }, el('a', { href: `#/${kind}s`, text: kind === 'post' ? '‹ All posts' : '‹ All pages' }), el('h1', { text: isNew ? (kind === 'post' ? 'New post' : 'New page') : 'Edit ' + kind })),
    el('div', { class: 'edit-grid' }, el('div', { class: 'edit-main' }, field('Title', title), el('div', { class: 'field slug' }, el('label', { for: 'slug-in', text: 'Web address' }), el('div', { class: 'slug-row' }, el('span', { text: 'crowdol.com/' }), Object.assign(slug, { id: 'slug-in' }), el('span', { text: '/' })),
      base.wpId ? el('small', { class: 'hint', text: 'This address came from the old site. Changing it adds a redirect from the old one automatically.' }) : null),
      ed.node, kind === 'post' ? field('Excerpt (optional, for lists and the RSS feed)', excerpt) : null,
      kind === 'page' ? el('p', { class: 'hint', text: 'Page blocks you can type on their own line: {{divisions}}, {{products}}, {{clients}}, {{team}}, {{latest-posts}}, {{newsletter}}, {{pulse-cta}}, {{contact-form}}, {{request-form}}, {{contact-cta}}, {{testimonials}}.' }) : null), side));
  if (!editable) main.querySelectorAll('input, textarea, select, .rte-area').forEach(x => { x.disabled = true; x.contentEditable = 'false'; });
  check();
}
const localDT = iso => { const d = new Date(iso || Date.now()); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

export function preview(it) {
  const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to see the preview.', true);
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preview: ${esc(it.title)}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300..800&display=swap"><link rel="stylesheet" href="/assets/site.css"></head><body><p style="background:#C9A227;color:#0C1A52;padding:8px 24px;margin:0;font-weight:600">Preview. Not published yet.</p><article class="post wrap narrow"><h1>${esc(it.title)}</h1>${it.ai?.summary ? `<aside class="brief"><h2>In brief</h2><p>${esc(it.ai.summary)}</p></aside>` : ''}${it.image ? `<figure class="hero-img"><img src="${attr(it.image)}" alt=""></figure>` : ''}<div class="prose">${cleanHtml(it.html)}</div></article></body></html>`);
  w.document.close();
}

// Crowdol website admin: the screens and their routes. Signed-in team members only; what each person sees and can
// change depends on their role (Team), and Firestore rules enforce the same.
import { S, CFG, configured, auth, db, fs, authFns, ROLES, can, email, loadRole, loadAll, el, $, toast, field, select, modal, confirmBox, table, pill, statusPill, fdate, ftime, friendly, slugify, api, ts, loginOf } from './core.js';
import { editItem } from './editor.js';
import { subscribersView, campaignsView, campaignEdit, formsView } from './newsletter.js';
const { collection, doc, getDocs, setDoc, updateDoc, deleteDoc, serverTimestamp } = fs;
const app = $('#app');

// ---------- sign-in ----------
function signInScreen(msg) {
  const e = el('input', { type: 'email', autocomplete: 'email', required: true }), p = el('input', { type: 'password', autocomplete: 'current-password', required: true, minlength: 8 });
  const out = el('p', { class: 'msg', role: 'status', text: msg || '' });
  const go = async (create) => { out.textContent = ''; try { if (create) { const u = await authFns.createUserWithEmailAndPassword(auth, e.value.trim(), p.value); await authFns.sendEmailVerification(u.user); } else await authFns.signInWithEmailAndPassword(auth, e.value.trim(), p.value); } catch (err) { out.textContent = friendly(err); } };
  app.replaceChildren(el('main', { class: 'signin' }, el('img', { src: '/assets/logo-blue.png', alt: 'Crowdol', width: 160, height: 43 }), el('h1', { text: 'Website admin' }),
    el('p', { class: 'hint', text: 'For the Crowdol team. An owner or admin adds you in Team; then sign in with the same email.' }),
    el('form', { onsubmit: ev => { ev.preventDefault(); go(false); } }, field('Email', e), field('Password', p), el('div', { class: 'row' }, el('button', { type: 'submit', text: 'Sign in' }), el('button', { type: 'button', class: 'ghost', text: 'Create my password', onclick: () => go(true) })),
      el('div', { class: 'row' }, el('button', { type: 'button', class: 'ghost', text: 'Sign in with Google', onclick: async () => { try { await authFns.signInWithPopup(auth, new authFns.GoogleAuthProvider()); } catch (err) { out.textContent = friendly(err); } } }),
        el('button', { type: 'button', class: 'link', text: 'Forgot your password?', onclick: async () => { if (!e.value.trim()) return out.textContent = 'Type your email first.'; try { await authFns.sendPasswordResetEmail(auth, e.value.trim()); out.textContent = 'A reset link is on its way.'; } catch (err) { out.textContent = friendly(err); } } }))), out));
}
function verifyScreen() {
  app.replaceChildren(el('main', { class: 'signin' }, el('h1', { text: 'Confirm your email' }), el('p', { text: `We sent a link to ${S.user.email}. Open it, then come back here.` }),
    el('div', { class: 'row' }, el('button', { type: 'button', text: 'I have confirmed', onclick: async () => { await authFns.reload(S.user); await S.user.getIdToken(true); if (S.user.emailVerified) start(); else toast('Not confirmed yet. Check your inbox and spam folder.', true); } }),
      el('button', { type: 'button', class: 'ghost', text: 'Send the link again', onclick: async () => { await authFns.sendEmailVerification(S.user); toast('Sent'); } }), el('button', { type: 'button', class: 'link', text: 'Sign out', onclick: () => authFns.signOut(auth) }))));
}
function noAccessScreen() {
  app.replaceChildren(el('main', { class: 'signin' }, el('h1', { text: 'You are signed in, but not on the team yet' }), el('p', { text: `Ask an owner or admin to add ${email()} in Team, then reload this page.` }), el('button', { type: 'button', class: 'ghost', text: 'Sign out', onclick: () => authFns.signOut(auth) })));
}

// ---------- shell and routes ----------
const NAV = [
  ['Content', [['', 'Dashboard', null], ['posts', 'Posts', 'write'], ['pages', 'Pages', 'pages'], ['media', 'Media', 'media'], ['topics', 'Categories and tags', 'publish'], ['people', 'Authors and team page', 'publish']]],
  ['Newsletter', [['campaigns', 'Campaigns', 'newsletter'], ['subscribers', 'Subscribers', 'newsletter'], ['forms', 'Signup forms', 'newsletter']]],
  ['Business', [['enquiries', 'Enquiries', 'enquiries']]],
  ['Site', [['team', 'Team and access', 'team'], ['redirects', 'Redirects', 'publish'], ['settings', 'Settings and SEO', 'settings']]]];
const go = h => { if (location.hash === h) route(); else location.hash = h; };
function shell(view) {
  const nav = el('nav', { class: 'side', 'aria-label': 'Admin' });
  for (const [g, items] of NAV) { const vis = items.filter(i => !i[2] || can(i[2])); if (!vis.length) continue; nav.append(el('p', { class: 'side-h', text: g }), ...vis.map(([k, t]) => el('a', { href: '#/' + k, class: view === k ? 'on' : '', 'aria-current': view === k ? 'page' : null, text: t }))); }
  nav.id = 'admin-nav';
  const main = el('main', { class: 'main', id: 'main' });
  const toggle = el('button', { type: 'button', class: 'menu-btn', 'aria-controls': 'admin-nav', 'aria-expanded': 'false', 'aria-label': 'Open menu' });
  toggle.innerHTML = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>';
  const setMenu = open => { document.body.classList.toggle('menu-open', open); toggle.setAttribute('aria-expanded', String(open)); toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); };
  setMenu(false);
  toggle.onclick = () => setMenu(!document.body.classList.contains('menu-open'));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  app.replaceChildren(el('header', { class: 'top' }, toggle, el('a', { href: '#/', class: 'brand' }, el('img', { src: '/assets/logo-white.png', alt: 'Crowdol', height: 28 }), el('span', { text: 'Website admin' })),
    el('a', { href: '/', target: '_blank', rel: 'noopener', class: 'view-site', text: 'View site' }),
    el('span', { class: 'who', text: `${S.user.displayName || email()} · ${ROLES[S.role]?.label || S.role}` }), el('button', { type: 'button', class: 'link-w', text: 'Sign out', onclick: () => authFns.signOut(auth) })),
    el('div', { class: 'layout' }, nav, main));
  return main;
}
async function route() {
  window.onbeforeunload = null;
  const [path, ...rest] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  const main = shell(path);
  const uploadImage = f => uploadMedia(f);
  try {
    if (path === 'posts' && rest[0]) return await editItem(main, 'post', rest[0], { go, uploadImage });
    if (path === 'pages' && rest[0]) return await editItem(main, 'page', rest[0], { go, uploadImage });
    if (path === 'campaigns' && rest[0]) return can('newsletter') ? await campaignEdit(main, rest[0], go, uploadImage) : denied(main);
    const V = { '': dashboard, posts: m => listView(m, 'post'), pages: m => can('pages') ? listView(m, 'page') : denied(m), media: m => can('media') ? mediaView(m) : denied(m), topics: m => can('publish') ? topicsView(m) : denied(m), people: m => can('publish') ? peopleView(m) : denied(m),
      campaigns: m => can('newsletter') ? campaignsView(m, go) : denied(m), subscribers: m => can('newsletter') ? subscribersView(m) : denied(m), forms: m => can('newsletter') ? formsView(m) : denied(m),
      enquiries: m => can('enquiries') ? enquiriesView(m) : denied(m), team: m => can('team') ? teamView(m) : denied(m), redirects: m => can('publish') ? redirectsView(m) : denied(m), settings: m => can('settings') ? settingsView(m) : denied(m) }[path] || dashboard;
    await V(main);
  } catch (e) { console.error(e); main.replaceChildren(el('div', { class: 'panel' }, el('h2', { text: 'Something went wrong' }), el('p', { text: friendly(e) }))); }
}
const denied = m => m.replaceChildren(el('p', { class: 'msg', text: 'Your role does not include this. An owner or admin can change it in Team and access.' }));
window.addEventListener('hashchange', route);

// ---------- dashboard ----------
async function dashboard(main) {
  const mineOrAll = S.posts.filter(p => can('publish') || p.authorUid === S.user.uid);
  const review = S.posts.filter(p => p.status === 'review'), drafts = mineOrAll.filter(p => ['draft', 'changes'].includes(p.status)), sched = S.posts.filter(p => p.status === 'scheduled' && new Date(p.date) > new Date());
  let builds = [], enquiries = [];
  if (can('publish')) try { builds = (await getDocs(collection(db, 'builds'))).docs.map(d => d.data()).sort((a, b) => ts(b.at) - ts(a.at)).slice(0, 5); } catch (e) { }
  if (can('enquiries')) try { enquiries = (await getDocs(collection(db, 'enquiries'))).docs.map(d => ({ id: d.id, ...d.data() })).filter(x => x.status === 'new'); } catch (e) { }
  const live = S.posts.filter(p => p.status === 'published').length;
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Dashboard' }), can('write') ? el('a', { class: 'btn', href: '#/posts/new', text: 'Write a post' }) : null),
    el('dl', { class: 'kpis' }, ...[['Published posts', live], ['Pages', S.pages.filter(p => p.status === 'published').length], ['Waiting for review', review.length], ['Scheduled', sched.length], ...(can('enquiries') ? [['New enquiries', enquiries.length]] : [])].flatMap(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: String(v) })))),
    can('publish') && review.length ? el('section', { class: 'panel' }, el('h2', { text: 'Waiting for your review' }), table([['Title', p => el('a', { href: '#/posts/' + p.id, text: p.title })], ['Author', p => authorName(p.author)], ['Sent', p => fdate(p.updatedAt || p.modified)]], review)) : null,
    drafts.length ? el('section', { class: 'panel' }, el('h2', { text: can('publish') ? 'Drafts' : 'Your drafts' }), table([['Title', p => el('a', { href: '#/posts/' + p.id, text: p.title || '(untitled)' })], ['Status', p => statusPill(p.status)], ['Changed', p => fdate(p.updatedAt || p.modified)]], drafts.slice(0, 10))) : null,
    sched.length ? el('section', { class: 'panel' }, el('h2', { text: 'Scheduled' }), table([['Title', p => el('a', { href: '#/posts/' + p.id, text: p.title })], ['Goes live', p => ftime(p.date)]], sched)) : null,
    can('enquiries') && enquiries.length ? el('section', { class: 'panel' }, el('h2', { text: 'New enquiries' }), table([['From', x => `${x.name} (${x.organisation || x.email})`], ['About', x => x.service || 'General'], ['Received', x => ftime(x.at)]], enquiries.slice(0, 5)), el('a', { href: '#/enquiries', text: 'All enquiries' })) : null,
    can('publish') ? el('section', { class: 'panel' }, el('h2', { text: 'Website updates' }), el('p', { class: 'hint', text: 'Publishing rebuilds crowdol.com. A rebuild takes about a minute.' }), builds.length ? table([['When', b => ftime(b.at)], ['Why', b => b.reason || ''], ['Who', b => b.by || '']], builds) : el('p', { class: 'hint', text: 'No rebuilds yet.' }),
      el('button', { type: 'button', class: 'ghost', text: 'Rebuild the site now', onclick: async () => { try { const r = await api('publish', { reason: 'Rebuild from the dashboard' }); toast(r.message || 'Rebuilding'); } catch (e) { toast(e.message, true); } } })) : null,
    el('section', { class: 'panel' }, el('h2', { text: 'Your role' }), el('p', { text: `${ROLES[S.role].label}: ${ROLES[S.role].note}` })));
}
const authorName = l => (S.people.find(p => p.login === l) || { name: l || '' }).name;

// ---------- posts and pages ----------
function listView(main, kind) {
  const L = kind === 'post' ? S.posts : S.pages;
  const q = el('input', { type: 'search', placeholder: 'Search titles and addresses' });
  const st = select([['published', 'Published'], ['draft', 'Draft'], ['review', 'Waiting for review'], ['changes', 'Changes asked'], ['scheduled', 'Scheduled'], ['redirected', 'Redirected'], ['trash', 'In the bin']], '', 'Every status, except the bin');
  const mine = el('input', { type: 'checkbox', checked: !can('publish') && kind === 'post' });
  const box = el('div', {});
  const draw = () => {
    const rows = L.filter(p => (st.value ? p.status === st.value : p.status !== 'trash') && (!mine.checked || p.authorUid === S.user.uid) && (!q.value || (p.title + ' ' + p.slug).toLowerCase().includes(q.value.toLowerCase())))
      .sort((a, b) => ts(b.updatedAt || b.modified || b.date) - ts(a.updatedAt || a.modified || a.date));
    box.replaceChildren(el('p', { class: 'hint', text: `${rows.length} ${kind}s` }), table([['Title', p => el('div', {}, el('a', { href: `#/${kind}s/${p.id}`, text: p.title || '(untitled)' }), el('small', { class: 'addr', text: ` /${p.slug ? p.slug + '/' : ''}` }))],
      ['Status', p => statusPill(p.status)], ...(kind === 'post' ? [['Author', p => authorName(p.author)]] : []), ['Date', p => fdate(p.date)], ['', p => p.status === 'published' ? el('a', { href: `/${p.slug ? p.slug + '/' : ''}`, target: '_blank', rel: 'noopener', text: 'View' }) : '', 'right']], rows.slice(0, 300)));
  };
  q.oninput = draw; st.onchange = draw; mine.onchange = draw;
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: kind === 'post' ? 'Posts' : 'Pages' }), (kind === 'post' ? can('write') : can('pages')) ? el('a', { class: 'btn', href: `#/${kind}s/new`, text: kind === 'post' ? 'Write a post' : 'New page' }) : null),
    el('div', { class: 'row filters' }, field('Search', q), field('Status', st), kind === 'post' ? el('label', { class: 'check' }, mine, ' Only mine') : null), box);
  draw();
}

// ---------- media ----------
async function uploadMedia(file) {
  if (!/^image\//.test(file.type)) throw new Error('Choose an image file (JPG, PNG, WebP or GIF).');
  const { blob, width, height } = await shrink(file, 2000);
  if (blob.size > 4.3 * 1024 * 1024) throw new Error('The image is too large even after resizing. Try a smaller one.');
  const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  const res = await api('media-upload', { name: file.name, type: blob.type, data, width, height });
  return { id: res.id, url: res.url, title: file.name, alt: '', width, height, at: Date.now() };
}
async function shrink(file, max) {
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return { blob: file, width: null, height: null };
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.84)); return { blob: blob || file, width: c.width, height: c.height };
}
function mediaView(main) {
  const q = el('input', { type: 'search', placeholder: 'Search by name or alt text' }), grid = el('div', { class: 'media-grid big' });
  const up = el('input', { type: 'file', accept: 'image/*', multiple: true });
  up.onchange = async () => { for (const f of up.files) { try { const m = await uploadMedia(f); S.media.unshift(m); toast('Uploaded ' + f.name); } catch (e) { toast(f.name + ': ' + e.message, true); } } draw(); };
  const draw = () => grid.replaceChildren(...S.media.filter(m => !q.value || (m.title + ' ' + m.alt + ' ' + m.url).toLowerCase().includes(q.value.toLowerCase())).slice(0, 200).map(m => el('figure', {}, el('img', { src: m.url, alt: m.alt || '', loading: 'lazy' }),
    el('figcaption', {}, el('small', { text: m.title || m.url.split('/').pop() }), el('button', { type: 'button', class: 'link', text: 'Copy address', onclick: () => { navigator.clipboard.writeText(location.origin + m.url); toast('Copied'); } }),
      m.id && !String(m.id).startsWith('wp') ? el('button', { type: 'button', class: 'link', text: 'Alt text', onclick: async () => { const i = el('input', { type: 'text', value: m.alt || '' }); if (await modal('Alt text', field('Describe the image', i), [{ label: 'Save' }])) { try { await updateDoc(doc(db, 'media', m.id), { alt: i.value.trim() }); m.alt = i.value.trim(); toast('Saved'); } catch (e) { toast(friendly(e), true); } } } }) : null))));
  q.oninput = draw; draw();
  // old WordPress files: copied into this site's own storage so they keep working after the old host closes (1.12)
  const status = el('p', { class: 'hint', text: 'Images from the old site keep their /wp-content/uploads/ addresses. This site keeps its own copy of each one: press Copy old files once, before the old WordPress site is switched off.' });
  const copyBtn = el('button', { type: 'button', class: 'btn ghost', text: 'Copy old files' });
  copyBtn.onclick = async () => {
    copyBtn.disabled = true;
    try {
      const all = await (await fetch('/admin/wp-uploads.json', { cache: 'no-store' })).json();
      const n = { copied: 0, kept: 0, missing: 0, 'too-big': 0, skipped: 0 }; let left = all.slice();
      while (left.length) {
        status.textContent = `Copying old files: ${all.length - left.length} of ${all.length} checked…`;
        const batch = left.slice(0, 12), res = await api('wp-import', { paths: batch });
        const doneNow = batch.filter(p => res.done && p in res.done);
        if (!doneNow.length) throw new Error('The copy stopped. Press Copy old files again to carry on.');
        doneNow.forEach(p => { n[res.done[p]] = (n[res.done[p]] || 0) + 1; });
        left = left.filter(p => !doneNow.includes(p));
      }
      status.textContent = `Done: ${n.copied} copied now, ${n.kept} already kept here` + (n.missing ? `, ${n.missing} not found on the old site` : '') + (n['too-big'] ? `, ${n['too-big']} too large to keep (videos still load from the old site)` : '') + '.';
      toast('Old files copied'); draw();
    } catch (e) { status.textContent = e.message; toast(e.message, true); }
    copyBtn.disabled = false;
  };
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Media' }), el('div', { class: 'row' }, can('media') ? copyBtn : null, el('label', { class: 'btn' }, 'Upload images', up))),
    el('p', { class: 'hint', text: 'Images are resized to at most 2,000 pixels and saved as WebP, so pages stay fast.' }), status, field('Search', q), grid);
}

// ---------- categories, tags, people ----------
function topicsView(main) {
  const draw = () => main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Categories and tags' }), el('button', { type: 'button', text: 'Add a category', onclick: () => edit({ kind: 'category', slug: '', name: '', description: '' }) })),
    el('p', { class: 'hint', text: 'Each category has its own page at /category/name/ with a description; write one or two sentences, it helps search engines and AI answers understand the topic.' }),
    table([['Category', t => t.name], ['Address', t => `/category/${t.slug}/`], ['Posts', t => String(S.posts.filter(p => (p.categories || []).includes(t.slug)).length), 'num'], ['Description', t => (t.description || '').slice(0, 80)], ['', t => el('button', { type: 'button', class: 'link', text: 'Edit', onclick: () => edit(t) }), 'right']], S.terms.filter(t => t.kind === 'category').sort((a, b) => a.name.localeCompare(b.name))),
    el('h2', { text: 'Tags' }), el('p', { class: 'hint', text: `${S.terms.filter(t => t.kind === 'tag').length} tags. New tags are added from the post editor. Tag pages with fewer than three posts are hidden from search engines.` }));
  const edit = async t => {
    const n = el('input', { type: 'text', value: t.name }), d = el('textarea', { rows: 3 }); d.value = t.description || '';
    const ok = await modal(t.slug ? 'Edit category' : 'New category', el('div', {}, field('Name', n), field('Description', d)), [{ label: 'Save' }]); if (!ok || !n.value.trim()) return;
    const slug = t.slug || slugify(n.value), id = 'category_' + slug;
    try { await setDoc(doc(db, 'terms', id), { kind: 'category', slug, name: n.value.trim(), description: d.value.trim() }); const ex = S.terms.find(x => x.id === id); if (ex) Object.assign(ex, { name: n.value.trim(), description: d.value.trim() }); else S.terms.push({ id, kind: 'category', slug, name: n.value.trim(), description: d.value.trim() }); toast('Saved. It shows on the site at the next update.'); draw(); }
    catch (e) { toast(friendly(e), true); }
  };
  draw();
}
function peopleView(main) {
  const draw = () => main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Authors and team page' }), el('button', { type: 'button', text: 'Add a person', onclick: () => edit({ login: '', name: '', role: '', bio: '', photo: '', showOnTeam: true, order: 50 }) })),
    el('p', { class: 'hint', text: 'Each person here can be named as an article’s author (with a page at /author/name/), and shown on the Our team page. A short bio with their expertise helps readers and search engines trust the article.' }),
    table([['Name', p => p.name], ['Role', p => p.role || ''], ['On team page', p => p.showOnTeam ? 'Yes' : 'No'], ['Posts', p => String(S.posts.filter(x => x.author === p.login).length), 'num'], ['', p => el('button', { type: 'button', class: 'link', text: 'Edit', onclick: () => edit(p) }), 'right']], S.people.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name))));
  const edit = async p => {
    const n = el('input', { type: 'text', value: p.name }), r = el('input', { type: 'text', value: p.role || '' }), b = el('textarea', { rows: 4 }); b.value = p.bio || '';
    const ph = el('input', { type: 'text', value: p.photo || '', placeholder: '/media/… or an image address' }), on = el('input', { type: 'checkbox', checked: !!p.showOnTeam }), ord = el('input', { type: 'number', value: p.order ?? 50 });
    const li = el('input', { type: 'url', value: (p.links || [])[0] || '', placeholder: 'https://www.linkedin.com/in/…' });
    const ok = await modal(p.login ? 'Edit ' + p.name : 'Add a person', el('div', {}, field('Name', n), field('Role or title', r), field('Short bio', b, 'Two or three sentences: experience and what they write about.'), field('Photo address', ph, 'Upload in Media, then copy the address here.'), field('LinkedIn', li), el('label', { class: 'check' }, on, ' Show on the Our team page'), field('Order on the team page', ord)), [{ label: 'Save' }]);
    if (!ok || !n.value.trim()) return;
    const login = p.login || slugify(n.value);
    const data = { login, name: n.value.trim(), role: r.value.trim(), bio: b.value.trim(), photo: ph.value.trim(), links: li.value.trim() ? [li.value.trim()] : [], showOnTeam: on.checked, order: +ord.value || 50 };
    try { await setDoc(doc(db, 'people', login), data); const ex = S.people.find(x => x.login === login); if (ex) Object.assign(ex, data); else S.people.push({ id: login, ...data }); toast('Saved. It shows on the site at the next update.'); draw(); } catch (e) { toast(friendly(e), true); }
  };
  draw();
}

// ---------- enquiries ----------
async function enquiriesView(main) {
  const L = (await getDocs(collection(db, 'enquiries'))).docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ts(b.at) - ts(a.at));
  const ST = [['new', 'New'], ['replied', 'Replied'], ['won', 'Became a client'], ['closed', 'Closed']];
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Enquiries' })), el('p', { class: 'hint', text: 'Messages from the contact and service request forms. Each one is also emailed to the enquiries address set in Netlify.' }),
    table([['Received', x => ftime(x.at)], ['From', x => el('div', {}, el('b', { text: x.name }), el('small', { text: ' ' + [x.organisation, x.email, x.phone].filter(Boolean).join(' · ') }))], ['About', x => x.service || 'General'],
      ['Message', x => el('details', {}, el('summary', { text: (x.message || '').slice(0, 60) + ((x.message || '').length > 60 ? '…' : '') }), el('p', { text: x.message }), el('p', {}, el('a', { href: `mailto:${x.email}?subject=${encodeURIComponent('Re: your message to Crowdol')}`, text: 'Reply by email' })))],
      ['Status', x => { const s = select(ST, x.status || 'new'); s.onchange = async () => { try { await updateDoc(doc(db, 'enquiries', x.id), { status: s.value, by: email(), updatedAt: serverTimestamp() }); toast('Saved'); } catch (e) { toast(friendly(e), true); } }; return s; }]], L, 'No enquiries yet.'));
}

// ---------- team and access ----------
async function teamView(main) {
  const L = (await getDocs(collection(db, 'team'))).docs.map(d => ({ email: d.id, ...d.data() })).sort((a, b) => a.email.localeCompare(b.email));
  const owners = CFG.OWNER_EMAILS.map(e => ({ email: e.toLowerCase(), role: 'owner', fixed: true })).filter(o => !L.find(x => x.email === o.email));
  const roleOpts = Object.entries(ROLES).filter(([k]) => k !== 'owner' || can('owners')).map(([k, v]) => [k, v.label]);
  const add = async (m) => {
    const e = el('input', { type: 'email', value: m?.email || '' }), n = el('input', { type: 'text', value: m?.name || '' }), r = select(roleOpts, m?.role || 'author'), inv = el('input', { type: 'checkbox', checked: !m });
    if (m) e.disabled = true;
    const ok = await modal(m ? 'Change ' + m.email : 'Add a team member', el('div', {}, field('Email', e, 'Use their work email. They sign in with it.'), field('Name', n), field('Role', r), el('div', { class: 'roles-help' }, ...Object.entries(ROLES).map(([k, v]) => el('p', {}, el('b', { text: v.label + ': ' }), v.note))), m ? null : el('label', { class: 'check' }, inv, ' Email them an invitation')),
      [{ label: m ? 'Save' : 'Add', run: () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.value.trim()) || (toast('Enter a valid email.', true), false) }]);
    if (!ok) return;
    const key = e.value.trim().toLowerCase();
    if (r.value === 'owner' && !can('owners')) return toast('Only owners can add owners.', true);
    try {
      await setDoc(doc(db, 'team', key), { role: r.value, name: n.value.trim(), login: m?.login || loginOf(key), addedBy: m?.addedBy || email(), addedAt: m?.addedAt || serverTimestamp(), updatedBy: email(), updatedAt: serverTimestamp() });
      if (!S.people.find(p => p.login === (m?.login || loginOf(key)))) await setDoc(doc(db, 'people', m?.login || loginOf(key)), { login: m?.login || loginOf(key), name: n.value.trim() || key, role: '', bio: '', photo: '', links: [], showOnTeam: false, order: 50 }).catch(() => { });
      if (inv.checked) { try { await api('team-invite', { email: key, role: r.value, name: n.value.trim() }); toast('Added and invited'); } catch (err) { toast('Added. The invitation email could not be sent: ' + err.message, true); } } else toast('Saved');
      teamView(main);
    } catch (err) { toast(friendly(err), true); }
  };
  const remove = async m => { if (m.email === email()) return toast('You cannot remove yourself.', true); if (m.role === 'owner' && !can('owners')) return toast('Only owners can remove owners.', true);
    if (!await confirmBox('Remove ' + m.email + '?', 'They lose access to the admin straight away. Their posts stay on the site.', 'Remove')) return;
    try { await deleteDoc(doc(db, 'team', m.email)); toast('Removed'); teamView(main); } catch (e) { toast(friendly(e), true); } };
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Team and access' }), el('button', { type: 'button', text: 'Add a team member', onclick: () => add() })),
    table([['Email', m => m.email], ['Name', m => m.name || ''], ['Role', m => pill(ROLES[m.role]?.label || m.role, m.role === 'owner' ? 'info' : '')], ['Added', m => m.fixed ? 'Set in the site configuration' : `${fdate(m.addedAt)} by ${m.addedBy || ''}`],
      ['', m => m.fixed ? '' : el('span', {}, el('button', { type: 'button', class: 'link', text: 'Change', onclick: () => add(m) }), ' ', el('button', { type: 'button', class: 'link danger', text: 'Remove', onclick: () => remove(m) })), 'right']], [...owners, ...L]),
    el('section', { class: 'panel' }, el('h2', { text: 'What each role can do' }), table([['Role', r => el('b', { text: r[1].label })], ['Can', r => r[1].note]], Object.entries(ROLES))));
}

// ---------- redirects ----------
async function redirectsView(main) {
  const L = (await getDocs(collection(db, 'redirects'))).docs.map(d => ({ id: d.id, ...d.data() }));
  const add = async () => { const f = el('input', { type: 'text', placeholder: '/old-address/' }), t = el('input', { type: 'text', placeholder: '/new-address/ or https://…' });
    const ok = await modal('Add a redirect', el('div', {}, field('From', f), field('To', t)), [{ label: 'Add', run: () => (/^\/[^\s]*$/.test(f.value.trim()) && t.value.trim()) || (toast('From must start with /, and To is needed.', true), false) }]); if (!ok) return;
    let from = f.value.trim(); if (!from.endsWith('/') && !from.includes('.') && !from.includes('*')) from += '/';
    try { await setDoc(doc(db, 'redirects', 'r_' + slugify(from) || 'root'), { from, to: t.value.trim(), code: 301, by: email(), at: serverTimestamp() }); toast('Added. It works after the next update.'); redirectsView(main); } catch (e) { toast(friendly(e), true); } };
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Redirects' }), el('button', { type: 'button', text: 'Add a redirect', onclick: add })),
    el('p', { class: 'hint', text: 'Every old WordPress address already works: posts, pages, categories, tags, authors, dated links like /2023/05/18/…, ?p= links and feeds. Add a redirect here when you move or remove a page. Changing a published post’s address adds one automatically.' }),
    table([['From', r => r.from], ['To', r => r.to], ['Added', r => `${fdate(r.at)}${r.auto ? ' (automatic)' : ''}`], ['', r => el('button', { type: 'button', class: 'link danger', text: 'Delete', onclick: async () => { if (await confirmBox('Delete this redirect?', `${r.from} will show “page not found”.`, 'Delete')) { await deleteDoc(doc(db, 'redirects', r.id)); redirectsView(main); } } }), 'right']], L, 'No redirects added here yet.'));
}

// ---------- settings ----------
function settingsView(main) {
  const s = S.site || {};
  const f = { tagline: el('input', { type: 'text', value: s.tagline || '' }), description: el('textarea', { rows: 3 }), email: el('input', { type: 'email', value: s.email || '' }), phone: el('input', { type: 'text', value: s.phone || '' }), booking: el('input', { type: 'url', value: s.booking || '' }),
    linkedin: el('input', { type: 'url', value: s.social?.linkedin || '' }), facebook: el('input', { type: 'url', value: s.social?.facebook || '' }), instagram: el('input', { type: 'url', value: s.social?.instagram || '' }), x: el('input', { type: 'url', value: s.social?.x || '' }), youtube: el('input', { type: 'url', value: s.social?.youtube || '' }), tiktok: el('input', { type: 'url', value: s.social?.tiktok || '' }),
    ai: el('input', { type: 'checkbox', checked: s.aiCrawlers !== false }) };
  f.description.value = s.description || '';
  const quotes = (s.testimonials || []).map(t => ({ ...t, box: el('input', { type: 'checkbox', checked: !!t.verified }) }));
  const save = async () => {
    const data = { tagline: f.tagline.value.trim(), description: f.description.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), booking: f.booking.value.trim(), aiCrawlers: f.ai.checked,
      social: Object.fromEntries(['linkedin', 'facebook', 'instagram', 'x', 'youtube', 'tiktok'].map(k => [k, f[k].value.trim()]).filter(x => x[1])), testimonials: quotes.map(({ box, ...t }) => ({ ...t, verified: box.checked })) };
    try { await setDoc(doc(db, 'settings', 'site'), data, { merge: true }); Object.assign(S.site, data); const r = await api('publish', { reason: 'Settings changed' }).catch(e => ({ message: 'Saved. Rebuild from the dashboard: ' + e.message })); toast(r.message || 'Saved'); } catch (e) { toast(friendly(e), true); }
  };
  main.replaceChildren(el('div', { class: 'head' }, el('h1', { text: 'Settings and SEO' })),
    el('section', { class: 'panel' }, el('h2', { text: 'Company details' }), el('p', { class: 'hint', text: 'Used across the site and in the structured data that tells Google and AI assistants who Crowdol is.' }), field('Tagline', f.tagline), field('Short description', f.description), field('Enquiries email', f.email), field('Phone and WhatsApp', f.phone), field('Booking link', f.booking)),
    el('section', { class: 'panel' }, el('h2', { text: 'Social profiles' }), el('p', { class: 'hint', text: 'Listed as Crowdol’s official profiles in the structured data, which helps search engines and AI connect them to Crowdol.' }), ...['linkedin', 'facebook', 'instagram', 'x', 'youtube', 'tiktok'].map(k => field({ linkedin: 'LinkedIn', facebook: 'Facebook', instagram: 'Instagram', x: 'X (Twitter)', youtube: 'YouTube', tiktok: 'TikTok' }[k], f[k]))),
    el('section', { class: 'panel' }, el('h2', { text: 'AI search' }), el('label', { class: 'check' }, f.ai, ' Let AI search and answer engines read the site (ChatGPT, Claude, Perplexity, Gemini, Copilot and others)'),
      el('p', { class: 'hint', text: 'On by default, so Crowdol can be found and cited in AI answers. The site also publishes /llms.txt, a summary for AI assistants, and a plain-text copy of every article.' })),
    el('section', { class: 'panel' }, el('h2', { text: 'Client quotes' }), el('p', { class: 'hint', text: 'These came from the old site. A quote shows on the website only when ticked: tick it only if the client really said it and agreed to be quoted.' }), ...quotes.map(t => el('label', { class: 'check quote' }, t.box, ' ', el('span', {}, el('b', { text: t.name + (t.role ? ', ' + t.role : '') }), el('small', { text: ' “' + t.quote.slice(0, 140) + '…”' }))))),
    el('div', { class: 'row' }, el('button', { type: 'button', text: 'Save and update the site', onclick: save })));
}

// ---------- start ----------
async function start() {
  if (!S.user.emailVerified && !S.user.providerData.some(p => p.providerId === 'google.com')) return verifyScreen();
  await loadRole();
  if (S.role === 'none') return noAccessScreen();
  app.replaceChildren(el('p', { class: 'loading', text: 'Loading content…' }));
  await loadAll();
  route();
}
if (!configured) app.replaceChildren(el('main', { class: 'signin' }, el('h1', { text: 'The admin is not connected yet' }), el('p', { text: 'Add the Firebase web settings in Netlify as FIREBASE_WEB_CONFIG and redeploy (README, “Set up the admin”). Once set, a new deploy never removes them.' })));
else authFns.onAuthStateChanged(auth, u => { S.user = u; if (!u) signInScreen(); else start().catch(e => { console.error(e); app.replaceChildren(el('main', { class: 'signin' }, el('h1', { text: 'Could not load the admin' }), el('p', { text: friendly(e) }))); }); });

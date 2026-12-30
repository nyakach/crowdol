// Crowdol website admin: sign-in, team roles, data, and small UI helpers shared by every screen.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendEmailVerification, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup, reload, connectAuthEmulator }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, connectFirestoreEmulator, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, orderBy, limit, serverTimestamp, writeBatch }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import * as CFG from './config.js';

export const configured = !String(CFG.firebaseConfig.apiKey).startsWith('PASTE');
const app = configured ? initializeApp(CFG.firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
if (app && CFG.USE_EMULATORS) { connectAuthEmulator(auth, 'http://127.0.0.1:9099'); connectFirestoreEmulator(db, '127.0.0.1', 8080); }
export const fs = { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, orderBy, limit, serverTimestamp, writeBatch };
export const authFns = { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendEmailVerification, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup, reload };
export { CFG };

// ---------- roles ----------
// What each role can do. Firestore rules enforce the same list.
export const ROLES = {
  owner: { label: 'Owner', can: ['write', 'publish', 'pages', 'media', 'newsletter', 'enquiries', 'team', 'owners', 'settings'], note: 'Everything, including adding or removing other owners.' },
  admin: { label: 'Admin', can: ['write', 'publish', 'pages', 'media', 'newsletter', 'enquiries', 'team', 'settings'], note: 'Everything except changing owners.' },
  editor: { label: 'Editor', can: ['write', 'publish', 'pages', 'media'], note: 'Writes, edits and publishes any post or page; manages media, categories, tags, authors and redirects.' },
  author: { label: 'Author', can: ['write', 'media'], note: 'Writes their own posts and sends them for review. Cannot publish.' },
  marketer: { label: 'Marketing', can: ['newsletter', 'enquiries', 'media'], note: 'Runs the newsletter: subscribers, campaigns and sending. Reads enquiries.' }
};
export const S = { user: null, me: null, role: 'none', seed: null, posts: [], pages: [], terms: [], people: [], media: [], team: [], site: null, view: '', arg: '' };
export const can = a => (ROLES[S.role]?.can || []).includes(a);
export const email = () => (S.user?.email || '').toLowerCase();

export async function loadRole() {
  const e = email();
  if (CFG.OWNER_EMAILS.map(x => x.toLowerCase()).includes(e)) { S.role = 'owner'; S.me = { email: e, role: 'owner', login: loginOf(e), name: S.user.displayName || e }; return; }
  try { const d = await getDoc(doc(db, 'team', e)); S.me = d.exists() ? { email: e, ...d.data() } : null; S.role = S.me?.role || 'none'; }
  catch (err) { S.me = null; S.role = 'none'; }
}
export const loginOf = e => String(e || '').split('@')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'author';

// ---------- data: the imported WordPress content plus everything saved here ----------
async function all(c) { try { return (await getDocs(collection(db, c))).docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { console.warn('Could not read ' + c, e.code || e.message); return []; } }
export async function loadSeed() { if (S.seed) return S.seed; const r = await fetch('/admin/seed.json', { cache: 'no-cache' }); S.seed = r.ok ? await r.json() : { posts: [], pages: [], terms: [], people: [], media: [], site: {} }; return S.seed; }
const mergeById = (base, over, key = 'id') => { const m = new Map(base.map(x => [x[key], { ...x, fromSeed: true }])); for (const o of over) m.set(o[key], { ...(m.get(o[key]) || {}), ...o, fromSeed: m.has(o[key]), saved: true }); return [...m.values()]; };
export async function loadAll() {
  const seed = await loadSeed();
  const [posts, pages, terms, people, media, settings] = await Promise.all([all('posts'), all('pages'), all('terms'), all('people'), all('media'), getDoc(doc(db, 'settings', 'site')).catch(() => null)]);
  S.posts = mergeById(seed.posts, posts.map(p => ({ ...p, type: 'post' }))).filter(p => p.status !== 'deleted');
  S.pages = mergeById(seed.pages, pages.map(p => ({ ...p, type: 'page' }))).filter(p => p.status !== 'deleted');
  S.terms = mergeById(seed.terms.map(t => ({ ...t, id: t.id || t.kind + '_' + t.slug })), terms);
  S.people = mergeById(seed.people.map(p => ({ ...p, id: p.login })), people.map(p => ({ ...p, login: p.login || p.id })));
  S.media = [...media.sort((a, b) => ts(b.at) - ts(a.at)), ...seed.media];
  S.site = { ...(seed.site || {}), ...(settings && settings.exists() ? settings.data() : {}) };
  if (can('team')) S.team = await all('team');
}
/** The full text of a post or page: from Firestore if saved here, otherwise from the import. */
export async function bodyOf(it) {
  if (typeof it.html === 'string') return it.html;
  try { const r = await fetch(`/admin/seed/${encodeURIComponent(it.id)}.json`); if (r.ok) return (await r.json()).html || ''; } catch (e) { }
  return '';
}
export const ts = v => v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : typeof v === 'number' ? v : v ? Date.parse(v) || 0 : 0;

// ---------- server calls (publishing, newsletter, media) ----------
export async function api(name, body) {
  const t = await S.user.getIdToken();
  const r = await fetch('/.netlify/functions/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(body || {}) });
  let j = {}; try { j = await r.json(); } catch (e) { }
  if (!r.ok) throw new Error(j.error || (r.status === 404 ? `The ${name} service is not deployed yet.` : [502, 504].includes(r.status) ? 'The server took too long to answer. Try again with a smaller file.' : `The server did not answer (${r.status}). Try again.`));
  return j;
}

// ---------- UI helpers ----------
export function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v; else if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
  return n;
}
export const $ = (s, r = document) => r.querySelector(s);
export function toast(msg, bad) { const t = el('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status', text: msg }); document.body.append(t); setTimeout(() => t.remove(), 4200); }
export function field(label, input, hint) { const id = input.id || 'f' + Math.random().toString(36).slice(2, 8); input.id = id; return el('div', { class: 'field' }, el('label', { for: id, text: label }), input, hint ? el('small', { class: 'hint', text: hint }) : null); }
export function select(opts, value, blank) { return el('select', {}, blank != null ? el('option', { value: '', text: blank }) : null, opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return el('option', { value: v, text: t, selected: String(v) === String(value) ? true : null }); })); }
export function modal(title, body, actions) {
  return new Promise(res => {
    const d = el('dialog', { class: 'dlg' }, el('h2', { text: title }), body, el('div', { class: 'row end' },
      el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: () => { d.close(); res(null); } }),
      ...(actions || []).map(a => el('button', { type: 'button', class: a.danger ? 'danger' : '', text: a.label, onclick: async () => { const r = a.run ? await a.run() : true; if (r === false) return; d.close(); res(r ?? true); } }))));
    d.addEventListener('close', () => { d.remove(); res(null); }); document.body.append(d); d.showModal();
  });
}
export const confirmBox = (title, text, label = 'Confirm', danger = true) => modal(title, el('p', { text }), [{ label, danger }]);
export const fdate = v => { const t = ts(v); return t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; };
export const ftime = v => { const t = ts(v); return t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; };
export const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 75);
export function table(cols, rows, empty = 'Nothing here yet.') {
  if (!rows.length) return el('p', { class: 'empty', text: empty });
  return el('div', { class: 'tbl-wrap' }, el('table', { class: 'tbl' }, el('thead', {}, el('tr', {}, cols.map(c => el('th', { text: c[0], class: c[2] || null })))),
    el('tbody', {}, rows.map(r => el('tr', {}, cols.map(c => { const v = c[1](r); return el('td', { class: c[2] || null }, v); }))))));
}
export const pill = (t, k = '') => el('span', { class: 'pill ' + k, text: t });
export const STATUS = { draft: ['Draft', ''], review: ['Waiting for review', 'warn'], changes: ['Changes asked', 'warn'], scheduled: ['Scheduled', 'info'], published: ['Published', 'ok'], redirected: ['Redirected', ''], trash: ['In the bin', 'bad'] };
export const statusPill = s => pill(...(STATUS[s] || [s || 'Draft', '']));
export function friendly(e) {
  const c = String(e?.code || e?.message || e);
  if (c.includes('permission')) return 'You do not have permission to do that. Ask an owner or admin to check your role in Team.';
  if (c.includes('wrong-password') || c.includes('invalid-credential')) return 'That email and password do not match.';
  if (c.includes('user-not-found')) return 'There is no account with that email.';
  if (c.includes('email-already-in-use')) return 'There is already an account with that email. Sign in instead.';
  if (c.includes('weak-password')) return 'Use a password of at least 8 characters.';
  if (c.includes('network') || c.includes('unavailable')) return 'You seem to be offline. Check your connection and try again.';
  if (c.includes('popup')) return 'The sign-in window was closed before you finished.';
  return e?.message || c;
}

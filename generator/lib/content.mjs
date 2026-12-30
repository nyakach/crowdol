// Loads everything the site is built from: the imported WordPress content (content/wp), the site's own pages and
// SEO (content/site, content/seo), then what the team has written or changed in the admin (Firestore), which wins.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
// WordPress pages replaced by the site's own version (same address) or retired by a redirect
const REPLACED = new Set(['', 'crowdol', 'about-us', 'history', 'our-team', 'services', 'our-work', 'clients', 'contacts', 'communications-health-check', 'shop', 'my-account', 'insights']);

export function seed() {
  const site = J('content/site/site.json'), seoP = J('content/seo/posts.json'), seoPg = J('content/seo/pages.json');
  const retired = new Set(site.retired || []);
  const posts = J('content/wp/posts.json').filter(p => !retired.has(p.slug)).map(p => {
    const s = seoP[p.slug] || {};
    return { ...p, seo: { title: s.t || p.seo.title || '', description: s.d || p.seo.description || '', keyword: s.k || p.seo.keyword || '' }, ai: { summary: s.s || '', faqs: s.faqs || [] }, source: 'wordpress' };
  });
  const wpPages = J('content/wp/pages.json');
  const own = J('content/site/pages.json').map(p => {
    const wp = p.source === 'wp' ? wpPages.find(w => w.slug === p.slug) : null;
    return { id: 'site-' + (p.slug || 'home'), type: 'page', status: 'published', slug: p.slug, title: p.title, template: p.template || 'page', html: wp ? wp.html : p.html, noindex: !!p.noindex,
      date: wp ? wp.date : '2026-12-27T07:00:00Z', modified: '2026-12-27T07:00:00Z', image: '', author: 'crowdol',
      seo: { title: p.seo?.t || '', description: p.seo?.d || '', keyword: p.seo?.k || '' }, ai: { summary: p.ai?.summary || '', faqs: p.ai?.faqs || [] }, source: 'site' };
  });
  const pages = [...own, ...wpPages.filter(w => !REPLACED.has(w.slug) && !own.some(o => o.slug === w.slug)).map(w => {
    const s = seoPg[w.slug] || {};
    return { ...w, template: 'page', seo: { title: s.t || w.seo.title || '', description: s.d || w.seo.description || '', keyword: s.k || w.seo.keyword || '' }, ai: { summary: s.s || '', faqs: s.faqs || [] }, source: 'wordpress' };
  })];
  const insights = seoPg.insights || {};
  const terms = J('content/wp/terms.json');
  const people = J('content/wp/authors.json').map(a => ({ login: a.login, name: a.login === 'baobab' ? 'Crowdol Editorial' : a.name.replace(/^./, c => c.toUpperCase()), role: '', bio: '', photo: '', links: [], showOnTeam: false }));
  people.push({ login: 'crowdol', name: 'Crowdol', role: '', bio: '', photo: '', links: [], showOnTeam: false });
  return { site, posts, pages, terms, people, media: J('content/wp/media.json'), comments: J('content/wp/comments.json'), redirects: [], insights };
}

/** The admin's changes from Firestore, laid over the seed: a document with the same id replaces it. */
export async function overlay(data, log = console.log) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) { log('No FIREBASE_SERVICE_ACCOUNT: building from the imported content only.'); return data; }
  const admin = (await import('firebase-admin')).default;
  const cred = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(cred) });
  const db = admin.firestore();
  const all = async c => (await db.collection(c).get()).docs.map(d => ({ id: d.id, ...plain(d.data()) }));
  const [posts, pages, people, terms, redirects, media, settings] = await Promise.all(['posts', 'pages', 'people', 'terms', 'redirects', 'media'].map(all).concat([db.doc('settings/site').get()]));
  const merge = (base, over, key = 'id') => { const m = new Map(base.map(x => [x[key], x])); for (const o of over) m.set(o[key], { ...(m.get(o[key]) || {}), ...o }); return [...m.values()]; };
  data.posts = merge(data.posts, posts.map(p => ({ ...p, type: 'post' })));
  data.pages = merge(data.pages, pages.map(p => ({ ...p, type: 'page' })));
  data.people = merge(data.people, people.map(p => ({ ...p, login: p.login || p.id })), 'login');
  data.terms = merge(data.terms.map(t => ({ ...t, id: t.kind + '_' + t.slug })), terms);
  data.redirects = redirects;
  data.media = [...media, ...data.media];
  if (settings.exists) data.site = deepMerge(data.site, plain(settings.data()));
  log(`Firestore: ${posts.length} posts, ${pages.length} pages, ${people.length} people, ${redirects.length} redirects changed in the admin.`);
  return data;
}
const plain = o => JSON.parse(JSON.stringify(o, (k, v) => v && typeof v === 'object' && typeof v.toDate === 'function' ? v.toDate().toISOString() : v && v._seconds != null && v._nanoseconds != null ? new Date(v._seconds * 1000).toISOString() : v));
function deepMerge(a, b) { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? deepMerge(a[k], v) : v; return o; }

export { ROOT };

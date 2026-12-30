// POST /.netlify/functions/publish  { reason }  — rebuilds crowdol.com after an editor publishes or changes something.
// BUILD_HOOK_URL: Netlify > Site configuration > Build & deploy > Build hooks > Add build hook. Keep it secret.
import { fb, caller } from './lib/fb.mjs';
import { json, fail, body, clip } from './lib/util.mjs';
export async function rebuild(F, reason, by) {
  const hook = process.env.BUILD_HOOK_URL;
  if (!hook) throw Object.assign(new Error('Publishing is not set up: add BUILD_HOOK_URL in Netlify (README).'), { code: 503 });
  const last = await F.db.collection('builds').orderBy('at', 'desc').limit(1).get();
  const recent = last.docs[0] && Date.now() - last.docs[0].data().at.toMillis() < 20e3;
  if (!recent) { const r = await fetch(hook + (hook.includes('?') ? '&' : '?') + 'trigger_title=' + encodeURIComponent(clip(reason, 80)), { method: 'POST' }); if (!r.ok) throw Object.assign(new Error('Netlify did not accept the rebuild (' + r.status + ').'), { code: 502 }); }
  await F.db.collection('builds').add({ at: F.Timestamp.now(), reason: clip(reason, 200), by, joined: !!recent });
  return recent;
}
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    const who = await caller(req, 'write');
    const b = await body(req);
    // authors may ask for a rebuild only through an editor's publish; their own saves never reach the site
    if (!['owner', 'admin', 'editor'].includes(who.role)) return json(200, { message: 'Saved. An editor will publish it.' });
    const joined = await rebuild(fb(), b.reason || 'Update from the admin', who.email);
    return json(200, { message: joined ? 'Saved. The site is already rebuilding and will include this.' : 'Saved. The site is being rebuilt; changes are live in about a minute.' });
  } catch (e) { return fail(e); }
};

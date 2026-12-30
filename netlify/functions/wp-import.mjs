// POST /.netlify/functions/wp-import  { paths: [...] } (team members who can manage media)
// Copies old WordPress files into this site's own storage, a few at a time, so they stay after the old host closes.
import { caller } from './lib/fb.mjs';
import { json, fail, body } from './lib/util.mjs';
import { keyOf, copy, origin } from './lib/wpfiles.mjs';
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    await caller(req, 'media');
    if (!origin()) return json(400, { error: 'Add WP_UPLOADS_ORIGIN in Netlify first: the address of the old WordPress site, for example https://crowdol.com (README).' });
    const b = await body(req), list = Array.isArray(b.paths) ? b.paths.slice(0, 40) : [], start = Date.now(), done = {};
    for (const p of list) {
      if (Date.now() - start > 18000) break; // stay inside the function's time limit; the admin asks again for the rest
      const k = keyOf(p); if (!k) { done[p] = 'skipped'; continue; }
      done[p] = await copy(k, { overwrite: !!b.overwrite }).catch(e => (console.error('wp-import', k, e.message), 'missing'));
    }
    return json(200, { done });
  } catch (e) { return fail(e); }
};

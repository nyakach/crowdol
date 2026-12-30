// GET /wp-content/uploads/<path> — old WordPress files, served from this site's own copy in Netlify Blobs.
// A file not copied yet is fetched once from WP_UPLOADS_ORIGIN (the old WordPress host) and kept, so it keeps working after that host closes.
import { store, keyOf, copy, origin, extOf } from './lib/wpfiles.mjs';
export default async (req) => {
  const k = keyOf(new URL(req.url).pathname);
  if (!k) return new Response('Not found', { status: 404 });
  try {
    let r = await store().getWithMetadata(k, { type: 'arrayBuffer' });
    if (!r) {
      const res = await copy(k).catch(e => (console.error('wp-uploads copy', k, e.message), 'missing'));
      if (res === 'too-big' && origin()) return Response.redirect(origin() + '/wp-content/uploads/' + k.split('/').map(encodeURIComponent).join('/'), 302);
      if (res === 'copied') r = await store().getWithMetadata(k, { type: 'arrayBuffer' });
    }
    if (!r) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } });
    const h = { 'Content-Type': r.metadata?.type || 'application/octet-stream', 'Cache-Control': 'public, max-age=2592000', 'X-Content-Type-Options': 'nosniff' };
    if (extOf(k) === 'svg') h['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
    return new Response(r.data, { headers: h });
  } catch (e) { console.error('wp-uploads', k, e); return new Response('Not available', { status: 503 }); }
};
export const config = { path: '/wp-content/uploads/*', preferStatic: true };

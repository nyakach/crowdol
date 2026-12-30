// GET /media/<key> — serves uploaded images from Netlify Blobs, cached for a year (each upload has its own name).
import { getStore } from '@netlify/blobs';
export default async (req) => {
  const key = decodeURIComponent(new URL(req.url).pathname.replace(/^\/media\//, ''));
  if (!/^\d{4}\/\d{2}\/[a-z0-9-]+\.(webp|jpg|png|gif|avif)$/.test(key)) return new Response('Not found', { status: 404 });
  const r = await getStore('media').getWithMetadata(key, { type: 'arrayBuffer' });
  if (!r) return new Response('Not found', { status: 404 });
  return new Response(r.data, { headers: { 'Content-Type': r.metadata?.type || 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
};
export const config = { path: '/media/*' };

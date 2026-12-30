// POST /.netlify/functions/media-upload  { name, type, data (base64), width, height }  (any team member)
// Stores the image in Netlify Blobs (store "media") and lists it in the admin. Served at /media/<key>.
import { getStore } from '@netlify/blobs';
import { fb, caller } from './lib/fb.mjs';
import { json, fail, body, clip } from './lib/util.mjs';
const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif' };
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    const who = await caller(req, 'media'), b = await body(req);
    const ext = TYPES[b.type]; if (!ext) return json(400, { error: 'Upload a JPG, PNG, WebP, GIF or AVIF image.' });
    const buf = Buffer.from(String(b.data || ''), 'base64'); if (!buf.length || buf.length > 4.5 * 1024 * 1024) return json(400, { error: 'The image must be under 4.5 MB.' });
    // check the file really is the kind of image it claims to be
    const sig = buf.subarray(0, 12).toString('hex');
    const real = sig.startsWith('ffd8ff') ? 'jpg' : sig.startsWith('89504e47') ? 'png' : sig.startsWith('47494638') ? 'gif' : sig.slice(16, 24) === '57454250' ? 'webp' : sig.slice(8, 24).includes('66747970') ? 'avif' : '';
    if (real !== ext) return json(400, { error: 'That file is not a valid image.' });
    const d = new Date(), base = clip(b.name, 80).replace(/\.[a-z0-9]+$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'image';
    const key = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${base}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    await getStore('media').set(key, buf, { metadata: { type: b.type, by: who.email } });
    const F = fb(), url = '/media/' + key, id = key.replace(/[^a-z0-9]+/gi, '_');
    await F.db.doc('media/' + id).set({ url, title: clip(b.name, 120), alt: '', width: +b.width || null, height: +b.height || null, type: b.type, size: buf.length, by: who.email, at: F.Timestamp.now() });
    return json(200, { id, url });
  } catch (e) { return fail(e, 'The upload did not work. Try again.'); }
};

// Old WordPress uploads (/wp-content/uploads/...): checks, types and copying from the old host into Netlify Blobs (store "wp-uploads").
import { getStore } from '@netlify/blobs';
export const TYPES = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', bmp: 'image/bmp', ico: 'image/x-icon', pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', mp4: 'video/mp4' };
export const MAX = 5.5 * 1024 * 1024; // a function reply can carry about 6 MB
export const store = () => getStore('wp-uploads');
export const origin = () => (process.env.WP_UPLOADS_ORIGIN || '').trim().replace(/\/+$/, '');
/** The part after /wp-content/uploads/, decoded, or '' if it is not a plain file path we copy. */
export function keyOf(path) {
  let k = String(path || '').replace(/^.*?\/wp-content\/uploads\//, '').split(/[?#]/)[0];
  try { k = decodeURIComponent(k); } catch (e) { return ''; }
  k = k.normalize('NFC');
  if (!k || k.length > 300 || /[\\\x00-\x1f]/.test(k) || k.split('/').some(s => !s || s === '.' || s === '..')) return '';
  return TYPES[extOf(k)] ? k : '';
}
export const extOf = k => (k.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
const looks = (buf, ext) => { const h = buf.subarray(0, 16).toString('hex'), t = buf.subarray(0, 300).toString('utf8').trimStart().toLowerCase();
  return { jpg: h.startsWith('ffd8ff'), jpeg: h.startsWith('ffd8ff'), png: h.startsWith('89504e47'), gif: h.startsWith('47494638'), webp: h.slice(16, 24) === '57454250', avif: h.slice(8, 24).includes('66747970'),
    bmp: h.startsWith('424d'), ico: h.startsWith('00000100'), pdf: h.startsWith('25504446'), xlsx: h.startsWith('504b0304'), docx: h.startsWith('504b0304'), mp4: h.slice(8, 16) === '66747970',
    svg: t.startsWith('<svg') || (t.startsWith('<?xml') && t.includes('<svg')) }[ext]; };
/** Copies one file from the old host. Returns 'copied', 'kept' (already here), 'missing', 'too-big' or 'no-origin'. */
export async function copy(k, { overwrite = false } = {}) {
  const o = origin(); if (!o) return 'no-origin';
  const s = store();
  if (!overwrite && await s.getMetadata(k)) return 'kept';
  const url = o + '/wp-content/uploads/' + k.split('/').map(encodeURIComponent).join('/');
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'Crowdol site image copy' } });
  if (!r.ok) return 'missing';
  if (+r.headers.get('content-length') > MAX) return 'too-big';
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX) return 'too-big';
  const ext = extOf(k); if (!buf.length || !looks(buf, ext)) return 'missing'; // an error page, not the file
  await s.set(k, buf, { metadata: { type: TYPES[ext], size: buf.length, at: Date.now() } });
  return 'copied';
}

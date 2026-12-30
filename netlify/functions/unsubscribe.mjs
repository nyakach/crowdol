// GET or POST /.netlify/functions/unsubscribe?s=<subscriber>&t=<signed>[&c=<campaign>]
// The link at the foot of every email, and the one-click List-Unsubscribe button in Gmail and other inboxes.
import { fb } from './lib/fb.mjs';
import { redirect, verify, SITE } from './lib/util.mjs';
export default async (req) => {
  const u = new URL(req.url), s = u.searchParams.get('s'), t = u.searchParams.get('t'), c = u.searchParams.get('c');
  const page = ok => req.method === 'POST' ? new Response(ok ? 'Unsubscribed' : 'Not found', { status: ok ? 200 : 404 }) : redirect(`${SITE}/newsletter/${ok ? 'unsubscribed' : 'link-expired'}/`);
  try {
    if (!verify('unsub', s, t)) return page(false);
    const F = fb(), ref = F.db.doc('subscribers/' + s), d = await ref.get();
    if (!d.exists) return page(false);
    if (d.data().status !== 'unsubscribed') {
      await ref.update({ status: 'unsubscribed', unsubscribedAt: F.Timestamp.now(), unsubscribedFrom: c || null });
      if (c && /^[\w-]{1,60}$/.test(c)) await F.db.doc('campaigns/' + c).update({ 'stats.unsubscribed': F.FieldValue.increment(1) }).catch(() => { });
    }
    return page(true);
  } catch (e) { console.error('unsubscribe', e.message); return page(false); }
};

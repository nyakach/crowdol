// GET /.netlify/functions/confirm?s=<subscriber>&t=<signed> — the link in the confirmation email.
import { fb } from './lib/fb.mjs';
import { redirect, verify, SITE } from './lib/util.mjs';
export default async (req) => {
  const u = new URL(req.url), s = u.searchParams.get('s'), t = u.searchParams.get('t');
  try {
    if (!verify('confirm', s, t)) return redirect(`${SITE}/newsletter/link-expired/`);
    const F = fb(), ref = F.db.doc('subscribers/' + s), d = await ref.get();
    if (!d.exists) return redirect(`${SITE}/newsletter/link-expired/`);
    if (d.data().status !== 'subscribed') await ref.update({ status: 'subscribed', confirmedAt: F.Timestamp.now(), 'consent.confirmedAt': F.Timestamp.now(), ip: null });
    return redirect(`${SITE}/newsletter/confirmed/`);
  } catch (e) { console.error('confirm', e.message); return redirect(`${SITE}/newsletter/link-expired/`); }
};

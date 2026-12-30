// Every hour: rebuilds the site when a scheduled post's time has come, so it goes live on time.
import { fb } from './lib/fb.mjs';
import { rebuild } from './publish.mjs';
import { SITE } from './lib/util.mjs';
export default async () => {
  const F = fb(); if (!F) return new Response('Not connected');
  const last = await F.db.collection('builds').orderBy('at', 'desc').limit(1).get();
  const since = last.docs[0] ? last.docs[0].data().at.toMillis() : 0, now = Date.now();
  // the schedule the last build published, covering both posts written here and imported ones
  let times = [];
  try { const r = await fetch(SITE + '/schedule.json', { cache: 'no-store' }); if (r.ok) times = (await r.json()).map(x => Date.parse(x.at)); } catch (e) { }
  const due = times.filter(t => t > since && t <= now);
  if (due.length) { await rebuild(F, 'Scheduled post going live', 'schedule'); console.log('scheduled-build: rebuilt for', due.length); }
  return new Response('ok');
};
export const config = { schedule: '@hourly' };

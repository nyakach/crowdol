// Every 5 minutes: sends scheduled campaigns that are due, and continues any that are part-way through.
import { fb } from './lib/fb.mjs';
import { work } from './lib/sender.mjs';
export default async () => {
  const F = fb(); if (!F) return new Response('Not connected');
  const due = await F.db.collection('campaigns').where('status', 'in', ['scheduled', 'sending']).get();
  let sent = 0;
  for (const d of due.docs) { try { sent += await work(F, d.id, 20000); } catch (e) { console.error('newsletter-cron', d.id, e.message); } }
  console.log('newsletter-cron', due.size, 'due,', sent, 'sent');
  return new Response('ok');
};
export const config = { schedule: '*/5 * * * *' };

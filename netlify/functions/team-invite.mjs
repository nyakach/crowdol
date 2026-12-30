// POST /.netlify/functions/team-invite  { email, role, name }  (owners and admins) — emails a new team member.
import { caller } from './lib/fb.mjs';
import { json, fail, body, validEmail, clip, SITE } from './lib/util.mjs';
import { sendOne, layout } from './lib/mail.mjs';
const LABEL = { owner: 'an owner', admin: 'an admin', editor: 'an editor', author: 'an author', marketer: 'a marketing team member' };
export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    const who = await caller(req, 'team'), b = await body(req), to = clip(b.email, 200).toLowerCase();
    if (!validEmail(to)) return json(400, { error: 'Not a valid email.' });
    const first = clip(b.name, 120).split(' ')[0].replace(/[<>&"]/g, '');
    await sendOne({ to, reply_to: who.email, subject: 'You have been added to the Crowdol website admin',
      html: layout({ html: `<p>Hello${first ? ' ' + first : ''},</p><p>${who.name.replace(/[<>&"]/g, '')} has added you to the crowdol.com admin as ${LABEL[b.role] || 'a team member'}.</p><p><a href="${SITE}/admin/">Open the admin</a> and sign in with this email address (${to}). If it is your first time, choose “Create my password” or sign in with Google.</p>`, reason: 'You are receiving this because a Crowdol admin added you to the website team.' }),
      text: `You have been added to the crowdol.com admin. Open ${SITE}/admin/ and sign in with ${to}.` });
    return json(200, { message: 'Invitation sent.' });
  } catch (e) { return fail(e); }
};

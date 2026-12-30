// GET /admin/config.js (1.11)
// Serves the settings file with the Firebase web settings taken from the FIREBASE_WEB_CONFIG
// environment variable in Netlify, so a new deploy can never wipe them. Paste the firebaseConfig
// block from Firebase as its value; it is not secret. Without the variable, site/admin/config.js is served as it is.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];

function baseFile() {
  for (const f of [join(process.cwd(), 'site/admin/config.js'), '/var/task/site/admin/config.js']) {
    try { return readFileSync(f, 'utf8'); } catch (_) { /* try the next place */ }
  }
  return null;
}

export default async () => {
  const raw = String(process.env.FIREBASE_WEB_CONFIG || ''), fb = {};
  for (const k of KEYS) {
    const m = raw.match(new RegExp('["\']?' + k + '["\']?\\s*:\\s*["\']([^"\']+)["\']'));
    if (m && /^[A-Za-z0-9._:\-]{1,200}$/.test(m[1])) fb[k] = m[1];
  }
  let body = baseFile();
  const ok = fb.apiKey && fb.projectId && fb.appId;
  if (!body) {
    console.error('webconfig: site/admin/config.js was not bundled with the function');
    return new Response('// config.js could not be read', { status: 500, headers: { 'content-type': 'application/javascript; charset=utf-8' } });
  }
  if (ok) {
    if (!fb.authDomain) fb.authDomain = fb.projectId + '.firebaseapp.com';
    const obj = 'export const firebaseConfig = ' + JSON.stringify(fb, null, 2) + ';';
    body = body.replace(/export const firebaseConfig\s*=\s*\{[\s\S]*?\};/, () => obj);
  } else if (raw) {
    console.error('webconfig: FIREBASE_WEB_CONFIG is set but apiKey, projectId or appId could not be read from it');
  }
  return new Response(body, { status: 200, headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' } });
};

// takes over /admin/config.js from the static file
export const config = { path: '/admin/config.js', preferStatic: false };

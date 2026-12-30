// Email through Resend (RESEND_API_KEY, FROM_EMAIL in Netlify), and the Crowdol email layout.
import { SITE } from './util.mjs';
const API = 'https://api.resend.com';
export const mailOn = () => !!process.env.RESEND_API_KEY;
const fromAddress = () => (process.env.FROM_EMAIL || 'Crowdol <newsletter@crowdol.com>');
export const fromWith = name => { const m = fromAddress().match(/<([^>]+)>/); const addr = m ? m[1] : fromAddress(); return `${String(name || 'Crowdol').replace(/[<>"]/g, '')} <${addr}>`; };
async function call(path, payload) {
  if (!mailOn()) throw Object.assign(new Error('Email is not set up: add RESEND_API_KEY and FROM_EMAIL in Netlify (README).'), { code: 503 });
  const r = await fetch(API + path, { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('resend', r.status, JSON.stringify(j).slice(0, 300)); throw Object.assign(new Error(j.message || 'The email service refused the message.'), { code: 502, status: r.status }); }
  return j;
}
export const sendOne = m => call('/emails', { from: m.from || fromAddress(), ...m });
export const sendBatch = list => call('/emails/batch', list.map(m => ({ from: m.from || fromAddress(), ...m })));

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Absolute links and images, so the email works in every inbox. */
const absolute = h => String(h || '').replace(/(href|src)="\//g, `$1="${SITE}/`);
/** Inline styles for the elements the editor produces (most email apps ignore <style>). */
function inline(h) {
  const S = { p: 'margin:0 0 16px;font-size:16px;line-height:1.6;color:#0E1A4A', h2: 'margin:24px 0 10px;font-size:22px;line-height:1.25;color:#0E1A4A;font-weight:bold', h3: 'margin:20px 0 8px;font-size:18px;color:#0E1A4A;font-weight:bold',
    li: 'margin:0 0 8px;font-size:16px;line-height:1.55;color:#0E1A4A', a: 'color:#1836B2;text-decoration:underline', img: 'max-width:100%;height:auto;border:0;display:block;border-radius:6px', blockquote: 'margin:0 0 16px;padding:0 0 0 14px;border-left:3px solid #1836B2;font-style:italic;color:#0E1A4A',
    table: 'border-collapse:collapse;width:100%;margin:0 0 16px', td: 'border:1px solid #CBD3EE;padding:8px;font-size:15px', th: 'border:1px solid #CBD3EE;padding:8px;font-size:15px;text-align:left', figcaption: 'font-size:13px;color:#46507A;margin:6px 0 0', hr: 'border:0;border-top:1px solid #CBD3EE;margin:24px 0' };
  return h.replace(/<(p|h2|h3|li|a|img|blockquote|table|td|th|figcaption|hr)(\s[^>]*)?>/g, (m, t, a = '') => `<${t}${a.replace(/\sstyle="[^"]*"/, '')} style="${S[t]}">`)
    .replace(/<figure[^>]*>/g, '<div style="margin:0 0 16px">').replace(/<\/figure>/g, '</div>')
    .replace(/<iframe[^>]*src="https:\/\/www\.youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})[^"]*"[^>]*><\/iframe>/g, `<a href="https://www.youtube.com/watch?v=$1" style="color:#1836B2">Watch the video on YouTube</a>`);
}
export const toText = h => String(h || '').replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g, '$2 ($1)').replace(/<\/(p|h2|h3|li|div|tr)>/g, '\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\n{3,}/g, '\n\n').trim();

export function layout({ html, preheader = '', footer = '', unsubscribe = '', reason = '' }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Crowdol</title></head>
<body style="margin:0;padding:0;background:#F5F7FD">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden;mso-hide:all">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F7FD"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;font-family:Georgia,'Times New Roman',serif">
<tr><td style="background:#0C1A52;padding:20px 28px;border-radius:8px 8px 0 0"><a href="${SITE}/"><img src="${SITE}/assets/logo-white.png" width="135" height="36" alt="Crowdol" style="display:block;border:0"></a></td></tr>
<tr><td style="padding:28px 28px 8px">${inline(absolute(html))}</td></tr>
<tr><td style="padding:8px 28px 28px;border-top:1px solid #E6EBFB;font-size:13px;line-height:1.5;color:#46507A">
<p style="margin:16px 0 6px">${esc(reason || footer || 'You are receiving this because you subscribed to Crowdol’s newsletter on crowdol.com.')}</p>
<p style="margin:0 0 6px">Crowdol Ltd · Kisumu, Kenya · <a href="mailto:hello@crowdol.com" style="color:#46507A">hello@crowdol.com</a> · +254 118 257 778</p>
${unsubscribe ? `<p style="margin:0"><a href="${esc(unsubscribe)}" style="color:#46507A">Unsubscribe</a> · <a href="${SITE}/privacy-policy/" style="color:#46507A">Privacy policy</a></p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}

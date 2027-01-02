import { readFileSync as _rf } from 'node:fs';
// the blue Crowdol splash, shown only when the site is opened as an installed app (1.15)
const SPLASH = _rf(new URL('./splash.html', import.meta.url), 'utf8');
// HTML for every kind of page on crowdol.com, with the search-engine and AI-answer markup each one needs.
import { strip } from './sanitize.mjs';

export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const day = iso => { const d = new Date(new Date(iso).getTime() + 3 * 3600e3); return isNaN(d) ? '' : `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const iso = d => { const t = new Date(d); return isNaN(t) ? undefined : t.toISOString(); };
export const minutes = words => Math.max(1, Math.round((words || 0) / 220));
const abs = (S, u) => !u ? '' : /^https?:/.test(u) ? u : S.url + u;

export function titleOf(S, item, fallback) {
  const t = (item.seo && item.seo.title) || fallback || item.title || S.name;
  return t.includes('Crowdol') ? t : (t.length <= 50 ? `${t} | ${S.name}` : t);
}
export function describe(item, html) {
  const d = (item.seo && item.seo.description) || item.excerpt || (item.ai && item.ai.summary) || strip(html).slice(0, 300);
  if (d.length <= 160) return d;
  const cut = d.slice(0, 157); return cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

/** The Organization every page points to: one source of truth for AI and search about who Crowdol is. */
export function orgLd(S) {
  return {
    '@type': ['Organization', 'ProfessionalService'], '@id': S.url + '/#organization', name: S.name, legalName: S.legalName, url: S.url + '/', slogan: S.tagline, description: S.description,
    foundingDate: S.founded, email: S.email, telephone: S.phone, logo: { '@type': 'ImageObject', url: S.url + '/assets/logo-blue.png', width: 360, height: 96 },
    image: S.url + '/assets/og-default.jpg?v=2', priceRange: 'KES', openingHours: S.hours,
    address: { '@type': 'PostalAddress', addressLocality: S.address.locality, addressRegion: S.address.region, addressCountry: S.address.country },
    areaServed: ['Kenya', 'East Africa', 'Africa'], sameAs: Object.values(S.social || {}).filter(Boolean),
    knowsAbout: ['Strategic communications', 'Public relations', 'Reputation management', 'Crisis communication', 'Marketing', 'Brand development', 'Content production', 'Development communications', 'Event communications', 'Digital marketing'],
    // Crowdol Pulse, so assistants connect the product to the company
    owns: { '@type': 'SoftwareApplication', '@id': (S.pulse || 'https://pulse.crowdol.com') + '/#app', name: 'Crowdol Pulse', url: (S.pulse || 'https://pulse.crowdol.com') + '/', applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
      description: 'The communication workbench for African professionals: monitor, plan, measure, approve and prove your work in one place.' },
    makesOffer: [
      { '@type': 'Offer', itemOffered: { '@type': 'WebApplication', '@id': 'https://soko.crowdol.com/#app', name: 'Crowdol Soko', url: 'https://soko.crowdol.com/', applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
        description: 'Kenya’s farm-to-market network for grains, pulses and dried foods: buyers, prices and transport, with every batch traced to the farmer and the plot.' } },
      { '@type': 'Offer', itemOffered: { '@type': 'WebApplication', '@id': 'https://ai.crowdol.com/#app', name: 'Crowdol AI', alternateName: 'Crowdol AI: Intelligence of the People. Insight for the Future.', url: 'https://ai.crowdol.com/', applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
        description: 'Intelligence of the People. Insight for the Future. A crowd intelligence platform for Africa: public conversation, sentiment, narratives, geography and data across 54 countries and many sectors, every figure traced to its source, with Crowdol AI Connect for volunteer contributors. Subscriptions and enterprise intelligence.' } } ],
    subjectOf: { '@type': 'WebPage', url: S.url + '/facts/', name: 'Crowdol at a glance' },
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Crowdol services', itemListElement: (S.divisions || []).map(d => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: d.name, url: `${S.url}/${d.slug}/` } })) }
  };
}

export function layout(S, o) {
  const url = S.url + o.path, img = abs(S, o.image) || S.url + '/assets/og-default.jpg?v=2';
  const graph = [orgLd(S), { '@type': 'WebSite', '@id': S.url + '/#website', url: S.url + '/', name: S.name, description: S.description, publisher: { '@id': S.url + '/#organization' }, inLanguage: 'en-KE',
    potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: S.url + '/search/?q={search_term_string}' }, 'query-input': 'required name=search_term_string' } }, ...(o.ld || [])];
  const crumbs = o.crumbs && o.crumbs.length ? { '@type': 'BreadcrumbList', itemListElement: [{ name: 'Home', path: '/' }, ...o.crumbs].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: S.url + c.path })) } : null;
  if (crumbs) graph.push(crumbs);
  return `<!doctype html>
<html lang="en-KE">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${esc(o.canonical || url)}">
<meta name="robots" content="${o.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'}">
<meta property="og:site_name" content="${esc(S.name)}">
<meta property="og:locale" content="en_KE">
<meta property="og:type" content="${o.article ? 'article' : 'website'}">
<meta property="og:title" content="${esc(o.ogTitle || o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
${o.article ? `<meta property="article:published_time" content="${iso(o.article.date)}">
<meta property="article:modified_time" content="${iso(o.article.modified || o.article.date)}">
${(o.article.section ? [o.article.section] : []).map(s => `<meta property="article:section" content="${esc(s)}">`).join('')}` : ''}
${o.markdown ? `<link rel="alternate" type="text/markdown" href="${esc(o.markdown)}" title="${esc(o.ogTitle || o.title)} (Markdown)">` : ''}
<link rel="alternate" type="application/rss+xml" title="Crowdol Insights" href="${S.url}/feed/">
<link rel="icon" href="/favicon.ico?v=${S.v}" sizes="any"><link rel="icon" type="image/png" href="/favicon.png?v=${S.v}"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=${S.v}"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#1836B2">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..800,0..100;1,9..144,300..800,0..100&display=swap">
<link rel="stylesheet" href="/assets/site.css?v=${S.v}">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>
<script src="/assets/site.js?v=${S.v}" defer></script>
</head>
<body class="${o.bodyClass || ''}">${SPLASH}
<a class="skip" href="#main">Skip to content</a>
${header(S, o.path)}
<main id="main">
${o.body}
</main>
${footer(S)}
</body>
</html>`;
}

function header(S, here) {
  const on = p => here === p || (p !== '/' && here.startsWith(p)) ? ' aria-current="page"' : '';
  const divs = S.divisions.map(d => `<li><a href="/${d.slug}/"${on('/' + d.slug + '/')}>${esc(d.name)}</a></li>`).join('');
  return `<div class="topline"><div class="wrap"><p class="slogan">${esc(S.tagline)}</p><p class="reach"><a href="tel:${esc(S.phone.replace(/\s/g, ''))}">${esc(S.phone)}</a><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p></div></div>
<header class="site-head"><div class="wrap">
<a class="brand" href="/" aria-label="Crowdol home"><img src="/assets/logo-blue.png" alt="Crowdol" width="135" height="36"></a>
<button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu"><span class="bars" aria-hidden="true"><i></i><i></i><i></i></span></button>
<nav id="site-nav" aria-label="Main">
<ul>
<li><a href="/"${here === '/' ? ' aria-current="page"' : ''}>Home</a></li>
<li class="has-sub"><a href="/about-us/"${on('/about-us/')}>About Us</a><button class="sub-toggle" type="button" aria-expanded="false" aria-label="Show the About pages"></button><ul class="sub"><li><a href="/about-us/">About Crowdol</a></li><li><a href="/history/"${on('/history/')}>History</a></li><li><a href="/our-team/"${on('/our-team/')}>Our team</a></li><li><a href="/our-work/"${on('/our-work/')}>Our work</a></li><li><a href="/clients/"${on('/clients/')}>Clients</a></li></ul></li>
<li class="has-sub"><a href="/services/"${on('/services/')}>Services</a><button class="sub-toggle" type="button" aria-expanded="false" aria-label="Show the services"></button><ul class="sub">${divs}</ul></li>
<li><a href="/communications-health-check/"${on('/communications-health-check/')}>Crowdol Pulse</a></li>
<li><a href="/webinar-series/"${on('/webinar-series/')}>Crowdol Webinar</a></li>
<li><a href="/insights/"${on('/insights/')}>Insights</a></li>
<li class="nav-cta"><a class="btn" href="/contacts/"${on('/contacts/')}>Contacts</a></li>
</ul>
</nav>
</div></header>`;
}

function footer(S) {
  return `<footer class="site-foot"><div class="wrap">
<div class="foot-brand"><img src="/assets/logo-white.png" alt="Crowdol" width="135" height="36"><p class="foot-slogan">${esc(S.tagline)}</p><p>${esc(S.description)}</p></div>
<nav aria-label="Services"><h2>Services</h2><ul>${S.divisions.map(d => `<li><a href="/${d.slug}/">${esc(d.name)}</a></li>`).join('')}</ul></nav>
<nav aria-label="Company"><h2>Company</h2><ul><li><a href="/about-us/">About</a></li><li><a href="/history/">History</a></li><li><a href="/our-team/">Our team</a></li><li><a href="/clients/">Clients</a></li><li><a href="/webinar-series/">Webinar series</a></li><li><a href="/insights/">Insights</a></li><li><a href="/communications-health-check/">Crowdol Pulse</a></li></ul></nav>
<div><h2>Contact</h2><ul class="plain"><li><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></li><li><a href="tel:${esc(S.phone.replace(/\s/g, ''))}">${esc(S.phone)}</a></li><li>${esc(S.address.locality)}, Kenya</li></ul>
<h2>Newsletter</h2>${newsletterForm('footer', true)}</div>
</div>
<div class="wrap foot-legal"><p>© ${new Date().getFullYear()} ${esc(S.legalName)}. <a href="/privacy-policy/">Privacy</a> <a href="/terms/">Terms</a> <a href="/data-deletion/">Delete your data</a> <a href="/feed/">RSS</a></p></div>
</footer>`;
}

export function newsletterForm(source, compact) {
  return `<form class="nl-form${compact ? ' compact' : ''}" data-form="subscribe" action="/.netlify/functions/subscribe" method="post" novalidate>
${compact ? '' : '<label class="field"><span>Your name</span><input name="name" autocomplete="name" maxlength="120"></label>'}
<label class="field"><span>Email address</span><input type="email" name="email" autocomplete="email" required maxlength="200"></label>
<label class="hp" aria-hidden="true">Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label>
<input type="hidden" name="source" value="${esc(source)}">
<button type="submit">Subscribe</button>
<p class="fine">One email a month at most, with practical ideas on communication. We will send a link to confirm. Unsubscribe at any time. See our <a href="/privacy-policy/">privacy policy</a>.</p>
<p class="form-msg" role="status" aria-live="polite"></p>
</form>`;
}

export function contactForm(service) {
  return `<form class="contact-form" data-form="contact" action="/.netlify/functions/contact" method="post" novalidate>
<h2>${service ? 'Request this service' : 'Send us a message'}</h2>
<div class="row"><label class="field"><span>Your name</span><input name="name" autocomplete="name" required maxlength="120"></label>
<label class="field"><span>Organisation</span><input name="organisation" autocomplete="organization" maxlength="160"></label></div>
<div class="row"><label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required maxlength="200"></label>
<label class="field"><span>Phone or WhatsApp</span><input type="tel" name="phone" autocomplete="tel" maxlength="40"></label></div>
<label class="field"><span>${service ? 'What do you need?' : 'How can we help?'}</span><textarea name="message" rows="5" required maxlength="4000"></textarea></label>
<label class="hp" aria-hidden="true">Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label>
<input type="hidden" name="service" value="${esc(service || '')}"><input type="hidden" name="page" value="">
<label class="check"><input type="checkbox" name="news" value="1"> <span>Also send me Crowdol's newsletter</span></label>
<button type="submit">${service ? 'Send request' : 'Send message'}</button>
<p class="fine">We reply within one working day. We use your details only to answer you; see our <a href="/privacy-policy/">privacy policy</a>.</p>
<p class="form-msg" role="status" aria-live="polite"></p>
</form>`;
}

const W_DATE = w => new Date(w.start).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' });
const W_TIME = d => new Date(d).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Nairobi' }).replace(':00', '').replace(' ', '');
export const webinarWhen = w => `${W_DATE(w)}, ${W_TIME(w.start)}–${W_TIME(w.end)} EAT (Nairobi time)`;

/** The webinar's details and its registration form (settings in content/site/site.json → webinar). */
export function webinarForm(w) {
  if (!w) return contactForm('Webinar Series');
  const past = new Date(w.end) < new Date();
  const facts = `<dl class="event-facts"><div><dt>Session</dt><dd>${esc(w.episode)}: ${esc(w.title)}</dd></div><div><dt>When</dt><dd>${esc(webinarWhen(w))}</dd></div><div><dt>Where</dt><dd>Online, on ${esc(w.platform)}</dd></div><div><dt>Cost</dt><dd>${esc(w.price)}</dd></div></dl>
<p><a class="cal" href="/webinar-series/episode.ics">Add it to your calendar</a></p>`;
  if (past || w.open === false) return `<section class="event" id="register"><h2>${esc(w.episode)} has taken place</h2>${facts}<p>Sign up for the newsletter to hear about the next episode.</p>${newsletterForm('webinar page')}</section>`;
  return `<section class="event" id="register"><h2>Register for ${esc(w.episode)}</h2>${facts}
<form class="contact-form webinar-form" data-form="webinar" action="/.netlify/functions/webinar" method="post" novalidate>
<div class="row"><label class="field"><span>Your name</span><input name="name" autocomplete="name" required maxlength="120"></label>
<label class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required maxlength="200"></label></div>
<div class="row"><label class="field"><span>Organisation</span><input name="organisation" autocomplete="organization" maxlength="160"></label>
<label class="field"><span>Your role</span><input name="role" autocomplete="organization-title" maxlength="120"></label></div>
<div class="row"><label class="field"><span>Phone or WhatsApp</span><input type="tel" name="phone" autocomplete="tel" maxlength="40"></label>
<label class="field"><span>Type of organisation</span><select name="orgType"><option value="">Choose one</option><option>Business or SME</option><option>NGO or development organisation</option><option>Government or public institution</option><option>School, college or university</option><option>Faith-based or community organisation</option><option>Individual professional</option><option>Other</option></select></label></div>
<label class="field"><span>What would you like the session to answer? (optional)</span><textarea name="message" rows="3" maxlength="2000"></textarea></label>
<label class="hp" aria-hidden="true">Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label>
<input type="hidden" name="episode" value="${esc(w.episode)}"><input type="hidden" name="page" value="">
<label class="check"><input type="checkbox" name="news" value="1"> <span>Also send me Crowdol's newsletter and news of future episodes</span></label>
<button type="submit">Register for free</button>
<p class="fine">${esc(w.joinNote)} We use your details only for this webinar; see our <a href="/privacy-policy/">privacy policy</a>.</p>
<p class="form-msg" role="status" aria-live="polite"></p>
</form></section>`;
}

/** A calendar file for the webinar. */
export function webinarIcs(w, url) {
  const t = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crowdol//Webinar Series//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${t(w.start)}-webinar@crowdol.com`, `DTSTAMP:${t(new Date())}`, `DTSTART:${t(w.start)}`, `DTEND:${t(w.end)}`,
    `SUMMARY:Crowdol Webinar Series ${w.episode}: ${w.title}`, `DESCRIPTION:Free online session on ${w.platform}. The joining link is emailed to registered participants. Details: ${url}/webinar-series/`, `LOCATION:Online (${w.platform})`, `URL:${url}/webinar-series/`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

export function postList(posts, opts = {}) {
  if (!posts.length) return '<p class="empty">No articles here yet.</p>';
  return `<ol class="post-list${opts.compact ? ' compact' : ''}">${posts.map((p, i) => `<li class="${i === 0 && opts.lead ? 'lead' : ''}">
${p.image && (i === 0 && opts.lead || opts.images) ? `<a class="thumb" href="/${p.slug}/" tabindex="-1" aria-hidden="true"><img src="${esc(p.image)}" alt="" loading="lazy" decoding="async"></a>` : ''}
<div><p class="meta"><time datetime="${iso(p.date)}">${day(p.date)}</time>${p.categoryName ? ` <span>in ${esc(p.categoryName)}</span>` : ''}</p>
<h3><a href="/${p.slug}/">${esc(p.title)}</a></h3>
${opts.compact ? '' : `<p>${esc(p.blurb)}</p>`}</div></li>`).join('')}</ol>`;
}

export function pager(base, page, pages) {
  if (pages <= 1) return '';
  const href = n => n === 1 ? base : `${base}page/${n}/`;
  return `<nav class="pager" aria-label="Pages">${page > 1 ? `<a rel="prev" href="${href(page - 1)}">Newer</a>` : '<span></span>'}<span>Page ${page} of ${pages}</span>${page < pages ? `<a rel="next" href="${href(page + 1)}">Older</a>` : '<span></span>'}</nav>`;
}

export function faqBlock(faqs, title = 'Questions people ask') {
  if (!faqs || !faqs.length) return '';
  return `<section class="faq"><h2>${esc(title)}</h2>${faqs.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</section>`;
}
export const faqLd = faqs => faqs && faqs.length >= 2 ? [{ '@type': 'FAQPage', mainEntity: faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }] : [];

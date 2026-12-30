// The home page sections, drawn from the company details in content/site/site.json.
// Each returns HTML; generate.mjs exposes them as {{home-…}} tokens for the home page.
import { esc } from './render.mjs';

const VERBS = {
  'strategic-communications-consultancy': 'Plan',
  'public-relations-reputation-management': 'Protect',
  'marketing-and-brand-development': 'Grow',
  'digital-media-and-content-production': 'Create',
  'development-communications-and-advocacy': 'Advocate',
  'events-campaigns-experiential-marketing': 'Launch'
};
const AREAS = ['Strategy', 'Brand', 'Digital', 'Marketing', 'Public relations', 'Stakeholders', 'Storytelling', 'Risk', 'Measurement'];
const tick = '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';

export const homeHero = S => `<section class="hero hero-home"><div class="wrap hero-grid">
<div class="hero-copy">
<h1>Your work deserves to be understood.</h1>
<p class="lede">Crowdol is a strategic communications, PR and marketing consultancy in Kisumu, Kenya. We help organisations decide what to say, to whom, and why. Then one team delivers it: strategy, media, brand, content, campaigns and events.</p>
<ul class="hero-points">
<li>${tick}<span>Strategy before posts</span></li>
<li>${tick}<span>One team, from plan to launch</span></li>
<li>${tick}<span>Judged by your goals, not your follower count</span></li>
</ul>
<p class="actions"><a class="btn" href="/contacts/">Talk to us</a> <a class="btn ghost" href="${esc(S.pulse)}">Take the free Pulse check</a></p>
</div>
<figure class="pulse-card" aria-label="An example of a Crowdol Pulse result">
<div class="pc-head"><span>Crowdol Pulse</span><span class="pc-tag">Example result</span></div>
<div class="pc-score"><svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true"><circle cx="60" cy="60" r="50" fill="none" stroke="#E6EBFB" stroke-width="13"/><circle cx="60" cy="60" r="50" fill="none" stroke="#1836B2" stroke-width="13" stroke-linecap="round" stroke-dasharray="201 314" transform="rotate(-90 60 60)"/></svg><p><b>64</b><span>out of 100</span></p></div>
<ul class="pc-bars">${[['Brand', 78], ['Digital', 71], ['Storytelling', 52], ['Measurement', 38]].map(([n, v]) => `<li><span>${n}</span><span>${v}</span><i style="--w:${v}%"${v < 60 ? ' class="low"' : ''}></i></li>`).join('')}</ul>
<figcaption>Nine areas scored in about 20 minutes. Free, with results straight away.</figcaption>
</figure>
</div></section>`;

export const homeTrust = S => {
  const logos = (S.clients || []).map(c => `<li><img src="${esc(c.logo)}" alt="${esc(c.name)}" loading="lazy" decoding="async" height="56"></li>`).join('');
  return `<section class="trust" aria-label="Organisations we work with"><div class="wrap">
<p class="trust-title">Trusted by businesses, institutions and development partners across Kenya</p>
<div class="marquee"><ul class="marquee-track">${logos}</ul><ul class="marquee-track" aria-hidden="true">${logos}</ul></div>
</div></section>`;
};

export const homeServices = S => `<section class="band services-band"><div class="wrap">
<div class="section-head"><h2>Six ways we move your organisation forward</h2><p>Each division has a signature product: a defined engagement with clear deliverables, a timeline and outcomes you can hold us to.</p></div>
<ul class="service-cards">${S.divisions.map(d => `<li>
<p class="verb">${esc(VERBS[d.slug] || '')}</p>
<h3><a href="/${d.slug}/">${esc(d.name)}</a></h3>
<p>${esc(d.line)}</p>
<p class="sig">Signature product <a href="/${d.productSlug}/">${esc(d.product)}</a></p>
</li>`).join('')}</ul>
<p class="more"><a href="/services/">See all services and products</a></p>
</div></section>`;

const SEGMENTS = [
  ['SMEs and growing businesses', 'A clear brand, a steady flow of customers and marketing that pays for itself.', '/brand360/', 'Brand360'],
  ['Corporates and institutions', 'Strategy, executive and internal communication, and a reputation that holds under pressure.', '/the-communications-blueprint/', 'The Communications Blueprint'],
  ['NGOs and development programmes', 'Donor visibility, beneficiary stories and reporting that shows the change you made.', '/impact-in-focus/', 'Impact in Focus'],
  ['Government agencies', 'Public information people trust, and campaigns that reach every county.', '/strategic-communications-consultancy/', 'Strategic communications'],
  ['Event hosts and start-ups', 'Launches and events that people hear about before, during and after.', '/campaign360-communications-strategy/', 'Campaign360']
];
export const homeAudiences = () => `<section class="band audiences"><div class="wrap">
<div class="section-head"><h2>Built for the organisations Kenya runs on</h2><p>Different organisations need to be understood by different people. We start with yours.</p></div>
<ul class="audience-list">${SEGMENTS.map(([t, d, href, p]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p><a href="${href}">${esc(p)}</a></li>`).join('')}</ul>
</div></section>`;

export const homeHow = () => `<section class="band how"><div class="wrap">
<div class="section-head"><h2>Every engagement answers five questions</h2><p>We begin with your objectives, not with a number of posts. Whatever you need, a strategy, a media relationship, a brand, a film, a donor report or a launch, the work follows the same order.</p></div>
<ol class="process">${['What should we communicate?', 'Who should we communicate with?', 'How should we communicate it?', 'Which platforms and channels should we use?', 'What results should our communication deliver?'].map((q, i) => `<li><span class="n">${i + 1}</span><span class="q">${q}</span></li>`).join('')}</ol>
</div></section>`;

export const homePulse = S => `<section class="band pulse"><div class="wrap split">
<div><h2>How well does your organisation communicate?</h2><p>Crowdol Pulse is a free check of about 20 minutes. It scores your communication across nine areas, shows your results straight away and saves them to your own dashboard.</p>
<p class="actions"><a class="btn light" href="${esc(S.pulse)}">Start the free check</a></p></div>
<ul class="area-chips" aria-label="The nine areas Crowdol Pulse checks">${AREAS.map(a => `<li>${a}</li>`).join('')}</ul>
</div></section>`;

export const homeLearn = S => {
  const w = S.webinar;
  const when = w ? new Date(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Africa/Nairobi' }) : '';
  const tiles = [
    ['Insights', 'Practical articles on strategy, PR, marketing and storytelling in Kenya.', '/insights/', 'Read the articles'],
    ['Crowdol Webinar Series', w ? `Free live sessions. ${w.episode}, ${w.title}, is on ${when} on ${w.platform}.` : 'Free live sessions on communication.', '/webinar-series/', 'Register free'],
    ['Crowdol Pulse', 'Score your communication in nine areas and see where to start.', S.pulse, 'Take the check'],
    ['The newsletter', 'One email a month with ideas you can use, and first word on new sessions.', '/newsletter/', 'Subscribe']
  ];
  return `<section class="band learn"><div class="wrap">
<div class="section-head"><h2>Learn with Crowdol</h2><p>Free tools and ideas for anyone responsible for how their organisation is seen.</p></div>
<ul class="learn-tiles">${tiles.map(([t, d, href, cta]) => `<li><h3>${esc(t)}</h3><p>${esc(d)}</p><a href="${esc(href)}">${esc(cta)}</a></li>`).join('')}</ul>
</div></section>`;
};

export const homeNext = S => `<section class="next-step"><div class="wrap">
<h2>Tell us what you need people to understand.</h2>
<p>A 30-minute conversation is free. You'll leave with a clearer idea of what to say, to whom, and where to start, whether or not you work with us.</p>
<p class="actions"><a class="btn" href="${esc(S.booking)}">Book a free 30-minute call</a> <a class="btn ghost" href="/contacts/">Send us a message</a></p>
<p class="reach">Call or WhatsApp <a href="tel:${esc(S.phone.replace(/\s/g, ''))}">${esc(S.phone)}</a> · <a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p>
</div></section>`;

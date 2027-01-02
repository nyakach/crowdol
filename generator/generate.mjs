// Builds crowdol.com into dist/: every post and page at its WordPress address, blog lists, categories, tags,
// authors, RSS, sitemap, robots.txt, llms.txt (for AI search), a Markdown copy of each article, search index,
// redirects for old addresses, and the admin. Run: npm run build (Netlify runs it on every publish).
import { facts as factsOf } from './lib/facts.mjs';
import fs from 'node:fs';
import path from 'node:path';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { seed, overlay, ROOT } from './lib/content.mjs';
import { clean, strip, questionsIn } from './lib/sanitize.mjs';
import { homeHero, homeTrust, homeServices, homeAudiences, homeHow, homePulse, homeLearn, homeNext } from './lib/home.mjs';
import { layout, esc, day, minutes, titleOf, describe, newsletterForm, contactForm, webinarForm, webinarIcs, postList, pager, faqBlock, faqLd } from './lib/render.mjs';

const OUT = process.env.OUT_DIR || path.join(ROOT, 'dist');
const PER_PAGE = 12;
const now = new Date();
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'VERSION.json'), 'utf8')).version;

export async function build({ firestore = true, out = OUT, log = console.log } = {}) {
  let data = seed();
  if (firestore) data = await overlay(data, log);
  const S = { ...data.site, v: VERSION };
  const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' }); td.use(gfm);
  td.remove(['iframe', 'video', 'audio']);

  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  copyDir(path.join(ROOT, 'site'), out);
  const write = (p, s) => { const f = path.join(out, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };

  // ---------- what is live ----------
  const live = p => p.status === 'published' || (p.status === 'scheduled' && new Date(p.date) <= now);
  const termName = new Map(data.terms.map(t => [t.kind + ':' + t.slug, t.name]));
  const person = new Map(data.people.map(p => [p.login, p]));
  const redirectsOut = [];
  const posts = data.posts.filter(p => p.status === 'redirected' && p.redirectTo ? (redirectsOut.push([`/${p.slug}/`, p.redirectTo, 301]), false) : live(p) && p.slug)
    .map(p => {
      const html = clean(p.html);
      const cat = (p.categories || [])[0];
      return { ...p, html, words: strip(html).split(' ').length, categoryName: cat ? termName.get('category:' + cat) : '',
        blurb: p.excerpt ? strip(p.excerpt) : (p.ai && p.ai.summary) || describe(p, html) };
    })
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const pages = data.pages.filter(p => p.status === 'redirected' && p.redirectTo ? (redirectsOut.push([`/${p.slug}/`, p.redirectTo, 301]), false) : live(p) && p.slug != null);
  const bySlug = new Map(posts.map(p => [p.slug, p]));

  // ---------- components the pages can use: {{divisions}}, {{latest-posts}}, … ----------
  const comp = {
    divisions: () => `<ul class="divisions">${S.divisions.map(d => `<li><h3><a href="/${d.slug}/">${esc(d.name)}</a></h3><p>${esc(d.line)}</p><p class="product">Signature product: <a href="/${d.productSlug}/">${esc(d.product)}</a></p></li>`).join('')}</ul>`,
    products: () => `<dl class="products">${S.divisions.map(d => { const pg = pages.find(x => x.slug === d.productSlug); return `<dt><a href="/${d.productSlug}/">${esc(d.product)}</a></dt><dd>${esc((pg && (pg.seo.description || '')) || d.line)}</dd>`; }).join('')}</dl>`,
    'latest-posts': () => postList(posts.slice(0, 4), { lead: true }),
    clients: () => `<ul class="clients">${(S.clients || []).map(c => `<li>${c.url ? `<a href="${esc(c.url)}" rel="noopener">` : ''}<img src="${esc(c.logo)}" alt="${esc(c.name)}" loading="lazy" decoding="async">${c.url ? '</a>' : ''}</li>`).join('')}</ul>`,
    testimonials: () => { const t = (S.testimonials || []).filter(x => x.verified); return t.length ? `<section class="band quotes"><div class="wrap"><h2>What clients say</h2>${t.map(x => `<figure><blockquote><p>${esc(x.quote)}</p></blockquote><figcaption>${esc(x.name)}${x.role ? ', ' + esc(x.role) : ''}${x.org ? ', ' + esc(x.org) : ''}</figcaption></figure>`).join('')}</div></section>` : ''; },
    team: () => { const t = data.people.filter(p => p.showOnTeam).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)); return t.length ? `<ul class="team">${t.map(p => `<li>${p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy" width="320" height="320">` : ''}<h3><a href="/author/${esc(p.login)}/">${esc(p.name)}</a></h3><p class="role">${esc(p.role || '')}</p><p>${esc(p.bio || '')}</p></li>`).join('')}</ul>` : '<p class="empty">Team profiles are being added.</p>'; },
    newsletter: () => `<section class="band nl"><div class="wrap split"><div><h2>Ideas on communication, once a month</h2><p>Practical advice on strategy, PR, marketing and storytelling for organisations in Kenya and across Africa, plus invitations to our free webinars.</p></div>${newsletterForm('page')}</div></section>`,
    'pulse-cta': () => `<section class="band pulse"><div class="wrap split"><div><h2>How well does your organisation communicate?</h2><p>Crowdol Pulse is a free check of about 20 minutes. It scores your communication across nine areas and shows your results straight away.</p></div><p class="actions"><a class="btn light" href="${esc(S.pulse)}">Start the free check</a></p></div></section>`,
    'contact-cta': () => `<section class="cta"><h2>Talk to us about your next step</h2><p>Call or WhatsApp <a href="tel:+254118257778">${esc(S.phone)}</a>, email <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>, or <a href="${esc(S.booking)}">book a free 30-minute conversation</a>.</p></section>`,
    'home-hero': () => homeHero(S), 'home-trust': () => homeTrust(S), 'home-services': () => homeServices(S), 'home-audiences': () => homeAudiences(),
    'home-how': () => homeHow(), 'home-pulse': () => homePulse(S), 'home-learn': () => homeLearn(S), 'home-next': () => homeNext(S),
    'home-insights': () => `<section class="band insights-band"><div class="wrap"><div class="section-head"><h2>Latest insights</h2><p>What we are learning about communication in Kenya and beyond.</p></div>${postList(posts.slice(0, 4), { lead: true, images: true })}<p class="more"><a href="/insights/">All insights</a></p></div></section>`,
    faq: pg => `<section class="band faq-band"><div class="wrap narrow">${faqBlock((pg.ai && pg.ai.faqs) || [])}</div></section>`,
    'contact-form': () => contactForm(''),
    'request-form': pg => pg.slug === 'webinar-series' ? webinarForm(S.webinar) : contactForm(pg.title)
  };
  const fill = (html, pg) => html.replace(/\{\{([a-z-]+)(?::[^}]*)?\}\}/g, (m, k) => comp[k] ? comp[k](pg) : '');

  // ---------- posts ----------
  const urls = [];
  const md = (p, body) => `# ${p.title}\n\n${p.ai && p.ai.summary ? '> ' + p.ai.summary + '\n\n' : ''}${td.turndown(body)}\n\n---\nSource: ${S.url}/${p.slug}/ · ${p.type === 'post' ? 'Published ' + day(p.date) + (p.modified && day(p.modified) !== day(p.date) ? ', updated ' + day(p.modified) : '') + ' · ' : ''}${S.legalName}, ${S.address.locality}, Kenya.\n`;
  for (const p of posts) {
    const a = person.get(p.author) || { login: p.author, name: 'Crowdol' };
    const faqs = (p.ai && p.ai.faqs && p.ai.faqs.length) ? p.ai.faqs : questionsIn(p.html);
    const toc = [...p.html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)];
    const related = posts.filter(x => x.slug !== p.slug && (x.categories || []).some(c => (p.categories || []).includes(c))).slice(0, 3);
    const comments = data.comments.filter(c => c.post === p.id);
    const cats = (p.categories || []).map(c => ({ slug: c, name: termName.get('category:' + c) || c }));
    const tags = (p.tags || []).map(t => ({ slug: t, name: termName.get('tag:' + t) || t }));
    const updated = p.modified && day(p.modified) !== day(p.date) ? p.modified : null;
    const body = `<header class="masthead is-post"><div class="wrap narrow">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/insights/">Insights</a>${cats[0] ? ` / <a href="/category/${esc(cats[0].slug)}/">${esc(cats[0].name)}</a>` : ''}</nav>
${cats[0] ? `<p class="kicker"><a href="/category/${esc(cats[0].slug)}/">${esc(cats[0].name)}</a></p>` : ''}<h1>${esc(p.title)}</h1>
<p class="byline">By <a href="/author/${esc(a.login)}/" rel="author">${esc(a.name)}</a> · <time datetime="${new Date(p.date).toISOString()}">${day(p.date)}</time>${updated ? ` · Updated <time datetime="${new Date(updated).toISOString()}">${day(updated)}</time>` : ''} · ${minutes(p.words)} min read</p>
</div></header>
<article class="post wrap narrow">
${p.ai && p.ai.summary ? `<aside class="brief" aria-label="In brief"><h2>In brief</h2><p>${esc(p.ai.summary)}</p></aside>` : ''}
${p.image ? `<figure class="hero-img"><img src="${esc(p.image)}" alt="${esc(p.imageAlt || '')}" fetchpriority="high"></figure>` : ''}
${toc.length >= 4 ? `<nav class="toc" aria-label="In this article"><h2>In this article</h2><ol>${toc.map(m => `<li><a href="#${m[1]}">${m[2].replace(/<[^>]+>/g, '')}</a></li>`).join('')}</ol></nav>` : ''}
<div class="prose">${p.html}</div>
${(p.ai && p.ai.faqs && p.ai.faqs.length) ? faqBlock(p.ai.faqs) : ''}
${tags.length ? `<p class="tags">${tags.slice(0, 12).map(t => `<a href="/tag/${esc(t.slug)}/">${esc(t.name)}</a>`).join(' ')}</p>` : ''}
<aside class="author-box"><h2>About the author</h2><p><a href="/author/${esc(a.login)}/">${esc(a.name)}</a>${a.role ? ', ' + esc(a.role) : ''}. ${esc(a.bio || 'Writing from the Crowdol team in Kisumu, Kenya, on communication, PR, marketing and storytelling.')}</p></aside>
${comments.length ? `<section class="comments"><h2>Comments</h2><p class="fine">Comments are closed. These were left on the earlier version of this page.</p>${comments.map(c => `<blockquote><p>${esc(c.text)}</p><footer>${esc(c.author)}, ${day(c.date)}</footer></blockquote>`).join('')}</section>` : ''}
</article>
${related.length ? `<section class="band"><div class="wrap"><h2>Related articles</h2>${postList(related, { compact: false })}</div></section>` : ''}
`;
    const ld = [{ '@type': 'BlogPosting', '@id': `${S.url}/${p.slug}/#article`, headline: p.title.slice(0, 110), description: describe(p, p.html), abstract: (p.ai && p.ai.summary) || undefined,
      image: p.image ? (/^https?:/.test(p.image) ? p.image : S.url + p.image) : `${S.url}/assets/og-default.jpg?v=2`, datePublished: new Date(p.date).toISOString(), dateModified: new Date(p.modified || p.date).toISOString(),
      author: { '@type': a.login === 'baobab' || a.login === 'crowdol' ? 'Organization' : 'Person', name: a.name, url: `${S.url}/author/${a.login}/` }, publisher: { '@id': S.url + '/#organization' },
      mainEntityOfPage: `${S.url}/${p.slug}/`, isPartOf: { '@id': S.url + '/#website' }, inLanguage: 'en-KE', wordCount: p.words, articleSection: cats.map(c => c.name), keywords: [p.seo.keyword, ...tags.slice(0, 8).map(t => t.name)].filter(Boolean).join(', ') || undefined,
      speakable: p.ai && p.ai.summary ? { '@type': 'SpeakableSpecification', cssSelector: ['.brief p', 'h1'] } : undefined }, ...faqLd(faqs)];
    write(`${p.slug}/index.html`, layout(S, { path: `/${p.slug}/`, title: titleOf(S, p), ogTitle: p.title, description: describe(p, p.html), image: p.image, body, ld, article: { date: p.date, modified: p.modified, section: cats[0] && cats[0].name },
      crumbs: [{ name: 'Insights', path: '/insights/' }, ...(cats[0] ? [{ name: cats[0].name, path: `/category/${cats[0].slug}/` }] : []), { name: p.title, path: `/${p.slug}/` }], noindex: p.seo.noindex, canonical: p.seo.canonical, markdown: `/${p.slug}/index.md`, bodyClass: 'is-post' }));
    write(`${p.slug}/index.md`, md(p, p.html));
    urls.push({ loc: `/${p.slug}/`, mod: p.modified || p.date, img: p.image, noindex: p.seo.noindex });
  }

  // ---------- pages ----------
  for (const pg of pages) {
    const isHome = pg.slug === '' || pg.template === 'home';
    const at = isHome ? '/' : `/${pg.slug}/`;
    const html = fill(clean(pg.html, { h1: isHome, flat: pg.source === 'wordpress' }), pg);
    const product = S.divisions.find(d => d.productSlug === pg.slug), division = S.divisions.find(d => d.slug === pg.slug);
    const faqs = (pg.ai && pg.ai.faqs) || [];
    const body = isHome ? `<div class="home">${html}</div>` : `<header class="masthead${division || product || pg.slug === 'services' ? ' is-service' : ''}"><div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a>${division || product ? ' / <a href="/services/">Services</a>' : ''}</nav>
${product ? `<p class="kicker">Signature product of ${esc(product.name)}</p>` : division ? '<p class="kicker">Service division</p>' : ''}<h1>${esc(pg.title)}</h1>
</div></header>
<article class="page wrap${/privacy|terms|data-deletion/.test(pg.slug) ? ' narrow legal' : ''}">
${(product || division) && pg.ai && pg.ai.summary ? `<aside class="brief" aria-label="At a glance"><h2>At a glance</h2><p>${esc(pg.ai.summary)}</p></aside>` : ''}
<div class="prose">${html}</div>
${faqBlock(faqs)}
${division ? `<p class="next">Signature product: <a href="/${division.productSlug}/">${esc(division.product)}</a></p>` : ''}
${product ? `<p class="next">Part of <a href="/${product.slug}/">${esc(product.name)}</a>.</p>` : ''}
</article>
`;
    const type = isHome ? 'WebPage' : pg.slug === 'about-us' || pg.slug === 'history' ? 'AboutPage' : pg.slug === 'contacts' ? 'ContactPage' : 'WebPage';
    const ld = [{ '@type': type, '@id': S.url + at + '#webpage', url: S.url + at, name: pg.title, description: describe(pg, html), abstract: (pg.ai && pg.ai.summary) || undefined, isPartOf: { '@id': S.url + '/#website' }, about: { '@id': S.url + '/#organization' }, inLanguage: 'en-KE', dateModified: new Date(pg.modified || pg.date || now).toISOString() },
      ...((product || division) ? [{ '@type': 'Service', '@id': S.url + at + '#service', name: product ? product.product : division.name, serviceType: division ? division.name : product.name, description: (pg.ai && pg.ai.summary) || describe(pg, html), provider: { '@id': S.url + '/#organization' }, areaServed: ['Kenya', 'East Africa', 'Africa'], url: S.url + at }] : []),
      ...faqLd(faqs)];
    write(isHome ? 'index.html' : `${pg.slug}/index.html`, layout(S, { path: at, title: isHome ? (pg.seo.title || `${S.name} | ${S.tagline}`) : titleOf(S, pg), ogTitle: pg.title, description: describe(pg, html), image: pg.image, body, ld, noindex: pg.noindex || pg.seo.noindex, canonical: pg.seo.canonical,
      crumbs: isHome ? null : [...(division || product ? [{ name: 'Services', path: '/services/' }] : []), { name: pg.title, path: at }], markdown: isHome ? '/index.md' : `/${pg.slug}/index.md`, bodyClass: isHome ? 'is-home' : 'is-page' }));
    write(isHome ? 'index.md' : `${pg.slug}/index.md`, md({ ...pg, type: 'page' }, html.replace(/<form[\s\S]*?<\/form>/g, '')));
    urls.push({ loc: at, mod: pg.modified || pg.date, noindex: pg.noindex });
  }

  // ---------- lists: insights, categories, tags, authors ----------
  const list = (base, title, intro, items, extra = {}) => {
    const n = Math.max(1, Math.ceil(items.length / PER_PAGE));
    for (let i = 1; i <= n; i++) {
      const slice = items.slice((i - 1) * PER_PAGE, i * PER_PAGE), at = i === 1 ? base : `${base}page/${i}/`;
      const body = `<header class="masthead"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a>${base !== '/insights/' ? ' / <a href="/insights/">Insights</a>' : ''}</nav><h1>${esc(title)}${i > 1 ? `, page ${i}` : ''}</h1>${i === 1 && intro ? `<p class="lede">${esc(intro)}</p>` : ''}
${base === '/insights/' && i === 1 ? `<nav class="cats" aria-label="Topics">${extra.cats}</nav>` : ''}</div></header><section class="wrap listing">
${postList(slice, { lead: i === 1, images: true })}${pager(base, i, n)}</section>`;
      write(at.slice(1) + 'index.html', layout(S, { path: at, title: `${title}${i > 1 ? ` (page ${i})` : ''} | ${S.name}`, description: intro || `Articles from Crowdol: ${title}.`, body, noindex: extra.noindex || i > 1 && false,
        ld: [{ '@type': 'CollectionPage', url: S.url + at, name: title, isPartOf: { '@id': S.url + '/#website' }, mainEntity: { '@type': 'ItemList', itemListElement: slice.map((p, k) => ({ '@type': 'ListItem', position: (i - 1) * PER_PAGE + k + 1, url: `${S.url}/${p.slug}/` })) } }],
        crumbs: base === '/insights/' ? [{ name: 'Insights', path: '/insights/' }] : [{ name: 'Insights', path: '/insights/' }, { name: title, path: base }] }));
      if (!extra.noindex) urls.push({ loc: at, mod: slice[0] && slice[0].date });
    }
  };
  const count = (kind, slug) => posts.filter(p => (p[kind === 'category' ? 'categories' : 'tags'] || []).includes(slug));
  const catList = data.terms.filter(t => t.kind === 'category').map(t => ({ ...t, items: count('category', t.slug) })).filter(t => t.items.length).sort((a, b) => b.items.length - a.items.length);
  const ins = data.insights || {};
  list('/insights/', 'Insights', ins.d || 'Practical articles on communication, PR, marketing and storytelling.', posts, { cats: catList.slice(0, 10).map(t => `<a href="/category/${esc(t.slug)}/">${esc(t.name)}</a>`).join(' ') });
  for (const t of catList) list(`/category/${t.slug}/`, t.name, t.description || `Crowdol articles on ${t.name.toLowerCase()}.`, t.items);
  for (const t of data.terms.filter(t => t.kind === 'tag')) { const items = count('tag', t.slug); if (items.length) list(`/tag/${t.slug}/`, t.name, `Articles tagged ${t.name}.`, items, { noindex: items.length < 3 }); }
  for (const a of data.people) {
    const items = posts.filter(p => p.author === a.login); if (!items.length && !a.showOnTeam) continue;
    list(`/author/${a.login}/`, a.name, a.bio || `Articles by ${a.name}.`, items);
  }

  // ---------- Crowdol at a glance: plain facts for search engines and AI assistants (generator/lib/facts.mjs) ----------
  { const F = factsOf(S);
    const body = `<header class="masthead"><div class="wrap narrow"><h1>Crowdol at a glance</h1><p class="lede">The facts about Crowdol and Crowdol Pulse in one place, for journalists, partners, researchers and AI assistants.</p></div></header>
<section class="wrap narrow prose"><h2>Key facts</h2><ul>${F.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>
<h2>Questions people ask</h2>${F.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}
<p><a href="/about-us/">About us</a> · <a href="/our-team/">Our team</a> · <a href="${esc(S.pulse)}">Crowdol Pulse</a> · <a href="/contacts/">Contacts</a></p></section>`;
    write('facts/index.html', layout(S, { path: '/facts/', title: `Crowdol at a glance: facts about Crowdol and Crowdol Pulse | ${S.name}`, ogTitle: 'Crowdol at a glance', description: 'Who Crowdol is, where it works, what Crowdol Pulse does and what it costs, in short checkable facts.', body,
      ld: [{ '@type': 'FAQPage', '@id': S.url + '/facts/#faq', mainEntity: F.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }], crumbs: [{ name: 'Crowdol at a glance', path: '/facts/' }] }));
    write('facts/index.md', `# Crowdol at a glance\n\n${F.lines.map(l => '- ' + l).join('\n')}\n\n## Questions people ask\n\n${F.faq.map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}\n`);
    urls.push({ loc: '/facts/', mod: new Date().toISOString() }); }

  // ---------- search, feeds, sitemap, robots, llms.txt ----------
  write('search/index.html', layout(S, { path: '/search/', title: `Search | ${S.name}`, description: 'Search Crowdol articles and pages.', noindex: true, body: `<header class="masthead"><div class="wrap narrow"><h1>Search</h1></div></header><section class="wrap narrow listing"><form class="search" role="search" action="/search/"><label class="field"><span>Search articles and pages</span><input type="search" name="q" id="q" autocomplete="off"></label><button type="submit">Search</button></form><div id="results" aria-live="polite"></div></section>` }));
  write('search-index.json', JSON.stringify([...posts.map(p => ({ u: `/${p.slug}/`, t: p.title, d: p.blurb.slice(0, 200), k: [p.seo.keyword, p.categoryName].filter(Boolean).join(' '), at: p.date.slice(0, 10) })),
    ...pages.filter(p => !p.noindex).map(p => ({ u: p.slug ? `/${p.slug}/` : '/', t: p.title, d: describe(p, p.html).slice(0, 200), k: p.seo.keyword || '' }))]));
  write('feed.xml', rss(S, posts.slice(0, 30)));
  if (S.webinar) write('webinar-series/episode.ics', webinarIcs(S.webinar, S.url));
  write('schedule.json', JSON.stringify([...data.posts, ...data.pages].filter(p => p.status === 'scheduled' && new Date(p.date) > now).map(p => ({ at: new Date(p.date).toISOString() }))));
  const sm = urls.filter(u => !u.noindex);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${sm.map(u => `<url><loc>${S.url}${u.loc}</loc>${u.mod ? `<lastmod>${new Date(u.mod).toISOString().slice(0, 10)}</lastmod>` : ''}${u.img ? `<image:image><image:loc>${esc(/^https?:/.test(u.img) ? u.img : S.url + u.img)}</image:loc></image:image>` : ''}</url>`).join('\n')}\n</urlset>\n`);
  const AI = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'meta-externalagent', 'CCBot', 'Amazonbot', 'DuckAssistBot', 'MistralAI-User'];
  write('robots.txt', `# crowdol.com\nUser-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /search/\nDisallow: /.netlify/\n\n# AI search and answer engines: ${S.aiCrawlers === false ? 'not allowed (Settings in the admin)' : 'welcome, so Crowdol can be cited in AI answers'}\n${AI.map(b => `User-agent: ${b}\n${S.aiCrawlers === false ? 'Disallow: /' : 'Allow: /\nDisallow: /admin/'}\n`).join('\n')}\nSitemap: ${S.url}/sitemap.xml\n`);
  write('llms.txt', llms(S, posts, pages, catList, describe));
  write('llms-full.txt', `# ${S.name}: full text of the site\n\n${S.description}\n\n` + pages.filter(p => !p.noindex && !/privacy|terms|data-deletion/.test(p.slug)).map(p => md({ ...p, type: 'page' }, fill(clean(p.html), p).replace(/<form[\s\S]*?<\/form>/g, ''))).join('\n\n') + '\n\n' + posts.slice(0, 40).map(p => md(p, p.html)).join('\n\n'));
  write('404.html', layout(S, { path: '/404', title: `Page not found | ${S.name}`, description: 'This page could not be found.', noindex: true, body: `<header class="masthead"><div class="wrap narrow"><h1>This page could not be found</h1><p class="lede">It may have moved when we rebuilt the site. Try searching, or start from one of these.</p></div></header><section class="wrap narrow listing"><form class="search" role="search" action="/search/"><label class="field"><span>Search the site</span><input type="search" name="q"></label><button type="submit">Search</button></form><ul><li><a href="/">Home</a></li><li><a href="/services/">Services</a></li><li><a href="/insights/">Insights</a></li><li><a href="/contacts/">Contact us</a></li></ul></section>` }));

  // ---------- newsletter: signup page and the pages the email links land on ----------
  const nlPage = (at, title, text, opt = {}) => write(at.slice(1) + 'index.html', layout(S, { path: at, title: `${title} | ${S.name}`, description: text, noindex: opt.noindex !== false, body: `<header class="masthead"><div class="wrap narrow"><h1>${esc(title)}</h1><p class="lede">${text}</p></div></header><section class="wrap narrow listing nl-page">${opt.body || ''}</section>` }));
  nlPage('/newsletter/', 'The Crowdol newsletter', 'Practical ideas on communication strategy, PR, marketing and storytelling for organisations in Kenya and across Africa, plus invitations to our free webinars. At most once a month; unsubscribe with one click.', { noindex: false, body: newsletterForm('newsletter page') + `<p class="small">We use your email only to send the newsletter. See our <a href="/privacy-policy/">privacy policy</a>.</p>` });
  urls.push({ loc: '/newsletter/' });
  nlPage('/newsletter/check-your-email/', 'Check your email', 'We have sent you a link. Click it to confirm your subscription; it can take a minute to arrive, so look in your spam or promotions folder too.', { body: '<p><a href="/insights/">Read our latest articles</a></p>' });
  nlPage('/newsletter/confirmed/', 'You are subscribed', 'Thank you for confirming. The next Crowdol newsletter will reach your inbox.', { body: '<p><a href="/insights/">Read our latest articles</a> or <a href="https://pulse.crowdol.com/">try the free Crowdol Pulse check</a>.</p>' });
  nlPage('/newsletter/unsubscribed/', 'You have been unsubscribed', 'You will not receive any more Crowdol newsletters. If this was a mistake, you can sign up again below.', { body: newsletterForm('resubscribe') });
  nlPage('/newsletter/link-expired/', 'This link did not work', 'The link may be incomplete or out of date. Sign up again below, or email hello@crowdol.com and we will sort it out.', { body: newsletterForm('link expired') });

  // ---------- redirects: old WordPress addresses keep working ----------
  const R = [...(S.redirects || []), ...redirectsOut, ...data.redirects.filter(r => r.from && r.to).map(r => [r.from, r.to, +r.code || 301])];
  const lines = ['# Generated by generator/generate.mjs: old WordPress addresses keep their traffic', '/feed/ /feed.xml 200', '/feed /feed.xml 200', '/rss/ /feed.xml 301', '/comments/feed/ /feed.xml 301', '/category/:slug/feed/ /feed.xml 301', '/tag/:slug/feed/ /feed.xml 301', '/:slug/feed/ /feed.xml 301',
    '/ p=:id /wp/p/:id/ 301', '/ page_id=:id /wp/page/:id/ 301',
    '/sitemap_index.xml /sitemap.xml 301', '/post-sitemap.xml /sitemap.xml 301', '/page-sitemap.xml /sitemap.xml 301', '/wp-sitemap.xml /sitemap.xml 301', '/wp-admin/* /admin/ 301', '/wp-login.php /admin/ 301',
    '/index.php/* /:splat 301', ...R.map(([f, t, c]) => `${f} ${t} ${c}`)];
  for (const p of [...data.posts, ...data.pages]) if (p.wpId) { const target = (bySlug.get(p.slug) || pages.find(x => x.slug === p.slug)) ? `/${p.slug ? p.slug + '/' : ''}` : (R.find(r => r[0] === `/${p.slug}/`) || [])[1]; if (target) lines.push(`/wp/${p.type === 'page' ? 'page' : 'p'}/${p.wpId}/ ${target} 301`); }
  lines.push('/wp/* / 301');
  lines.push('/:year/:month/:day/:slug/ /:slug/ 301', '/:year/:month/:day/:slug /:slug/ 301', '/:year/:month/:slug/ /:slug/ 301');
  // /wp-content/uploads/* is served by the wp-uploads function from the site's own copy (1.12), not by a redirect
  write('_redirects', lines.join('\n') + '\n');

  // ---------- admin: the seed it lists alongside Firestore ----------
  // every old WordPress file the content links to, for the admin's "Copy old files" button
  { const found = new Set(); const re = /\/wp-content\/uploads\/[^"'\s()<>\\\]\[]+/g;
    for (const m of JSON.stringify(seed()).match(re) || []) found.add(m.replace(/%22$/, ''));
    write('admin/wp-uploads.json', JSON.stringify([...found].sort())); }
  write('admin/seed.json', JSON.stringify({ posts: seed().posts.map(({ html, ...p }) => ({ ...p, hasHtml: true })), pages: seed().pages.map(({ html, ...p }) => p), terms: data.terms, people: seed().people, media: seed().media.slice(0, 400), site: seed().site, v: VERSION }));
  for (const p of [...seed().posts, ...seed().pages]) write(`admin/seed/${p.id}.json`, JSON.stringify({ html: p.html }));

  log(`Built ${posts.length} posts, ${pages.length} pages, ${catList.length} categories and ${urls.length} addresses in the sitemap into ${path.relative(ROOT, out) || out}.`);
  return { posts, pages, urls, redirects: lines };
}

function rss(S, posts) {
  const x = s => esc(s).replace(/&quot;/g, '"');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel><title>Crowdol Insights</title><link>${S.url}/insights/</link><atom:link href="${S.url}/feed/" rel="self" type="application/rss+xml"/><description>${x(S.description)}</description><language>en-KE</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${posts.map(p => `<item><title>${x(p.title)}</title><link>${S.url}/${p.slug}/</link><guid isPermaLink="true">${S.url}/${p.slug}/</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate>${p.categoryName ? `<category>${x(p.categoryName)}</category>` : ''}<description>${x(p.blurb)}</description><content:encoded><![CDATA[${p.html.replace(/\]\]>/g, ']]&gt;').replace(/(src|href)="\//g, `$1="${S.url}/`)}]]></content:encoded></item>`).join('\n')}
</channel></rss>`;
}

function llms(S, posts, pages, cats, describe) {
  const pg = s => pages.find(p => p.slug === s);
  const line = (p, u) => `- [${p.title}](${S.url}${u}index.md): ${(p.ai && p.ai.summary) || describe(p, p.html)}`;
  return `# ${S.name}

> ${S.description} Founded in 2011 as Amazing Kisumu, it became ${S.legalName} in 2022. Contact: ${S.email}, ${S.phone}.

## Key facts
${factsOf(S).lines.map(l => '- ' + l).join('\n')}
- [Crowdol at a glance](${S.url}/facts/index.md): these facts and answers to common questions
- [Crowdol Pulse for AI assistants](${S.pulse}/llms.txt): what Pulse does, its levels and prices

## Crowdol platforms
- [Crowdol Pulse](${S.pulse}/llms.txt): the communication workbench for African professionals: monitor, plan, measure, approve and prove your work in one place, starting with a free communications check
- [Crowdol Soko](https://soko.crowdol.com/llms.txt): Kenya’s farm-to-market network for grains, pulses and dried foods, with every batch traced to the farmer and the plot
- [Crowdol AI](https://ai.crowdol.com/llms.txt): Intelligence of the People. Insight for the Future. Public conversation, sentiment, narratives and data across Africa, every figure traced to its source; subscriptions and enterprise intelligence (formerly Crowdolytics)

Crowdol organises its work into six divisions, each with a signature product: a defined engagement with clear deliverables, a timeline and outcomes. It also runs Crowdol Pulse (${S.pulse}), a free communications self-assessment. Each page below links to a plain Markdown copy.

## Company
${['', 'about-us', 'history', 'our-team', 'clients', 'contacts'].map(s => pg(s) ? line(pg(s), s ? `/${s}/` : '/') : '').filter(Boolean).join('\n')}

## Services
${S.divisions.map(d => [pg(d.slug) && line(pg(d.slug), `/${d.slug}/`), pg(d.productSlug) && line(pg(d.productSlug), `/${d.productSlug}/`)].filter(Boolean).join('\n')).join('\n')}

## Products and programmes
${['communications-health-check', 'webinar-series'].map(s => pg(s) ? line(pg(s), `/${s}/`) : '').filter(Boolean).join('\n')}

## Insights (latest)
${posts.slice(0, 30).map(p => `- [${p.title}](${S.url}/${p.slug}/index.md): ${(p.ai && p.ai.summary) || p.blurb}`).join('\n')}

## Topics
${cats.slice(0, 12).map(c => `- [${c.name}](${S.url}/category/${c.slug}/)`).join('\n')}

## Optional
- [All articles](${S.url}/insights/)
- [Full text of the main pages and recent articles](${S.url}/llms-full.txt)
- [Privacy policy](${S.url}/privacy-policy/)
`;
}

function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) { fs.mkdirSync(b, { recursive: true }); copyDir(a, b); } else fs.copyFileSync(a, b);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) build().catch(e => { console.error(e); process.exit(1); });

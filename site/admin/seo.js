// SEO and AI-search checks for a post or page, as you write. Pure function: also used by the tests.
// Returns { score (0–100), label, checks: [{ id, ok, text, tip, weight }] }.
const strip = h => String(h || '').replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const words = s => (s.match(/[\p{L}\p{N}’'-]+/gu) || []).length;
const has = (hay, kw) => !!kw && hay.toLowerCase().includes(kw.toLowerCase());

export function seoCheck(it) {
  const html = it.html || '', text = strip(html), w = words(text), kw = (it.seo?.keyword || '').trim();
  const title = (it.seo?.title || it.title || '').trim(), desc = (it.seo?.description || '').trim(), summary = (it.ai?.summary || '').trim();
  const first = strip((html.match(/<p[^>]*>([\s\S]*?)<\/p>/) || [, ''])[1]) || text.slice(0, 400);
  const h2 = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map(m => strip(m[1]));
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0]), noAlt = imgs.filter(i => !/\balt="[^"]+"/.test(i)).length;
  const internal = (html.match(/href="(\/|https?:\/\/(www\.)?crowdol\.com)/g) || []).length;
  const sentences = text.split(/[.!?]+\s/).filter(s => s.trim()), avg = sentences.length ? w / sentences.length : 0;
  const faqs = (it.ai?.faqs || []).filter(f => f.q && f.a).length + h2.filter(h => /\?$/.test(h)).length;
  const post = it.type !== 'page', sw = words(summary);
  const C = [
    ['title', title.length >= 30 && title.length <= 60, `SEO title is ${title.length} characters`, 'Aim for 30 to 60 characters, so the whole title shows in search results.', 2],
    ['desc', desc.length >= 120 && desc.length <= 160, desc ? `Meta description is ${desc.length} characters` : 'No meta description', 'Write 120 to 160 characters that say what the reader will get.', 2],
    ['kw', !!kw, kw ? `Focus keyword: “${kw}”` : 'No focus keyword', 'Choose the phrase people would search for, such as “brand positioning Kenya”.', 1],
    ['kwTitle', has(title, kw), 'Focus keyword in the SEO title', 'Use the focus keyword in the title, ideally near the start.', 2],
    ['kwDesc', has(desc, kw), 'Focus keyword in the meta description', 'Include the focus keyword in the description.', 1],
    ['kwFirst', has(first, kw), 'Focus keyword in the first paragraph', 'Mention the focus keyword in the opening paragraph.', 1],
    ['slug', (it.slug || '').length > 0 && (it.slug || '').length <= 75 && /^[a-z0-9-]+$/.test(it.slug || ''), 'Short, clean web address', 'Use lower-case words joined by hyphens, under 75 characters.', 1],
    ['length', !post || w >= 600, `${w} words`, 'Posts that answer a question fully usually have at least 600 words.', post ? 1 : 0],
    ['h2', w < 500 || h2.length >= 2, `${h2.length} subheadings`, 'Break long text into sections with clear H2 subheadings.', 1],
    ['alt', noAlt === 0, imgs.length ? (noAlt ? `${noAlt} of ${imgs.length} images have no alt text` : 'Every image has alt text') : 'No images in the text', 'Describe each image in its alt text: it helps people using screen readers, and search engines.', 1],
    ['internal', internal >= 1, `${internal} links to other Crowdol pages`, 'Link to at least one related Crowdol page or article.', 1],
    ['read', avg === 0 || avg <= 24, `About ${Math.round(avg)} words a sentence`, 'Shorter sentences (under about 24 words on average) are easier to read and to quote.', 1],
    ['image', !post || !!it.image, it.image ? 'Featured image set' : 'No featured image', 'Add a featured image: it shows when the article is shared and in search results.', post ? 1 : 0],
    // AI search: a clear, quotable answer and the questions people ask
    ['summary', sw >= 25 && sw <= 90, summary ? `AI summary is ${sw} words` : 'No AI summary', 'Write a 2 to 3 sentence answer-first summary (25 to 90 words). It is shown as “In brief” and used by AI answer engines.', 2],
    ['summaryKw', !summary || !kw || has(summary, kw), 'Focus keyword in the AI summary', 'Use the focus keyword naturally in the summary.', 1],
    ['faq', !post || faqs >= 2, `${faqs} questions answered`, 'Add at least two questions people ask, with short answers, or use question headings. They become FAQ data for search and AI answers.', post ? 1 : 0],
    ['fresh', !post || !it.date || (Date.now() - new Date(it.modified || it.date)) < 730 * 864e5, 'Updated in the last two years', 'Review and update older articles: AI answers favour current information.', post ? 1 : 0]
  ].map(([id, ok, text, tip, weight]) => ({ id, ok: !!ok, text, tip, weight })).filter(c => c.weight > 0);
  const total = C.reduce((s, c) => s + c.weight, 0), got = C.reduce((s, c) => s + (c.ok ? c.weight : 0), 0);
  const score = Math.round(got / total * 100);
  return { score, label: score >= 80 ? 'Good' : score >= 55 ? 'Needs work' : 'Poor', checks: C, words: w };
}

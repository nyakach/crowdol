// Cleans article and page HTML from WordPress and from the editor: an allow-list of tags and attributes, headings
// starting at h2, page-builder leftovers removed, tables wrapped so they scroll on phones, images lazy-loaded.
import sanitizeHtml from 'sanitize-html';

const EMBED_HOSTS = ['www.youtube.com', 'www.youtube-nocookie.com', 'youtube.com', 'player.vimeo.com', 'www.google.com', 'docs.google.com', 'open.spotify.com', 'w.soundcloud.com'];
const OPTS = {
  allowedTags: ['p', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'a', 'strong', 'b', 'em', 'i', 'u', 's', 'blockquote', 'figure', 'figcaption', 'img', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
    'br', 'hr', 'code', 'pre', 'iframe', 'video', 'audio', 'source', 'dl', 'dt', 'dd', 'sup', 'sub', 'details', 'summary', 'mark', 'small', 'abbr', 'cite', 'q', 'kbd', 'div', 'section', 'span', 'h1keep'],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel', 'class'], img: ['src', 'alt', 'width', 'height', 'title', 'srcset', 'sizes'], iframe: ['src', 'title', 'allow', 'allowfullscreen', 'width', 'height'],
    td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan', 'scope'], video: ['src', 'controls', 'poster', 'preload', 'width', 'height'], audio: ['src', 'controls', 'preload'], source: ['src', 'type'],
    ol: ['start', 'reversed', 'class'], ul: ['class'], li: ['class'], abbr: ['title'], h2: ['id'], h3: ['id'], h4: ['id'], section: ['class'], div: ['class'], p: ['class'], dl: ['class'], figure: ['class'], span: ['class']
  },
  allowedClasses: {
    '*': ['lede', 'actions', 'btn', 'ghost', 'ghost-dark', 'hero', 'wrap', 'band', 'split', 'intro', 'steps', 'values', 'timeline', 'contact', 'contact-grid', 'note', 'embed', 'callout', 'table-wrap', 'cta', 'col']
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  allowedIframeHostnames: EMBED_HOSTS,
  allowProtocolRelative: false,
  nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript', 'form', 'button', 'select'],
  transformTags: {
    h1: 'h2', b: 'strong', i: 'em',
    a: (tag, at) => {
      const out = { ...at }; const href = at.href || '';
      if (/^https?:\/\//i.test(href) && !/^https?:\/\/(www\.)?crowdol\.com/i.test(href)) { out.rel = 'noopener'; if (at.target) out.target = '_blank'; }
      else delete out.target;
      return { tagName: 'a', attribs: out };
    }
  },
  exclusiveFilter: f => (['p', 'span', 'strong', 'em'].includes(f.tag) && !f.text.trim() && !f.mediaChildren?.length)
};

/** Turns heading levels so the highest in the body is an h2, and gives each heading an id for links. */
function headings(h) {
  // the levels used, in order, become h2, h3, h4…: a page that jumps from h3 to h5 reads as h2 then h3
  const used0 = [...new Set([...h.matchAll(/<h([2-6])[\s>]/g)].map(m => +m[1]))].sort();
  const map = Object.fromEntries(used0.map((n, i) => [n, Math.min(6, 2 + i)]));
  h = h.replace(/<(\/?)h([2-6])(?=[\s>])/g, (m, s, n) => `<${s}h${map[n] || n}`);
  const used = new Set();
  return h.replace(/<h([2-4])(?: id="[^"]*")?>([\s\S]*?)<\/h\1>/g, (m, n, inner) => {
    const text = inner.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/gi, ' ').trim();
    let id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';
    let k = id, i = 2; while (used.has(k)) k = id + '-' + i++; used.add(k);
    return `<h${n} id="${k}">${inner}</h${n}>`;
  });
}

export function clean(html, opt = {}) {
  if (!html) return '';
  let h = String(html);
  if (opt.flat) h = h.replace(/<(\/?)h[2-4](?=[\s>])/g, '<$1h2').replace(/<(\/?)h[5-6](?=[\s>])/g, '<$1h3').replace(/<h2[^>]*>\s*(?:<[^>]+>)*\s*Request (?:a |this )?service[^<]*(?:<\/[^>]+>)*\s*<\/h2>/gi, '').replace(/<h2[^>]*>\s*Registration \/ Application\s*<\/h2>/gi, '');
  if (opt.h1) h = h.replace(/<h1(\s|>)/g, '<h1keep$1').replace(/<\/h1>/g, '</h1keep>');
  h = h.replace(/<!--[\s\S]*?-->/g, '');
  // a heading used for a long paragraph (some imported pages) becomes a paragraph
  h = h.replace(/<h[4-6]([^>]*)>([\s\S]*?)<\/h[4-6]>/g, (m, a, inner) => inner.replace(/<[^>]+>/g, '').length > 140 ? `<p>${inner}</p>` : m);
  h = sanitizeHtml(h, OPTS);
  // unwrap layout-only divs and spans that carry nothing
  for (let i = 0; i < 4; i++) h = h.replace(/<div>((?:(?!<div)[\s\S])*?)<\/div>/g, '$1').replace(/<span>([\s\S]*?)<\/span>/g, '$1');
  h = h.replace(/(<table[\s\S]*?<\/table>)/g, '<div class="table-wrap">$1</div>');
  h = h.replace(/<img(?![^>]*loading=)/g, '<img loading="lazy" decoding="async"');
  h = h.replace(/<iframe(?![^>]*loading=)/g, '<iframe loading="lazy"');
  h = h.replace(/<p>\s*(?:&nbsp;|<br\s*\/?>|\s)*<\/p>/g, '');
  h = h.replace(/(?:\s*\*\*\*\s*)<\/p>/g, '</p>').replace(/<p>\s*\*\*\*\s*<\/p>/g, '<hr>');
  h = headings(h.trim());
  return opt.h1 ? h.replace(/<(\/?)h1keep/g, '<$1h1') : h;
}

export const strip = h => String(h || '').replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&hellip;/g, '…').replace(/&[a-z#0-9]+;/gi, ' ')
  .replace(/\s+/g, ' ').trim();

/** Questions in the article's own headings, each answered by the text that follows it: for FAQ structured data. */
export function questionsIn(html, max = 5) {
  const out = []; const re = /<h([23])[^>]*>([\s\S]*?)<\/h\1>([\s\S]*?)(?=<h[23][\s>]|$)/g; let m;
  while ((m = re.exec(html)) && out.length < max) {
    const q = strip(m[2]).replace(/^\d+\.\s*/, '');
    if (!/\?$/.test(q) || q.length < 12) continue;
    const a = strip(m[3]); if (a.length < 40) continue;
    out.push({ q, a: a.length > 400 ? a.slice(0, a.lastIndexOf('. ', 400) + 1 || 400) : a });
  }
  return out;
}

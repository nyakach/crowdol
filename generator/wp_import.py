#!/usr/bin/env python3
"""One-off import of the WordPress export (posts, pages, media) into content/wp/*.json.

Run from the project folder:  python3 generator/wp_import.py path/to/exports/*.xml
Keeps every slug and URL. Cleans page-builder shortcodes, applies WordPress paragraph formatting to classic posts,
turns [caption] into figures, rewrites old dated links (/2023/05/18/slug/) to the current address, and keeps the
Rank Math and ThinkRank SEO fields so nothing is lost. Approved comments are kept for display only.
"""
import re, sys, json, html, glob, os
from xml.etree import ElementTree as ET

NS = {'wp': 'http://wordpress.org/export/1.2/', 'content': 'http://purl.org/rss/1.0/modules/content/',
      'excerpt': 'http://wordpress.org/export/1.2/excerpt/', 'dc': 'http://purl.org/dc/elements/1.1/'}
OUT = os.path.join(os.path.dirname(__file__), '..', 'content', 'wp')
SITE = 'https://crowdol.com'


def php_unserialize(s):
    """Just enough of PHP's unserialize for attachment metadata (width, height)."""
    pos = 0
    def val():
        nonlocal pos
        t = s[pos]
        if t == 'N': pos += 2; return None
        if t in 'ibd':
            end = s.index(';', pos); v = s[pos + 2:end]; pos = end + 1
            return int(v) if t == 'i' else (v == '1') if t == 'b' else float(v)
        if t == 's':
            colon = s.index(':', pos + 2); n = int(s[pos + 2:colon]); start = colon + 2
            b = s.encode('utf-8'); bstart = len(s[:start].encode('utf-8'))
            v = b[bstart:bstart + n].decode('utf-8', 'replace'); pos = len(b[:bstart + n].decode('utf-8', 'replace')) + 2
            return v
        if t == 'a':
            colon = s.index(':', pos + 2); n = int(s[pos + 2:colon]); pos = colon + 2; o = {}
            for _ in range(n):
                k = val(); o[k] = val()
            pos += 1; return o
        raise ValueError('php type ' + t)
    try: return val()
    except Exception: return {}


def wpautop(t):
    """WordPress's paragraph formatting for classic posts: blank lines become paragraphs, single newlines <br>."""
    if not t.strip(): return ''
    t = t.replace('\r\n', '\n')
    block = r'(?:table|thead|tfoot|caption|col|colgroup|tbody|tr|td|th|div|dl|dd|dt|ul|ol|li|pre|form|map|area|blockquote|address|math|style|p|h[1-6]|hr|fieldset|legend|section|article|aside|hgroup|header|footer|nav|figure|figcaption|details|menu|summary|iframe|video|audio|script)'
    t = re.sub(r'(<' + block + r'[\s/>])', r'\n\n\1', t)
    t = re.sub(r'(</' + block + r'>)', r'\1\n\n', t)
    out = []
    for p in re.split(r'\n\s*\n', t):
        p = p.strip()
        if not p: continue
        if re.match(r'^</?' + block + r'[\s/>]', p) or re.search(r'</' + block + r'>$', p): out.append(p)
        else: out.append('<p>' + re.sub(r'(?<!>)\n', '<br>\n', p) + '</p>')
    return '\n'.join(out)


def fix_links(h):
    h = re.sub(r'https?://(?:www\.)?crowdol\.com/(?:\d{4}/\d{2}/\d{2}/)([^"\'\s<>]+)', r'/\1', h)
    h = re.sub(r'https?://localhost/site/baobabrief/(?:index\.php/)?', '/', h)
    h = re.sub(r'https?://(?:www\.)?crowdol\.com(?=/(?!wp-content))', '', h)
    return h


def clean(h, kind):
    if not h: return ''
    gut = '<!-- wp:' in h
    h = re.sub(r'<!--\s*/?wp:[^>]*-->', '', h)
    h = re.sub(r'\[caption[^\]]*\](.*?)\[/caption\]', lambda m: caption(m.group(1)), h, flags=re.S)
    h = re.sub(r'\[embed\](.*?)\[/embed\]', lambda m: embed(m.group(1).strip()), h, flags=re.S)
    h = re.sub(r'\[video[^\]]*?(?:mp4|src)="([^"]+)"[^\]]*\](?:\[/video\])?', r'<video controls preload="none" src="\1"></video>', h)
    h = re.sub(r'\[fluentform[^\]]*\]', '{{request-form}}' if kind == 'page' else '', h)
    # page-builder shortcodes: keep what is inside, drop the tags
    h = re.sub(r'\[/?(?:vc_|wgl_|rev_slider|contact-form|wpdiscuz)[^\]]*\]', '\n', h)
    if not gut: h = wpautop(h)
    h = re.sub(r'<p>\s*(?:&nbsp;|\s)*</p>', '', h)
    h = re.sub(r'<p>\s*(<(?:figure|h[1-6]|ul|ol|table|div|blockquote|iframe|video)[\s>])', r'\1', h)
    h = re.sub(r'(</(?:figure|h[1-6]|ul|ol|table|div|blockquote|iframe|video)>)\s*</p>', r'\1', h)
    h = re.sub(r'<strong>\s*</strong>', '', h)
    h = re.sub(r'(<h[1-6][^>]*>)\s*<strong>(.*?)</strong>\s*(</h[1-6]>)', r'\1\2\3', h, flags=re.S)
    h = re.sub(r'\s(?:class|id)="(?:wp-image-\d+|alignnone|aligncenter|size-[a-z]+|wp-block-[a-z-]+)(?:\s[^"]*)?"', '', h)
    h = re.sub(r'\n{3,}', '\n\n', h)
    return fix_links(h.strip())


def caption(inner):
    m = re.match(r'\s*((?:<a[^>]*>)?\s*<img[^>]*>\s*(?:</a>)?)(.*)', inner, re.S)
    if not m: return inner
    return '<figure>' + m.group(1).strip() + ('<figcaption>' + m.group(2).strip() + '</figcaption>' if m.group(2).strip() else '') + '</figure>'


def embed(url):
    y = re.search(r'(?:youtu\.be/|v=)([\w-]{11})', url)
    if y: return f'<figure class="embed"><iframe src="https://www.youtube-nocookie.com/embed/{y.group(1)}" title="YouTube video" loading="lazy" allowfullscreen></iframe></figure>'
    return f'<p><a href="{html.escape(url)}">{html.escape(url)}</a></p>'


def text_of(h):
    t = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', h, flags=re.S)
    t = re.sub(r'<[^>]+>', ' ', t); t = html.unescape(t)
    return re.sub(r'\s+', ' ', t).strip()


def seo_title(v, title):
    if not v: return ''
    v = v.replace('%title%', title).replace('%sep%', '|').replace('%sitename%', 'Crowdol').replace('%page%', '')
    v = re.sub(r'%[a-z_]+%', '', v).strip(' |-')
    return '' if v == title else v


def main(files):
    items = []
    for f in files:
        ch = ET.parse(f).getroot().find('channel')
        items += ch.findall('item')
        authors = {a.findtext('wp:author_login', namespaces=NS): a.findtext('wp:author_display_name', namespaces=NS) for a in ch.findall('wp:author', NS)}
    media = {}
    for i in items:
        if i.findtext('wp:post_type', namespaces=NS) != 'attachment': continue
        m = {x.findtext('wp:meta_key', namespaces=NS): x.findtext('wp:meta_value', namespaces=NS) for x in i.findall('wp:postmeta', NS)}
        url = i.findtext('wp:attachment_url', namespaces=NS) or ''
        meta = php_unserialize(m.get('_wp_attachment_metadata') or '') if m.get('_wp_attachment_metadata') else {}
        media[i.findtext('wp:post_id', namespaces=NS)] = {
            'id': 'wp' + i.findtext('wp:post_id', namespaces=NS), 'url': url.replace(SITE, ''), 'title': i.findtext('title') or '',
            'alt': (m.get('_wp_attachment_image_alt') or '').strip(), 'width': meta.get('width') if isinstance(meta, dict) else None,
            'height': meta.get('height') if isinstance(meta, dict) else None, 'type': i.findtext('wp:post_mime_type', namespaces=NS) or '',
            'date': (i.findtext('wp:post_date', namespaces=NS) or '')[:10], 'source': 'wordpress'}
    posts, pages, terms, comments = [], [], {}, []
    for i in items:
        typ, st = i.findtext('wp:post_type', namespaces=NS), i.findtext('wp:status', namespaces=NS)
        if typ not in ('post', 'page') or st not in ('publish', 'future'): continue
        m = {x.findtext('wp:meta_key', namespaces=NS): x.findtext('wp:meta_value', namespaces=NS) for x in i.findall('wp:postmeta', NS)}
        wid = i.findtext('wp:post_id', namespaces=NS); title = html.unescape(i.findtext('title') or '').strip()
        raw = i.findtext('content:encoded', namespaces=NS) or ''
        body = clean(raw, typ)
        cats = [(c.get('nicename'), html.unescape(c.text or '')) for c in i.findall('category') if c.get('domain') == 'category']
        tags = [(c.get('nicename'), html.unescape(c.text or '')) for c in i.findall('category') if c.get('domain') == 'post_tag']
        for s, n in cats: terms[('category', s)] = n
        for s, n in tags: terms[('tag', s)] = n
        thumb = media.get(m.get('_thumbnail_id') or '')
        if not thumb:   # the featured image is not in the export: use the social image, else the first picture in the post
            u = m.get('rank_math_facebook_image') or m.get('_thinkrank_og_image') or (re.search(r'<img[^>]+src="([^"]+)"', body) or [None, ''])[1]
            if u: thumb = {'url': u.replace(SITE, ''), 'alt': ''}
        login = i.findtext('dc:creator', namespaces=NS)
        d = {'id': 'wp' + wid, 'wpId': int(wid), 'type': typ, 'status': 'scheduled' if st == 'future' else 'published', 'slug': i.findtext('wp:post_name', namespaces=NS),
             'title': title, 'html': body, 'excerpt': html.unescape(i.findtext('excerpt:encoded', namespaces=NS) or '').strip(),
             'date': (i.findtext('wp:post_date_gmt', namespaces=NS) or '').replace(' ', 'T') + 'Z', 'modified': (i.findtext('wp:post_modified_gmt', namespaces=NS) or '').replace(' ', 'T') + 'Z',
             'author': login, 'categories': [s for s, _ in cats], 'tags': [s for s, _ in tags],
             'image': thumb['url'] if thumb else '', 'imageAlt': (thumb or {}).get('alt') or '',
             'seo': {'title': seo_title(m.get('rank_math_title') or m.get('_thinkrank_seo_title'), title), 'description': html.unescape((m.get('rank_math_description') or m.get('_thinkrank_meta_description') or '').strip()),
                     'keyword': (m.get('rank_math_focus_keyword') or m.get('_thinkrank_focus_keyword') or '').split(',')[0].strip()},
             'words': len(text_of(body).split())}
        if d['date'].startswith('0000'): d['date'] = (i.findtext('wp:post_date', namespaces=NS) or '').replace(' ', 'T') + '+03:00'
        if typ == 'page': d['parent'] = int(i.findtext('wp:post_parent', namespaces=NS) or 0)
        (posts if typ == 'post' else pages).append(d)
        for c in i.findall('wp:comment', NS):
            if c.findtext('wp:comment_approved', namespaces=NS) != '1' or c.findtext('wp:comment_type', namespaces=NS) not in (None, '', 'comment'): continue
            comments.append({'post': d['id'], 'author': html.unescape(c.findtext('wp:comment_author', namespaces=NS) or ''), 'date': (c.findtext('wp:comment_date_gmt', namespaces=NS) or '')[:10],
                             'text': text_of(c.findtext('wp:comment_content', namespaces=NS) or ''), 'parent': c.findtext('wp:comment_parent', namespaces=NS)})
    os.makedirs(OUT, exist_ok=True)
    w = lambda n, o: json.dump(o, open(os.path.join(OUT, n), 'w'), ensure_ascii=False, indent=0)
    w('posts.json', sorted(posts, key=lambda p: p['date'], reverse=True)); w('pages.json', pages)
    w('terms.json', [{'kind': k, 'slug': s, 'name': n} for (k, s), n in sorted(terms.items())])
    w('media.json', sorted(media.values(), key=lambda x: x['date'], reverse=True)); w('comments.json', comments)
    w('authors.json', [{'login': k, 'name': v} for k, v in authors.items()])
    print(f'{len(posts)} posts, {len(pages)} pages, {len(terms)} terms, {len(media)} media, {len(comments)} comments')


if __name__ == '__main__':
    main(sys.argv[1:] or glob.glob('*.xml'))

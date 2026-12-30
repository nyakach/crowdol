// crowdol.com: the phone menu, the newsletter and contact forms, and site search. No tracking.
(() => {
  const t = document.querySelector('.nav-toggle'), nav = document.getElementById('site-nav');
  const setMenu = open => { if (open && nav) { const h = document.querySelector('.site-head'); nav.style.top = Math.round(h.getBoundingClientRect().bottom) + 'px'; } document.body.classList.toggle('nav-open', open); if (t) { t.setAttribute('aria-expanded', String(open)); t.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); } };
  if (t) t.addEventListener('click', () => setMenu(!document.body.classList.contains('nav-open')));
  document.querySelectorAll('.sub-toggle').forEach(b => b.addEventListener('click', () => { const li = b.parentElement, open = !li.classList.contains('open'); li.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); }));
  // a page with its menu open: the section the visitor is in starts expanded
  document.querySelectorAll('.has-sub').forEach(li => { if (li.querySelector('.sub [aria-current]')) { li.classList.add('open'); const b = li.querySelector('.sub-toggle'); b && b.setAttribute('aria-expanded', 'true'); } });
  if (nav) nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { setMenu(false); t && t.focus(); } });
  matchMedia('(min-width:901px)').addEventListener('change', e => { if (e.matches) setMenu(false); });

  const started = Date.now();
  document.querySelectorAll('form[data-form]').forEach(f => {
    const page = f.querySelector('[name=page]'); if (page) page.value = location.pathname;
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const msg = f.querySelector('.form-msg'), btn = f.querySelector('button[type=submit]');
      const say = (text, ok) => { msg.textContent = text; msg.className = 'form-msg ' + (ok ? 'ok' : 'bad'); };
      const data = Object.fromEntries(new FormData(f).entries());
      data.elapsed = Date.now() - started;
      const email = String(data.email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return say('Please enter a valid email address.');
      if (f.dataset.form === 'contact' && (!String(data.name || '').trim() || !String(data.message || '').trim())) return say('Please add your name and a message.');
      if (f.dataset.form === 'webinar' && !String(data.name || '').trim()) return say('Please add your name.');
      btn.disabled = true; const label = btn.textContent; btn.textContent = 'Sending…';
      try {
        const r = await fetch(f.action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'That did not go through. Please try again, or email hello@crowdol.com.');
        f.reset(); if (page) page.value = location.pathname;
        say(j.message || (f.dataset.form === 'subscribe' ? 'Almost done: check your inbox and confirm your subscription.' : 'Thank you. We will reply within one working day.'), true);
      } catch (err) { say(err.message); }
      finally { btn.disabled = false; btn.textContent = label; }
    });
  });

  const box = document.getElementById('results');
  if (box) {
    const q = new URLSearchParams(location.search).get('q') || '', input = document.getElementById('q');
    if (input) input.value = q;
    if (q.trim()) fetch('/search-index.json').then(r => r.json()).then(items => {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const score = it => words.reduce((s, w) => s + (it.t.toLowerCase().includes(w) ? 5 : 0) + (it.k.toLowerCase().includes(w) ? 3 : 0) + (it.d.toLowerCase().includes(w) ? 1 : 0), 0);
      const hits = items.map(it => [score(it), it]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 30);
      box.innerHTML = '';
      const p = document.createElement('p'); p.textContent = hits.length ? `${hits.length} result${hits.length === 1 ? '' : 's'} for “${q}”.` : `Nothing found for “${q}”. Try another word.`; box.append(p);
      const ol = document.createElement('ol');
      for (const [, it] of hits) { const li = document.createElement('li'), a = document.createElement('a'), d = document.createElement('p'); a.href = it.u; a.textContent = it.t; d.textContent = it.d; li.append(a, d); ol.append(li); }
      box.append(ol);
    });
  }
})();

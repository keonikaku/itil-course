/* app.js — ITIL 4 Foundation study guide: hash router + board + reading pages.
 * Vanilla, no build step. The text lives in data/study-guide.txt (markdown, one "## " heading
 * per page; .txt so GitHub Pages serves it untouched). data/syllabus.json maps each page to
 * its heading, so guide edits never need a change here.
 */
(function () {
  var state = { exam: null, modules: [], pages: [], byId: {} };

  /* ---------------------------------------------------------------- util */
  function el(tag, attrs) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined) return;
      if (k === 'class') node.className = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else node.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }
  function append(node, kid) {
    if (kid === null || kid === undefined || kid === false) return;
    if (Array.isArray(kid)) return kid.forEach(function (k) { append(node, k); });
    node.appendChild(typeof kid === 'object' ? kid : document.createTextNode(String(kid)));
  }

  /* One colour per page; every soft fill and border tint is derived from it in CSS. */
  function modStyle(p) { return '--mod:' + p.color; }
  function pageHref(p) { return '#/study/' + p.id; }
  function weightText(p) { return p.weight + '/' + state.exam.questions; }

  /* --------------------------------------------------------- data loader */
  function fetchOK(path) {
    return fetch(path, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + path);
      return r;
    });
  }

  function loadAll() {
    return Promise.all([
      fetchOK('data/syllabus.json').then(function (r) { return r.json(); }),
      fetchOK('data/study-guide.txt').then(function (r) { return r.text(); })
    ]).then(function (res) {
      var syl = res[0], guide = ITILMarkdown.splitGuide(res[1]);
      state.exam = syl.exam;
      state.modules = syl.modules;
      state.pages = syl.modules.concat(syl.references);
      state.pages.forEach(function (p) {
        var hit = guide.sections.filter(function (s) { return s.heading.indexOf(p.heading) === 0; })[0];
        if (!hit) throw new Error('No "## ' + p.heading + '" heading in data/study-guide.txt');
        p.title = hit.heading;
        p.body = (p.intro ? guide.intro.replace(/^# .*\n/, '') + '\n\n' : '') + hit.body;
        state.byId[p.id] = p;
      });
    });
  }

  /* --------------------------------------------------------------- board */
  function viewBoard(root) {
    var exam = state.exam;
    document.title = 'ITIL 4 Foundation · Keoni Kakugawa';

    function fact(num, label) {
      return el('div', { class: 'fact' },
        el('div', { class: 'fact-num' }, num), el('div', { class: 'fact-label' }, label));
    }

    root.appendChild(el('div', { class: 'view dash-view' },
      el('div', { class: 'board-head' },
        el('h1', {}, 'ITIL 4 Foundation — study board'),
        el('p', { class: 'muted' }, exam.name + ' · ' + exam.body + ' · closed book · ' + exam.prerequisites)),
      el('div', { class: 'exam-facts' },
        fact(exam.questions, 'Questions'),
        fact(exam.minutes + ' min', 'Exam length'),
        fact(exam.passMark + '/' + exam.questions, 'Pass mark (' + exam.passPct + '%)'),
        fact('None', 'Prerequisites')),
      el('h2', { class: 'section-title' }, 'Study sections, heaviest exam weight first'),
      el('div', { class: 'module-grid' }, state.modules.map(function (m) {
        return el('a', { class: 'module-tile', href: pageHref(m), style: modStyle(m) },
          el('div', { class: 'tile-top' },
            el('span', { class: 'tile-badge' }, weightText(m) + ' exam questions')),
          el('h3', { class: 'tile-title' }, m.name),
          el('p', { class: 'tile-sub muted' }, m.blurb),
          el('span', { class: 'tile-more' }, 'Read section →'));
      })),
      el('h2', { class: 'section-title' }, 'Reference and plan'),
      el('div', { class: 'practice-row' }, state.pages.slice(state.modules.length).map(function (p) {
        return el('a', { class: 'practice-card', href: pageHref(p), style: modStyle(p) },
          el('div', {}, el('h3', {}, p.name), el('p', { class: 'muted' }, p.blurb)));
      }))
    ));
  }

  /* ------------------------------------------------------- reading page */
  function viewStudy(root, page) {
    document.title = page.name + ' · ITIL 4 Foundation';
    var idx = state.pages.indexOf(page);
    var prev = state.pages[idx - 1], next = state.pages[idx + 1];
    var article = el('article', { class: 'study-body', html: ITILMarkdown.render(page.body) });

    // Buttons, not #anchors: the hash belongs to the router.
    var jumps = Array.prototype.map.call(article.querySelectorAll('h3'), function (h) {
      return el('button', {
        type: 'button', class: 'term-chip',
        onClick: function () { h.scrollIntoView(); }
      }, h.textContent);
    });

    root.appendChild(el('div', { class: 'view study-view', style: modStyle(page) },
      el('div', { class: 'module-header' },
        el('a', { class: 'back-link', href: '#/' }, '← Board'),
        page.weight ? el('div', { class: 'module-step muted' }, weightText(page) + ' exam questions') : null),
      el('h1', { class: 'study-title' }, el('span', { html: ITILMarkdown.inline(page.title) })),
      jumps.length ? el('nav', { class: 'term-chips study-jumps', 'aria-label': 'On this page' }, jumps) : null,
      article,
      el('nav', { class: 'study-pager', 'aria-label': 'Previous and next page' },
        prev ? el('a', { class: 'btn btn-ghost', href: pageHref(prev) }, '← ' + prev.short) : null,
        next ? el('a', { class: 'btn btn-primary', href: pageHref(next) }, next.short + ' →') : null)
    ));
  }

  /* ------------------------------------------------------------- router */
  function router() {
    var root = document.getElementById('app');
    var parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    // #/brief/<id> and #/module/<id> are links from the earlier quiz version of the site
    var isPage = /^(study|brief|module)$/.test(parts[0] || '');
    var page = isPage && state.byId.hasOwnProperty(parts[1]) ? state.byId[parts[1]] : null;
    var current = page ? page.id : 'board';

    document.querySelectorAll('.nav-link').forEach(function (a) {
      var on = a.getAttribute('data-page') === current;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    root.innerHTML = '';
    if (page) viewStudy(root, page); else viewBoard(root);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* --------------------------------------------------------------- boot */
  function boot() {
    loadAll().then(function () {
      window.addEventListener('hashchange', router);
      router();
    }).catch(function (err) {
      var root = document.getElementById('app');
      root.innerHTML = '';
      root.appendChild(el('div', { class: 'load-error' },
        el('h2', {}, 'Content couldn\'t load'),
        el('p', {}, 'This page reads its text from files in data/, which browsers block when index.html is opened directly from disk. Serve it from a web server instead.'),
        el('pre', {}, 'python3 -m http.server 8001'),
        el('p', { class: 'muted' }, 'Technical detail: ' + (err && err.message ? err.message : err))));
    });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

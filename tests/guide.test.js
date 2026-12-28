/* Run: node --test tests/guide.test.js   (no dependencies)
 * Guards the one promise the site makes: every word of the guide reaches a page. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const md = require('../js/markdown.js');

const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = read('data/study-guide.txt');
const syl = JSON.parse(read('data/syllabus.json'));
const pages = syl.modules.concat(syl.references);
const guide = md.splitGuide(src);

const words = s => (s.match(/[A-Za-z0-9$%?]+/g) || []).join(' ');
const text = html => html.replace(/<[^>]+>/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const noMarkers = s => s.replace(/^\s*\d+\.\s+/gm, ''); // <ol> draws the numbers

test('every guide heading maps to exactly one page and back', () => {
  assert.strictEqual(guide.sections.length, pages.length);
  for (const s of guide.sections) {
    assert.strictEqual(pages.filter(p => s.heading.startsWith(p.heading)).length, 1, s.heading);
  }
});

test('sections run in descending exam weight and total 40', () => {
  const w = syl.modules.map(m => m.weight);
  assert.deepStrictEqual(w, [17, 7, 6, 5, 2, 2, 1]);
  assert.strictEqual(w.reduce((a, b) => a + b), syl.exam.questions);
});

test('no word is lost or reordered between source and rendered HTML', () => {
  const rendered = [md.render(guide.intro)]
    .concat(guide.sections.map(s => md.inline(s.heading) + ' ' + md.render(s.body))).join(' ');
  assert.strictEqual(words(text(rendered)), words(noMarkers(src)));
});

test('no raw markdown leaks into the output', () => {
  for (const s of guide.sections) {
    const t = text(md.render(s.body));
    assert.ok(!/\*\*|^#|\|/m.test(t), s.heading);
  }
});

test('all 35 self-check questions show four options and an answer', () => {
  const html = guide.sections.map(s => md.render(s.body)).join('');
  const lists = html.match(/<ul class="sc-options">.*?<\/ul>/gs);
  assert.strictEqual(lists.length, 35);
  lists.forEach(l => assert.strictEqual(l.match(/<li>/g).length, 4, l));
  assert.strictEqual(html.match(/class="sc-answer"/g).length, 35);
});

test('source text is escaped', () => {
  assert.ok(!md.render('<img src=x onerror=alert(1)>').includes('<img'));
});

test('authoring markers are stripped and all 7 work-connection parts are present', () => {
  assert.ok(!/<!--|-->/.test(src), 'remove <!-- ... --> marker lines from data/study-guide.txt');
  assert.strictEqual(src.match(/^### \(c\) How this connects to your work$/gm).length, 7);
});

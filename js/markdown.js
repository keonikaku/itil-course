/* markdown.js — small markdown-to-HTML step for data/study-guide.txt. No dependencies.
 * Supports only what the guide uses: headings, paragraphs, bold, italic, inline code,
 * ordered/unordered lists (with wrapped and multi-paragraph items), pipe tables, rules.
 * Everything is HTML-escaped first, so the source can never inject markup.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ITILMarkdown = factory();
})(this, function () {
  var LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
  var HEADING = /^(#{1,6})\s+(.*)$/;
  var RULE = /^(-{3,}|\*{3,})\s*$/;
  var TABLE_DIVIDER = /^\|[\s:|-]+\|\s*$/;
  // "**Outcome:** ..." or "Engage: ..." opening a source line starts a new visual line
  var LABEL = /^(\*\*[^*]+:\*\*|[A-Z][A-Za-z\/ ]{2,28}: )/;
  var OPTION = /\s+(?=\([A-D]\)\s)/;

  function escapeHTML(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function inline(s) {
    return escapeHTML(s)
      .replace(/ -- /g, ' — ')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  function paragraph(lines) {
    var text = lines[0].trim();
    for (var i = 1; i < lines.length; i++) {
      var line = lines[i].trim();
      var newLine = LABEL.test(line) && /[.)]$/.test(lines[i - 1].trim());
      text += (newLine ? '\n' : ' ') + line;
    }
    // Self-check question: the stem, then each answer option on its own line
    if (/^\*\*Q\d+\.\*\*/.test(text)) {
      var parts = text.split(OPTION);
      return '<p class="sc-question">' + inline(parts[0]) + '</p>' +
        '<ul class="sc-options">' + parts.slice(1).map(function (o) {
          return '<li>' + inline(o) + '</li>';
        }).join('') + '</ul>';
    }
    var cls = /^\*\*Answer: /.test(text) ? ' class="sc-answer"' : '';
    return '<p' + cls + '>' + text.split('\n').map(inline).join('<br>') + '</p>';
  }

  function cells(row) {
    return row.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return inline(c.trim()); });
  }

  function table(rows) {
    var head = cells(rows[0]);
    return '<div class="table-wrap" tabindex="0" role="region" aria-label="Table"><table><thead><tr>' +
      head.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rows.slice(2).map(function (r) {
        return '<tr>' + cells(r).map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function isBlank(l) { return !l.trim(); }
  function startsBlock(l) { return HEADING.test(l) || RULE.test(l) || LIST.test(l) || l.charAt(0) === '|'; }

  function render(src) {
    var lines = src.replace(/\r\n?/g, '\n').split('\n');
    var out = [], i = 0, m;

    function list() {
      var first = lines[i].match(LIST);
      var ordered = /\d/.test(first[2]);
      var indent = first[1].length;
      var items = [];
      while (i < lines.length) {
        var mk = lines[i].match(LIST);
        if (!mk || mk[1].length !== indent || /\d/.test(mk[2]) !== ordered) break;
        var body = [mk[3]];
        i++;
        while (i < lines.length) {
          if (isBlank(lines[i])) {
            // a blank line stays inside the item only if indented text follows it
            if (i + 1 < lines.length && !isBlank(lines[i + 1]) && lines[i + 1].search(/\S/) > indent) {
              body.push(''); i++; continue;
            }
            break;
          }
          if (lines[i].search(/\S/) <= indent) break;
          body.push(lines[i].slice(Math.min(lines[i].search(/\S/), indent + mk[2].length + 1)));
          i++;
        }
        var html = render(body.join('\n'));
        // tight item: drop the wrapper when it is a single paragraph
        items.push('<li>' + html.replace(/^<p>((?:(?!<\/p>)[\s\S])*)<\/p>$/, '$1') + '</li>');
        var j = i;
        while (j < lines.length && isBlank(lines[j])) j++;
        if (j < lines.length && LIST.test(lines[j])) i = j;
      }
      var tag = ordered ? 'ol' : 'ul';
      var start = ordered && first[2] !== '1.' ? ' start="' + parseInt(first[2], 10) + '"' : '';
      return '<' + tag + start + '>' + items.join('') + '</' + tag + '>';
    }

    while (i < lines.length) {
      if (isBlank(lines[i])) { i++; continue; }
      if ((m = lines[i].match(HEADING))) {
        var n = m[1].length;
        out.push('<h' + n + '>' + inline(m[2]) + '</h' + n + '>');
        i++; continue;
      }
      if (RULE.test(lines[i])) { out.push('<hr>'); i++; continue; }
      if (LIST.test(lines[i])) { out.push(list()); continue; }
      if (lines[i].charAt(0) === '|' && TABLE_DIVIDER.test(lines[i + 1] || '')) {
        var rows = [];
        while (i < lines.length && lines[i].charAt(0) === '|') rows.push(lines[i++]);
        out.push(table(rows)); continue;
      }
      var para = [lines[i++]];
      while (i < lines.length && !isBlank(lines[i]) && !startsBlock(lines[i])) para.push(lines[i++]);
      out.push(paragraph(para));
    }
    return out.join('\n');
  }

  /* Split the guide at its "## " headings. Text before the first one is `intro`.
   * The "---" rules between sections become page boundaries, so they are dropped. */
  function splitGuide(src) {
    var chunks = src.replace(/\r\n?/g, '\n').split(/^(?=## )/m);
    function clean(s) { return s.replace(/^---\s*$/gm, '').trim(); }
    return {
      intro: clean(chunks[0]),
      sections: chunks.slice(1).map(function (c) {
        var nl = c.indexOf('\n');
        return { heading: c.slice(3, nl).trim(), body: clean(c.slice(nl + 1)) };
      })
    };
  }

  return { render: render, inline: inline, splitGuide: splitGuide };
});

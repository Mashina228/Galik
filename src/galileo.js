(() => {
  'use strict';

  const data = window.GALILEO_DATA;
  if (!data || !Array.isArray(data.sections) || !Array.isArray(data.docs)) return;

  const root = document;
  const guideShell = root.getElementById('guide');
  const generatorView = root.getElementById('pnrGeneratorView');
  const chapterList = root.getElementById('chapterList');
  const articleHost = root.getElementById('guideContent');
  const searchInput = root.getElementById('searchInput');
  const searchResults = root.getElementById('searchResults');
  const sections = data.sections;
  const sectionByNumber = new Map(sections.map((section) => [String(section.number), section]));
  const docsById = new Map(data.docs.map((doc) => [doc.id, doc]));
  const state = { activeSection: sections[0], activeDocument: null, view: 'chapter' };

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const normalize = (value) => String(value || '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  const slugify = (value) => normalize(value).replace(/[`*_~]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
  const isKeyboardShortcut = (value) => /^(?:page\s*(?:up|down)|(?:(?:ctrl|control|alt|shift|meta|win|windows)\s*\+\s*)+(?:[a-z0-9]|f(?:1[0-2]|[1-9])|[↑↓←→]|up|down|left|right|enter|escape|esc|tab|space|delete|backspace|home|end|insert|print\s*screen))$/i.test(String(value).trim());
  const isCopyableCommand = (value, allowSingle = false) => {
    const command = String(value).trim();
    if (/^SI\.2@YY\*NEW TEXT$/i.test(command)) return true;
    if (!command || isKeyboardShortcut(command) || /^TTL\s+VALUE$/i.test(command) || /…|\.\.\.|<[^>]+>|подпись|\bPCC\b|\bXXXX\b|\bFREE\s+TEXT\b|\bTEXT\b|ТЕКСТ/i.test(command)) return false;
    if (allowSingle && /^(?:I|Y|F)$/i.test(command)) return true;
    const patterns = [
      /^(?:SON\/|SEM\/|STD\/|OP\/)[\p{L}\p{N}][\p{L}\p{N}/*+@._ :!-]*$/iu,
      /^(?:#(?:[A-Z0-9])[A-Z0-9/]*|\+J|H\/|SOF|SB|MD|MU|MB|MT|DCT|AV|FDA|ER|ET|EM|EMALL(?:\*PDF)?|EMDL|ERM|ERMALL|ERM2(?:\.\d+)?|E|IR|TKP|PTC|GIS|HMPR|QCA|QW|QR|QXI|QEB|REALL|RESALL|RES2|C\*)$/i,
      /^TT(?:[A-Z0-9./*#-]+|\/[A-Z0-9]+|\.C)$/i,
      /^DC[AP][A-Z0-9./-]+$/i,
      /^DCT[A-Z0-9./*+-]+$/i,
      /^A(?:\d{1,2}[A-Z]{3}|[A-Z]{1,2}\d{1,2}[A-Z]{3}|#|-1)[A-Z0-9./*+#@-]*$/i,
      /^A[RF](?:\d{1,2}[A-Z]{3}|#\d+)$/i,
      /^N(?:\.[A-Z0-9]|[0-9])[\p{L}\p{N}*+@/._ :!-]*$/iu,
      /^0(?:A$|[A-Z0-9]{2,})[A-Z0-9./*+-]*$/i,
      /^@(?:LT\s+[A-Z]{3}|ALL|MT|A\/\d+|\d+(?:-\d+)?\/[\p{L}\p{N}./+-]+(?:\s+[A-Z0-9]+)?)$/iu,
      /^\.[A-Z0-9][A-Z0-9./*+-]*$/i,
      /^X[A-Z0-9][\p{L}\p{N}*+@/._ :!-]*$/iu,
      /^\*{1,2}[A-Z0-9-][A-Z0-9.*:/+-]*$/i,
      /^DP\d+$/i,
      /^\/\d+S\d+$/i,
      /^M\*[A-Z0-9]+$/i,
      /^PT[CD]\/[A-Z0-9]+$/i,
      /^ED\d+$/i,
      /^(?:LE|LD|RD)[A-Z]{2,6}$/i,
      /^C[DER][A-Z0-9]+$/i,
      /^(?:P\.[A-Z0-9]|T\.[A-Z0-9]|R\.[A-Z0-9]|F\.[A-Z0-9]|M\.[A-Z0-9]|MT\.[A-Z0-9]|MF\.[A-Z0-9]|RB\.[A-Z0-9]|V\.[A-Z0-9]|W\.[A-Z0-9]|DI\.[A-Z0-9]|RI\.[A-Z0-9]|RT\.[A-Z0-9]|NP\.[A-Z0-9]|S\.[A-Z0-9]|SI\.[A-Z0-9])[\p{L}\p{N}*+@/._ :!-]*$/iu,
      /^(?:FQ[A-Z0-9.*:/+-]*|FS[A-Z0-9.*:/+-]*|FD[A-Z0-9.*:/+-]+|FN[A-Z0-9.*:/+-]+|FR[A-Z0-9.*:/+-]+|FDC[A-Z0-9.*:/+-]+|FNS[A-Z0-9.*:/+-]+|FBC[A-Z0-9.*:/+-]+|FBU[A-Z0-9.*:/+-]+|FB[A-Z0-9.*:/+-]+|FX[A-Z0-9.*:/+-]+|FZ[A-Z0-9.*:/+-]+|FF[A-Z0-9.*:/+-]+|F\.[A-Z0-9][A-Z0-9.*:/+-]*|F\*[A-Z0-9][A-Z0-9.*:/+-]*)$/i,
      /^(?:DAS[A-Z0-9*!][A-Z0-9*!./+-]*|EMD[ILHVDA][A-Z0-9./*+-]+|TMU\d[A-Z0-9./*+@-]*|TRN[EC][A-Z0-9./*+-]+|TRV\/[A-Z0-9./*+-]+|TKRE[A-Z0-9./*+-]+|TKR[A-Z0-9./*+-]+|LD\/[A-Z0-9./*+-]+|HML[A-Z0-9./*+-]+|S[AC]\*[A-Z0-9./*+!-]+|GG\*|GC\*|GP\*|REALLS[A-Z0-9./*+-]+|P-\*[A-Z0-9./*+-]+|TKPDID|Q\/[A-Z0-9./*+-]+)$/i
    ];
    return patterns.some((pattern) => pattern.test(command));
  };
  const isInlineCopyableCommand = (value, source, offset) => {
    if (isCopyableCommand(value)) return true;
    const command = String(value).trim();
    if (!/^(?:I|F|Y)$/i.test(command)) return false;
    const context = source.slice(Math.max(0, offset - 55), offset + String(value).length + 55);
    if (command === 'F') return /(?:раздел|отдел|split)/i.test(context);
    if (command === 'Y') return /(?:ARNK|наземн)/i.test(context) && !/статус|значение/i.test(context);
    return /(?:игнор|ошиблись|команд|введите)/i.test(context) && !/международн|статус|значение/i.test(context);
  };
  const splitCommandAlternatives = (value) => String(value).split(/(\s+\|\s+|\s+\/\s+|\s+→\s+|,\s*(?:затем\s*)?)/i);
  const stripMarkdown = (value) => String(value || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!?\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/[|*_~]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const getSectionText = (section) => `${section.title} ${stripMarkdown(section.body)}`;
  const sectionNumberLabel = (section) => String(section.number).padStart(2, '0');
  const docSize = (bytes) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ` : `${Math.max(1, Math.round(bytes / 1024))} КБ`;

  function inlineMarkdown(source) {
    const codeTokens = [];
    let text = escapeHtml(source).replace(/`([^`]+)`/g, (_match, code, offset, wholeText) => {
      const token = `@@INLINECODE${codeTokens.length}@@`;
      if (isKeyboardShortcut(code)) codeTokens.push(`<kbd class="keyboard-shortcut">${code}</kbd>`);
      else if (isInlineCopyableCommand(code, wholeText, offset)) codeTokens.push(`<code class="copyable-command" role="button" tabindex="0" aria-label="Скопировать команду" title="Скопировать">${code}</code>`);
      else codeTokens.push(`<code>${code}</code>`);
      return token;
    });
    text = text.replace(/\[([^\]]+)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)/g, (_match, label, href, title) => {
      const decodedHref = href.replace(/&amp;/g, '&');
      const safe = /^(https?:\/\/|mailto:|#|assets\/)/i.test(decodedHref);
      if (!safe) return label;
      const external = /^https?:\/\//i.test(decodedHref);
      return `<a href="${href}"${title ? ` title="${title}"` : ''}${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
    });
    text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
      .replace(/(?<!_)_([^_\n]+)_(?!_)/g, '<em>$1</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>');
    return text.replace(/@@INLINECODE(\d+)@@/g, (_match, index) => codeTokens[Number(index)] || '');
  }

  function isTableSeparator(line) {
    return /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
  }
  function tableCells(line) {
    return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  }
  function renderMarkdown(markdown) {
    const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const output = [];
    const slugCounts = new Map();
    const headingSource = [];
    const headingPlain = (line) => line.replace(/^\s*#{1,6}\s+/, '').replace(/`([^`]+)`/g, '$1').replace(/\*\*|__/g, '').replace(/[*_~]/g, '').trim();
    const heading = (line) => {
      const match = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
      if (!match) return false;
      const level = Math.min(4, Number(match[1].length));
      const title = match[2];
      const slug = slugify(headingPlain(title));
      const seen = (slugCounts.get(slug) || 0) + 1;
      slugCounts.set(slug, seen);
      const id = `topic-${slug}${seen > 1 ? `-${seen}` : ''}`;
      headingSource.push({ id, title: headingPlain(title), level });
      output.push(`<h${level} id="${id}">${inlineMarkdown(title)}</h${level}>`);
      return true;
    };

    for (let i = 0; i < lines.length;) {
      const line = lines[i];
      if (!line.trim()) { i += 1; continue; }
      if (/^\s*```/.test(line)) {
        const code = [];
        i += 1;
        while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
        if (i < lines.length) i += 1;
        const renderedLines = code.map((codeLine) => {
          const content = codeLine.trimStart();
          if (!content) return '';
          const indent = codeLine.slice(0, codeLine.length - content.length);
          const separator = content.search(/\s{2,}/);
          let command = separator < 0 ? content : content.slice(0, separator).trimEnd();
          let description = separator < 0 ? '' : content.slice(separator).trim();
          let label = '';
          if (separator >= 0 && command.endsWith(':')) {
            label = command;
            const fields = description.split(/\s{2,}/);
            command = fields.shift() || '';
            description = fields.join('  ');
          }
          const alternatives = [command];
          if (/^или\s{2,}\S/i.test(description)) {
            const fields = description.split(/\s{2,}/);
            if (fields.length > 1) {
              alternatives.push(fields[1]);
              description = fields.slice(2).join('  ');
            }
          }
          const renderCommandPart = (part, context) => {
            if (isKeyboardShortcut(part)) return `<kbd class="keyboard-shortcut">${escapeHtml(part)}</kbd>`;
            const allowSingle = /(?:ARNK|наземн|игнор|ошиб|раздел|отдел|split|\b0A\b)/i.test(context);
            if (isCopyableCommand(part, allowSingle)) return `<code class="copyable-command code-line-command" role="button" tabindex="0" aria-label="Скопировать команду: ${escapeHtml(part)}" title="Скопировать команду">${escapeHtml(part)}</code>`;
            return `<code class="code-line-text">${escapeHtml(part)}</code>`;
          };
          const commandParts = splitCommandAlternatives(alternatives.shift());
          if (alternatives.length) commandParts.push(' или ', ...alternatives.flatMap((alternative) => splitCommandAlternatives(alternative)));
          const renderedCommand = commandParts.map((part) => /^\s*(?:\||\/|→|,)/.test(part) || /^или\s/i.test(part)
            ? `<span class="code-line-separator">${escapeHtml(part)}</span>`
            : renderCommandPart(part, `${codeLine} ${description}`)).join('');
          return `${escapeHtml(indent)}${label ? `${escapeHtml(label)}  ` : ''}${renderedCommand}${description ? `<span class="code-line-description">  ${escapeHtml(description)}</span>` : ''}`;
        }).join('\n');
        output.push(`<div class="code-block"><pre>${renderedLines}</pre></div>`);
        continue;
      }
      if (heading(line)) { i += 1; continue; }
      if (/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(line)) { output.push('<hr>'); i += 1; continue; }
      if (i + 1 < lines.length && line.includes('|') && isTableSeparator(lines[i + 1])) {
        const headers = tableCells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(tableCells(lines[i++]));
        output.push(`<table><thead><tr>${headers.map((cell) => `<th>${inlineMarkdown(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${headers.map((_cell, index) => `<td>${inlineMarkdown(row[index] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
        continue;
      }
      if (/^\s*>/.test(line)) {
        const quoted = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) quoted.push(lines[i++].replace(/^\s*>\s?/, ''));
        output.push(`<blockquote>${renderMarkdown(quoted.join('\n')).html}</blockquote>`);
        continue;
      }
      const listMatch = line.match(/^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/);
      if (listMatch) {
        const ordered = Boolean(listMatch[2]);
        const tag = ordered ? 'ol' : 'ul';
        const items = [];
        while (i < lines.length) {
          const match = lines[i].match(/^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/);
          if (!match || Boolean(match[2]) !== ordered) break;
          items.push(`<li>${inlineMarkdown(match[3])}</li>`);
          i += 1;
        }
        output.push(`<${tag}>${items.join('')}</${tag}>`);
        continue;
      }
      const paragraph = [line.trim()];
      i += 1;
      while (i < lines.length && lines[i].trim() && !/^\s{0,3}(?:#{1,6}\s|```|>|([-+*]|\d+[.)])\s)/.test(lines[i]) && !/^\s*(?:---+|___+|\*\*\*+)\s*$/.test(lines[i]) && !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))) {
        paragraph.push(lines[i++].trim());
      }
      output.push(`<p>${inlineMarkdown(paragraph.join(' '))}</p>`);
    }
    return { html: output.join('\n'), headings: headingSource };
  }

  function makeChapterTab(section) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chapter-tab';
    button.dataset.section = section.number;
    button.id = `tab-${section.id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', 'guideContent');
    button.setAttribute('aria-selected', 'false');
    button.tabIndex = -1;
    button.innerHTML = `<span class="chapter-number">${escapeHtml(section.number)}</span><span class="chapter-tab-title">${escapeHtml(section.title.replace(/\s+—.*$/, ''))}</span><span class="chapter-arrow" aria-hidden="true">→</span>`;
    return button;
  }
  chapterList.replaceChildren(...sections.map(makeChapterTab));

  function renderToc(headings) {
    const links = headings.filter((heading) => heading.level >= 2 && heading.level <= 3).slice(0, 24);
    if (links.length < 2) return '';
    return `<nav class="article-toc" aria-label="На этой странице"><div class="article-toc-title">В ЭТОМ РАЗДЕЛЕ</div><div class="article-toc-list">${links.map((heading) => `<a href="#${heading.id}">${escapeHtml(heading.title)}</a>`).join('')}</div></nav>`;
  }
  function screenshotGallery(images, anchor) {
    if (!images.length) return '';
    return `<div class="instruction-screenshots" data-screenshot-anchor="${escapeHtml(anchor)}">${images.map((image) => `<a class="instruction-screenshot" href="${escapeHtml(image.src)}" target="_blank" rel="noopener"><img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt)}" loading="lazy" decoding="async">${image.caption ? `<span class="instruction-screenshot-caption">${escapeHtml(image.caption)}</span>` : ''}</a>`).join('')}</div>`;
  }
  function placeScreenshots(html, section, headings) {
    const images = data.screenshots?.[String(section.number)] || [];
    const groups = new Map();
    images.forEach((image) => {
      if (!image.anchor) return;
      if (!groups.has(image.anchor)) groups.set(image.anchor, []);
      groups.get(image.anchor).push(image);
    });
    for (const group of groups.values()) {
      const documentOrder = new Map();
      group.forEach((image) => {
        if (!documentOrder.has(image.document)) documentOrder.set(image.document, documentOrder.size);
      });
      group.sort((left, right) => {
        const sourceOrder = documentOrder.get(left.document) - documentOrder.get(right.document);
        if (sourceOrder) return sourceOrder;
        const pageOrder = Number(left.page) - Number(right.page);
        if (pageOrder) return pageOrder;
        const screenshotNumber = (image) => Number(image.alt.match(/скриншот\s+(\d+)/i)?.[1] || 0);
        return screenshotNumber(left) - screenshotNumber(right);
      });
    }
    const insertions = [];
    for (const [anchor, group] of groups) {
      let position = -1;
      if (anchor.startsWith('step-')) {
        const stepNumber = anchor.slice(5);
        const stepMarker = new RegExp(`<strong>ШАГ ${stepNumber}\\s+—[^<]*<\\/strong><\\/p>`);
        const match = stepMarker.exec(html);
        if (match) {
          const nextStep = new RegExp(`<p><strong>ШАГ ${Number(stepNumber) + 1}\\s+—`);
          nextStep.lastIndex = match.index + match[0].length;
          const nextMatch = nextStep.exec(html);
          if (nextMatch) position = nextMatch.index;
          else {
            const nextHeading = /<h[1-6]\b[^>]*>/g;
            nextHeading.lastIndex = match.index + match[0].length;
            position = nextHeading.exec(html)?.index ?? html.length;
          }
        }
      } else {
        const headingIndex = headings.findIndex((heading) => heading.id === anchor);
        if (headingIndex < 0) continue;
        const heading = headings[headingIndex];
        for (let nextIndex = headingIndex + 1; nextIndex < headings.length; nextIndex += 1) {
          const next = headings[nextIndex];
          if (next.level <= heading.level) {
            position = html.indexOf(`<h${next.level} id="${next.id}">`);
            break;
          }
        }
        if (position < 0) position = html.length;
      }
      if (position >= 0) insertions.push({ position, html: screenshotGallery(group, anchor) });
    }
    insertions.sort((left, right) => right.position - left.position);
    for (const insertion of insertions) {
      html = `${html.slice(0, insertion.position)}${insertion.html}${html.slice(insertion.position)}`;
    }
    return html;
  }
  function renderSources(section) {
    const sourceIndexes = data.sectionsSources?.[String(section.number)] || [];
    const sourceDocs = sourceIndexes.map((index) => data.docs[index]).filter(Boolean);
    if (!sourceDocs.length) return '';
    return `<section class="article-sources"><h3>Материалы к разделу</h3><div class="source-chips">${sourceDocs.map((doc) => `<a class="source-chip" href="${escapeHtml(doc.url)}" download="${escapeHtml(doc.name)}" data-doc-id="${escapeHtml(doc.id)}"><span>${escapeHtml(doc.type)}</span>${escapeHtml(doc.name)}</a>`).join('')}</div></section>`;
  }

  function updatePrimaryNav() {
    const setActive = (element, active) => {
      if (!element) return;
      element.classList.toggle('active', active);
      if (active) element.setAttribute('aria-current', 'page');
      else element.removeAttribute('aria-current');
    };
    const isChapter = state.view === 'chapter';
    setActive(root.querySelector('.top-nav a[href="#guide"]'), isChapter);
    setActive(root.querySelector('.top-nav [data-open-documents]'), state.view === 'documents');
    setActive(root.querySelector('.top-nav [data-open-generator]'), state.view === 'generator');
  }
  function updateTabs() {
    chapterList.querySelectorAll('[role="tab"]').forEach((tab) => {
      const selected = state.view === 'chapter' && tab.dataset.section === String(state.activeSection.number);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    updatePrimaryNav();
  }
  function updateHash() {
    const hash = state.view === 'generator' ? '#pnr-generator' : state.view === 'documents' ? '#materials' : `#${state.activeSection.id}`;
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
  }

  function renderChapter(section, options = {}) {
    if (!section) return;
    state.view = 'chapter';
    state.activeSection = section;
    guideShell.hidden = false;
    generatorView.hidden = true;
    updateTabs();
    const rendered = renderMarkdown(section.body);
    const opening = section.number === '0' ? renderMarkdown(data.intro).html : '';
    const label = section.number === '0' ? 'СТАРТ' : `РАЗДЕЛ ${sectionNumberLabel(section)}`;
    const header = `<div class="article-topline"><span class="chapter-label">${label}</span></div><h1>${escapeHtml(section.title)}</h1><hr class="article-rule">`;
    const previous = sections[sections.indexOf(section) - 1];
    const next = sections[sections.indexOf(section) + 1];
    const nav = `<div class="article-nav">${previous ? `<button type="button" data-section="${escapeHtml(previous.number)}"><small>← ПРЕДЫДУЩИЙ</small><strong>${escapeHtml(previous.title)}</strong></button>` : '<span></span>'}${next ? `<button type="button" data-section="${escapeHtml(next.number)}"><small>СЛЕДУЮЩИЙ →</small><strong>${escapeHtml(next.title)}</strong></button>` : '<span></span>'}</div>`;
    const body = placeScreenshots(`${opening}${rendered.html}`, section, rendered.headings);
    articleHost.innerHTML = `${header}${renderToc(rendered.headings)}<div class="article-body">${body}</div>${renderSources(section)}${nav}`;
    articleHost.setAttribute('aria-labelledby', `tab-${section.id}`);
    if (options.hash !== false) updateHash();
    if (options.searchText) {
      searchInput.value = '';
      updateSearch('');
      scrollToSearchText(options.searchText);
    } else if (options.scroll) articleHost.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function scrollToSearchText(targetText) {
    const target = normalize(stripMarkdown(targetText));
    const terms = target.split(/\s+/).filter((term) => term.length > 1);
    const articleTitle = articleHost.querySelector(':scope > h1');
    const candidates = [articleTitle, ...articleHost.querySelectorAll('.article-body h2, .article-body h3, .article-body h4, .article-body p, .article-body li, .article-body td, .article-body th, .article-body blockquote, .article-body pre')].filter(Boolean);
    let best = null;
    let bestScore = 0;
    for (const element of candidates) {
      const text = normalize(element.textContent);
      if (!text) continue;
      const matchedTerms = terms.filter((term) => text.includes(term)).length;
      let score = matchedTerms * 10;
      if (target && text.includes(target)) score += 1000;
      else if (target.length > 15 && text.includes(target.slice(0, Math.min(50, target.length))) ) score += 500;
      if (score > bestScore) { best = element; bestScore = score; }
    }
    const targetElement = best || articleHost.querySelector('.article-body');
    if (!targetElement) return;
    articleHost.querySelectorAll('.search-match').forEach((element) => element.classList.remove('search-match'));
    targetElement.classList.add('search-match');
    targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => { if (targetElement.isConnected) targetElement.classList.remove('search-match'); }, 3200);
  }

  function documentCard(doc, selected) {
    const isPdf = doc.type === 'PDF';
    return `<article class="document-card${selected ? ' selected' : ''}"><span class="document-type">${escapeHtml(doc.type)}</span><div class="document-info"><strong>${escapeHtml(doc.name)}</strong><small>${docSize(doc.size)}</small><div class="document-actions">${isPdf ? `<button type="button" data-preview-doc="${escapeHtml(doc.id)}">Просмотр</button>` : ''}<a href="${escapeHtml(doc.url)}" download="${escapeHtml(doc.name)}">Скачать ${escapeHtml(doc.type)}</a></div></div></article>`;
  }
  function renderDocuments(options = {}) {
    state.view = 'documents';
    guideShell.hidden = false;
    generatorView.hidden = true;
    state.activeDocument = options.documentId ? docsById.get(options.documentId) : state.activeDocument;
    if (!state.activeDocument) state.activeDocument = data.docs.find((doc) => doc.type === 'PDF') || data.docs[0];
    updateTabs();
    const active = state.activeDocument;
    const isPdf = active.type === 'PDF';
    const preview = isPdf
      ? `<iframe title="${escapeHtml(active.name)}" src="${escapeHtml(active.url)}#view=FitH" loading="lazy"></iframe>`
      : `<div class="preview-placeholder">Предпросмотр ${escapeHtml(active.type)} в браузере недоступен.<br>Используйте ссылку «Скачать ${escapeHtml(active.type)}» в карточке документа.</div>`;
    articleHost.innerHTML = `<div class="article-topline"><span class="chapter-label">${data.docs.length} ФАЙЛОВ</span></div><h1>Материалы Galileo</h1><div class="documents-grid">${data.docs.map((doc) => documentCard(doc, doc.id === active.id)).join('')}</div><section class="document-preview"><div class="document-preview-head"><strong>${escapeHtml(active.name)}</strong><a href="${escapeHtml(active.url)}" download="${escapeHtml(active.name)}">Скачать ↓</a></div>${preview}</section>`;
    articleHost.setAttribute('aria-label', 'Исходные документы Galileo');
    if (options.hash !== false) updateHash();
    if (options.scroll) articleHost.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderGenerator(options = {}) {
    state.view = 'generator';
    guideShell.hidden = true;
    generatorView.hidden = false;
    const frame = generatorView.querySelector('iframe');
    if (frame && !frame.hasAttribute('src')) frame.src = frame.dataset.src;
    updateTabs();
    if (options.hash !== false) updateHash();
    if (options.scroll) generatorView.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateSearch(query) {
    const terms = normalize(query).split(/\s+/).filter((term) => term.length > 1);
    const hasQuery = terms.length > 0;
    searchResults.hidden = !hasQuery;
    chapterList.hidden = hasQuery;
    const navCaption = root.querySelector('.nav-caption');
    if (navCaption) navCaption.hidden = hasQuery;
    if (!hasQuery) { searchResults.innerHTML = ''; return; }

    const matches = [];
    for (const section of sections) {
      const plain = getSectionText(section);
      const normalized = normalize(plain);
      if (!terms.every((term) => normalized.includes(term))) continue;
      const lines = section.body.split('\n').map((line) => stripMarkdown(line)).filter(Boolean);
      const matchingLine = lines.find((candidate) => terms.every((term) => normalize(candidate).includes(term)))
        || lines.find((candidate) => terms.some((term) => normalize(candidate).includes(term)));
      const titleMatches = terms.some((term) => normalize(section.title).includes(term));
      const line = matchingLine || (titleMatches ? section.title : plain);
      const normalizedLine = normalize(line);
      const position = Math.min(...terms.map((term) => {
        const index = normalizedLine.indexOf(term);
        return index < 0 ? Infinity : index;
      }));
      const start = Number.isFinite(position) ? Math.max(0, position - 48) : 0;
      const snippet = `${start ? '…' : ''}${line.slice(start, start + 170)}${start + 170 < line.length ? '…' : ''}`;
      matches.push({ section, snippet, targetText: line });
    }
    searchResults.innerHTML = `<div class="search-result-heading">НАЙДЕНО РАЗДЕЛОВ: ${matches.length}</div>${matches.length ? matches.slice(0, 30).map(({ section, snippet, targetText }) => `<button class="search-result" type="button" data-section="${escapeHtml(section.number)}" data-search-text="${escapeHtml(targetText)}"><strong>${escapeHtml(section.title)}<span>→</span></strong><small>${escapeHtml(snippet)}</small></button>`).join('') : '<div class="search-empty">Совпадений нет. Попробуйте другое слово или код команды.</div>'}`;
  }

  function openSection(number, options = {}) {
    const section = sectionByNumber.get(String(number));
    if (section) renderChapter(section, options);
  }
  function openDocuments(options = {}) {
    searchInput.value = '';
    updateSearch('');
    renderDocuments(options);
  }
  function openGenerator(options = {}) {
    searchInput.value = '';
    updateSearch('');
    renderGenerator(options);
  }

  chapterList.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-section]');
    if (tab) openSection(tab.dataset.section, { scroll: false });
  });
  chapterList.addEventListener('keydown', (event) => {
    const tabs = [...chapterList.querySelectorAll('[role="tab"]')];
    const index = tabs.indexOf(event.target.closest('[role="tab"]'));
    if (index < 0) return;
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[next].focus();
    openSection(tabs[next].dataset.section, { scroll: false });
  });

  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-open-generator]')) {
      openGenerator({ scroll: true });
      return;
    }
    const searchResult = event.target.closest('.search-result');
    if (searchResult) {
      const sectionNumber = searchResult.dataset.section;
      const searchText = searchResult.dataset.searchText || '';
      openSection(sectionNumber, { searchText });
      return;
    }
    const sectionButton = event.target.closest('[data-section]');
    if (sectionButton && !chapterList.contains(sectionButton)) {
      openSection(sectionButton.dataset.section, { scroll: true });
      return;
    }
    if (event.target.closest('[data-open-documents]')) {
      openDocuments({ scroll: true });
      return;
    }
    const chapterLink = event.target.closest('a[href^="#section-"]');
    if (chapterLink) {
      const sectionNumber = chapterLink.getAttribute('href').slice('#section-'.length);
      if (sectionByNumber.has(sectionNumber)) {
        event.preventDefault();
        openSection(sectionNumber, { scroll: true });
        return;
      }
    }
    const quickChapter = event.target.closest('[data-open-chapter]');
    if (quickChapter) {
      openSection(quickChapter.dataset.openChapter, { scroll: true });
      return;
    }
    const previewButton = event.target.closest('[data-preview-doc]');
    if (previewButton) {
      renderDocuments({ documentId: previewButton.dataset.previewDoc, scroll: false });
      return;
    }
    const command = event.target.closest('.copyable-command');
    if (command && articleHost.contains(command)) {
      event.preventDefault();
      copyText(command.textContent || '', command);
      return;
    }
    const sourceLink = event.target.closest('[data-doc-id]');
    if (sourceLink && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      openDocuments({ documentId: sourceLink.dataset.docId, scroll: true });
    }
  });
  searchInput.addEventListener('input', () => updateSearch(searchInput.value));
  root.querySelectorAll('a[href="#guide"]').forEach((link) => link.addEventListener('click', (event) => {
    if (state.view !== 'chapter') {
      event.preventDefault();
      openSection(state.activeSection.number, { scroll: false });
    }
  }));

  async function copyText(text, target) {
    const isButton = target instanceof HTMLButtonElement;
    const previousText = target.textContent;
    const previousLabel = target.getAttribute('aria-label');
    const previousTitle = target.getAttribute('title');
    const legacyCopy = () => {
      const temporary = root.createElement('textarea');
      temporary.value = text;
      temporary.style.position = 'fixed'; temporary.style.opacity = '0';
      root.body.append(temporary); temporary.select();
      try { return root.execCommand('copy'); }
      finally { temporary.remove(); }
    };
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else if (!legacyCopy()) throw new Error('Clipboard unavailable');
      copied = true;
    } catch (_error) {
      try { copied = legacyCopy(); } catch (_fallbackError) { copied = false; }
    }
    if (isButton) target.textContent = copied ? 'Скопировано' : 'Не удалось';
    else {
      target.classList.toggle('copied-command', copied);
      target.setAttribute('aria-label', copied ? 'Скопировано' : 'Не удалось скопировать');
      target.setAttribute('title', copied ? 'Скопировано' : 'Не удалось скопировать');
    }
    window.setTimeout(() => {
      if (!target.isConnected) return;
      if (isButton) target.textContent = previousText;
      else {
        target.classList.remove('copied-command');
        if (previousLabel === null) target.removeAttribute('aria-label'); else target.setAttribute('aria-label', previousLabel);
        if (previousTitle === null) target.removeAttribute('title'); else target.setAttribute('title', previousTitle);
      }
    }, 1500);
  }

  root.addEventListener('keydown', (event) => {
    const command = event.target.closest?.('.copyable-command');
    if (command && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      copyText(command.textContent || '', command);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
    if (event.key === 'Escape' && root.activeElement === searchInput) {
      searchInput.value = '';
      updateSearch('');
      searchInput.blur();
    }
  });
  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#pnr-generator') { openGenerator({ hash: false }); return; }
    if (window.location.hash === '#materials') { openDocuments({ hash: false }); return; }
    const section = sections.find((item) => `#${item.id}` === window.location.hash);
    if (section && section !== state.activeSection) renderChapter(section, { hash: false });
  });

  const initialHash = window.location.hash;
  if (initialHash === '#pnr-generator') renderGenerator({ hash: false });
  else if (initialHash === '#materials') renderDocuments({ hash: false });
  else {
    const initialSection = sections.find((section) => `#${section.id}` === initialHash) || sectionByNumber.get(initialHash.slice(1)) || sections[0];
    renderChapter(initialSection, { hash: false });
  }
})();

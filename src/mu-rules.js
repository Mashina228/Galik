(function () {
  'use strict';

  const scriptUrl = document.currentScript && document.currentScript.src;
  const defaultAssetBase = scriptUrl ? new URL('../assets/', scriptUrl).href : new URL('./assets/', document.baseURI).href;
  const ORDER = [32, 613, 34, 397, 198, 36, 38, 363, 42, 40];
  const RULES_TOC = [
    'БРОНИРОВАНИЕ',
    'ОСОБЫЕ КАТЕГОРИИ ПАССАЖИРОВ',
    'ДЕТИ 0-2 БЕЗ ПРЕДОСТАВЛЕНИЯ МЕСТА (INF)',
    'ДЕТИ 0-2 С ПРЕДОСТАВЛЕНИЕМ МЕСТА (INS)',
    'ДЕТИ 2-12 (CHD)',
    'ДЕТИ БЕЗ СОПРОВОЖДЕНИЯ 5-11 (UMNR)',
    'БЕРЕМЕННЫЕ ЖЕНЩИНЫ',
    'ГРУППОВЫЕ ЗАКАЗЫ',
    'ДОБРОВОЛЬНОЕ ИЗМЕНЕНИЕ',
    'ИЗМЕНЕНИЕ ДАТЫ (REBOOKING)',
    'ДОБРОВОЛЬНОЕ ПОВЫШЕНИЕ КЛАССА (UPGRADE)',
    'ДОБРОВОЛЬНОЕ ПОНИЖЕНИЕ КЛАССА (DOWNGRADE)',
    'СРОК ДЕЙСТВИЯ БИЛЕТА И ТАРИФА (MIN/MAX STAY)',
    'ИЗМЕНЕНИЕ МАРШРУТА (REROUTING)',
    'ВЫНУЖДЕННОЕ ИЗМЕНЕНИЕ (INVOLUNTARY CHANGES)',
    'I. ПО ВИНЕ АВИАКОМПАНИИ MU/FM',
    'ИЗМЕНЕНИЕ ДАТЫ (РЕЙСЫ MU/FM)',
    '3. ВЫНУЖДЕННОЕ ПОНИЖЕНИЕ КЛАССА ОБСЛУЖИВАНИЯ (ПО ЛЮБЫМ ПРИЧИНАМ)',
    'ПЕРЕСАДКА НА РЕЙС ДРУГОЙ АВИАКОМПАНИИ',
    'II. ИЗМЕНЕНИЕ РЕЙСА ПО НЕЗАВИСЯЩИМ ОТ АВИАКОМПАНИИ ПРИЧИНАМ',
    'ИЗМЕНЕНИЕ ДАТЫ',
    'ПЕРЕСАДКА НА РЕЙС ДРУГОЙ АВИАКОМПАНИИ',
    'III. ПРИ ИЗМЕНЕНИИ КОД-ШЕР РЕЙСОВ',
    'ИЗМЕНЕНИЕ ДАТЫ',
    'ПЕРЕСАДКА НА РЕЙС ДРУГОЙ АВИАКОМПАНИИ',
    'IV. ПРИ ИЗМЕНЕНИИ РЕЙСА ПО ВИНЕ ДРУГОЙ А/К',
    'ПЕРЕСАДКА НА РЕЙС ДРУГОЙ АВИАКОМПАНИИ',
    'ВОЗВРАТ (REFUND)',
    'ДОБРОВОЛЬНЫЙ ВОЗВРАТ (VOLUNTARY)',
    'ОШИБКА В ФАМИЛИИ ИЛИ ИМЕНИ, ДУБЛИКАТ',
    'ПИТАНИЕ',
    'ЖИВОТНЫЕ',
    'SSR BSCT',
    'ЗАПРОСЫ SSR НА ПЕРЕВОЗКУ СПОРТИВНОГО ОБОРУДОВАНИЯ',
    null,
    'ЗАПРОСЫ SSR WCHC, WCHR',
    'CBBG',
    'EXST'
  ];
  const RULES_PARENT_ENDS = new Map([[1, 8], [8, 14], [14, 27], [15, 17], [19, 22], [22, 25]]);
  const BLOCK_SELECTOR = 'h1,h2,h3,h4,h5,h6,p,li,td,th';
  const STOP_TAGS = 'script,style,iframe,object,embed,form,input,button,textarea,select,meta,link';
  const TERM_SPLIT = /[^\p{L}\p{N}]+/u;
  const pluralize = (count, one, few, many) => {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  };

  const decodeHtmlEntities = (value) => new DOMParser().parseFromString(String(value || ''), 'text/html').documentElement.textContent;
  const isHeadingLikeParagraph = (node, text) => node.tagName.toLowerCase() === 'p'
    && Boolean(node.querySelector(':scope > strong,:scope > b'))
    && text.length <= 90
    && !/[.!?;:]$/.test(text);

  const normalize = (value) => String(value || '')
    .toLocaleLowerCase('ru-RU')
    .replace(/ё/g, 'е')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const toPlainText = (html) => {
    const documentFragment = new DOMParser().parseFromString(String(html || ''), 'text/html');
    documentFragment.querySelectorAll(STOP_TAGS).forEach((node) => node.remove());
    return (documentFragment.body.textContent || '').replace(/\s+/g, ' ').trim();
  };

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const safeHtml = (html) => {
    const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
    parsed.querySelectorAll(STOP_TAGS).forEach((node) => node.remove());
    parsed.body.querySelectorAll('*').forEach((node) => {
      Array.from(node.attributes).forEach((attribute) => {
        const name = attribute.name.toLowerCase();
        const value = attribute.value.trim();
        if (name.startsWith('on') || name === 'style' || name === 'srcset' || name === 'sizes') {
          node.removeAttribute(attribute.name);
          return;
        }
        if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(value)) {
          node.removeAttribute(attribute.name);
        }
      });
      if (node.tagName === 'A' && node.getAttribute('href') && !node.getAttribute('href').startsWith('#') && !node.getAttribute('href').startsWith('__MU_ASSET__:')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    });
    return parsed.body.innerHTML;
  };

  class MURules extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this.pages = [];
      this.activePage = null;
      this.renderedBody = null;
      this.onHashChange = () => this.readHash(false);
    }

    connectedCallback() {
      if (this.ready) return;
      this.ready = true;
      const rawPages = window.MU_RULES_SOURCE;
      if (!Array.isArray(rawPages) || !rawPages.length) {
        this.shadowRoot.innerHTML = '<style>:host{display:block;font:16px/1.5 system-ui;color:#243447}</style><p>Не удалось загрузить локальные данные справочника.</p>';
        return;
      }
      this.pages = rawPages.slice().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
      this.pages.forEach((page) => {
        page.title = decodeHtmlEntities(page.title);
        page.sourceSlug = page.slug;
        page.slug = `page-${page.id}`;
        page.plainText = toPlainText(page.html);
        page.searchBlocks = this.makeSearchBlocks(page);
        page.sectionCount = this.countSections(page);
      });
      this.renderShell();
      this.bindEvents();
      window.addEventListener('hashchange', this.onHashChange);
      this.readHash(true);
    }

    disconnectedCallback() {
      window.removeEventListener('hashchange', this.onHashChange);
    }

    get assetBase() {
      const override = this.getAttribute('asset-base');
      return override ? new URL(override.endsWith('/') ? override : `${override}/`, document.baseURI).href : defaultAssetBase;
    }

    assetUrl(fileName) {
      return new URL(fileName, this.assetBase).href;
    }

    renderShell() {
      this.shadowRoot.innerHTML = `
        <style>
          :host{display:block;--ink:#182b42;--muted:#607187;--line:#dce3ea;--paper:#fff;--canvas:#f3f6f9;--blue:#173b61;--blue-2:#285b88;--red:#d7193f;--soft:#eaf1f8;font:15px/1.55 Inter,"Segoe UI",Arial,sans-serif;color:var(--ink);contain:content}
          *{box-sizing:border-box}
          .app{max-width:1480px;margin:0 auto;background:var(--canvas);min-height:600px;border:1px solid var(--line);border-radius:18px;overflow:hidden}
          .topbar{display:grid;grid-template-columns:minmax(220px,1fr) minmax(300px,600px);gap:28px;align-items:center;padding:24px clamp(18px,4vw,54px);background:var(--blue);color:#fff}
          .brand{display:flex;align-items:center;gap:14px;min-width:0}.brand-mark{display:grid;place-items:center;flex:0 0 52px;width:52px;height:52px;border-radius:15px;background:#fff;color:var(--red);font-weight:850;font-size:16px;letter-spacing:-1px;box-shadow:0 4px 16px #07182b55}.brand-copy{min-width:0}.brand-copy small{display:block;color:#c6d6e6;font-size:11px;letter-spacing:.13em;text-transform:uppercase;font-weight:700}.brand-copy strong{display:block;font-size:18px;line-height:1.25;letter-spacing:-.02em}.brand-copy span{display:block;color:#d9e5ef;font-size:13px;margin-top:3px}
          .search-box{position:relative}.search-box label{display:block;margin:0 0 7px;color:#e4edf5;font-size:12px;font-weight:700}.search-line{display:flex;align-items:center;gap:9px;background:white;border:1px solid #e2e8ef;border-radius:12px;padding:0 13px;box-shadow:0 4px 14px #081d3522;color:#61748a}.search-line svg{flex:0 0 20px}.search-line input{width:100%;height:48px;border:0;outline:0;color:var(--ink);font:inherit;font-size:15px;background:transparent}.search-line input::placeholder{color:#8a98a8}.search-line:focus-within{outline:3px solid #7bb4e2;outline-offset:2px}
          .snapshot{display:flex;align-items:flex-start;gap:10px;padding:13px clamp(18px,4vw,54px);background:#fff7e7;color:#754f13;border-bottom:1px solid #f0dfb9;font-size:13px}.snapshot b{white-space:nowrap}.snapshot .dot{color:#c58b25;font-size:18px;line-height:1}
          .layout{display:grid;grid-template-columns:270px minmax(0,1fr);gap:22px;padding:22px clamp(14px,3vw,34px) 32px;align-items:start}.sidebar{position:sticky;top:14px;max-height:calc(100vh - 28px);overflow:auto;padding:16px 12px;background:var(--paper);border:1px solid var(--line);border-radius:15px}.side-title{padding:2px 9px 11px;color:#78899b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.12em}.topic-list{display:grid;gap:4px}.topic{width:100%;display:flex;gap:10px;align-items:center;text-align:left;padding:10px;border:0;border-radius:10px;background:transparent;color:var(--ink);font:inherit;cursor:pointer;transition:background .15s,color .15s}.topic:hover{background:#f1f5f9}.topic.active{background:var(--soft);color:var(--blue);font-weight:750}.topic .topic-mark{width:7px;height:7px;border-radius:50%;background:#a9b8c7;flex:0 0 7px}.topic.active .topic-mark{background:var(--red);box-shadow:0 0 0 4px #d7193f18}.topic .topic-name{flex:1;min-width:0;font-size:13px;line-height:1.35}.topic .count{font-size:11px;color:#8190a0;background:#f1f4f7;padding:2px 6px;border-radius:20px;white-space:nowrap}.side-foot{margin:15px 8px 2px;padding-top:13px;border-top:1px solid var(--line);color:#7c8b9a;font-size:11px;line-height:1.45}
          main{min-width:0}.welcome{padding:23px 26px;background:var(--paper);border:1px solid var(--line);border-radius:15px;margin-bottom:14px}.eyebrow{color:var(--red);font-weight:800;text-transform:uppercase;font-size:11px;letter-spacing:.12em}.welcome h1{margin:5px 0 7px;font-size:23px;line-height:1.25;letter-spacing:-.03em}.welcome p{margin:0;color:var(--muted);max-width:850px;font-size:13px}.article-card,.results-card{background:var(--paper);border:1px solid var(--line);border-radius:15px;overflow:hidden}.article-top{padding:22px 26px 17px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;gap:16px;align-items:flex-start}.article-heading{min-width:0}.article-heading h2{font-size:24px;line-height:1.25;letter-spacing:-.03em;margin:0 0 6px}.meta{color:#78899a;font-size:12px}.actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.action{display:inline-flex;align-items:center;gap:7px;background:white;border:1px solid var(--line);border-radius:9px;padding:8px 10px;color:#314860;font:inherit;font-size:12px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap}.action:hover{border-color:#9eb6cc;background:#f8fafc}.article-grid{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:24px;padding:24px 26px 38px}.article-body{min-width:0;font-size:15px;line-height:1.72;overflow-wrap:anywhere}.article-body h1,.article-body h2,.article-body h3,.article-body h4,.article-body h5,.article-body h6,.article-body .mu-section-heading{color:#183b5d;line-height:1.34;letter-spacing:-.018em;margin:1.65em 0 .65em;scroll-margin-top:14px}.article-body h1{font-size:23px}.article-body h2{font-size:21px}.article-body h3,.article-body .mu-section-heading{font-size:18px}.article-body h4{font-size:16px}.article-body h5,.article-body h6{font-size:15px}.article-body .mu-section-heading{font-weight:800}.article-body p{margin:.75em 0}.article-body li{margin:.35em 0;padding-left:2px}.article-body ul,.article-body ol{padding-left:1.55em;margin:.7em 0 1em}.article-body a{color:#17659d;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}.article-body a:hover{color:#b31335}.article-body img{max-width:100%;height:auto;display:block;margin:12px auto;border-radius:8px}.article-body table{width:100%!important;max-width:100%;border-collapse:collapse;margin:16px 0;font-size:13px;display:block;overflow-x:auto}.article-body th,.article-body td{border:1px solid #ccd7e0;padding:8px;min-width:72px;vertical-align:top}.article-body th{background:#eff4f8}.article-body blockquote{border-left:3px solid var(--red);margin:1em 0;padding:.3em 1em;color:#43576c;background:#f8fafc}.article-body hr{border:0;border-top:1px solid var(--line);margin:1.5em 0}.article-body [data-mu-search-anchor]{scroll-margin-top:20px}.toc{align-self:start;position:sticky;top:14px;max-height:calc(100vh - 30px);overflow:auto;padding:13px 11px;border-left:1px solid var(--line);font-size:12px}.toc-title{font-size:11px;letter-spacing:.1em;text-transform:uppercase;font-weight:800;color:#8492a0;margin:0 0 8px}.toc button{display:block;width:100%;padding:6px 8px;border:0;border-radius:6px;text-align:left;background:transparent;color:#53677b;font:inherit;line-height:1.35;cursor:pointer}.toc button:hover{background:#f0f4f8;color:var(--blue)}.toc button[data-level="4"],.toc button[data-level="5"],.toc button[data-level="6"]{padding-left:17px}.empty-toc{color:#8492a0;line-height:1.45}
          .results-card{padding:22px 24px}.results-head{display:flex;justify-content:space-between;gap:12px;align-items:baseline;margin-bottom:14px}.results-head h2{margin:0;font-size:21px}.result-count{color:#718297;font-size:12px}.results-list{display:grid;gap:9px}.result{width:100%;text-align:left;background:white;border:1px solid var(--line);border-radius:12px;padding:13px 15px;cursor:pointer;color:var(--ink);font:inherit;transition:border-color .15s,box-shadow .15s}.result:hover{border-color:#9cb7ce;box-shadow:0 4px 12px #183b5d0d}.result-title{display:flex;justify-content:space-between;gap:10px;color:#17466f;font-size:13px;font-weight:800}.result-title .arrow{color:#8da0b2}.result-snippet{display:block;margin-top:5px;color:#50657b;font-size:13px;line-height:1.55}.result mark{background:#fff0b5;color:#382c10;border-radius:2px;padding:0 1px}.no-results{border:1px dashed #cdd8e2;background:#f9fbfd;border-radius:12px;padding:24px;color:#61758a;text-align:center}.no-results b{display:block;color:#304960;margin-bottom:4px}.search-help{margin-top:13px;color:#8090a0;font-size:11px}.footer{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:15px 26px;border-top:1px solid var(--line);color:#7c8b99;font-size:11px}.footer a{color:#55718d}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
          @media(max-width:1050px){.article-grid{grid-template-columns:minmax(0,1fr)}.toc{position:static;max-height:none;border-left:0;border-top:1px solid var(--line);padding:15px 0 0;columns:2}.toc-title{column-span:all}.toc button{break-inside:avoid}}
          @media(max-width:760px){.app{border-radius:0;border-left:0;border-right:0}.topbar{grid-template-columns:1fr;gap:18px;padding:20px}.layout{grid-template-columns:1fr;gap:12px;padding:12px}.sidebar{position:static;max-height:none;padding:10px;overflow:visible}.side-title{padding:5px 8px}.topic-list{display:flex;overflow:auto;gap:6px;padding-bottom:2px}.topic{width:auto;flex:0 0 auto;padding:9px 10px;border:1px solid #e6ebf0}.topic .count,.side-foot{display:none}.topic .topic-name{white-space:nowrap}.snapshot{padding:11px 17px;font-size:12px}.snapshot b{white-space:normal}.welcome{padding:19px;margin-bottom:11px}.welcome h1{font-size:21px}.article-top{padding:18px;display:block}.actions{justify-content:flex-start;margin-top:13px}.article-grid{padding:16px 18px 24px}.article-heading h2{font-size:21px}.toc{columns:1}.results-card{padding:18px}.footer{padding:13px 18px}}
          @media(max-width:420px){:host{font-size:14px}.brand-mark{width:46px;height:46px;flex-basis:46px}.brand-copy strong{font-size:16px}.article-grid{padding:14px}.article-body{font-size:14px}.toc button{padding:6px 4px}.action{padding:8px;font-size:11px}}
          @media print{.app{max-width:none;border:0;border-radius:0;background:white}.topbar,.snapshot,.sidebar,.welcome,.actions,.toc,.footer{display:none!important}.layout{display:block;padding:0}.article-card{border:0}.article-top{padding:0 0 12px}.article-grid{display:block;padding:8px 0}.article-body{font-size:11pt;color:#000}.article-body a{color:#000;text-decoration:none}.article-body table{display:table;width:100%!important}.article-body th,.article-body td{border:1px solid #888}.article-body img{max-height:650px;object-fit:contain}}
          :host{--ink:#222;--muted:#666;--line:#ddd;--paper:#fff;--canvas:#fff;--blue:#34495e;--blue-2:#52687c;--red:#52687c;--soft:#eef2f5;font-family:Arial,"Segoe UI",sans-serif}
          .app{max-width:1440px;min-height:100vh;background:#fff;border:0;border-radius:0;overflow:visible}
          .topbar{grid-template-columns:minmax(210px,270px) minmax(240px,1fr);gap:24px;padding:13px 24px;background:#fff;color:var(--ink);border-bottom:1px solid var(--line)}
          .brand-mark{background:#fff;color:#34495e;border:1px solid #ccd4dc;border-radius:4px;box-shadow:none}
          .brand-copy small{color:#687581;letter-spacing:.06em}.brand-copy strong{font-size:17px}.brand-copy span{color:#687581}
          .search-line{border-radius:4px;box-shadow:none}.search-line input{height:42px}
          .snapshot{padding:8px 24px;background:#f7f8f9;color:#5e6872;border-bottom:1px solid var(--line);font-size:12px}.snapshot .dot{color:#64798b}
          .layout{grid-template-columns:230px minmax(0,1fr);gap:26px;padding:18px 24px 28px}
          .sidebar{position:static;max-height:none;overflow:visible;padding:0;background:transparent;border:0;border-radius:0}
          .side-title{padding:0 8px 8px;color:#697680;letter-spacing:.06em}.topic-list{gap:1px}
          .topic{padding:8px 9px;border-radius:3px;border-bottom:1px solid #eee;transition:none}.topic:hover{background:#f7f8f9}.topic.active{background:#eef2f5;color:#26384a;font-weight:700;border-left:2px solid #52687c}.topic.active .topic-mark{background:#52687c;box-shadow:none}.topic .topic-mark{width:5px;height:5px;flex-basis:5px}.topic .count{background:transparent}
          .side-foot{display:none}.welcome{display:none}
          .article-card,.results-card{background:#fff;border:0;border-radius:0;overflow:visible}
          .article-top{padding:0 0 12px;border-bottom:1px solid var(--line)}.article-heading h2{font-size:21px;letter-spacing:0}.meta{font-size:12px}
          .action{border-radius:4px;box-shadow:none}.action:hover{background:#f7f8f9;border-color:#bbc5ce}
          .article-grid{display:block;padding:12px 0 28px}.article-body{font-size:15px;line-height:1.65}.article-body h1,.article-body h2,.article-body h3,.article-body h4,.article-body h5,.article-body h6,.article-body .mu-section-heading{color:#26384a;letter-spacing:0;margin:1.2em 0 .55em}
          .point-layout{display:grid;grid-template-columns:minmax(230px,290px) minmax(0,1fr);gap:20px;align-items:start;border-top:1px solid var(--line);padding-top:14px}
          .point-tabs{display:flex;flex-direction:column;gap:1px;position:sticky;top:12px;max-height:calc(100vh - 150px);overflow:auto;padding-right:10px;border-right:1px solid var(--line)}
          .point-tab{display:flex;align-items:flex-start;gap:9px;width:100%;padding:8px 9px;text-align:left;border:0;border-left:2px solid transparent;border-radius:2px;background:transparent;color:#303943;font:inherit;font-size:13px;line-height:1.4;cursor:pointer}
          .point-tab:hover{background:#f7f8f9}.point-tab.active,.point-tab[aria-selected="true"]{background:#eef2f5;border-left-color:#52687c;color:#1d2b38;font-weight:700}
          .point-number{flex:0 0 24px;color:#77828c;font-size:11px;font-variant-numeric:tabular-nums;padding-top:1px}.point-tab.active .point-number{color:#34495e}
          .point-panels{min-width:0}.point-panel{min-width:0;padding:0 8px 24px}.point-panel[hidden]{display:none}.point-panel>:first-child{margin-top:0}.point-panel h1,.point-panel h2,.point-panel h3,.point-panel h4,.point-panel h5,.point-panel h6,.point-panel .mu-section-heading{margin-top:0}
          @media(max-width:760px){.topbar{grid-template-columns:1fr;gap:12px;padding:12px 16px}.layout{grid-template-columns:1fr;gap:12px;padding:12px 16px 22px}.sidebar{position:static;max-height:none;padding:0;overflow:visible}.side-title{padding:3px 6px 6px}.topic-list{display:flex;overflow:auto;gap:5px;padding-bottom:5px}.topic{width:auto;flex:0 0 auto;border:1px solid #e6e9ec;padding:7px 9px}.topic .count,.side-foot{display:none}.topic.active{border:1px solid #8998a5;background:#eef2f5}.topic .topic-name{white-space:nowrap;font-size:12px}.snapshot{padding:8px 16px;font-size:11px}.article-top{padding-bottom:10px}.article-grid{padding-top:10px}.point-layout{grid-template-columns:1fr;gap:12px}.point-tabs{position:static;max-height:none;display:flex;flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:0 0 7px;border-right:0;border-bottom:1px solid var(--line)}.point-tab{flex:0 0 auto;width:auto;max-width:78vw;border-left:0;border-bottom:2px solid transparent;border-radius:0;padding:8px 9px}.point-tab.active,.point-tab[aria-selected="true"]{border-left:0;border-bottom-color:#52687c}.point-panel{padding:8px 0 20px}.article-heading h2{font-size:19px}.actions{margin-top:9px}.footer{padding:12px 0}}
          @media print{.point-layout{display:block}.point-tabs{display:none!important}.point-panel[hidden]{display:none!important}.point-panel{padding:0}.article-body{font-size:11pt}}
          :host{--ink:#183354;--muted:#637994;--line:#dce7f3;--paper:#fff;--canvas:#f4f8fd;--blue:#123a70;--blue-2:#2877c7;--red:#ed6b56;--soft:#eaf4ff;font-family:Inter,"Segoe UI",Arial,sans-serif;color:var(--ink)}
          .app{max-width:1480px;background:linear-gradient(145deg,#f9fbff 0%,#f1f6fd 100%);border:1px solid #d9e5f2;border-radius:22px;box-shadow:0 18px 55px #183b5d12;overflow:hidden}
          .topbar{position:relative;isolation:isolate;grid-template-columns:minmax(220px,290px) minmax(240px,1fr);gap:30px;padding:22px clamp(20px,4vw,48px);background:radial-gradient(ellipse at 92% -20%,#48b5e8a8,transparent 38%),linear-gradient(115deg,#102b55 0%,#155596 58%,#187ab4 100%);color:#fff;border:0}
          .brand-mark{background:linear-gradient(145deg,#fff 0%,#e6f4ff 100%);color:#1463a4;border:1px solid #ffffffa8;border-radius:17px;box-shadow:0 8px 22px #061d3c55;letter-spacing:-.06em}
          .brand-copy small{color:#b9dcfa;letter-spacing:.15em}.brand-copy strong{font-size:19px;letter-spacing:-.025em}.brand-copy span{color:#d5eaff}
          .search-box label{color:#d7eaff;letter-spacing:.015em}.search-line{border:1px solid #ffffffa6;border-radius:13px;padding:0 14px;box-shadow:0 8px 22px #0823443b;color:#54708d}.search-line input{height:46px}.search-line input::placeholder{color:#90a5bb}.search-line:focus-within{outline:3px solid #8ccefa;outline-offset:3px}
          .snapshot{padding:11px clamp(20px,4vw,48px);background:linear-gradient(90deg,#eaf5ff,#f5faff);color:#456580;border-bottom:1px solid #d8e9f8;font-size:12px}.snapshot b{color:#285d8b}.snapshot .dot{color:#ed8b5d}
          .layout{grid-template-columns:245px minmax(0,1fr);gap:25px;padding:22px clamp(16px,3vw,38px) 34px}
          .sidebar{position:sticky;top:16px;max-height:calc(100vh - 32px);padding:14px 11px;background:#ffffffd9;border:1px solid #dce8f5;border-radius:17px;box-shadow:0 7px 22px #23496c0b;backdrop-filter:blur(12px)}
          .side-title{padding:5px 10px 11px;color:#7890a9;font-size:10px;letter-spacing:.16em}.topic-list{gap:4px}
          .topic{padding:9px 10px;border:1px solid transparent;border-radius:10px;color:#37516e;transition:background .18s ease,border-color .18s ease,transform .18s ease,box-shadow .18s ease}.topic:hover{background:#f1f7ff;border-color:#e1edfa;transform:translateX(2px)}.topic.active{background:linear-gradient(105deg,#e7f3ff,#f1f7ff);color:#155b9c;border:1px solid #cfe4f7;box-shadow:inset 3px 0 #2c82c9,0 4px 12px #1d5b8d0b}.topic.active .topic-mark{background:#ed775d;box-shadow:0 0 0 4px #ed775d20}.topic .topic-mark{width:6px;height:6px;flex-basis:6px;background:#9fb4c8}.topic .count{color:#7990a7;background:#edf3f9;border-radius:12px}
          .article-card,.results-card{background:#fff;border:1px solid #dce7f2;border-radius:18px;box-shadow:0 10px 28px #17395d0b;overflow:hidden}
          .article-top{padding:22px 25px 17px;background:linear-gradient(110deg,#fff 0%,#f8fbff 100%);border-bottom:1px solid #e4edf6}.eyebrow{color:#cf654f;letter-spacing:.14em}.article-heading h2{font-size:24px;color:#153a64;letter-spacing:-.03em}.meta{color:#8496aa}
          .action{background:#fff;border:1px solid #d7e5f2;border-radius:10px;padding:9px 12px;color:#2d5f8c;transition:transform .18s ease,border-color .18s ease,background .18s ease,box-shadow .18s ease}.action:hover{background:#f2f8ff;border-color:#9dc8eb;box-shadow:0 5px 14px #216ca315;transform:translateY(-1px)}
          .article-grid{padding:19px 22px 30px}.article-body{color:#293e54;line-height:1.72}.article-body h1,.article-body h2,.article-body h3,.article-body h4,.article-body h5,.article-body h6,.article-body .mu-section-heading{color:#1c4f7f}.article-body a{color:#176fb2;text-decoration-color:#a9cde9;text-underline-offset:2px}.article-body a:hover{color:#df7057;text-decoration-color:#df7057}
          .point-layout{gap:22px;border-top:1px solid #e0eaf4;padding-top:17px}
          .point-tabs{padding:8px;border:1px solid #dce8f5;border-right:1px solid #dce8f5;border-radius:15px;background:linear-gradient(180deg,#f8fbff,#f2f7fd);box-shadow:inset 0 1px #fff;scrollbar-color:#b6cde2 transparent;scrollbar-width:thin}
          .point-tab{gap:10px;padding:9px 10px;border:1px solid transparent;border-left:3px solid transparent;border-radius:9px;color:#3a526e;transition:background .16s ease,border-color .16s ease,transform .16s ease,box-shadow .16s ease}.point-tab:hover{background:#fff;border-color:#e2edf7;transform:translateX(2px)}.point-tab.active,.point-tab[aria-selected="true"]{background:linear-gradient(105deg,#e5f2ff,#f2f8ff);border-color:#cde3f7;border-left-color:#ed7658;color:#174f80;box-shadow:0 4px 13px #25659b12}.point-number{color:#8ba0b5;font-weight:700}.point-tab.active .point-number{color:#df7057}.point-label{min-width:0}
          .point-panel{padding:18px 20px 26px;border:1px solid #e1eaf4;border-radius:15px;background:#fff;box-shadow:0 8px 24px #183b5d09}.point-panel h1,.point-panel h2,.point-panel h3,.point-panel h4,.point-panel h5,.point-panel h6,.point-panel .mu-section-heading{color:#194f7c}.point-panel>:first-child{margin-top:0}
          .results-card{padding:22px 24px}.results-head h2{color:#174976}.result{border-color:#e0eaf3;border-radius:12px;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}.result:hover{border-color:#a8cceb;box-shadow:0 7px 18px #1d619b16;transform:translateY(-1px)}.result-title{color:#185f9a}.result-count{color:#8095aa}.result mark{background:#ffedbf;color:#714515;border-radius:4px}
          .footer{border-top:1px solid #e2ebf4;color:#7b8fa4}.footer a{color:#2672ad}
          :where(.topic,.point-tab,.action,.result):focus-visible{outline:3px solid #70b8eb;outline-offset:2px}
          @media(max-width:760px){.app{border-radius:0;border-left:0;border-right:0;box-shadow:none}.topbar{gap:14px;padding:17px 16px}.layout{gap:15px;padding:13px 14px 24px}.sidebar{padding:8px;border-radius:13px}.topic-list{gap:6px;padding-bottom:4px}.topic{border-color:#e0eaf4;background:#fff;border-radius:10px}.topic:hover{transform:none}.topic.active{background:linear-gradient(135deg,#e8f4ff,#f1f8ff);border-color:#c8e1f6;box-shadow:inset 0 -2px #2c82c9}.point-layout{gap:12px;padding-top:13px}.point-tabs{gap:5px;padding:6px;border-radius:12px}.point-tab{border:1px solid #e2ebf4;background:#fff;border-radius:9px;padding:8px 10px}.point-tab.active,.point-tab[aria-selected="true"]{border:1px solid #bcd9f1;border-bottom:2px solid #ed7658}.point-panel{padding:15px 13px 20px;border-radius:12px}.article-top{padding:16px 16px 13px}.article-grid{padding:13px 12px 21px}.results-card{padding:17px}}
          @media(max-width:420px){.point-tab{max-width:82vw}.point-panel{padding:13px 11px 18px}.action{padding:8px 9px}}
          @media(prefers-reduced-motion:reduce){.topic,.point-tab,.action,.result{transition:none!important;scroll-behavior:auto!important}}
          @media print{.app,.article-card{background:#fff;border:0;border-radius:0;box-shadow:none}.topbar,.point-tabs{display:none!important}.point-panel[hidden]{display:none!important}.point-panel{border:0;border-radius:0;box-shadow:none;padding:0}.article-grid{padding:8px 0}}
          :host{--ink:#28372d;--muted:#69776b;--line:#e1e6dc;--paper:#fffefa;--canvas:#f5f5ef;--blue:#234f3d;--blue-2:#397457;--red:#bd8a37;--soft:#edf4e9;color:var(--ink)}
          .app{background:linear-gradient(145deg,#fbfaf6,#f2f4ed);border-color:#e0e5dc;box-shadow:0 16px 46px #273b2c12}
          .topbar{background:radial-gradient(ellipse at 92% -20%,#79a98388,transparent 38%),linear-gradient(115deg,#183d33 0%,#245842 60%,#397457 100%)}
          .brand-mark{background:linear-gradient(145deg,#fffdf7,#edf4e9);color:#285c42;border-color:#ffffffaa;box-shadow:0 8px 22px #102d2155}
          .brand-copy small{color:#c6dfc7}.brand-copy span{color:#e0ecdd}
          .search-box label{color:#e0ecdd}.search-line{border-color:#ffffffaa;color:#586b5d}.search-line input::placeholder{color:#93a193}.search-line:focus-within{outline-color:#c4d8b8}
          .snapshot{background:linear-gradient(90deg,#f0f5eb,#faf7ed);color:#5d6d5d;border-color:#e3e8db}.snapshot b{color:#345f43}.snapshot .dot{color:#bc8b39}
          .sidebar{background:#fffefaeb;border-color:#e3e7dd;box-shadow:0 7px 22px #3547330b}.side-title{color:#899180}
          .topic{color:#45584a}.topic:hover{background:#f5f7f0;border-color:#e7eadf}.topic.active{background:linear-gradient(105deg,#edf4e9,#f6f7ef);color:#2a583e;border-color:#dce8d7;box-shadow:inset 3px 0 #648c68,0 4px 12px #304c2d0b}.topic.active .topic-mark{background:#bd8a37;box-shadow:0 0 0 4px #bd8a3720}.topic .topic-mark{background:#aeb8a8}.topic .count{color:#7b8979;background:#f0f2eb}
          .article-card,.results-card{background:#fffefa;border-color:#e2e6dd;box-shadow:0 10px 28px #3547330b}.article-top{background:linear-gradient(110deg,#fffefa,#f7f8f2);border-color:#e8e9e0}.eyebrow{color:#a97928}.article-heading h2{color:#234c39}.meta{color:#879084}
          .action{border-color:#dfe5d9;color:#386249}.action:hover{background:#f4f7f0;border-color:#bacdb5;box-shadow:0 5px 14px #365d3515}
          .article-body{color:#35443a}.article-body h1,.article-body h2,.article-body h3,.article-body h4,.article-body h5,.article-body h6,.article-body .mu-section-heading,.point-panel h1,.point-panel h2,.point-panel h3,.point-panel h4,.point-panel h5,.point-panel h6,.point-panel .mu-section-heading{color:#285b42}.article-body a{color:#36734f;text-decoration-color:#b9ceb7}.article-body a:hover{color:#9a6c23;text-decoration-color:#bd9b56}
          .point-layout{border-color:#e5e8de}.point-tabs{border-color:#dfe5d9;background:linear-gradient(180deg,#fafaf5,#f2f4ed);box-shadow:inset 0 1px #fff;scrollbar-color:#b7c4b2 transparent}.point-tab{color:#46594a}.point-tab:hover{background:#fffefa;border-color:#e6e9df}.point-tab.active,.point-tab[aria-selected="true"]{background:linear-gradient(105deg,#edf4e9,#f7f8f1);border-color:#dce7d6;border-left-color:#bd8a37;color:#2d5b40;box-shadow:0 4px 13px #365b3512}.point-number{color:#8e9a8b}.point-tab.active .point-number{color:#a87928}
          .point-panel{border-color:#e5e8de;background:#fffefa;box-shadow:0 8px 24px #34483009}.point-empty-note{padding:17px 19px;border:1px solid #e5e8de;border-left:3px solid #bd8a37;border-radius:11px;background:linear-gradient(110deg,#f8f8f1,#fffefa);color:#465649}.point-empty-note strong{display:block;color:#315b40}.point-empty-note p{margin:.45em 0 0;color:#748071}
          .results-head h2{color:#28563f}.result{border-color:#e3e7dd}.result:hover{border-color:#b7cdb3;box-shadow:0 7px 18px #345c3516}.result-title{color:#34704d}.result-count{color:#869182}.result mark{background:#f8eccd;color:#674e1e}.footer{border-color:#e5e8df;color:#828d80}.footer a{color:#39734f}
          :where(.topic,.point-tab,.action,.result):focus-visible{outline-color:#789d70}
          @media(max-width:760px){.topic.active{background:linear-gradient(135deg,#edf4e9,#f7f8f1);border-color:#dce7d6;box-shadow:inset 0 -2px #648c68}.point-tab.active,.point-tab[aria-selected="true"]{border-color:#dce7d6;border-bottom:2px solid #bd8a37}}
          @media print{.app,.article-card,.point-panel{background:#fff;border:0;border-radius:0;box-shadow:none}.point-empty-note{border:0;padding:0}}
          :host{--ink:#353535;--muted:#777;--line:#e5e6eb;--paper:#fff;--canvas:#e2e4eb;--blue:#383838;--blue-2:#555;--red:#dc4034;--soft:#f7eceb;color:var(--ink);font-family:Inter,"Segoe UI",Arial,sans-serif}
          .app{max-width:1780px;min-height:100vh;margin:0 auto;padding:14px clamp(12px,1.7vw,30px) 30px;background:#e2e4eb;border:0;border-radius:0;box-shadow:none}
          .topbar{grid-template-columns:minmax(260px,390px) minmax(260px,1fr);gap:24px;margin:0 0 15px;padding:13px 22px;background:#fff;color:#333;border:0;border-radius:999px;box-shadow:none}
          .brand-mark{background:#dc4034;color:#fff;border:0;border-radius:12px;box-shadow:none;letter-spacing:-.04em}
          .brand-copy small{color:#777;letter-spacing:.07em}.brand-copy strong{color:#303030;font-size:19px}.brand-copy span{color:#777}
          .search-box label{color:#555}.search-line{background:#f1f2f5;border:1px solid transparent;border-radius:999px;box-shadow:none;color:#737373}.search-line input{height:43px;color:#353535}.search-line input::placeholder{color:#999}.search-line:focus-within{outline:2px solid #e9aaa5;outline-offset:2px}
          .snapshot{margin:0 0 15px;padding:10px 20px;background:#fff;color:#777;border:0;border-radius:999px;font-size:12px}.snapshot b{color:#4b4b4b}.snapshot .dot{color:#dc4034}
          .layout{grid-template-columns:250px minmax(0,1fr);gap:18px;padding:0}
          .sidebar{position:sticky;top:14px;padding:14px 11px;background:#fff;border:0;border-radius:24px;box-shadow:none;backdrop-filter:none}.side-title{color:#858585;letter-spacing:.12em}.topic-list{gap:4px}
          .topic{border-color:transparent;border-radius:999px;color:#4b4b4b}.topic:hover{background:#f5f5f7;border-color:transparent;transform:none}.topic.active{background:#f5f5f7;color:#333;border-color:transparent;box-shadow:inset 3px 0 #dc4034}.topic.active .topic-mark{background:#dc4034;box-shadow:none}.topic .topic-mark{background:#c4c4c4}.topic .count{background:#f0f0f2;color:#858585}
          .article-card,.results-card{background:#fff;border:0;border-radius:30px;box-shadow:none;overflow:hidden}.article-top{padding:27px 32px 18px;background:#fff;border:0}.eyebrow{color:#dc4034;letter-spacing:.1em}.article-heading h2{color:#343434;font-size:26px;letter-spacing:-.025em}.meta{color:#8a8a8a}
          .action{background:#fff;border-color:#efc3bf;border-radius:999px;color:#d43e33;padding:9px 15px;box-shadow:none}.action:hover{background:#fff7f6;border-color:#dc4034;box-shadow:none;transform:none}
          .article-grid{padding:5px 32px 30px}.article-body{color:#414141}.article-body h1,.article-body h2,.article-body h3,.article-body h4,.article-body h5,.article-body h6,.article-body .mu-section-heading,.point-panel h1,.point-panel h2,.point-panel h3,.point-panel h4,.point-panel h5,.point-panel h6,.point-panel .mu-section-heading{color:#383838}.article-body a{color:#d54135;text-decoration-color:#efb4af}.article-body a:hover{color:#a52c24;text-decoration-color:#dc4034}
          .point-layout{gap:22px;border:0;padding-top:12px}.point-tabs{padding:4px;background:transparent;border:0;border-radius:0;box-shadow:none;scrollbar-color:#c5c5ca transparent}.point-tab{padding:10px 12px;background:#fff;border:1px solid transparent;border-left:3px solid transparent;border-radius:999px;color:#454545}.point-tab:hover{background:#f5f5f7;border-color:#f5f5f7;transform:none}.point-tab.active,.point-tab[aria-selected="true"]{background:#fff;border-color:#f3dfdd;border-left-color:#dc4034;color:#333;box-shadow:none}.point-number{color:#999}.point-tab.active .point-number{color:#dc4034}
          .point-panel{padding:17px 20px 24px;background:#fff;border:1px solid #ececf0;border-radius:20px;box-shadow:none}.point-empty-note{border:1px solid #f0d8d5;border-left:3px solid #dc4034;border-radius:14px;background:#fff8f7;color:#555}.point-empty-note strong{color:#383838}.point-empty-note p{color:#777}
          .results-card{padding:25px 29px}.results-head h2{color:#343434}.result{border-color:#e9e9ed;border-radius:18px}.result:hover{border-color:#efb8b3;box-shadow:0 4px 14px #dc403410;transform:none}.result-title{color:#414141}.result-count{color:#888}.result mark{background:#ffe4ba;color:#6e4b16}.footer{border-color:#ededf0;color:#888}.footer a{color:#d54135}
          :where(.topic,.point-tab,.action,.result):focus-visible{outline:3px solid #e9958e;outline-offset:2px}
          @media(max-width:760px){.app{padding:9px 9px 20px}.topbar{grid-template-columns:1fr;gap:11px;margin-bottom:10px;padding:12px 15px;border-radius:27px}.snapshot{margin-bottom:10px;padding:10px 14px;border-radius:16px}.layout{gap:11px}.sidebar{position:static;padding:8px;border-radius:20px}.topic-list{gap:5px}.topic{border:1px solid #ededf0;background:#fff;padding:8px 10px}.topic.active{border-color:#efcfcc;background:#fff6f5;box-shadow:inset 0 -2px #dc4034}.article-card,.results-card{border-radius:23px}.article-top{padding:20px 20px 14px}.article-grid{padding:4px 18px 22px}.point-layout{gap:11px}.point-tabs{padding:0 0 7px;border-bottom:1px solid #e6e6ea}.point-tab{flex:0 0 auto;width:auto;max-width:82vw;padding:9px 12px;border:1px solid #e9e9ed;background:#fff;border-radius:999px}.point-tab.active,.point-tab[aria-selected="true"]{border:1px solid #efc3bf;background:#fff6f5}.point-panel{padding:15px 13px 19px;border-radius:16px}.results-card{padding:19px}.article-heading h2{font-size:22px}}
          @media print{.app{padding:0;background:#fff}.topbar,.snapshot,.sidebar,.point-tabs{display:none!important}.article-card,.point-panel{border:0;border-radius:0}.article-grid{padding:0}}
        </style>
        <div class="app">
          <header class="topbar">
            <div class="brand">
              <div class="brand-mark" aria-hidden="true">MU</div>
              <div class="brand-copy"><small>China Eastern Airlines</small><strong>Справочник агента</strong><span>Правила и инструкции в одном месте</span></div>
            </div>
            <div class="search-box">
              <label for="global-search">Поиск по всем разделам</label>
              <div class="search-line">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" stroke-width="1.8"/><path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                <input id="global-search" type="search" autocomplete="off" placeholder="Например: возврат, SSR DOCS, багаж…" aria-label="Найти правило или инструкцию" />
                <button class="sr-only" type="button" data-action="clear-search" aria-label="Очистить поиск">Очистить</button>
              </div>
            </div>
          </header>
          <div class="snapshot"><span class="dot" aria-hidden="true">●</span><div><b>Локальная копия портала</b> · снимок от 14.11.2026. Текст доступен без входа на сайт; он не обновляется автоматически и мог устареть.</div></div>
          <div class="layout">
            <aside class="sidebar" aria-label="Разделы справочника">
              <div class="side-title">Разделы</div>
              <nav class="topic-list" id="topics"></nav>
              <div class="side-foot">Материалы перенесены с агентского портала. Оригинальные формулировки сохранены; ссылки на скачанные вложения работают локально.</div>
            </aside>
            <main>
              <section class="welcome">
                <div class="eyebrow">Справочник для агентов · MU</div>
                <h1>Найдите нужное правило быстрее</h1>
                <p>Ищите по словам, аббревиатурам и кодам SSR. Откройте раздел и воспользуйтесь его оглавлением; исходный текст инструкции приведён полностью.</p>
              </section>
              <section id="results" aria-live="polite"></section>
              <section id="article" aria-live="polite"></section>
            </main>
          </div>
        </div>`;
      this.input = this.shadowRoot.getElementById('global-search');
      this.topics = this.shadowRoot.getElementById('topics');
      this.resultsHost = this.shadowRoot.getElementById('results');
      this.articleHost = this.shadowRoot.getElementById('article');
      this.renderTopics();
    }

    bindEvents() {
      this.shadowRoot.addEventListener('click', (event) => {
        const action = event.target.closest('[data-action]');
        if (action) {
          if (action.dataset.action === 'clear-search') this.clearSearch();
          return;
        }
        const topic = event.target.closest('[data-page-id]');
        if (topic) {
          this.input.value = '';
          this.openPage(Number(topic.dataset.pageId), null, true);
          return;
        }
        const pointTab = event.target.closest('[role="tab"][data-point-index]');
        if (pointTab) {
          this.selectPoint(Number(pointTab.dataset.pointIndex), true);
          return;
        }
        const result = event.target.closest('[data-result-page]');
        if (result) this.openPage(Number(result.dataset.resultPage), result.dataset.resultAnchor, true);
      });
      this.input.addEventListener('input', () => this.runSearch(this.input.value));
      this.shadowRoot.addEventListener('keydown', (event) => {
        const tab = event.target.closest('[role="tab"][data-point-index]');
        if (!tab) return;
        const tabs = Array.from(this.renderedBody.querySelectorAll('[role="tab"][data-point-index]'));
        const index = Number(tab.dataset.pointIndex);
        let next = null;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (next !== null && tabs[next]) {
          event.preventDefault();
          this.selectPoint(next, true);
          tabs[next].focus();
        }
      });
      this.input.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') this.clearSearch();
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          this.input.focus();
          this.input.select();
        }
      });
      this.shadowRoot.addEventListener('click', (event) => {
        const anchor = event.target.closest('.article-body a[href]');
        if (!anchor) return;
        const href = anchor.getAttribute('href');
        if (href.startsWith('#')) {
          const targetId = decodeURIComponent(href.slice(1));
          const target = this.shadowRoot.getElementById(targetId);
          if (target) {
            event.preventDefault();
            this.scrollToAnchor(targetId);
          }
          return;
        }
        const localPage = this.findLocalPage(href);
        if (localPage) {
          event.preventDefault();
          this.openPage(localPage.id, null, true);
        }
      });
    }

    findLocalPage(href) {
      try {
        const url = new URL(href, document.baseURI);
        if (!['ce-air.ru', 'www.ce-air.ru'].includes(url.hostname.toLowerCase())) return null;
        const normalizePath = (path) => {
          try { return decodeURIComponent(path).replace(/\/+$/, '').toLowerCase(); }
          catch (_) { return path.replace(/\/+$/, '').toLowerCase(); }
        };
        const path = normalizePath(url.pathname);
        return this.pages.find((page) => {
          const sourcePath = normalizePath(new URL(page.sourceUrl).pathname);
          return sourcePath === path || sourcePath === path.replace(/^\/agency(?=\/)/, '');
        }) || null;
      } catch (_) {
        return null;
      }
    }

    makeSearchBlocks(page) {
      const parsed = new DOMParser().parseFromString(String(page.html || ''), 'text/html');
      parsed.querySelectorAll(STOP_TAGS).forEach((node) => node.remove());
      return Array.from(parsed.body.querySelectorAll(BLOCK_SELECTOR)).map((node, index) => ({
        anchor: `block-${page.slug}-${index}`,
        text: (node.textContent || '').replace(/\s+/g, ' ').trim()
      })).filter((block) => block.text.length > 2);
    }

    countSections(page) {
      const parsed = new DOMParser().parseFromString(String(page.html || ''), 'text/html');
      parsed.querySelectorAll(STOP_TAGS).forEach((node) => node.remove());
      const entries = Array.from(parsed.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p')).flatMap((node) => {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return [];
        const hasHeadingTag = /^h[1-6]$/i.test(node.tagName);
        if (!hasHeadingTag && !isHeadingLikeParagraph(node, text)) return [];
        return [{ text, node, level: hasHeadingTag ? Number(node.tagName.slice(1)) : 3 }];
      });
      if (page.id === 32) return RULES_TOC.length;
      return this.mergeTitleOnlySections(parsed.body, entries).length || 1;
    }

    mergeTitleOnlySections(body, entries) {
      if (entries.length < 2) return entries;
      const groups = [];
      let pending = [];
      entries.forEach((entry, index) => {
        const range = body.ownerDocument.createRange();
        range.setStartAfter(entry.node);
        const nextEntry = entries[index + 1];
        if (nextEntry) range.setEndBefore(nextEntry.node);
        else if (body.lastChild) range.setEndAfter(body.lastChild);
        const fragment = range.cloneContents();
        const followingText = (fragment.textContent || '').replace(/\s+/g, ' ').trim();
        const isDecorativeHeading = /^[^\p{L}\p{N}]+$/u.test(entry.text.replace(/\s+/g, ''));
        const hasMedia = Boolean(fragment.querySelector('img,video,iframe,object,embed'));
        const hasTableContent = Array.from(fragment.querySelectorAll('table')).some((table) => (table.textContent || '').trim().length > 0 || table.querySelector('img'));
        const hasContent = !isDecorativeHeading && (followingText.length >= 40 || entry.text.length >= 75 || hasMedia || hasTableContent);
        if (!hasContent) {
          pending.push(entry);
          return;
        }
        const first = pending[0] || entry;
        const labelEntry = pending.find((candidate) => !/^[^\p{L}\p{N}]+$/u.test(candidate.text.replace(/\s+/g, '')) && candidate.text.length >= 32);
        const label = pending.length ? (labelEntry ? labelEntry.text : entry.text) : entry.text;
        groups.push({ ...entry, id: first.id || entry.id, node: first.node, text: label, level: first.level || entry.level });
        pending = [];
      });
      if (!groups.length && pending.length) groups.push(pending[0]);
      return groups;
    }

    renderTopics() {
      this.topics.innerHTML = '';
      this.pages.forEach((page) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'topic';
        button.dataset.pageId = page.id;
        button.setAttribute('aria-current', 'false');
        const mark = document.createElement('span');
        mark.className = 'topic-mark';
        mark.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.className = 'topic-name';
        name.textContent = page.title;
        const count = document.createElement('span');
        count.className = 'count';
        count.textContent = `${page.sectionCount} ${pluralize(page.sectionCount, 'тема', 'темы', 'тем')}`;
        button.append(mark, name, count);
        this.topics.append(button);
      });
    }

    readHash(initial) {
      const value = decodeURIComponent(window.location.hash.slice(1));
      const [slug, ...rest] = value.split('/');
      const page = this.pages.find((item) => item.slug === slug) || this.pages.find((item) => item.id === 32) || this.pages[0];
      const anchor = rest.join('/');
      if (!this.activePage || this.activePage.id !== page.id || initial) {
        this.activePage = page;
        this.renderArticle();
      }
      if (anchor) requestAnimationFrame(() => {
        const tab = this.renderedBody && Array.from(this.renderedBody.querySelectorAll('[role="tab"][data-section-id]'))
          .find((item) => item.dataset.sectionId === anchor);
        if (tab) this.selectPoint(Number(tab.dataset.pointIndex), false);
        this.scrollToAnchor(anchor);
      });
    }

    openPage(pageId, anchor, updateHash) {
      const page = this.pages.find((item) => item.id === pageId);
      if (!page) return;
      this.activePage = page;
      this.renderTopics();
      this.renderArticle();
      if (updateHash) {
        const suffix = anchor ? `/${anchor}` : '';
        history.pushState(null, '', `#${page.slug}${suffix}`);
      }
      this.input.value = '';
      this.resultsHost.innerHTML = '';
      this.articleHost.hidden = false;
      if (anchor) requestAnimationFrame(() => this.scrollToAnchor(anchor));
      else this.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    renderArticle() {
      const page = this.activePage;
      if (!page) return;
      this.topics.querySelectorAll('.topic').forEach((button) => {
        const active = Number(button.dataset.pageId) === page.id;
        button.classList.toggle('active', active);
        button.setAttribute('aria-current', active ? 'page' : 'false');
      });
      const articleHtml = safeHtml(page.html);
      const modified = page.modified ? new Date(page.modified).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : 'дата не указана';
      this.articleHost.innerHTML = `
        <article class="article-card">
          <header class="article-top">
            <div class="article-heading"><div class="eyebrow">Правила China Eastern Airlines</div><h2>${escapeHtml(page.title)}</h2><div class="meta">Изменено на портале: ${escapeHtml(modified)}</div></div>
          </header>
          <div class="article-grid"><div class="article-body"></div></div>
          <footer class="footer"><span>Источник: <a href="${escapeHtml(page.sourceUrl)}" target="_blank" rel="noopener noreferrer">агентский портал China Eastern Airlines</a></span><span>Текст приведён без редакторских изменений</span></footer>
        </article>`;
      const body = this.articleHost.querySelector('.article-body');
      body.innerHTML = articleHtml;
      this.resolveAssets(body);
      const contents = this.prepareAnchors(body, page);
      this.renderPointTabs(body, contents, page);
      this.renderedBody = body;
    }

    resolveAssets(root) {
      root.querySelectorAll('[src],[href]').forEach((node) => {
        ['src', 'href'].forEach((attribute) => {
          const value = node.getAttribute(attribute);
          if (value && value.startsWith('__MU_ASSET__:')) {
            node.setAttribute(attribute, this.assetUrl(value.slice('__MU_ASSET__:'.length)));
          }
        });
      });
      root.querySelectorAll('img').forEach((image) => {
        image.loading = 'lazy';
        image.decoding = 'async';
      });
    }

    prepareAnchors(body, page) {
      const entries = [];
      const seenIds = new Set();
      let number = 0;
      Array.from(body.querySelectorAll(BLOCK_SELECTOR)).forEach((node, index) => {
        node.dataset.muSearchAnchor = `block-${page.slug}-${index}`;
      });
      const nodes = Array.from(body.querySelectorAll('h1,h2,h3,h4,h5,h6,p'));
      nodes.forEach((node) => {
        const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        const tag = node.tagName.toLowerCase();
        const hasHeadingTag = /^h[1-6]$/.test(tag);
        const headingLike = !hasHeadingTag && isHeadingLikeParagraph(node, text);
        if (!hasHeadingTag && !headingLike) return;
        let id = node.id || `section-${page.slug}-${number + 1}`;
        while (seenIds.has(id)) id = `${id}-${number + 1}`;
        seenIds.add(id);
        if (!node.id) node.id = id;
        if (headingLike) {
          node.classList.add('mu-section-heading');
          node.setAttribute('role', 'heading');
          node.setAttribute('aria-level', '3');
        }
        number += 1;
        entries.push({ id: node.id || id, text, level: hasHeadingTag ? Number(tag.slice(1)) : 3, node });
      });
      return entries;
    }

    renderPointTabs(body, entries, page) {
      let points = entries.length ? entries : [{ id: `all-${page.slug}`, text: page.title, level: 1, node: null }];
      if (page.id === 32) {
        const compact = (value) => normalize(value).replace(/[^\p{L}\p{N}]+/gu, '');
        let cursor = 0;
        points = RULES_TOC.map((label, index) => {
          if (label === null) return { id: `point-${page.slug}-${index + 1}`, text: '', level: 3, node: null, empty: true };
          const found = entries.findIndex((entry, entryIndex) => entryIndex >= cursor && compact(entry.text) === compact(label));
          if (found < 0) return null;
          cursor = found + 1;
          return entries[found];
        }).filter(Boolean);
      } else {
        points = this.mergeTitleOnlySections(body, points);
      }
      page.sectionCount = points.length;
      const topicButton = this.topics.querySelector(`[data-page-id="${page.id}"]`);
      const count = topicButton && topicButton.querySelector('.count');
      if (count) count.textContent = `${page.sectionCount} ${pluralize(page.sectionCount, 'тема', 'темы', 'тем')}`;
      const layout = document.createElement('div');
      layout.className = 'point-layout';
      const tabList = document.createElement('div');
      tabList.className = 'point-tabs';
      tabList.setAttribute('role', 'tablist');
      tabList.setAttribute('aria-label', `Пункты раздела «${page.title}»`);
      const panels = document.createElement('div');
      panels.className = 'point-panels';

      points.forEach((point, index) => {
        const tabId = `tab-${page.slug}-${index}`;
        const panelId = `panel-${page.slug}-${index}`;
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'point-tab';
        tab.id = tabId;
        tab.dataset.pointIndex = String(index);
        tab.dataset.sectionId = point.id;
        if (!point.text) tab.setAttribute('aria-label', `Пункт ${index + 1}: в исходном оглавлении без названия`);
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-controls', panelId);
        tab.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
        tab.tabIndex = index === 0 ? 0 : -1;
        const number = document.createElement('span');
        number.className = 'point-number';
        number.textContent = String(index + 1).padStart(2, '0');
        const label = document.createElement('span');
        label.className = 'point-label';
        label.textContent = point.text;
        tab.append(number, label);
        tabList.append(tab);

        const panel = document.createElement('section');
        panel.className = 'point-panel';
        panel.id = panelId;
        panel.dataset.pointIndex = String(index);
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tabId);
        panel.tabIndex = 0;
        panel.hidden = index !== 0;

        if (point.empty) {
          const note = document.createElement('div');
          note.className = 'point-empty-note';
          note.innerHTML = '<strong>В исходном оглавлении пункт оставлен без названия</strong><p>Отдельный текст правила для этого пункта в локальной копии источника отсутствует.</p>';
          panel.append(note);
        } else {
          const range = document.createRange();
          if (point.node) {
            const startNode = index === 0 ? body.firstChild : point.node;
            if (startNode) range.setStartBefore(startNode);
            else range.selectNodeContents(body);
            const configuredEnd = page.id === 32 && RULES_PARENT_ENDS.has(index) ? points[RULES_PARENT_ENDS.get(index)] : null;
            const nextPoint = configuredEnd && configuredEnd.node ? configuredEnd : points.slice(index + 1).find((candidate) => candidate.node);
            if (nextPoint) range.setEndBefore(nextPoint.node);
            else if (body.lastChild) range.setEndAfter(body.lastChild);
          } else {
            range.selectNodeContents(body);
          }
          panel.append(range.cloneContents());
        }
        panels.append(panel);
      });

      layout.append(tabList, panels);
      body.replaceChildren(layout);
    }

    selectPoint(index, updateHash) {
      if (!this.renderedBody) return;
      const tabs = Array.from(this.renderedBody.querySelectorAll('[role="tab"][data-point-index]'));
      const panels = Array.from(this.renderedBody.querySelectorAll('[role="tabpanel"][data-point-index]'));
      if (!tabs[index] || !panels[index]) return;
      tabs.forEach((tab, tabIndex) => {
        const active = tabIndex === index;
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        tab.classList.toggle('active', active);
      });
      panels.forEach((panel, panelIndex) => { panel.hidden = panelIndex !== index; });
      if (updateHash) history.pushState(null, '', `#${this.activePage.slug}/${tabs[index].dataset.sectionId}`);
    }

    scrollToAnchor(anchor) {
      if (!this.renderedBody) return;
      const escaped = CSS.escape(anchor);
      const target = this.renderedBody.querySelector(`#${escaped}, [data-mu-search-anchor="${escaped}"]`);
      if (!target) return;
      const panel = target.closest('[role="tabpanel"][data-point-index]');
      if (panel) this.selectPoint(Number(panel.dataset.pointIndex), false);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    runSearch(rawQuery) {
      const query = normalize(rawQuery);
      if (!query) {
        this.resultsHost.innerHTML = '';
        this.articleHost.hidden = false;
        return;
      }
      const terms = query.split(TERM_SPLIT).filter((term) => term.length > 1);
      if (!terms.length) return;
      const matches = [];
      this.pages.forEach((page) => {
        const pageText = normalize(`${page.title} ${page.plainText}`);
        const titleMatch = terms.every((term) => normalize(page.title).includes(term));
        const pageMatch = terms.every((term) => pageText.includes(term));
        if (!pageMatch && !titleMatch) return;
        const matchingBlocks = page.searchBlocks.filter((block) => terms.some((term) => normalize(block.text).includes(term)));
        const blocks = matchingBlocks.length ? matchingBlocks : [{ anchor: `block-${page.slug}-0`, text: page.plainText }];
        blocks.slice(0, 18).forEach((block) => {
          matches.push({ page, block, terms });
        });
      });
      this.articleHost.hidden = true;
      this.resultsHost.innerHTML = '';
      const card = document.createElement('div');
      card.className = 'results-card';
      const header = document.createElement('div');
      header.className = 'results-head';
      const title = document.createElement('h2');
      title.textContent = 'Результаты поиска';
      const count = document.createElement('span');
      count.className = 'result-count';
      count.textContent = `${matches.length} фрагм. · ${new Set(matches.map((match) => match.page.id)).size} разделов`;
      header.append(title, count);
      card.append(header);
      if (!matches.length) {
        const empty = document.createElement('div');
        empty.className = 'no-results';
        const bold = document.createElement('b');
        bold.textContent = 'Ничего не найдено';
        const hint = document.createElement('span');
        hint.textContent = 'Попробуйте другое слово, код SSR или более короткий запрос.';
        empty.append(bold, hint);
        card.append(empty);
      } else {
        const list = document.createElement('div');
        list.className = 'results-list';
        matches.slice(0, 60).forEach(({ page, block, terms }) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'result';
          button.dataset.resultPage = page.id;
          button.dataset.resultAnchor = block.anchor;
          const resultTitle = document.createElement('span');
          resultTitle.className = 'result-title';
          const label = document.createElement('span');
          label.textContent = page.title;
          const arrow = document.createElement('span');
          arrow.className = 'arrow';
          arrow.textContent = 'Открыть →';
          resultTitle.append(label, arrow);
          const snippet = document.createElement('span');
          snippet.className = 'result-snippet';
          this.renderSnippet(snippet, block.text, terms);
          button.append(resultTitle, snippet);
          list.append(button);
        });
        card.append(list);
        if (matches.length > 60) {
          const extra = document.createElement('div');
          extra.className = 'search-help';
          extra.textContent = `Показаны первые 60 совпадений из ${matches.length}. Уточните запрос, чтобы сузить результаты.`;
          card.append(extra);
        }
      }
      const help = document.createElement('div');
      help.className = 'search-help';
      help.textContent = 'Поиск выполняется по локальной копии всех разделов. Для быстрого поиска можно нажать Ctrl+K.';
      card.append(help);
      this.resultsHost.append(card);
    }

    renderSnippet(target, text, terms) {
      const normalized = normalize(text);
      const positions = terms.map((term) => normalized.indexOf(term)).filter((position) => position >= 0);
      const startAt = positions.length ? Math.max(0, Math.min(...positions) - 65) : 0;
      const source = text.slice(startAt, startAt + 260);
      if (startAt > 0) target.append(document.createTextNode('…'));
      const sortedTerms = [...terms].sort((a, b) => b.length - a.length);
      const regex = new RegExp(`(${sortedTerms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'giu');
      let cursor = 0;
      let match;
      while ((match = regex.exec(source))) {
        target.append(document.createTextNode(source.slice(cursor, match.index)));
        const mark = document.createElement('mark');
        mark.textContent = match[0];
        target.append(mark);
        cursor = match.index + match[0].length;
      }
      target.append(document.createTextNode(source.slice(cursor)));
      if (startAt + source.length < text.length) target.append(document.createTextNode('…'));
    }

    clearSearch() {
      this.input.value = '';
      this.resultsHost.innerHTML = '';
      this.articleHost.hidden = false;
      this.input.focus();
    }

  }

  if (!customElements.get('ce-agent-rules')) customElements.define('ce-agent-rules', MURules);
  window.CEAgentRules = window.CEAgentRules || {};
  window.CEAgentRules.mount = function (target, options) {
    const element = document.createElement('ce-agent-rules');
    if (options && options.assetBase) element.setAttribute('asset-base', options.assetBase);
    (target || document.body).append(element);
    return element;
  };
  window.CEAgentRules.pages = () => (window.MU_RULES_SOURCE || []).slice();
})();

import {installHomeNavigation} from '../shared/home-navigation.mjs';
import {restoreSidebar} from '../shared/sidebar.mjs';
import {capabilities} from './content.mjs';
import {escape} from './code.mjs';
import {lessonNavigation, mainNavigation, sidebar} from './navigation.mjs';
import {icon} from '../shared/icons.mjs';
import {applyPreferences} from '../shared/preferences.mjs';
import {setupWizard} from './setup-wizard.mjs';
import {homeDescription, siteUrl, titleFor, siteVersion} from './site.mjs';
import {searchDialog} from './search.mjs';

export function layout(title, body, section = '', quiz = false, page = {}) {
  const {path, raw, description = homeDescription, redirect = false, noindex = false, compact = false} = page;
  const canonical = path && siteUrl(path);
  const pageTitle = titleFor(page.specification && !path.endsWith('/changes/') ? `${title} Language Specification` : title);
  return `<!doctype html>
<html lang="en" data-code-capabilities="${escape(JSON.stringify(capabilities))}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(pageTitle)}</title>
  ${noindex ? '<meta name="robots" content="noindex">' : ''}
  ${canonical ? `<link rel="canonical" href="${escape(canonical)}">` : ''}
  ${redirect ? '' : `<meta name="description" content="${escape(description)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Kalm">
  <meta property="og:title" content="${escape(pageTitle)}">
  <meta property="og:description" content="${escape(description)}">
  ${canonical ? `<meta property="og:url" content="${escape(canonical)}">` : ''}`}
  ${raw ? `<link rel="alternate" type="text/markdown" href="${escape(raw)}" title="Raw Markdown">` : ''}
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <script>document.documentElement.dataset.jsEnhanced='';try{if(localStorage.getItem('kalm-setup-complete')!=='true')document.documentElement.dataset.setupPending=''}catch{document.documentElement.dataset.setupPending=''}try{const p=sessionStorage.getItem('kalm-home-to-section');sessionStorage.removeItem('kalm-home-to-section');if(location.pathname==='/'&&sessionStorage.getItem('kalm-home-arrival')==='/')document.documentElement.dataset.homeReturn='';if(p===location.pathname){document.documentElement.dataset.homeToSection='';addEventListener('pagehide',()=>delete document.documentElement.dataset.homeToSection,{once:true})}}catch{}if(location.pathname==='/'&&!document.documentElement.hasAttribute('data-home-return')&&performance.getEntriesByType('navigation')[0]?.type!=='back_forward'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.dataset.homeIntro='';document.documentElement.dataset.homeScrollbarFade=''}(${applyPreferences.toString()})();(${installHomeNavigation.toString()})();try{const t=localStorage.getItem('kalm-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;document.documentElement.dataset.scrollbarStyle=localStorage.getItem('kalm-scrollbar')==='native'?'native':'custom'}catch{document.documentElement.dataset.scrollbarStyle='custom'}if(document.documentElement.dataset.scrollbarStyle==='custom'){document.documentElement.dataset.scrollbarPending='';setTimeout(()=>delete document.documentElement.dataset.scrollbarPending,3000)}</script>
  <style>html[data-setup-pending] .setup-wizard[hidden]{display:block!important;visibility:hidden!important}@media(min-width:701px) and (min-height:140px){html[data-scrollbar-pending]{scrollbar-width:none}html[data-scrollbar-pending]::-webkit-scrollbar{width:0;height:0}}:root{background:#f3e8d5;color:#30271f;color-scheme:light}:root[data-theme=dark]{background:#191c19;color:#ece5d7;color-scheme:dark}@media(prefers-color-scheme:dark){:root:not([data-theme=light]):not([data-theme=dark]){background:#191c19;color:#ece5d7;color-scheme:dark}}html[data-home-intro] .setup-wizard,html[data-home-intro] .home .hero h1,html[data-home-intro] .home .hero-description,html[data-home-intro] .home .hero .actions .button,html[data-home-intro] .home .hero-sample,html[data-home-intro] .home .notes-section .section-heading,html[data-home-intro] .home .feature,html[data-home-intro] .home .start-box .section-heading,html[data-home-intro] .home .start-content>*{visibility:hidden}</style>
  <link rel="stylesheet" href="/src/styles/global.css">
  <script type="module" src="/src/main.ts"></script>
</head>
<body${quiz ? ' class="quiz-page"' : ''}>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header">
    <div class="site-header-inner">
    <a class="brand" href="/" aria-label="Kalm home">kalm</a>
    ${section && section !== 'search' ? `<button class="topic-trigger" type="button" aria-label="Browse ${section} topics" title="Browse ${section} topics" aria-expanded="false" aria-controls="section-navigation">${icon({ docs: 'book-open', examples: 'code-xml', learn: 'route' }[section])}</button>` : ''}
    <kalm-site-nav><button class="menu-button" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="site-navigation">${icon('menu')}<span>Menu</span></button>${mainNavigation(section)}</kalm-site-nav>
    <kalm-settings-menu><button class="settings-trigger" type="button" aria-label="Settings"
      title="Settings" aria-expanded="false" aria-controls="settings-popover">${icon('settings')}</button></kalm-settings-menu>
    </div>
  </header>
  ${setupWizard(!quiz && !compact)}
  ${body}
  ${searchDialog()}
  ${compact ? '' : `<footer class="site-footer">
    <a href="https://github.com/kalm-lang">github.com/kalm-lang</a>
    <span>${escape(siteVersion)}</span>
  </footer>`}
  <div class="document-scrollbar" aria-hidden="true"><div class="document-scrollbar-thumb"></div></div>
</body>
</html>`;
}
export function article(route, body, feature = '') {
  if (route.questions) {
    return `<main id="main" tabindex="-1" class="quiz-main">
      <h1 class="sr-only">${escape(route.title)}</h1>${feature}
    </main>`;
  }
  const languageIndex = '/docs/from-another-language/';
  const articleStyle = route.section === 'examples' ? ' example-article'
    : route.path === languageIndex ? ' language-index'
    : route.path.startsWith(languageIndex) ? ' language-entry' : '';
  return `<main id="main" tabindex="-1" class="page-layout">
    <aside class="sidebar" data-section="${route.section}">${sidebar(route)}</aside><script>(${restoreSidebar.toString()})(${JSON.stringify(route.section)},true)</script>
    <article class="article${articleStyle}">
      <header class="article-header"><h1>${escape(route.title)}</h1></header>
      <div class="prose">${body}</div>${feature}${lessonNavigation(route)}
    </article>
  </main>`;
}

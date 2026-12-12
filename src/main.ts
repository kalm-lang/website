import {enhanceHomeNavigation} from './components/home-navigation';
import './components/settings-menu';
import './components/site-nav';
import './components/code-block';
import './components/greeting-demo';
import './components/code-tabs';
import './components/code-compare';
import {enhanceFeatureDialogs} from './components/feature-dialogs';
import {enhanceSectionNavigation} from './components/section-nav';
import {enhanceDocumentScrollbar} from './components/document-scrollbar';
import {enhanceMainFocus} from './components/main-focus';
import './components/setup-wizard';
import './components/quiz';
import {enhanceSearch} from './components/search';

enhanceFeatureDialogs();
enhanceSectionNavigation();
enhanceDocumentScrollbar();
enhanceMainFocus();
enhanceHomeNavigation();
enhanceSearch();

// The setup strip can wrap or be dismissed, so use its actual height on the home page.
const home = document.querySelector<HTMLElement>('.home');
const header = document.querySelector<HTMLElement>('.site-header');
const setup = document.querySelector<HTMLElement>('.setup-wizard');
if (home && header) {
  const measureHomeChrome = () => home.style.setProperty('--home-chrome-height',
    `${header.getBoundingClientRect().height + (setup?.getBoundingClientRect().height ?? 0)}px`);
  const observer = new ResizeObserver(measureHomeChrome);
  observer.observe(header);
  if (setup) observer.observe(setup);
  measureHomeChrome();
}

// Content remains ordinary HTML; browser code only adds focused interactions.

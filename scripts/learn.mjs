import {escape} from './code.mjs';
import {icon} from '../shared/icons.mjs';

export function renderLearn(route, routes) {
  if (!route.learnCards) return '';
  const cards = route.learnCards.map(path => {
    const target = routes.find(item => item.path === path);
    if (!target || typeof target.description !== 'string' || !target.description.trim()) {
      throw new Error(`Missing Learn card target: ${path}`);
    }
    return `<a class="learn-card feature" href="${escape(target.path)}">
      <span class="feature-symbol">${icon('route')}</span>
      <div class="learn-card-body"><h2 class="feature-title">${escape(target.title)}</h2>
      <p class="feature-description">${escape(target.description)}</p></div>${icon('arrow-right')}
    </a>`;
  });
  return `<div class="learn-cards">${cards.join('')}</div>`;
}

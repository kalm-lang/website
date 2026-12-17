import {createHash} from 'node:crypto';
import {escape, code} from './code.mjs';
import {icon} from '../shared/icons.mjs';

const kinds = {single: 'Choose one', multiple: 'Select all that apply', text: 'Type your answer'};
const difficulties = ['Beginner', 'Intermediate', 'Advanced'];
const hasText = value => typeof value === 'string' && Boolean(value.trim());
const revisionOf = questions => createHash('sha256').update(JSON.stringify(questions)).digest('hex').slice(0, 16);

function validateQuiz(route) {
  const fail = message => { throw new Error(`${route.source}: ${message}`); };
  if (!difficulties.includes(route.difficulty)) fail('Quiz needs a valid difficulty');
  if (!hasText(route.description)) fail('Quiz needs a description');
  if (!Array.isArray(route.questions) || !route.questions.length) fail('Quiz needs at least one question');
  route.questions.forEach((question, index) => {
    const check = (valid, message) => { if (!valid) fail(`Question ${index + 1}: ${message}`); };
    check(question && Object.hasOwn(kinds, question.kind), 'Invalid question type');
    const {kind, prompt, options, answer, explanation, code: snippet} = question;
    check(hasText(prompt) && hasText(explanation), 'Prompt and explanation are required');
    check(snippet === undefined || hasText(snippet), 'Code must be nonempty text');
    check(Array.isArray(answer) && answer.length > 0, 'Answer list cannot be empty');
    if (kind === 'text') {
      check(answer.every(hasText), 'Accepted answers must be nonempty text');
      return;
    }
    check(Array.isArray(options) && options.length >= 2 && options.every(hasText), 'At least two options are required');
    check(answer.every(i => Number.isInteger(i) && i >= 0 && i < options.length) &&
      new Set(answer).size === answer.length, 'Answer must contain valid, unique option indexes');
    check(kind !== 'single' || answer.length === 1, 'Single choice needs exactly one correct option');
  });
}

function learnCard(route, symbol) {
  const difficulty = route.difficulty;
  return `<a class="learn-card feature" href="${escape(route.path)}"${difficulty ? ` data-quiz-link="${revisionOf(route.questions)}" data-length="${route.questions.length}"` : ''}>
    <span class="feature-symbol">${icon(symbol)}</span>
    <div class="learn-card-body">
      <h2 class="feature-title">${escape(route.title)}</h2>
      <p class="feature-description">${escape(route.description)}</p>
      ${difficulty ? `<span class="learn-card-meta"><span class="quiz-level" data-level="${difficulty.toLowerCase()}">${difficulty}</span><span>${route.questions.length} questions</span><span data-quiz-status hidden></span></span>` : ''}
    </div>
    ${icon('arrow-right')}
  </a>`;
}

export function renderLearn(route, routes) {
  if (route.learnCards) {
    const cards = route.learnCards.map((path, index) => {
      const target = routes.find(item => item.path === path);
      if (!target || !hasText(target.description)) throw new Error(`Missing Learn card target: ${path}`);
      return learnCard(target, index === 0 ? 'route' : 'circle-help');
    });
    return `<div class="learn-cards">${cards.join('')}</div>`;
  }
  if (route.quizDirectory) {
    return `<div class="learn-cards">${routes.filter(item => item.questions)
      .map(item => { validateQuiz(item); return learnCard(item, 'braces'); }).join('')}</div>`;
  }
  if (route.questions === undefined) return '';
  validateQuiz(route);
  const revision = revisionOf(route.questions);
  return `<kalm-quiz data-revision="${revision}" data-path="${escape(route.path)}">
    <noscript><p>Enable JavaScript to take this quiz. <a href="/learn/quizzes/">Browse quizzes</a></p></noscript>
    <div class="quiz-shell" hidden>
      <div class="quiz-toolbar">
        <a href="/learn/quizzes/">${icon('arrow-left')} All quizzes</a>
        <span class="quiz-topic">${escape(route.title)}</span>
        <button type="button" class="quiz-text-button" data-restart aria-expanded="false" aria-controls="quiz-reset">Restart</button>
      </div>
      <div class="quiz-reset" id="quiz-reset" data-reset hidden>
        <p>Restart this quiz and clear your answers?</p>
        <button type="button" class="button" data-confirm>Restart quiz</button>
        <button type="button" class="quiz-text-button" data-cancel>Keep going</button>
      </div>
      <div class="quiz-progress">
        <select data-jump aria-label="Jump to question"></select>
        <progress data-meter max="${route.questions.length}" value="0" aria-label="Questions answered"></progress>
      </div>
      <div data-stage></div>
    </div>
    ${route.questions.map(renderQuestion).join('')}
    <template data-results>
      <section class="quiz-results quiz-enter">
        <div class="quiz-award" aria-hidden="true">${icon('trophy')}
          ${Array.from({length: 8}, (_, i) => `<i style="--angle:${i * 45 + 12}deg;--delay:${i % 3 * 65}ms"></i>`).join('')}
        </div>
        <h2 tabindex="-1" data-focus>Quiz complete!</h2>
        <p data-score></p>
        <div class="quiz-result-actions">
          <button type="button" class="button primary" data-retry>Play again</button>
          <a class="button" href="/learn/quizzes/">More quizzes ${icon('arrow-right')}</a>
        </div>
        <details class="quiz-review"><summary>Answer recap</summary>
          <ol class="quiz-recap" data-recap></ol>
        </details>
      </section>
    </template>
  </kalm-quiz>`;
}

function renderQuestion(question) {
  const {kind, prompt, answer, explanation, options, code: snippet} = question;
  const expected = kind === 'text' ? answer[0] : answer.map(i => options[i]).join(', ');
  return `<template data-question data-kind="${kind}" data-answer="${escape(JSON.stringify(answer))}">
    <form class="quiz-question quiz-enter">
      <div class="quiz-question-content" data-question-content>
      ${kind === 'multiple' ? '<p class="quiz-instruction">Select all that apply</p>' : ''}
      <h2 tabindex="-1" id="quiz-prompt" data-focus>${escape(prompt)}</h2>
      ${snippet ? code(snippet, 'kalm', 'Kalm', '1.2') : ''}
      <fieldset aria-labelledby="quiz-prompt" class="quiz-options">
        ${kind === 'text' ? `<label class="quiz-written">Your answer
          <input name="response" type="text" maxlength="160" autocomplete="off" autocapitalize="off" spellcheck="false">
        </label>` : options.map((option, i) => `<label class="button quiz-option">
          <input type="${kind === 'single' ? 'radio' : 'checkbox'}" name="response" value="${i}">
          <span>${escape(option)}</span>
        </label>`).join('')}
      </fieldset>
      <div class="quiz-feedback" data-feedback tabindex="-1" hidden>
        <strong data-verdict></strong>
        <p data-expected>Correct answer <code>${escape(expected)}</code></p>
        <p data-explanation>${escape(explanation)}</p>
      </div>
      </div>
      <div class="quiz-actions">
        <button type="button" class="button" data-back>${icon('arrow-left')} Back</button>
        <button type="button" class="quiz-text-button" data-next>Skip</button>
        <button type="submit" class="button primary" disabled>Check answer ${icon('check')}</button>
      </div>
    </form>
  </template>`;
}

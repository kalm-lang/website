import {capabilities, contentFiles, contentRoot, readDocument} from './content.mjs';
import {escape} from './code.mjs';
import {markdown} from './render.mjs';
import {icon} from '../shared/icons.mjs';
import {learningPath} from './routes.mjs';

function dialectText(kalm, kalms) {
  return kalms && capabilities.dialect ? `<span class="reserved-dialects"><span class="dialect-content" data-dialect="kalm">${escape(kalm)}</span><span class="dialect-content" data-dialect="kalms">${escape(kalms)}</span></span>` : escape(kalm);
}

function noteCard(note, index) {
  const dialogId = `note-${index}-dialog`;
  return `<article class="feature">
    <a class="feature-trigger" href="${escape(note.doc)}" aria-haspopup="dialog" aria-controls="${dialogId}">
      <span class="feature-heading">
        <span class="feature-symbol">${icon(note.icon)}</span>
        <span class="feature-title">${dialectText(note.title, note.scriptTitle)}</span>
      </span>
      <span class="feature-description">${dialectText(note.description, note.scriptDescription)}</span>
    </a>
    <dialog class="feature-dialog" id="${dialogId}" aria-labelledby="${dialogId}-title">
      <div class="feature-dialog-header">
        <div class="feature-dialog-heading">
          <span class="feature-symbol">${icon(note.icon)}</span>
          <span class="feature-dialog-title" id="${dialogId}-title">${dialectText(note.title, note.scriptTitle)}</span>
        </div>
        <button class="feature-close" type="button" aria-label="Close ${escape(note.title)} example">${icon('x')}</button>
      </div>
      <div class="feature-dialog-content">
      <p class="feature-dialog-description">${dialectText(note.description, note.scriptDescription)}</p>
      <div class="prose">${markdown(note.content, note.source, `note-${index}`)}</div>
      <a class="learn-more" data-home-navigation href="${escape(note.doc)}">Read the full guide ${icon('arrow-up-right')}</a>
      </div>
    </dialog>
  </article>`;
}
export function home() {
  const greeting = readDocument(`${contentRoot}/home/greeting.md`);
  const greetingSource = greeting.content.replaceAll('"Mira"', '"EditableName"');
  const greetingCode = markdown(greetingSource, greeting.source, 'greeting')
    .replaceAll('EditableName', '<span data-greeting-slot></span>');
  const notes = contentFiles('home/notes').map(readDocument).sort((a, b) => a.order - b.order);
  return `<main id="main" tabindex="0" class="home">
    <section class="hero">
      <div>
        <h1>A calmer way<br><em>to write for the JVM.</em></h1>
        <p class="hero-description">Friendly JVM syntax. Full access to Java libraries.</p>
        <div class="actions">
          <a class="button primary" data-home-navigation href="/docs/quick-start/">Start writing ${icon('arrow-right')}</a>
          <a class="button" data-home-navigation href="/examples/">Explore examples ${icon('arrow-right')}</a>
        </div>
      </div>
      <div class="hero-sample">
        <kalm-greeting-demo>
          ${greetingCode}
          <div class="greeting-output" aria-label="Greeting output">
            <div class="greeting-output-header"><span>Output</span></div>
            <div class="greeting-output-line" aria-hidden="true"><span class="greeting-output-prompt">›</span><span class="greeting-loader" data-greeting-loading hidden><i></i><i></i><i></i></span><span data-greeting-output></span></div>
            <span class="sr-only" data-greeting-status role="status" aria-live="polite"></span>
          </div>
        </kalm-greeting-demo>
      </div>
      <a class="hero-scroll" href="#language-notes" aria-label="Scroll to language notes">${icon('chevron-down')}</a>
    </section>
    <section class="notes-section" aria-labelledby="language-notes">
      <div class="section-heading"><h2 id="language-notes">Language notes</h2></div>
      <div class="feature-grid">${notes.map(noteCard).join('')}</div>
    </section>
    <section class="start-box" aria-labelledby="learn-kalm">
      <div class="section-heading"><h2 id="learn-kalm">Learn Kalm</h2></div>
      <div class="start-content">
        <p>${dialectText('Start with a word counter. Add file input, handle errors, and finish with tests. Eight small steps, one useful program.', 'Start with a word counter in a single script. Add file input and handle errors, then explore project mode for reusable APIs and native tests.')}</p>
        <a class="button" data-home-navigation href="${learningPath}">Follow the learning path ${icon('arrow-right')}</a>
      </div>
    </section>
  </main>`;
}

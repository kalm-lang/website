type QuizResponse = string | string[];
type Attempt = { revision: string; answers: QuizResponse[]; reviewing: boolean; draft?: QuizResponse };

const storageKey = (path: string) => `kalm:quiz:${path}`;
const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
const isResponse = (value: unknown): value is QuizResponse =>
  typeof value === 'string' || Array.isArray(value) && value.every(item => typeof item === 'string');

function readAttempt(path: string, revision: string, length: number): Attempt | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey(path)) ?? 'null');
    if (value?.revision === revision && Array.isArray(value.answers) &&
        value.answers.length <= length && value.answers.every(isResponse) &&
        typeof value.reviewing === 'boolean' && (!value.reviewing || value.answers.length > 0) &&
        (value.draft === undefined || isResponse(value.draft))) return value;
  } catch { /* The quiz still works if storage is unavailable. */ }
}

class KalmQuiz extends HTMLElement {
  private shell!: HTMLElement;
  private stage!: HTMLElement;
  private progress!: HTMLElement;
  private reset!: HTMLElement;
  private restart!: HTMLButtonElement;
  private questions!: HTMLTemplateElement[];
  private attempt!: Attempt;
  private path!: string;

  connectedCallback() {
    if (this.attempt) return;
    this.path = this.dataset.path!;
    this.shell = this.querySelector('.quiz-shell')!;
    this.stage = this.querySelector('[data-stage]')!;
    this.progress = this.querySelector('[data-progress]')!;
    this.reset = this.querySelector('[data-reset]')!;
    this.restart = this.querySelector('[data-restart]')!;
    this.questions = [...this.querySelectorAll<HTMLTemplateElement>('[data-question]')];
    this.attempt = readAttempt(this.path, this.dataset.revision!, this.questions.length) ?? this.newAttempt();
    this.restart.addEventListener('click', () => {
      this.showReset(true);
      this.reset.querySelector<HTMLButtonElement>('[data-cancel]')!.focus();
    });
    this.reset.querySelector('[data-confirm]')!.addEventListener('click', () => this.restartQuiz());
    this.reset.querySelector('[data-cancel]')!.addEventListener('click', () => {
      this.showReset(false);
      this.restart.focus();
    });
    this.reset.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      this.showReset(false);
      this.restart.focus();
    });
    this.render();
    this.shell.hidden = false;
  }

  private showReset(show: boolean) {
    this.reset.hidden = !show;
    this.restart.setAttribute('aria-expanded', String(show));
  }

  private newAttempt(): Attempt {
    return { revision: this.dataset.revision!, answers: [], reviewing: false };
  }

  private save() {
    try { sessionStorage.setItem(storageKey(this.path), JSON.stringify(this.attempt)); }
    catch { /* Keep the in-memory attempt. */ }
  }

  private restartQuiz() {
    this.attempt = this.newAttempt();
    this.save();
    this.showReset(false);
    this.render(true);
  }

  private correct(index: number) {
    const question = this.questions[index];
    const answer = this.attempt.answers[index];
    const expected = JSON.parse(question.dataset.answer!) as string[] | number[];
    if (typeof answer === 'string') {
      return question.dataset.kind === 'text' && (expected as string[]).some(value => normalize(value) === normalize(answer));
    }
    return question.dataset.kind !== 'text' && answer.length === expected.length &&
      (expected as number[]).every(value => answer.includes(String(value)));
  }

  private render(moveFocus = false) {
    const {answers, reviewing} = this.attempt;
    const index = answers.length - Number(reviewing);
    const count = this.questions.length;
    this.stage.replaceChildren();
    const label = document.createElement('span');
    label.textContent = index === count ? `${count} of ${count} answered` : `Question ${index + 1} of ${count}`;
    const meter = document.createElement('progress');
    meter.max = count;
    meter.value = answers.length;
    meter.setAttribute('aria-label', 'Questions answered');
    this.progress.replaceChildren(label, meter);
    if (index === count) this.renderResults();
    else this.renderQuestion(index);
    if (moveFocus) this.stage.querySelector<HTMLElement>('[data-focus]')?.focus();
  }

  private renderQuestion(index: number) {
    const template = this.questions[index];
    this.stage.append(template.content.cloneNode(true));
    const form = this.stage.querySelector('form')!;
    const inputs = [...form.querySelectorAll<HTMLInputElement>('input')];
    const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    const text = template.dataset.kind === 'text';
    const {reviewing, answers, draft} = this.attempt;
    const response = reviewing ? answers[index] : draft;
    for (const input of inputs) {
      if (text && typeof response === 'string') input.value = response;
      else if (Array.isArray(response)) input.checked = response.includes(input.value);
    }
    const readResponse = () => text ? inputs[0].value : inputs.filter(input => input.checked).map(input => input.value);
    const updateSubmit = () => {
      const current = readResponse();
      submit.disabled = typeof current === 'string' ? !normalize(current) : !current.length;
    };
    updateSubmit();
    if (reviewing) {
      form.classList.remove('quiz-enter');
      this.showFeedback(form, template, index);
      return;
    }
    form.addEventListener('input', () => {
      this.attempt.draft = readResponse();
      this.save();
      updateSubmit();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (this.attempt.reviewing || submit.disabled) return;
      this.attempt.answers.push(readResponse());
      this.attempt.reviewing = true;
      delete this.attempt.draft;
      this.save();
      this.render();
      this.stage.querySelector<HTMLElement>('[data-feedback]')!.focus();
    });
  }

  private showFeedback(form: HTMLFormElement, template: HTMLTemplateElement, index: number) {
    const correct = this.correct(index);
    const expected: number[] = JSON.parse(template.dataset.answer!);
    for (const [i, input] of [...form.querySelectorAll('input')].entries()) {
      input.disabled = true;
      if (template.dataset.kind !== 'text' && expected.includes(i)) input.closest('label')!.dataset.correct = '';
      else if (input.checked) input.closest('label')!.dataset.missed = '';
    }
    const feedback = form.querySelector<HTMLElement>('[data-feedback]')!;
    feedback.dataset.outcome = correct ? 'correct' : 'incorrect';
    feedback.querySelector('[data-verdict]')!.textContent = correct ? 'Correct!' : 'Not quite';
    if (correct) feedback.querySelector<HTMLElement>('[data-expected]')!.hidden = true;
    feedback.hidden = false;
    form.querySelector<HTMLButtonElement>('[type=submit]')!.hidden = true;
    const next = form.querySelector<HTMLButtonElement>('[data-next]')!;
    next.hidden = false;
    if (index === this.questions.length - 1) next.textContent = 'See results';
    next.addEventListener('click', () => {
      this.attempt.reviewing = false;
      this.save();
      this.render(true);
    });
  }

  private renderResults() {
    this.stage.append(this.querySelector<HTMLTemplateElement>('[data-results]')!.content.cloneNode(true));
    const recap = this.stage.querySelector('[data-recap]')!;
    let score = 0;
    this.questions.forEach((question, index) => {
      const correct = this.correct(index);
      if (correct) score++;
      const item = document.createElement('li');
      const detail = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = `${correct ? 'Correct' : 'Missed'} · ${question.content.querySelector('h2')!.textContent}`;
      const feedback = question.content.querySelector('[data-feedback]')!;
      detail.append(summary, feedback.querySelector('[data-expected]')!.cloneNode(true),
        feedback.querySelector('[data-explanation]')!.cloneNode(true));
      item.append(detail);
      recap.append(item);
    });
    this.stage.querySelector('[data-score]')!.textContent = `${score} of ${this.questions.length} correct`;
    this.stage.querySelector('[data-retry]')!.addEventListener('click', () => this.restartQuiz());
  }
}

customElements.define('kalm-quiz', KalmQuiz);

function updateQuizDirectory() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-quiz-link]')) {
    const status = link.querySelector<HTMLElement>('[data-quiz-status]')!;
    const length = Number(link.dataset.length);
    const attempt = readAttempt(link.pathname, link.dataset.quizLink!, length);
    status.hidden = !attempt?.answers.length && !attempt?.draft?.length;
    if (attempt) {
      status.textContent = attempt.answers.length === length && !attempt.reviewing
        ? 'Completed' : `Resume · ${attempt.answers.length}/${length} answered`;
    }
  }
}

updateQuizDirectory();
window.addEventListener('pageshow', updateQuizDirectory);

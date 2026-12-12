type QuizResponse = string | string[];
type Attempt = {
  revision: string;
  answers: (QuizResponse | null)[];
  drafts: (QuizResponse | null)[];
  index: number;
};

const storageKey = (path: string) => `kalm:quiz:${path}`;
const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
const isResponse = (value: unknown): value is QuizResponse =>
  typeof value === 'string' || Array.isArray(value) && value.every(item => typeof item === 'string');

function readAttempt(path: string, revision: string, length: number): Attempt | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey(path)) ?? 'null');
    const validResponses = (items: unknown) => Array.isArray(items) &&
      items.length <= length && items.every(item => item === null || isResponse(item));
    if (value?.revision !== revision || !validResponses(value.answers)) return;
    if (Number.isInteger(value.index) && value.index >= 0 && value.index <= length &&
        validResponses(value.drafts)) return value;
    // Resume attempts created before questions could be visited out of order.
    if (typeof value.reviewing === 'boolean') {
      const index = Math.max(0, value.answers.length - Number(value.reviewing));
      const drafts = Array<QuizResponse | null>(index).fill(null);
      if (index < length && isResponse(value.draft)) drafts.push(value.draft);
      return {revision, answers: value.answers, drafts, index};
    }
  } catch { /* The quiz still works if storage is unavailable. */ }
}

class KalmQuiz extends HTMLElement {
  private shell!: HTMLElement;
  private stage!: HTMLElement;
  private jump!: HTMLSelectElement;
  private meter!: HTMLProgressElement;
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
    this.jump = this.querySelector('[data-jump]')!;
    this.meter = this.querySelector('[data-meter]')!;
    this.reset = this.querySelector('[data-reset]')!;
    this.restart = this.querySelector('[data-restart]')!;
    this.questions = [...this.querySelectorAll<HTMLTemplateElement>('[data-question]')];
    this.attempt = readAttempt(this.path, this.dataset.revision!, this.questions.length) ?? this.newAttempt();
    this.jump.addEventListener('change', () => this.goTo(Number(this.jump.value)));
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
    return { revision: this.dataset.revision!, answers: [], drafts: [], index: 0 };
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
    if (answer == null) return false;
    const expected = JSON.parse(question.dataset.answer!) as string[] | number[];
    if (typeof answer === 'string') {
      return question.dataset.kind === 'text' && (expected as string[]).some(value => normalize(value) === normalize(answer));
    }
    return question.dataset.kind !== 'text' && answer.length === expected.length &&
      (expected as number[]).every(value => answer.includes(String(value)));
  }

  private goTo(index: number) {
    this.stage.dataset.direction = index < this.attempt.index ? 'back' : 'forward';
    this.attempt.index = index;
    this.showReset(false);
    this.save();
    this.render(true);
  }

  private updateProgress() {
    const {answers, index} = this.attempt;
    const count = this.questions.length;
    const options = this.questions.map((_, i) => new Option(
      `Question ${i + 1} of ${count}${answers[i] != null && i !== index ? ' · answered' : ''}`, String(i)));
    if (index === count) options.push(new Option('Results', String(count)));
    this.jump.replaceChildren(...options);
    this.jump.value = String(index);
    this.meter.value = answers.filter(answer => answer != null).length;
  }

  private render(moveFocus = false) {
    const {index} = this.attempt;
    this.stage.replaceChildren();
    this.updateProgress();
    if (index === this.questions.length) this.renderResults();
    else this.renderQuestion(index);
    if (moveFocus) this.stage.querySelector<HTMLElement>('[data-focus]')?.focus({preventScroll: true});
  }

  private renderQuestion(index: number) {
    const template = this.questions[index];
    this.stage.append(template.content.cloneNode(true));
    const form = this.stage.querySelector('form')!;
    const inputs = [...form.querySelectorAll<HTMLInputElement>('input')];
    const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    const text = template.dataset.kind === 'text';
    const {answers, drafts} = this.attempt;
    const response = answers[index] ?? drafts[index];
    const back = form.querySelector<HTMLButtonElement>('[data-back]')!;
    const next = form.querySelector<HTMLButtonElement>('[data-next]')!;
    back.disabled = index === 0;
    back.addEventListener('click', () => this.goTo(index - 1));
    next.textContent = index === this.questions.length - 1 ? 'See results' : 'Skip';
    next.addEventListener('click', () => this.goTo(index + 1));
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
    if (answers[index] != null) {
      this.showFeedback(form, template, index);
      return;
    }
    form.addEventListener('input', () => {
      drafts[index] = readResponse();
      this.save();
      updateSubmit();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (answers[index] != null || submit.disabled) return;
      answers[index] = readResponse();
      drafts[index] = null;
      this.save();
      this.updateProgress();
      this.showFeedback(form, template, index);
      const feedback = form.querySelector<HTMLElement>('[data-feedback]')!;
      feedback.focus({preventScroll: true});
      feedback.scrollIntoView({block: 'nearest'});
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
    next.className = 'button primary';
    next.textContent = index === this.questions.length - 1 ? 'See results' : 'Next question';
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
      const status = this.attempt.answers[index] == null ? 'Skipped' : correct ? 'Correct' : 'Missed';
      summary.textContent = `${status} · ${question.content.querySelector('h2')!.textContent}`;
      const feedback = question.content.querySelector('[data-feedback]')!;
      detail.append(summary, feedback.querySelector('[data-expected]')!.cloneNode(true),
        feedback.querySelector('[data-explanation]')!.cloneNode(true));
      item.append(detail);
      recap.append(item);
    });
    const skipped = this.questions.filter((_, i) => this.attempt.answers[i] == null).length;
    this.stage.querySelector('[data-score]')!.textContent = `${score} of ${this.questions.length} correct${skipped ? ` · ${skipped} skipped` : ''}`;
    this.stage.querySelector('[data-retry]')!.addEventListener('click', () => this.restartQuiz());
  }
}

customElements.define('kalm-quiz', KalmQuiz);

function updateQuizDirectory() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-quiz-link]')) {
    const status = link.querySelector<HTMLElement>('[data-quiz-status]')!;
    const length = Number(link.dataset.length);
    const attempt = readAttempt(link.pathname, link.dataset.quizLink!, length);
    const answered = attempt?.answers.filter(answer => answer != null).length ?? 0;
    status.hidden = !answered && !attempt?.index && !attempt?.drafts.some(draft => draft?.length);
    if (attempt) {
      status.textContent = attempt.index === length
        ? 'Results' : `Resume · ${answered}/${length} answered`;
    }
  }
}

updateQuizDirectory();
window.addEventListener('pageshow', updateQuizDirectory);

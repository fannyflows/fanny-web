/**
 * Fanny ask / confirm dialogs. Matches Flutter `HumanPrompt`: an in-app
 * dialog, not `window.prompt` / `window.confirm`. Barrier tap dismisses.
 */

type AskInfo = {
  message: string;
  title?: string;
  hint?: string;
  initial?: string;
};

type ConfirmInfo = {
  message: string;
  title?: string;
  yes?: string;
  no?: string;
};

function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.className = 'fanny-prompt';
  host.dataset.testid = 'fannyPrompt';
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

export function askPrompt(info: AskInfo): Promise<string | null> {
  return new Promise((resolve) => {
    const title = info.title?.trim() || 'Fanny';
    const host = mount(`
      <div class="fanny-prompt-card" role="dialog" aria-modal="true">
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(info.message)}</p>
        <input data-testid="fannyAskField" value="${escapeHtml(info.initial ?? '')}" placeholder="${escapeHtml(info.hint ?? '')}" autocapitalize="sentences" enterkeyhint="done" />
        <div class="row">
          <button type="button" data-prompt="cancel">Cancel</button>
          <button type="button" class="primary" data-prompt="continue">Continue</button>
        </div>
      </div>`);
    const field = host.querySelector('input') as HTMLInputElement;
    field.focus();
    const finish = (value: string | null) => {
      host.remove();
      resolve(value);
    };
    host.addEventListener('click', (event) => {
      if (event.target === host) finish(null);
    });
    host
      .querySelector('[data-prompt="cancel"]')
      ?.addEventListener('click', () => {
        finish(null);
      });
    host
      .querySelector('[data-prompt="continue"]')
      ?.addEventListener('click', () => {
        finish(field.value.trim());
      });
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') finish(field.value.trim());
      if (event.key === 'Escape') finish(null);
    });
  });
}

export function confirmPrompt(info: ConfirmInfo): Promise<boolean> {
  return new Promise((resolve) => {
    const title = info.title?.trim() || 'Check this';
    const host = mount(`
      <div class="fanny-prompt-card" role="dialog" aria-modal="true">
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(info.message)}</p>
        <div class="row">
          <button type="button" data-prompt="no">${escapeHtml(info.no?.trim() || 'No')}</button>
          <button type="button" class="primary" data-prompt="yes">${escapeHtml(info.yes?.trim() || 'Yes')}</button>
        </div>
      </div>`);
    const finish = (value: boolean) => {
      host.remove();
      resolve(value);
    };
    host.addEventListener('click', (event) => {
      if (event.target === host) finish(false);
    });
    host
      .querySelector('[data-prompt="no"]')
      ?.addEventListener('click', () => finish(false));
    host
      .querySelector('[data-prompt="yes"]')
      ?.addEventListener('click', () => finish(true));
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

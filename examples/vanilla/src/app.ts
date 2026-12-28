export type Note = { id: string; title: string; body: string };

const NOTES: Note[] = [
  {
    id: 'alpha',
    title: 'Alpha',
    body: 'First note in the sample list.',
  },
  {
    id: 'beta',
    title: 'Beta',
    body: 'Second note in the sample list.',
  },
];

type View = 'login' | 'list' | 'detail';

export function mountApp(root: HTMLElement): void {
  let view: View = 'login';
  let selected: Note | undefined;
  let signedInAs = '';

  const render = (): void => {
    root.replaceChildren();
    if (view === 'login') root.append(loginView());
    else if (view === 'list') root.append(listView());
    else root.append(detailView());
  };

  const loginView = (): HTMLElement => {
    const wrap = document.createElement('section');
    wrap.innerHTML = `
      <h1>Notes</h1>
      <p class="lead">Sign in to open the sample list.</p>
      <form data-testid="login-form">
        <label>Email
          <input data-testid="email" name="email" type="email" autocomplete="username" />
        </label>
        <label>Password
          <input data-testid="password" name="password" type="password" autocomplete="current-password" />
        </label>
        <p class="error" data-testid="login-error" hidden></p>
        <button data-testid="sign-in" type="submit">Sign in</button>
      </form>
    `;
    const form = wrap.querySelector('form')!;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const email = (
        wrap.querySelector('[data-testid="email"]') as HTMLInputElement
      ).value.trim();
      const password = (
        wrap.querySelector('[data-testid="password"]') as HTMLInputElement
      ).value;
      const error = wrap.querySelector(
        '[data-testid="login-error"]',
      ) as HTMLElement;
      if (!email || !password) {
        error.hidden = false;
        error.textContent = 'Email and password are required';
        return;
      }
      error.hidden = true;
      error.textContent = '';
      signedInAs = email;
      view = 'list';
      render();
    });
    return wrap;
  };

  const listView = (): HTMLElement => {
    const wrap = document.createElement('section');
    wrap.innerHTML = `
      <h1>Notes</h1>
      <p class="lead" data-testid="greeting">Hello, ${signedInAs}</p>
      <ul data-testid="note-list"></ul>
      <div class="toolbar">
        <button data-testid="sign-out" type="button">Sign out</button>
      </div>
    `;
    const list = wrap.querySelector('[data-testid="note-list"]')!;
    for (const note of NOTES) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'item';
      item.dataset.testid = `note-${note.id}`;
      item.textContent = note.title;
      item.addEventListener('click', () => {
        selected = note;
        view = 'detail';
        render();
      });
      list.append(item);
    }
    wrap
      .querySelector('[data-testid="sign-out"]')!
      .addEventListener('click', () => {
        signedInAs = '';
        selected = undefined;
        view = 'login';
        render();
      });
    return wrap;
  };

  const detailView = (): HTMLElement => {
    const note = selected!;
    const wrap = document.createElement('section');
    wrap.innerHTML = `
      <h1 data-testid="detail-title">${note.title}</h1>
      <p data-testid="detail-body">${note.body}</p>
      <div class="toolbar">
        <button data-testid="back-to-list" type="button">Back to list</button>
      </div>
    `;
    wrap
      .querySelector('[data-testid="back-to-list"]')!
      .addEventListener('click', () => {
        view = 'list';
        render();
      });
    return wrap;
  };

  render();
}

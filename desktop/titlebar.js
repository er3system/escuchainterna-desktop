const menus = document.getElementById('menus');
const title = document.getElementById('title');
let labels = [];

function render(state) {
  const root = document.documentElement;
  const { appearance } = state;
  for (const [name, value] of [['--bar', appearance.bar], ['--surface', appearance.surface], ['--ink', appearance.ink], ['--ink-soft', appearance.inkSoft],
    ['--line', appearance.line], ['--accent', appearance.accent], ['--buttons', `${state.buttonsWidth}px`]]) root.style.setProperty(name, value);
  root.dataset.theme = appearance.dark ? 'dark' : 'light';
  root.toggleAttribute('data-inactive', !state.focused);
  title.textContent = state.title;
  if (state.menuBar) { root.lang = state.menuBar.language; menus.setAttribute('aria-label', state.menuBar.label); }
  if (state.menus.join('\n') !== labels.join('\n')) {
    labels = state.menus;
    menus.replaceChildren(...labels.map((label, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.index = String(index);
      button.setAttribute('aria-haspopup', 'menu');
      return button;
    }));
  }
  for (const button of menus.children) button.setAttribute('aria-expanded', String(Number(button.dataset.index) === state.openMenu));
}

// El menú se despliega justo debajo de su botón; lo dibuja Windows.
function open(button) { window.titleBar.openMenu(Number(button.dataset.index), Math.round(button.getBoundingClientRect().left)); }

menus.addEventListener('pointerdown', event => {
  const button = event.target.closest('button');
  if (!button || event.button !== 0) return;
  event.preventDefault(); // el foco se queda en la consulta
  open(button);
});
menus.addEventListener('keydown', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const all = [...menus.children];
  const index = all.indexOf(button);
  if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') { event.preventDefault(); open(button); }
  else if (event.key === 'ArrowRight') all[(index + 1) % all.length].focus();
  else if (event.key === 'ArrowLeft') all[(index - 1 + all.length) % all.length].focus();
  else if (event.key === 'Escape') window.titleBar.release();
});
window.titleBar.onState(render);
window.titleBar.onOpen(index => { const button = menus.children[index]; if (button) open(button); });
window.titleBar.ready();

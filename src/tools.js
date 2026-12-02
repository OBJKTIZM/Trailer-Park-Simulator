// The dev tools share one server: the yard, the map, the library and the ground
// tuner. Together they are the main app.
// A small switcher in the top left corner of each moves between them, keeping one tab per
// tool so switching never reloads one (and never loses unsaved map changes).
// With Follow on, picking a piece in the map or the library picks it in the other.

const TOOLS = {
  yard: { label: 'Yard', path: '/', paths: ['/', '/index.html'], target: 'entropy-yard' },
  map: { label: 'Map', path: '/map.html', paths: ['/map.html'], target: 'entropy-map' },
  library: { label: 'Library', path: '/library.html', paths: ['/library.html'], target: 'entropy-library' },
  ground: { label: 'Ground', path: '/ground.html', paths: ['/ground.html'], target: 'entropy-ground' },
};

// ---------------------------------------------------------------- switching

// Bring up a tool's tab, opening it if there isn't one. A hash (a piece to show)
// is handed over without reloading the tab.
export function openTool(id, hash = '') {
  const tool = TOOLS[id];
  const url = tool.path + (hash ? `#${encodeURI(hash)}` : '');
  const tab = window.open('', tool.target);
  if (!tab) {
    location.href = url;
    return;
  }
  let there = false;
  try {
    there = tool.paths.includes(tab.location.pathname) && tab.location.origin === location.origin;
  } catch {
    there = false;
  }
  if (!there) tab.location.href = url;
  else if (hash) tab.location.hash = encodeURI(hash);
  tab.focus();
}

// ---------------------------------------------------------------- following

const FOLLOW_KEY = 'entropy.follow';
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('entropy-tools') : null;
let me = null;

export const follow = {
  get on() {
    return localStorage.getItem(FOLLOW_KEY) !== 'off';
  },
  set on(value) {
    localStorage.setItem(FOLLOW_KEY, value ? 'on' : 'off');
  },
  // piece: an asset's name
  send(piece) {
    if (channel && this.on && piece) channel.postMessage({ from: me, piece });
  },
  listen(fn) {
    channel?.addEventListener('message', (ev) => {
      if (this.on && ev.data.piece && ev.data.from !== me) fn(ev.data.piece);
    });
  },
};

// ---------------------------------------------------------------- the switcher

// It is in the top left corner of every tool, the same size and in the same place, so
// it stays put under the pointer from one to the next. The map and the library keep
// the strip it is in, down to --top, clear for it.
const STYLE = `
.tools { --pill: rgba(24, 22, 19, 0.78); --ring: rgba(255, 255, 255, 0.08); --text: #a59c8e; --strong: #f0ebe2; --here: rgba(255, 255, 255, 0.16); --on: #ffb23f;
  position: fixed; left: 12px; top: 8px; z-index: 20; display: flex; gap: 6px; font: 12px/16px system-ui, sans-serif; -webkit-font-smoothing: antialiased; user-select: none; -webkit-user-select: none; }
.tools.light { --pill: rgba(255, 255, 255, 0.62); --ring: rgba(0, 0, 0, 0.06); --text: rgba(43, 39, 32, 0.62); --strong: #2b2720; --here: #fff; --on: #9a5b00; }
.tools > * { box-sizing: border-box; display: flex; align-items: center; gap: 2px; height: 32px; padding: 3px; border-radius: 999px;
  background: var(--pill); box-shadow: inset 0 0 0 1px var(--ring); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
.tools a, .tools button { box-sizing: border-box; display: block; min-width: 0; height: 26px; margin: 0; padding: 5px 11px; border: 0; border-radius: 999px;
  background: none; color: var(--text); font: inherit; text-decoration: none; white-space: nowrap; cursor: pointer; }
.tools a:hover, .tools button:hover { color: var(--strong); }
.tools a[aria-current='page'] { background: var(--here); color: var(--strong); cursor: default; }
.tools.light a[aria-current='page'] { box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08); }
.tools button[aria-pressed='true'] { color: var(--on); }
.tools a:focus-visible, .tools button:focus-visible { outline: 2px solid var(--strong); outline-offset: 1px; }
@media (max-width: 640px) { .tools .word { display: none; } }
`;

// current: 'yard' | 'map' | 'library' | 'ground'. Follow is beside it where there are pieces to
// pick.
export function mountSwitcher(current, { light = false, followToggle = false } = {}) {
  me = current;
  window.name = TOOLS[current].target; // so the other tools find this tab again
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);

  const bar = document.createElement('nav');
  bar.className = `tools${light ? ' light' : ''}`;
  bar.setAttribute('aria-label', 'Tools');
  const pages = document.createElement('div');
  bar.append(pages);
  for (const [id, tool] of Object.entries(TOOLS)) {
    const a = document.createElement('a');
    a.textContent = tool.label;
    a.href = tool.path;
    if (id === current) {
      a.setAttribute('aria-current', 'page');
      a.addEventListener('click', (ev) => ev.preventDefault());
    } else {
      a.title = `Switch to the ${tool.label.toLowerCase()} tab`;
      a.addEventListener('click', (ev) => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey) return; // let the browser open a new tab
        ev.preventDefault();
        openTool(id);
      });
    }
    pages.append(a);
  }
  if (followToggle) {
    const beside = document.createElement('div');
    const toggle = document.createElement('button');
    toggle.innerHTML = '⇄<span class="word"> Follow</span>';
    toggle.setAttribute('aria-label', 'Follow');
    toggle.title = 'Picking a piece in the map or the library picks it in the other';
    const show = () => toggle.setAttribute('aria-pressed', String(follow.on));
    toggle.addEventListener('click', () => {
      follow.on = !follow.on;
      show();
    });
    window.addEventListener('storage', (ev) => ev.key === FOLLOW_KEY && show());
    show();
    beside.append(toggle);
    bar.append(beside);
  }
  document.body.prepend(bar);
}

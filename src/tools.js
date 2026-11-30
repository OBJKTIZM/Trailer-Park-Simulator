// The dev tools share one server: the yard, the map and the library. Together
// they are the main app.
// A small switcher at the top of each moves between them, keeping one tab per
// tool so switching never reloads one (and never loses unsaved map changes).
// With Follow on, picking a piece in the map or the library picks it in the other.

const TOOLS = {
  yard: { label: 'Yard', path: '/', paths: ['/', '/index.html'], target: 'entropy-yard' },
  map: { label: 'Map', path: '/map.html', paths: ['/map.html'], target: 'entropy-map' },
  library: { label: 'Library', path: '/library.html', paths: ['/library.html'], target: 'entropy-library' },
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

const STYLE = `
.tools { position: fixed; top: 12px; z-index: 20; transform: translateX(-50%); display: flex; align-items: center; gap: 2px;
  padding: 3px; border-radius: 999px; font: 12px/1 system-ui, sans-serif; user-select: none;
  background: rgba(24, 22, 19, 0.78); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
.tools a, .tools button { padding: 6px 11px; border: 0; border-radius: 999px; background: none; color: #a59c8e; font: inherit; text-decoration: none; cursor: pointer; }
.tools a:hover, .tools button:hover { color: #f0ebe2; }
.tools a[aria-current='page'] { background: rgba(255, 255, 255, 0.14); color: #f0ebe2; cursor: default; }
.tools .sep { width: 1px; height: 14px; margin: 0 4px; background: rgba(255, 255, 255, 0.16); }
.tools button[aria-pressed='true'] { color: #ffb23f; }
.tools.light { background: rgba(255, 255, 255, 0.55); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.06); }
.tools.light a, .tools.light button { color: rgba(43, 39, 32, 0.5); }
.tools.light a:hover, .tools.light button:hover { color: #2b2720; }
.tools.light a[aria-current='page'] { background: #fff; color: #2b2720; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08); }
.tools.light .sep { background: rgba(0, 0, 0, 0.12); }
.tools.light button[aria-pressed='true'] { color: #b06a00; }
`;

// current: 'yard' | 'map' | 'library'. centre: a CSS length for where the
// switcher's middle goes, so it sits over the open part of the page.
export function mountSwitcher(current, { light = false, centre = '50%', followToggle = false } = {}) {
  me = current;
  window.name = TOOLS[current].target; // so the other tools find this tab again
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);

  const bar = document.createElement('nav');
  bar.className = `tools${light ? ' light' : ''}`;
  bar.style.left = centre;
  bar.setAttribute('aria-label', 'Tools');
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
    bar.append(a);
  }
  if (followToggle) {
    const sep = document.createElement('span');
    sep.className = 'sep';
    const toggle = document.createElement('button');
    toggle.textContent = '⇄ Follow';
    toggle.title = 'Picking a piece in the map or the library picks it in the other';
    const show = () => toggle.setAttribute('aria-pressed', String(follow.on));
    toggle.addEventListener('click', () => {
      follow.on = !follow.on;
      show();
    });
    window.addEventListener('storage', (ev) => ev.key === FOLLOW_KEY && show());
    show();
    bar.append(sep, toggle);
  }
  document.body.append(bar);
  return bar;
}

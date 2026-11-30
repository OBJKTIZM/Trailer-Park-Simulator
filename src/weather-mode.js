// Which weathering the pieces get, settled once as the page loads:
//   normally      clean print, and the shared layer over it (weather-layer.js)
//   ?weather=old  painted into each piece's textures, then aged by aging.js
// The layout map draws its pieces without ageing them, and the benches compare
// against the old way, so those pages keep it.
const OLD_PAGES = ['/layout.html', '/weather-bench.html', '/rust-bench.html'];
const asked = new URLSearchParams(location.search).get('weather');
export const NEW_WEATHER = asked ? asked !== 'old' : !OLD_PAGES.includes(location.pathname);

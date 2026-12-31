// Opens the map. Browsers may keep old copies of some files for a while after the site changes, and
// old and new ones don't work together, so this checks every file is current before using any.
const FILES = ['camera', 'finds', 'ground', 'main', 'pace', 'places', 'puffs', 'quips', 'renderer', 'shaders', 'shapes', 'sky', 'sound', 'telescopes', 'turtle'];
const loading = () => document.body.className === 'loading';
function stuck() {
  if (!loading()) return;
  document.getElementById('why').textContent = 'Part of the map didn’t load. Reload the page to try again.';
  document.body.className = 'failed';
  document.getElementById('broken').hidden = false;
}
addEventListener('error', e => { if (e.filename?.startsWith(location.origin)) stuck(); });   // not a browser extension's
setTimeout(() => { if (loading()) document.getElementById('text').textContent = 'Still loading. If nothing happens, reload the page.'; }, 15000);

const current = f => fetch(`js/${f}.js`, { cache: 'no-cache', signal: AbortSignal.timeout?.(8000) }).then(r => r.blob()).catch(() => {});
Promise.all(FILES.map(current)).then(() => {
  const map = document.createElement('script');
  map.type = 'module';
  map.src = 'js/main.js';
  map.onerror = stuck;
  document.head.append(map);
});

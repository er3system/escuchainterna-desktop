const query = new URLSearchParams(location.search);
const get = id => document.getElementById(id);
document.documentElement.lang = query.get('lang') === 'en' ? 'en' : 'es';
document.title = query.get('title') || document.title;
for (const id of ['version', 'lead', 'where', 'close', 'folder']) get(id).textContent = query.get(id) ?? '';
get('folder').addEventListener('click', () => window.cloudWindow.send('folder'));
get('form').addEventListener('submit', event => { event.preventDefault(); window.cloudWindow.send('cancel'); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') window.cloudWindow.send('cancel'); });

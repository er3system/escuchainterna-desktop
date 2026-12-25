const query = new URLSearchParams(location.search);
document.documentElement.lang = query.get('lang') === 'en' ? 'en' : 'es';
document.getElementById('message').textContent = query.get('message') ?? '';
const skip = document.getElementById('skip');
skip.textContent = query.get('button') ?? '';
skip.hidden = !skip.textContent;
skip.addEventListener('click', () => { skip.disabled = true; window.cloudWindow.send('skip'); });

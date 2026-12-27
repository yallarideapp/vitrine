// The shop as an app: it opens without a connection, and never holds back an update.
// Several shops share this web address, so only stores whose names start with "vitrine-" are touched.
const SHELL = 'vitrine-shell-1';
const PHOTOS = 'vitrine-photos-1';
const PHOTO_LIMIT = 220;
const HOME = new URL('./', self.registration.scope).href;
const BRAND = ['assets/brand/name.svg', 'assets/brand/name-gold.svg', 'assets/brand/logo-gold.svg', 'assets/brand/favicon.svg', 'assets/brand/app-192.png'];
const NO_PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="#eef5f2" d="M0 0h10v10H0z"/></svg>';

const good = (answer) => answer && answer.ok && answer.type === 'basic';

// The page names its own styles and scripts, with their versions, so nothing here has to be changed at the next build.
// They are kept first and the page last: a kept page always finds the parts it asks for.
async function keepPage(answer) {
  const shell = await caches.open(SHELL);
  const text = await answer.clone().text();
  const parts = [...text.matchAll(/(?:src|href)="([^"#:]+\.(?:js|css)(?:\?[^"]*)?)"/g)].map((m) => new URL(m[1], HOME).href);
  for (const href of parts) if (!await shell.match(href)) await shell.add(href);
  await shell.put(HOME, answer);
  for (const old of await shell.keys()) if (/\.(?:js|css)$/.test(new URL(old.url).pathname) && !parts.includes(old.url)) await shell.delete(old);
}

async function fillShell() {
  const shell = await caches.open(SHELL);
  await shell.addAll(BRAND.map((path) => new URL(path, HOME).href));
  const page = await fetch(HOME, { cache: 'no-cache' });
  if (!good(page)) throw new Error('no page');
  await keepPage(page);
}

self.addEventListener('install', (event) => {
  event.waitUntil(fillShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('vitrine-') && name !== SHELL && name !== PHOTOS) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

// The page: the newest one, or the kept one after four seconds or without a connection.
async function page(event) {
  const shell = await caches.open(SHELL);
  const fresh = fetch(HOME, { cache: 'no-cache' });
  event.waitUntil(fresh.then((answer) => good(answer) && keepPage(answer.clone())).catch(() => {}));
  const kept = await shell.match(HOME);
  if (!kept) return fresh;
  const late = new Promise((done) => setTimeout(done, 4000, null));
  const answer = await Promise.race([fresh, late]).catch(() => null);
  return good(answer) ? answer : kept;
}

// Styles and scripts carry their version in the address, so the kept copy is the right one.
const part = async (request) => await (await caches.open(SHELL)).match(request.url) || fetch(request);

// Photos: the kept one at once, and a newer one is fetched behind it for the next visit.
async function photo(event) {
  const { request } = event;
  const store = await caches.open(PHOTOS);
  const kept = await store.match(request.url) || await (await caches.open(SHELL)).match(request.url);
  const fresh = fetch(request).then(async (answer) => {
    if (good(answer)) {
      await store.put(request.url, answer.clone());
      const all = await store.keys();
      for (const old of all.slice(0, Math.max(0, all.length - PHOTO_LIMIT))) await store.delete(old);
    }
    return answer;
  });
  if (kept) { event.waitUntil(fresh.catch(() => {})); return kept; }
  return fresh.catch(() => new Response(NO_PHOTO, { headers: { 'content-type': 'image/svg+xml' } }));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(HOME)) return;
  const path = url.href.slice(HOME.length).split(/[?#]/)[0];
  if (path.startsWith('admin/') || path === 'sw.js') return; // the admin panel always comes from the network
  if (request.mode === 'navigate') { if (path === '' || path === 'index.html') event.respondWith(page(event)); return; }
  if (/\.(?:js|css)$/.test(path)) event.respondWith(part(request));
  else if (/\.(?:webp|png|jpe?g|svg)$/.test(path)) event.respondWith(photo(event));
});

// Photos already on the screen before this helper took over are kept as well.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'keep' || !Array.isArray(event.data.photos)) return;
  event.waitUntil((async () => {
    const store = await caches.open(PHOTOS);
    for (const href of event.data.photos.slice(0, 80)) {
      if (typeof href !== 'string' || !href.startsWith(HOME) || await store.match(href)) continue;
      const answer = await fetch(href).catch(() => null);
      if (good(answer)) await store.put(href, answer);
    }
  })());
});

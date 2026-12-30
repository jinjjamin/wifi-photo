// 한 번 열어 두면 인터넷이 없는 곳에서도 쓸 수 있게 모든 파일을 저장한다. 파일을 바꾸면 버전을 올릴 것.
const CACHE = 'wifi-photo-2';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'parser.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png',
  'vendor/tesseract.min.js', 'vendor/worker.min.js', 'vendor/jsQR.js', 'vendor/qrcode.js',
  'vendor/tesseract-core-lstm.wasm.js', 'vendor/tesseract-core-simd-lstm.wasm.js',
  'vendor/Pretendard-Medium.woff2', 'vendor/Pretendard-Bold.woff2',
  'vendor/kor.traineddata.gz', 'vendor/eng.traineddata.gz'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(n => n.startsWith('wifi-photo-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET') e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});

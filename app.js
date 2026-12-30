const $ = id => document.getElementById(id);
const say = t => { $('status').textContent = t; };
const step = n => { $('steps').dataset.step = n; }; // 1 사진, 2 확인, 3 연결, error 못 읽음
let seq = 0, workerPromise, current = {};

function getWorker() {
  if (!workerPromise) {
    const base = new URL('vendor/', location.href).href;
    workerPromise = Tesseract.createWorker(['kor', 'eng'], 1, {
      workerPath: base + 'worker.min.js', corePath: base.slice(0, -1), langPath: base.slice(0, -1), workerBlobURL: false,
    });
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

function draw(img, max) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, c.width, c.height);
  return [c, x];
}

async function analyze(file) {
  const mine = ++seq;
  $('form').hidden = true;
  say('사진을 읽는 중이에요…');
  step(2);
  const img = $('preview');
  if (img.src) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(file);
  img.hidden = false;
  try {
    await img.decode();
  } catch {
    if (mine === seq) { img.hidden = true; step('error'); say('이 사진을 열 수 없어요. 다른 사진을 골라 주세요.'); }
    return;
  }
  try {
    const [qc, qx] = draw(img, 1200);
    const code = jsQR(qx.getImageData(0, 0, qc.width, qc.height).data, qc.width, qc.height);
    const qr = code && WifiParser.parseQr(code.data);
    if (qr) { if (mine === seq) show(qr); return; }
    const worker = await getWorker();
    const { data } = await worker.recognize(draw(img, 2000)[0]);
    if (mine !== seq) return;
    const lines = data.lines.filter(l => l.text.trim()).map(l => ({ text: l.text, left: l.bbox.x0, top: l.bbox.y0, bottom: l.bbox.y1 }));
    show(WifiParser.parse(WifiParser.toRows(lines)));
  } catch (e) {
    console.error(e);
    if (mine === seq) step('error'), say('글자를 읽지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.');
  }
}

function show(r) {
  current = r;
  $('ssid').value = r.ssid;
  $('password').value = r.password;
  $('form').hidden = false;
  if (!r.ssid && !r.password) step('error');
  refresh();
  const pw = r.open || r.password;
  say(r.fromQr ? 'QR 코드에서 와이파이 정보를 찾았어요.'
    : r.ssid && pw ? '찾았어요. 사진과 같은지 확인해 주세요.'
    : pw ? '비밀번호만 찾았어요. 와이파이 이름을 입력해 주세요.'
    : r.ssid ? '이름만 찾았어요. 비밀번호를 입력해 주세요.'
    : '와이파이 정보를 찾지 못했어요. 다시 찍거나 직접 입력해 주세요.');
}

function refresh() {
  const ssid = $('ssid').value.trim(), pw = $('password').value.trim();
  $('warning').hidden = Boolean(current.fromQr) || !WifiParser.hasConfusing(pw);
  $('copy').hidden = !pw;
  const ready = ssid && (pw ? pw.length >= 8 : current.open);
  $('join').hidden = !ready;
  if (!ready) return;
  step(3);
  const same = current.fromQr && ssid === current.ssid && pw === current.password;
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const q = qrcode(0, 'M');
  q.addData(same ? current.raw : WifiParser.toQr(ssid, pw));
  q.make();
  $('qr').src = q.createDataURL(8, 32);
}

document.querySelectorAll('.file').forEach(i => i.addEventListener('change', () => {
  if (i.files[0]) analyze(i.files[0]);
  i.value = '';
}));
$('form').addEventListener('submit', e => e.preventDefault());
$('ssid').addEventListener('input', refresh);
$('password').addEventListener('input', refresh);
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('password').value.trim());
    say('비밀번호를 복사했어요. 설정 > Wi-Fi에서 붙여 넣으세요.');
  } catch {
    $('password').select();
    say('비밀번호를 길게 눌러 복사해 주세요.');
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

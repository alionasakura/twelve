// Each track is one left-to-right scan of the photo starting at 0.3 s,
// plus a 9 s tail that fades out.
const START = 0.3, TAIL = 9, INK = '#1c1c1c';
const BASE = new URL('.', document.currentScript.src).href;
const $ = id => document.getElementById(id);
const track = $('track'), pops = $('pops'), wave = $('wave');
let data = { wave: [], notes: [] }, today, list, cur;

// ---- drawing ----
function fit(c) {
  const d = Math.min(3, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const g = c.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  return [g, w, h];
}
const light = hex => { const n = parseInt(hex, 16); return (.3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255)) / 255; };

// Each circle sits on the square of the photo that made the note, in that square's colour.
function drawPops(t) {
  const [g, w, h] = fit(pops), LIFE = 3.2;
  if (!t || track.ended) return;
  for (const [at, x, y, hex] of data.notes) {
    const age = t - at;
    if (age < 0 || age > LIFE) continue;
    const k = age / LIFE, grow = 1 - Math.pow(1 - k, 3), a = Math.pow(1 - k, 1.4);
    g.beginPath(); g.arc(x * w, y * h, 3 + grow * w * .06, 0, 7);
    g.globalAlpha = a * .75; g.fillStyle = '#' + hex; g.fill();
    g.globalAlpha = a; g.lineWidth = 1.25; g.strokeStyle = light(hex) > .5 ? '#0b2233' : '#fff'; g.stroke();
  }
  g.globalAlpha = 1;
}
// Loudness of the track. Played is ink; still to come is a dotted line, like the calendar grid.
function drawWave(p) {
  const [g, w, h] = fit(wave), n = Math.floor(w / 3), src = data.wave;
  g.fillStyle = INK;
  for (let i = 0; i < n; i++) {
    const v = src.length ? src[Math.floor(i / n * src.length)] : 0;
    const done = i / n < p, bh = 2 + v * (h - 20);
    g.globalAlpha = done ? 1 : .28;
    g.fillRect(i * 3, (h - bh) / 2, 1, bh);
  }
  g.globalAlpha = 1;
}
function draw() {
  const t = track.currentTime, p = t / track.duration || 0;
  drawPops(t); drawWave(p);
  wave.setAttribute('aria-valuenow', Math.round(p * 100));
  if (!track.paused) requestAnimationFrame(draw);
}

// ---- playing ----
// fade the blurred copy away once the sharp photo is ready underneath
function reveal() {
  const src = $('photo').src;
  $('photo').decode().catch(() => {}).then(() => { if ($('photo').src === src) document.body.classList.add('seen'); });
}
function state() {
  document.body.classList.toggle('playing', !track.paused);
  if (!track.paused) { reveal(); $('note').textContent = ''; }
  $('play').setAttribute('aria-label', track.paused ? 'Play' : 'Pause');
  draw();
}
function failed(e) {
  state();
  if (e.name !== 'AbortError') $('note').textContent = 'The sound didn’t load. Try again.';
}
const toggle = () => track.paused ? track.play().catch(failed) : track.pause();
$('play').addEventListener('click', toggle);
document.querySelector('.photo').addEventListener('click', toggle);
['play', 'pause', 'ended'].forEach(e => track.addEventListener(e, state));
track.addEventListener('seeked', () => { if (track.paused) draw(); });
new ResizeObserver(draw).observe(wave);

function seek(p) { if (track.duration) track.currentTime = Math.min(.999, Math.max(0, p)) * track.duration; }
const at = e => seek((e.clientX - wave.getBoundingClientRect().left) / wave.clientWidth);
wave.addEventListener('pointerdown', e => { wave.setPointerCapture(e.pointerId); at(e); });
wave.addEventListener('pointermove', e => { if (wave.hasPointerCapture(e.pointerId)) at(e); });
wave.addEventListener('keydown', e => {
  const d = { ArrowRight: 5, ArrowLeft: -5 }[e.key];
  if (d) { e.preventDefault(); seek((track.currentTime + d) / track.duration); }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
});

// ---- which month to show ----
// Months unlock on their 1st, by the phone's own date. Before the year starts
// it is January; after it ends everything is open. ?preview=5 acts as if it were May.
function monthNow() {
  const p = +new URLSearchParams(location.search).get('preview');
  if (p >= 1 && p <= 12) return { now: p, open: p };
  const d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1;
  return y < YEAR ? { now: 1, open: 1 } : y > YEAR ? { now: m, open: 12 } : { now: m, open: m };
}
function show(i) {
  cur = i;
  const m = list[i], dir = `${BASE}${m.name.toLowerCase()}/`;
  track.pause();
  document.body.classList.remove('seen', 'playing');
  document.title = $('name').textContent = m.name;
  $('note').textContent = '';
  $('blur').src = m.blur;
  $('photo').src = dir + 'photo.jpg';
  $('photo').alt = m.alt;
  track.src = dir + 'track.mp3';
  data = { wave: [], notes: [] };
  fetch(dir + 'data.json').then(r => r.json()).then(d => { if (cur === i) { data = d; draw(); } }).catch(() => {});
  document.body.classList.toggle('many', list.length > 1);
  $('prev').disabled = i === 0;
  $('next').disabled = i === list.length - 1;
  if ('mediaSession' in navigator)
    navigator.mediaSession.metadata = new MediaMetadata({
      title: m.name,
      artwork: [{ src: dir + 'photo.jpg', type: 'image/jpeg' }]
    });
}
function start() {
  today = monthNow();
  list = MONTHS.filter(m => m.n <= today.open);
  // the current month, or the latest one before it that is ready
  show(Math.max(0, list.findLastIndex(m => m.n <= today.now)));
}
$('prev').addEventListener('click', () => show(cur - 1));
$('next').addEventListener('click', () => show(cur + 1));
// a tab left open since last month catches up when it is looked at again
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && track.paused && monthNow().now !== today.now) start();
});
start();

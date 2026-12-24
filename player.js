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

// The line crossing the photo in time with the scan, fading at both ends.
function drawScan(g, w, h, t) {
  const p = (t - START) / (track.duration - TAIL);
  if (!(p >= 0)) return;
  const x = Math.min(1, p) * w, a = Math.max(0, 1 - Math.max(0, p - 1) * 60);
  if (!a) return;
  const fade = c => { const f = g.createLinearGradient(0, 0, 0, h); [[0, 0], [.14, 1], [.86, 1], [1, 0]].forEach(([o, k]) => f.addColorStop(o, `rgba(${c},${k})`)); return f; };
  // a faint dark glow keeps the white line readable on snow
  g.globalAlpha = a * .16; g.fillStyle = fade('10,25,38'); g.fillRect(x - 3, 0, 6, h);
  g.globalAlpha = a * .3; g.fillRect(x - 1.5, 0, 3, h);
  g.globalAlpha = a; g.fillStyle = fade('255,255,255'); g.fillRect(x - .75, 0, 1.5, h);
}
// Each circle sits on the square of the photo that made the note, in that square's colour.
function drawPops(t) {
  const [g, w, h] = fit(pops), LIFE = 3.2;
  if (!t || track.ended) return;
  drawScan(g, w, h, t);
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
// loudness of the track at time t, 0 to 1
function loud(t) {
  const v = data.wave, p = t / track.duration * v.length - .5;
  if (!v.length || !(p >= 0)) return 0;
  const i = Math.floor(p), f = p - i, a = v[i] || 0, b = v[i + 1] ?? a;
  return a + (b - a) * f;
}
// One line, like a string. It swells around the place the track has reached,
// moves with the loudness, and settles flat when paused.
let swell = 0, phase = 0;
function drawLine(p, dt) {
  const goal = track.paused ? 0 : .3 + .7 * loud(track.currentTime);
  swell += (goal - swell) * (1 - Math.exp(-dt * (track.paused ? 2.2 : 3)));
  phase += dt * (.6 + swell);
  const [g, w, h] = fit(wave), mid = h / 2, x0 = 4 + p * (w - 8), wide = Math.max(38, w * .2);
  const y = x => {
    const d = (x - x0) / wide, edge = Math.min(1, x / 24, (w - x) / 24), env = (Math.exp(-d * d) + .09) * edge * swell * (h / 2 - 5);
    return mid + env * (.62 * Math.sin(x * .085 - phase * 3.1) + .38 * Math.sin(x * .139 + phase * 2.3));
  };
  g.lineWidth = 1.25; g.strokeStyle = g.fillStyle = INK; g.lineJoin = 'round';
  for (const [from, to, a] of [[0, x0, 1], [x0, w, .32]]) {
    g.globalAlpha = a; g.beginPath(); g.moveTo(from, y(from));
    for (let x = from + 1.5; x < to; x += 1.5) g.lineTo(x, y(x));
    g.lineTo(to, y(to)); g.stroke();
  }
  g.globalAlpha = 1; g.beginPath(); g.arc(x0, y(x0), 3.5, 0, 7); g.fill();
}
// Patches of the photo's colours, drifting slowly. They breathe a little with the music.
// x, y, size and pace of each, in the order of the month's colours (most common first).
const PATCH = [[.05,.13,.46,1],[.97,.34,.42,-.8],[.1,.9,.5,.7],[.93,.86,.44,-1.1],[.62,.03,.36,.9],[.02,.56,.24,-1.3],[.8,.985,.22,1.2]];
// Ways for the patches to come and go. Add ?try to the address to compare them on the page.
let motion = 'now', glow = PATCH.map(() => 0), heard = 0;
const MOTION = {
  now: () => null,
  // each one fades in its place, one after another
  breathe: i => ({ a: .1 + .9 * Math.pow(.5 + .5 * Math.sin(fade * 6.283 / 9 - i * 3 * 6.283 / 7), 1.2) }),
  // each one fades away and comes back somewhere else
  travel: i => {
    const u = fade / 12 + i / 7 + 1, n = Math.floor(u);
    return { a: Math.pow(Math.sin((u - n) * Math.PI), 1.2), slot: (i + 3 * n) % 7, turn: n * 2.4 };
  },
  // each note lights the patch nearest to its square of the photo
  music: i => ({ a: Math.min(1, .1 + glow[i]) }),
};
function listen(dt) {
  const t = track.currentTime, sum = PATCH.map(() => 0);
  if (!track.paused && t > heard && t - heard < 1)
    for (const [at, x, y] of data.notes) if (at > heard && at <= t) {
      let best = 0, d = 9;
      PATCH.forEach(([px, py], i) => { const e = (px - x) ** 2 + (py - y) ** 2 + glow[i] * .5; if (e < d) { d = e; best = i; } });
      sum[best] = 1;
    }
  heard = t;
  glow = glow.map((g, i) => { if (sum[i]) rise[i] = 1; const up = rise[i] * (1 - Math.exp(-dt * 5)); rise[i] -= up; return (g + up * .95) * Math.exp(-dt / 1.7); });
}
const rise = PATCH.map(() => 0);
// clock moves the patches, fade makes them come and go. With Reduce Motion on, only the fading runs.
const still = matchMedia('(prefers-reduced-motion: reduce)');
let clock = 0, fade = 0;
function drawMist(dt) {
  const c = $('mist'), W = innerWidth, H = innerHeight, k = 150 / Math.max(W, H);
  const w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  fade += dt; if (!still.matches) clock += dt;
  // before the first play the opening cloud thins and thickens too
  $('blur').style.opacity = motion === 'now' || document.body.classList.contains('seen') ? '' : .76 + .24 * Math.cos(fade * 6.283 / 9);
  const g = c.getContext('2d'), unit = Math.min(w * 1.5, h);
  g.clearRect(0, 0, w, h);
  // on wide screens keep the patches gathered around the photo
  const span = Math.min(w, h * .95), left = (w - span) / 2;
  listen(dt);
  PATCH.forEach((own, i) => {
    const m = MOTION[motion](i) || { a: 1 }, [x, y, r, s] = m.slot === undefined ? own : PATCH[m.slot];
    if (m.a < .004) return;
    g.globalAlpha = m.a;
    const t = (m.turn || 0) + clock * .11 * s + i * 1.9;
    const cx = left + (x + .11 * Math.sin(t) + .05 * Math.sin(t * 2.3 + i)) * span, cy = (y + .075 * Math.cos(t * .8 + i)) * h;
    const R = r * unit * (.56 + .07 * Math.sin(t * 1.4) + .12 * swell), hex = '#' + list[cur].colours[i];
    g.save(); g.translate(cx, cy); g.rotate(t * .5); g.scale(1, .72 + .16 * Math.sin(t * 1.1 + i));
    const f = g.createRadialGradient(0, 0, 0, 0, 0, R);
    (motion === 'now' ? [[0, 'b0'], [.3, '94'], [.6, '40'], [.82, '10'], [1, '00']] : [[0, 'e6'], [.3, 'c4'], [.6, '58'], [.82, '16'], [1, '00']]).forEach(([o, a]) => f.addColorStop(o, hex + a));
    g.fillStyle = f; g.fillRect(-R, -R, 2 * R, 2 * R); g.restore();
  });
}
let last = 0, lastMist = 0;
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  const p = track.currentTime / track.duration || 0;
  drawPops(track.currentTime); drawLine(p, dt);
  if (now - lastMist > 32) { drawMist(Math.min(.1, (now - lastMist) / 1000)); lastMist = now; }
  const v = String(Math.round(p * 100));
  if (wave.getAttribute('aria-valuenow') !== v) wave.setAttribute('aria-valuenow', v);
  requestAnimationFrame(frame);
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
  $('play').textContent = track.paused ? 'play' : 'pause';
}
function failed(e) {
  state();
  if (e.name !== 'AbortError') $('note').textContent = 'The sound didn’t load. Try again.';
}
const toggle = () => track.paused ? track.play().catch(failed) : track.pause();
$('play').addEventListener('click', toggle);
document.querySelector('.photo').addEventListener('click', toggle);
['play', 'pause', 'ended'].forEach(e => track.addEventListener(e, state));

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
  $('play').textContent = 'play';
  document.title = $('name').textContent = m.name;
  $('note').textContent = '';
  $('blur').src = m.blur;
  $('photo').src = dir + 'photo.jpg';
  $('photo').alt = m.alt;
  track.src = dir + 'track.mp3?v=8';
  data = { wave: [], notes: [] };
  fetch(dir + 'data.json').then(r => r.json()).then(d => { if (cur === i) data = d; }).catch(() => {});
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
requestAnimationFrame(frame);

// ?try shows a row of words under the player for comparing the motions
if (new URLSearchParams(location.search).has('try')) {
  const row = document.createElement('div'); row.id = 'try';
  for (const k in MOTION) {
    const b = document.createElement('button'); b.textContent = k;
    b.setAttribute('aria-pressed', k === motion);
    b.addEventListener('click', () => { motion = k; for (const o of row.children) o.setAttribute('aria-pressed', o === b); });
    row.append(b);
  }
  document.body.append(row);
}

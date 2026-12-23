// The line crosses the photo in time with the notes: each track is one
// left-to-right scan starting at 0.3 s, plus a 9 s tail that fades out.
const BASE = new URL('.', document.currentScript.src).href;
const START = 0.3, TAIL = 9;
const $ = id => document.getElementById(id);
const track = $('track'), btn = $('play'), scan = $('scan'), photo = scan.parentElement;

function draw() {
  const p = (track.currentTime - START) / (track.duration - TAIL);
  scan.style.transform = `translateX(${Math.min(1, Math.max(0, p || 0)) * photo.clientWidth}px)`;
  scan.classList.toggle('on', track.currentTime > 0 && p < 1 && !track.ended);
  if (!track.paused) requestAnimationFrame(draw);
}
function state() {
  document.body.classList.toggle('playing', !track.paused);
  if (!track.paused) { reveal(); $('note').textContent = ''; }
  btn.setAttribute('aria-label', track.paused ? 'Play' : 'Pause');
  draw();
}
// fade the blurred copy away once the sharp photo is ready underneath
function reveal() {
  const src = $('photo').src;
  $('photo').decode().catch(() => {}).then(() => { if ($('photo').src === src) document.body.classList.add('seen'); });
}
function failed(e) {
  state();
  if (e.name !== 'AbortError') $('note').textContent = 'The sound didn’t load. Try again.';
}
const toggle = () => track.paused ? track.play().catch(failed) : track.pause();

btn.addEventListener('click', toggle);
photo.addEventListener('click', toggle);
['play', 'pause', 'ended'].forEach(e => track.addEventListener(e, state));
addEventListener('resize', draw);

// ---- which month to show ----
// Months unlock on their 1st, by the phone's own date. Before the year starts
// it is January; after it ends everything is open. ?preview=5 acts as if it were May.
function monthNow() {
  const p = +new URLSearchParams(location.search).get('preview');
  if (p >= 1 && p <= 12) return { now: p, open: p };
  const d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1;
  return y < YEAR ? { now: 1, open: 1 } : y > YEAR ? { now: m, open: 12 } : { now: m, open: m };
}
let today, list, cur;

function show(i) {
  cur = i;
  const m = list[i], dir = `${BASE}${m.name.toLowerCase()}/`;
  track.pause();
  document.body.classList.remove('seen', 'playing');
  document.body.style.setProperty('--bg', m.bg);
  document.body.style.setProperty('--ink', m.ink);
  document.documentElement.style.background = m.bg;
  document.querySelector('meta[name=theme-color]').content = m.bg;
  document.title = $('name').textContent = m.name;
  $('note').textContent = '';
  $('blur').src = m.blur;
  $('photo').src = dir + 'photo.jpg';
  $('photo').alt = m.alt;
  track.src = dir + 'track.mp3';
  scan.classList.remove('on');
  document.body.classList.toggle('many', list.length > 1);
  $('prev').disabled = i === 0;
  $('next').disabled = i === list.length - 1;
  if ('mediaSession' in navigator)
    navigator.mediaSession.metadata = new MediaMetadata({
      title: m.name,
      artwork: [{ src: new URL(dir + 'photo.jpg', location.href).href, type: 'image/jpeg' }]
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

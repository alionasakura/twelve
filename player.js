// The line crosses the photo in time with the notes: each track is one
// left-to-right scan starting at 0.3 s, plus a 9 s tail that fades out.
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
  if (!track.paused) { document.body.classList.add('seen'); $('note').textContent = ''; }
  btn.setAttribute('aria-label', track.paused ? 'Play' : 'Pause');
  draw();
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

if ('mediaSession' in navigator)
  navigator.mediaSession.metadata = new MediaMetadata({
    title: document.title,
    artwork: [{ src: new URL('photo.jpg', location.href).href, type: 'image/jpeg' }]
  });

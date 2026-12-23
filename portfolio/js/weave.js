/* A krama woven from a name. Each letter sets the width of one stripe, dark and light by turns, and the
   same threads run both ways, which is what makes a krama's check. */
const $ = (id) => document.getElementById(id);
const PX = 3;                                          // one thread on screen

function threads(name, stripes) {
  const half = [];
  [...(name.trim() || 'krama').toLowerCase()].forEach((ch, i) => { for (let n = 3 + (ch.codePointAt(0) * 7) % 8; n > 0; n--) half.push(i % 2 ? 1 : 0); });
  if ([...name.trim()].length % 2) for (let n = 0; n < 6; n++) half.push(1);
  while (half.length % 2) half.push(half.at(-1));
  for (const at of stripes) for (let n = 0; n < 2; n++) half[(at + n) % half.length] = 2;
  return [...half, ...half.slice().reverse()];         // mirrored, so the repeat has no seam
}

function tile(warp, colours) {
  const n = warp.length, c = document.createElement('canvas');
  c.width = c.height = n;
  const ctx = c.getContext('2d');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    ctx.fillStyle = colours[((x + y) & 3) < 2 ? warp[x] : warp[y]];   // two over, two under
    ctx.fillRect(x, y, 1, 1);
  }
  return c;
}

export function loom({ still, css }) {
  const input = $('k-name'), cloth = $('loom'), says = $('k-says');
  let stripes = [], warp, art, plain, woven = still ? 1 : 0, run = 0, seen = false;
  try { const s = JSON.parse(localStorage.getItem('krama')); if (s) { input.value = s.name; stripes = s.stripes; } } catch {}

  const paint = () => {
    const w = cloth.clientWidth, h = cloth.clientHeight, d = Math.min(devicePixelRatio || 1, 2), size = warp.length * PX;
    if (!w) return;
    if (cloth.width !== w * d) { cloth.width = w * d; cloth.height = h * d; }
    const c = cloth.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    c.imageSmoothingEnabled = false;
    const colours = ['#ede7da', '#45423c', css('--g')], done = Math.floor(h * woven / PX) * PX;
    for (let x = 0; x < w / PX; x++) { c.fillStyle = colours[warp[x % warp.length]]; c.fillRect(x * PX, done, 1, h - done); }   // bare warp threads
    c.save(); c.beginPath(); c.rect(0, 0, w, done); c.clip();
    for (let y = 0; y < done; y += size) for (let x = 0; x < w; x += size) c.drawImage(art, x, y, size, size);
    c.restore();
    if (woven < 1) {                                   // the shuttle, crossing once every few rows
      const t = woven * 22 % 2, x = (t < 1 ? t : 2 - t) * w;
      c.fillStyle = css('--gold'); c.beginPath(); c.ellipse(x, done + 3, 44, 7, 0, 0, 7); c.fill();
      c.fillRect(t < 1 ? 0 : x, done + 2, t < 1 ? x : w - x, 2);
    }
  };
  const weave = (from) => {
    cancelAnimationFrame(run);
    if (still || !seen) { if (still) woven = 1; paint(); return; }
    const start = performance.now() - from * 2600;
    const step = (t) => { woven = Math.min(Math.max((t - start) / 2600, 0), 1); paint(); if (woven < 1) run = requestAnimationFrame(step); };
    run = requestAnimationFrame(step);
  };
  const dress = (from = .25) => {
    warp = threads(input.value, stripes);
    art = tile(warp, ['#181613', '#fdfcfa', css('--g')]);
    plain = tile(warp, ['#1b1d1a', '#fbfbf8', '#1b1d1a']);
    document.documentElement.style.setProperty('--weave', `url(${art.toDataURL()})`);
    document.documentElement.style.setProperty('--sett', warp.length * PX + 'px');
    says.textContent = `${input.value.trim() || 'No name yet'}: a repeat of ${warp.length} threads each way${stripes.length ? `, with ${stripes.length} coloured ${stripes.length > 1 ? 'stripes' : 'stripe'}` : ''}. It now hangs behind the printer too.`;
    $('k-clear').setAttribute('aria-disabled', !stripes.length);
    weave(from);
  };
  const save = () => { try { localStorage.setItem('krama', JSON.stringify({ name: input.value, stripes })); } catch {} };
  const add = (at) => {
    if (stripes.length >= 6) { says.textContent = 'Six stripes is plenty. Clear them to start again.'; return; }
    stripes.push(at); dress(1); save();
  };
  input.addEventListener('input', () => { dress(); save(); });
  cloth.addEventListener('click', (e) => {
    const x = Math.floor((e.clientX - cloth.getBoundingClientRect().left) / PX) % warp.length;
    add(x < warp.length / 2 ? x : warp.length - 1 - x);
  });
  $('k-stripe').onclick = () => add(Math.floor(Math.random() * warp.length / 2));
  $('k-clear').onclick = () => { if (stripes.length) { stripes = []; dress(1); save(); } };
  new ResizeObserver(paint).observe(cloth);
  dress(0);
  new IntersectionObserver(([e], me) => { if (e.isIntersecting) { me.disconnect(); seen = true; weave(0); } }, { threshold: .25 }).observe(cloth);
  return { recolour: () => dress(1), edge: () => plain };
}

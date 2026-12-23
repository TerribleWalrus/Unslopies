/* The cover from srunlyheang.me, ported from its React components:
   cursor-driven-particle-typography.tsx, ParticleHero.tsx and visibleRaf.ts. The hover sound is left out. */
import { three } from './three.js';

// Runs a frame loop only while the element is on screen.
function whileVisible(node, frame) {
  let id = 0;
  const loop = () => { id = requestAnimationFrame(loop); frame(); };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { if (!id) loop(); } else { cancelAnimationFrame(id); id = 0; }
  }).observe(node);
}

// Text as a cloud of particles that scatter away from the cursor and spring back.
async function particleText(host, still) {
  let text = host.textContent;
  const names = [text, host.dataset.km], canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  canvas.setAttribute('aria-hidden', 'true');
  let dots = new Float32Array(0), count = 0, color, dpr, gap, radius;                 // x, y, home x, home y, vx, vy
  const build = (fly = false) => {
    const s = getComputedStyle(host), size = parseFloat(s.fontSize), latin = `${s.fontStyle} ${s.fontWeight} ${size}px ${s.fontFamily}`, khmer = `400 ${size * .92}px Koulen, "Noto Sans Khmer", sans-serif`;
    const font = text === host.dataset.km ? khmer : latin;
    color = s.color; dpr = Math.min(devicePixelRatio || 1, 2);
    ctx.font = latin;
    let w = ctx.measureText(names[0]).width;
    if (names[1]) { ctx.font = khmer; w = Math.max(w, ctx.measureText(names[1]).width); }
    w = Math.ceil(w + size * .4);
    const h = Math.ceil(size * (names[1] ? 1.5 : 1.3));
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2);
    if (still) return;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data, step = Math.max(1, Math.round(Math.max(1, size / 30) * dpr)), found = [];
    gap = step / dpr; radius = Math.max(30, size * .45);
    // Every pixel of a cell is tested, so Playfair's hairlines are never missed.
    for (let y = 0; y < canvas.height; y += step) for (let x = 0; x < canvas.width; x += step) {
      let inked = false;
      for (let sy = y; sy < Math.min(y + step, canvas.height) && !inked; sy++)
        for (let sx = x; sx < Math.min(x + step, canvas.width); sx++) if (data[(sy * canvas.width + sx) * 4 + 3] > 60) { inked = true; break; }
      if (inked) found.push(x / dpr, y / dpr);
    }
    const old = dots, had = count;
    count = found.length / 2;
    dots = new Float32Array(count * 6);
    // When the name changes script, every particle flies from its old letter to its new one.
    for (let i = 0; i < count; i++) {
      const hx = found[i * 2], hy = found[i * 2 + 1], o = Math.floor(i * had / count) * 6;
      dots.set(fly && had ? [old[o], old[o + 1], hx, hy, (Math.random() - .5) * 26, (Math.random() - .5) * 26] : [hx, hy, hx, hy, 0, 0], i * 6);
    }
  };
  const s = getComputedStyle(host);
  await Promise.race([document.fonts.load(`${s.fontStyle} ${s.fontWeight} 40px ${s.fontFamily}`, text), new Promise((r) => setTimeout(r, 2000))]).catch(() => {});
  if (names[1]) await Promise.race([document.fonts.load('400 40px Koulen', names[1]), new Promise((r) => setTimeout(r, 2000))]).catch(() => {});
  build();
  host.append(canvas); host.classList.add('drawn');
  if (names[1]) {
    const b = document.createElement('button');
    const name = () => { b.title = b.ariaLabel = text === names[0] ? 'Write my name in Khmer' : 'Write my name in English'; };
    b.type = 'button'; name();
    b.onclick = () => { text = names[text === names[0] ? 1 : 0]; name(); build(true); };
    host.after(b);
  }
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; build(); } });
  if (still) return;
  const at = { x: -9999, y: -9999 };
  addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); at.x = e.clientX - r.left; at.y = e.clientY - r.top; });
  const away = () => { at.x = at.y = -9999; };
  document.documentElement.addEventListener('pointerleave', away);
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') away(); });
  addEventListener('pointercancel', away);
  whileVisible(canvas, () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    for (let b = 0; b < count * 6; b += 6) {
      const dx = dots[b] - at.x, dy = dots[b + 1] - at.y, d = Math.hypot(dx, dy) || .0001, push = d < radius ? ((radius - d) / radius) * 2.6 : 0;
      const vx = (dots[b + 4] + (dx / d) * push + (dots[b + 2] - dots[b]) * .06) * .86, vy = (dots[b + 5] + (dy / d) * push + (dots[b + 3] - dots[b + 1]) * .06) * .86;
      dots[b] += vx; dots[b + 1] += vy; dots[b + 4] = vx; dots[b + 5] = vy;
      ctx.fillRect(dots[b], dots[b + 1], gap, gap);
    }
  });
}

// The gold knot of 9,000 particles. Phones keep the plain glow, as on the live site.
async function knot(canvas, still) {
  const T = await three(), N = 9000;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(75, 1, .1, 1000), renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  camera.position.z = 5;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const from = new T.TorusKnotGeometry(1.4, .45, 180, 24).attributes.position;
  const home = new Float32Array(N * 3), tint = new Float32Array(N * 3), speed = new Float32Array(N * 3), gold = new T.Color('#d9a441'), cream = new T.Color('#ede7da');
  for (let i = 0; i < N; i++) {
    const v = i % from.count;
    home.set([from.getX(v), from.getY(v), from.getZ(v)], i * 3);
    gold.clone().lerp(cream, Math.random() * .6).toArray(tint, i * 3);
  }
  const pos = home.slice(), geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(pos, 3));
  geometry.setAttribute('color', new T.BufferAttribute(tint, 3));
  const points = new T.Points(geometry, new T.PointsMaterial({ size: .018, vertexColors: true, transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false }));
  points.frustumCulled = false;
  scene.add(points);
  const fit = () => {
    const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); renderer.render(scene, camera);
  };
  new ResizeObserver(fit).observe(canvas.parentElement);
  fit();
  if (still) return;
  const mouse = { x: 0, y: 0 }, cursor = new T.Vector3(), clock = new T.Clock();
  addEventListener('mousemove', (e) => { const r = canvas.getBoundingClientRect(); mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.y = 1 - ((e.clientY - r.top) / r.height) * 2; });
  let t = 0;
  whileVisible(canvas, () => {
    t += Math.min(clock.getDelta(), .05);
    points.rotation.y = t * .05; points.rotation.x = Math.sin(t * .1) * .05;
    points.updateMatrixWorld();
    cursor.set(mouse.x, mouse.y, .5).unproject(camera).sub(camera.position);
    cursor.multiplyScalar(-camera.position.z / (cursor.z || -1)).add(camera.position);
    points.worldToLocal(cursor);
    for (let i = 0; i < N * 3; i += 3) {
      const dx = pos[i] - cursor.x, dy = pos[i + 1] - cursor.y, dz = pos[i + 2] - cursor.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || .0001;
      const push = d < 1.3 ? (1.3 - d) * .012 / d : 0;
      speed[i] = (speed[i] + dx * push + (home[i] - pos[i]) * .0015) * .94;
      speed[i + 1] = (speed[i + 1] + dy * push + (home[i + 1] - pos[i + 1]) * .0015) * .94;
      speed[i + 2] = (speed[i + 2] + dz * push + (home[i + 2] - pos[i + 2]) * .0015) * .94;
      pos[i] += speed[i]; pos[i + 1] += speed[i + 1]; pos[i + 2] += speed[i + 2];
    }
    geometry.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  });
}

export function cover({ still }) {
  for (const host of document.querySelectorAll('.cover .dots')) particleText(host, still);
  const canvas = document.getElementById('knot'), wide = matchMedia('(min-width:768px)');
  const start = () => { if (wide.matches) { wide.removeEventListener('change', start); knot(canvas, still).catch(() => canvas.remove()); } };
  wide.addEventListener('change', start);
  start();
}

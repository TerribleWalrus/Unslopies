/* Label printer from my earlier "Heang's Depot" mockup: a verlet paper strip with a printed texture that tears at the slot.
   Needs three.js r128 on window. */
export function createPrinter(opts) {
  const { stage, canvas, slipFor, onStatus, onTorn, onTick, getTheme } = opts;
  const T = window.THREE;
  const S = 0.1, C = 11, L = 18, MAXL = 3, R = MAXL * L + 1, N = C * R;
  const EXIT = 0.28, PPU_TEX = 640, ROWPX = PPU_TEX * S;
  const dirY = -Math.cos(EXIT), dirZ = Math.sin(EXIT);
  const pos = new Float32Array(N * 3), prev = new Float32Array(N * 3);
  const pinned = new Uint8Array(N), torn = new Uint8Array(N);
  let out = 0, target = 0, labels = [], grab = -1, grabT = null, lastGrabT = null, grabRow = -1;
  const held = new Uint8Array(N), grabOff = new Float32Array(C * 3);
  let floorY = -2.4, tear = null, running = false, still = 0, jamFlash = 0, tickRow = 0;
  let wind = { x: 0, y: 0, z: 0, px: 0, py: 0, t: 0 }, gust = { x: 0, z: 0, until: 0 };

  // ---- constraints
  const cons = [];
  const id = (r, c) => r * C + c;
  function add(r1, c1, r2, c2, k) {
    cons.push({ a: id(r1, c1), b: id(r2, c2), rest: Math.hypot((r2 - r1) * S, (c2 - c1) * S), k,
      rmin: Math.min(r1, r2), rmax: Math.max(r1, r2), col: r1 <= r2 ? c1 : c2, alive: true });
  }
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    if (c + 1 < C) add(r, c, r, c + 1, 1);
    if (r + 1 < R) add(r, c, r + 1, c, 1);
    if (r + 1 < R && c + 1 < C) { add(r, c, r + 1, c + 1, 0.9); add(r, c + 1, r + 1, c, 0.9); }
    if (r + 2 < R) { add(r, c, r + 2, c, 0.55); cons[cons.length - 1].rest *= 0.985; }
    if (c + 2 < C) add(r, c, r, c + 2, 0.55);
  }

  function placeInside() {
    const h = Math.floor(out);
    for (let r = h; r < R; r++) {
      const d = (out - r) * S;
      for (let c = 0; c < C; c++) {
        const i = id(r, c) * 3, x = (c - (C - 1) / 2) * S;
        let y, z;
        if (d >= 0) { y = d * dirY; z = d * dirZ; } else { y = 0; z = 0; }
        pos[i] = prev[i] = x; pos[i + 1] = prev[i + 1] = y; pos[i + 2] = prev[i + 2] = z;
        pinned[id(r, c)] = 1;
      }
    }
    for (let r = 0; r < h; r++) for (let c = 0; c < C; c++) pinned[id(r, c)] = 0;
  }

  // ---- three scene
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(16, 1, 0.1, 100);
  scene.add(new T.AmbientLight(0xffffff, 0.62));
  const sun = new T.DirectionalLight(0xffffff, 0.55);
  sun.position.set(-2.2, 2.6, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 2, bottom: -5, near: 0.5, far: 14 });
  sun.shadow.radius = 4;
  scene.add(sun); scene.add(sun.target); sun.target.position.set(0, -1.4, 0);
  const shadowMat = new T.ShadowMaterial({ opacity: 0.16 });
  const wall = new T.Mesh(new T.PlaneGeometry(12, 12), shadowMat);
  wall.position.set(0, -2, -0.26); wall.receiveShadow = true; scene.add(wall);
  const floor = new T.Mesh(new T.PlaneGeometry(12, 4), shadowMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const geo = new T.BufferGeometry();
  const posAttr = new T.BufferAttribute(new Float32Array(N * 3), 3);
  const uv = new Float32Array(N * 2), idx = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    uv[id(r, c) * 2] = c / (C - 1); uv[id(r, c) * 2 + 1] = r / (R - 1);
  }
  const cuts = new Set();
  function buildIndex() {
    idx.length = 0;
    for (let r = 0; r < R - 1; r++) {
      if (cuts.has(r + 1)) continue;
      for (let c = 0; c < C - 1; c++) {
        const a = id(r, c), b = id(r, c + 1), d = id(r + 1, c), e = id(r + 1, c + 1);
        idx.push(a, b, d, b, e, d);
      }
    }
    geo.setIndex(idx.slice());
  }
  geo.setAttribute("position", posAttr);
  geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
  buildIndex();
  const tex = document.createElement("canvas");
  tex.width = PPU_TEX; tex.height = (R - 1) * ROWPX;
  const ctx = tex.getContext("2d");
  const texture = new T.CanvasTexture(tex);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const front = new T.Mesh(geo, new T.MeshLambertMaterial({ map: texture, side: T.FrontSide }));
  const back = new T.Mesh(geo, new T.MeshLambertMaterial({ color: 0xeeeeea, side: T.BackSide }));
  front.castShadow = back.castShadow = true;
  front.frustumCulled = back.frustumCulled = false;
  scene.add(front, back);

  // ---- printed texture
  function drawTexture() {
    ctx.fillStyle = "#fbfbf8"; ctx.fillRect(0, 0, tex.width, tex.height);
    for (const lb of labels) {
      const top = tex.height - (lb.row + L) * ROWPX;
      ctx.save(); ctx.translate(0, top); opts.drawSlip(ctx, lb.slip, PPU_TEX, L * ROWPX); ctx.restore();
    }
    texture.needsUpdate = true;
  }

  // ---- layout / camera
  let W = 0, H = 0, ppu = 200, slotPx = 140;
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    slotPx = opts.slotPx();
    ppu = Math.min(330, W * 0.62, (H - slotPx - 70) / 1.8);
    const fov = camera.fov * Math.PI / 180, D = H / (2 * Math.tan(fov / 2) * ppu), tilt = 0.13;
    camera.aspect = W / H;
    let cy = -(H / 2 - slotPx) / ppu;
    for (let k = 0; k < 4; k++) {
      camera.position.set(0, cy + D * Math.sin(tilt), D * Math.cos(tilt));
      camera.lookAt(0, cy, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const p = new T.Vector3(0, 0, 0).project(camera);
      const sy = (1 - p.y) / 2 * H;
      cy += (sy - slotPx) / ppu;
    }
    // floor: world y that projects 30px above the stage bottom at z=0
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(0, -1 + 2 * 64 / H), camera);
    const t = -ray.ray.origin.z / ray.ray.direction.z;
    floorY = ray.ray.origin.y + ray.ray.direction.y * t;
    floor.position.y = floorY - 0.002;
    opts.onLayout && opts.onLayout({ floorPx: H - 64 });
    wake();
  }

  // ---- simulation
  const normals = () => geo.attributes.normal ? geo.attributes.normal.array : null;
  function step(dt) {
    const g = -24, damp = 0.992, kd = 2.4, nrm = normals();
    for (let p = 0; p < N; p++) {
      if (pinned[p]) continue;
      const i = p * 3;
      let vx = pos[i] - prev[i], vy = pos[i + 1] - prev[i + 1], vz = pos[i + 2] - prev[i + 2];
      let ax = 0, ay = g, az = 0;
      if (nrm) {
        const nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2];
        const rx = vx / dt - wind.x, ry = vy / dt - wind.y, rz = vz / dt - wind.z;
        const vn = rx * nx + ry * ny + rz * nz;
        ax -= kd * vn * nx; ay -= kd * vn * ny; az -= kd * vn * nz;
      }
      prev[i] = pos[i]; prev[i + 1] = pos[i + 1]; prev[i + 2] = pos[i + 2];
      pos[i] += vx * damp + ax * dt * dt;
      pos[i + 1] += vy * damp + ay * dt * dt;
      pos[i + 2] += vz * damp + az * dt * dt;
    }
    for (let it = 0; it < 12; it++) {
      if (grab >= 0 && grabT) for (let c = 0; c < C; c++) {
        const i = id(grabRow, c) * 3;
        pos[i] += (grabT.x + grabOff[c * 3] - pos[i]) * 0.22;
        pos[i + 1] += (grabT.y + grabOff[c * 3 + 1] - pos[i + 1]) * 0.22;
        pos[i + 2] += (grabT.z + grabOff[c * 3 + 2] - pos[i + 2]) * 0.22;
      }
      for (let k = 0; k < cons.length; k++) {
        const c = cons[k]; if (!c.alive) continue;
        const wa = pinned[c.a] ? 0 : 1, wb = pinned[c.b] ? 0 : 1;
        if (wa + wb === 0) continue;
        const ia = c.a * 3, ib = c.b * 3;
        const dx = pos[ib] - pos[ia], dy = pos[ib + 1] - pos[ia + 1], dz = pos[ib + 2] - pos[ia + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const f = (d - c.rest) / (d * (wa + wb)) * c.k;
        pos[ia] += dx * f * wa; pos[ia + 1] += dy * f * wa; pos[ia + 2] += dz * f * wa;
        pos[ib] -= dx * f * wb; pos[ib + 1] -= dy * f * wb; pos[ib + 2] -= dz * f * wb;
      }
      for (let p = 0; p < N; p++) {
        if (pinned[p] || torn[p]) continue;
        const i = p * 3;
        if (pos[i + 1] < floorY) {
          pos[i + 1] = floorY; prev[i + 1] = floorY;
          prev[i] = pos[i] - (pos[i] - prev[i]) * 0.5; prev[i + 2] = pos[i + 2] - (pos[i + 2] - prev[i + 2]) * 0.5;
        }
        if (pos[i + 2] < -0.22) pos[i + 2] = -0.22;
      }
    }
  }

  function pull(c) {
    const i = id(grabRow, c) * 3;
    return Math.hypot(grabT.x + grabOff[c * 3] - pos[i], grabT.y + grabOff[c * 3 + 1] - pos[i + 1]);
  }
  function tension() {
    if (grab < 0 || !grabT || torn[grab] || grabRow >= Math.floor(out)) return 0;
    return Math.max(pull(0), pull(C - 1));
  }

  function startTear(fromLeft) {
    if (tear || out < 1) return;
    const b = Math.floor(out);
    const order = [...Array(C).keys()]; if (!fromLeft) order.reverse();
    tear = { b, order, i: 0, t: 0 };
    opts.sfx && opts.sfx("tear");
  }
  function advanceTear(dt) {
    if (!tear) return;
    tear.t += dt;
    while (tear.i < C && tear.t > tear.i * 0.018) {
      const col = tear.order[tear.i++];
      for (const c of cons) if (c.alive && c.col === col && c.rmin <= tear.b - 1 && c.rmax >= tear.b) c.alive = false;
    }
    if (tear.i >= C) {
      for (const c of cons) if (c.alive && c.rmin <= tear.b - 1 && c.rmax >= tear.b) c.alive = false;
      const kept = labels.filter((l) => l.row < tear.b);
      for (let r = 0; r < tear.b; r++) for (let c = 0; c < C; c++) torn[id(r, c)] = 1;
      cuts.add(tear.b); buildIndex();
      if (grab >= 0 && torn[grab]) { /* keep holding: catch it mid-air */ }
      const p = id(0, 5) * 3; prev[p] -= 0.01;
      tear = null;
      onTorn(kept.map((l) => l.slip));
      status();
    }
  }

  function tornGone() {
    for (let p = 0; p < N; p++) if (torn[p] && pos[p * 3 + 1] > floorY - 4 && !held[p]) return false;
    return true;
  }
  function resetIfEmpty() {
    const h = Math.floor(out);
    if (h === 0 || out < target || grab >= 0 || tear) return;
    if (!labels.every((l) => torn[id(l.row, 0)]) || !tornGone()) return;
    out = target = 0; labels = []; torn.fill(0); for (const c of cons) c.alive = true;
    cuts.clear(); buildIndex();
    placeInside(); drawTexture();
  }

  let lastT = 0, acc = 0;
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
    if (out < target) {
      out = Math.min(target, out + dt * 10);
      if (Math.floor(out) !== tickRow) { tickRow = Math.floor(out); onTick && onTick(); }
      if (out < target) opts.onProgress && opts.onProgress(1 - (target - out) / L);
      else status();
    }
    if (now < gust.until) { wind.x = gust.x; wind.z = gust.z; }
    placeInside();
    acc += dt;
    let n = 0;
    while (acc >= 1 / 120 && n < 6) { step(1 / 120); advanceTear(1 / 120); acc -= 1 / 120; n++; }
    wind.x *= 0.9; wind.y *= 0.9; wind.z *= 0.9;
    if (grab >= 0 && !tear && tension() > 0.2) startTear(pull(0) >= pull(C - 1));
    let motion = 0;
    for (let p = 0; p < N; p++) {
      const i = p * 3;
      if (!torn[p]) motion = Math.max(motion, Math.abs(pos[i] - prev[i]) + Math.abs(pos[i + 1] - prev[i + 1]) + Math.abs(pos[i + 2] - prev[i + 2]));
    }
    posAttr.array.set(pos); posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    renderer.render(scene, camera);
    resetIfEmpty();
    const busy = out < target || grab >= 0 || tear || !tornGone() || now < gust.until;
    still = !busy && motion < 0.00025 ? still + 1 : 0;
    if (still > 90) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function wake() { still = 0; if (!running) { running = true; lastT = 0; requestAnimationFrame(frame); } }

  function status() {
    const h = Math.floor(out), hanging = labels.filter((l) => l.row < h && !torn[id(l.row, 0)]);
    if (out < target) return onStatus({ state: "printing", role: labels[labels.length - 1].slip.roleLabel });
    if (hanging.length) return onStatus({ state: "ready", slip: hanging[hanging.length - 1].slip, count: hanging.length, full: out + L > R - 1 });
    onStatus({ state: "empty" });
  }

  // ---- public
  function print(role) {
    if (out < target) return false;
    if (out + L > R - 1) { onStatus({ state: "full" }); opts.sfx && opts.sfx("error"); return false; }
    const slip = slipFor(role);
    labels.push({ row: Math.floor(out), slip });
    drawTexture();
    target = Math.floor(out) + L;
    status(); wake();
    return true;
  }
  function tearOff() {
    if (out < target || out < 1 || !labels.some((l) => l.row < out && !torn[id(l.row, 0)])) return false;
    for (let r = 0; r < Math.floor(out); r++) for (let c = 0; c < C; c++) {
      const i = id(r, c) * 3; prev[i] -= 0.012 * (r / out); prev[i + 1] += 0.006;
    }
    startTear(true); wake(); return true;
  }
  function prefill(role) {
    const slip = slipFor(role);
    labels.push({ row: 0, slip }); drawTexture();
    target = L;
    for (let k = 0; k < 600; k++) { out = Math.min(target, out + 1 / 120 * 10); placeInside(); step(1 / 120); }
    out = target; placeInside();
    for (let k = 0; k < 240; k++) step(1 / 120);
    status();
  }

  // ---- pointer
  const ndc = new T.Vector2(), ray = new T.Raycaster(), v3 = new T.Vector3();
  function toNdc(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function pick(px, py) {
    let best = -1, bd = 34 * 34;
    const h = Math.floor(out);
    for (let p = 0; p < N; p++) {
      const r = Math.floor(p / C);
      if (r >= h && !torn[p]) continue;
      v3.set(pos[p * 3], pos[p * 3 + 1], pos[p * 3 + 2]).project(camera);
      const sx = (v3.x + 1) / 2 * W, sy = (1 - v3.y) / 2 * H;
      const d = (sx - px) ** 2 + (sy - py) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  function planePoint(z) {
    ray.setFromCamera(ndc, camera);
    const t = (z - ray.ray.origin.z) / ray.ray.direction.z;
    return ray.ray.origin.clone().add(ray.ray.direction.clone().multiplyScalar(t));
  }
  // On a phone only the loose end can be pulled, so the rest of the paper still scrolls the page.
  const low = (p) => Math.floor(p / C) < 7;
  canvas.addEventListener("pointerdown", (e) => {
    const p = toNdc(e), hit = pick(p.x, p.y);
    if (hit < 0 || (e.pointerType === "touch" && !low(hit))) return;
    grab = hit; grabRow = Math.floor(hit / C); grabT = planePoint(pos[hit * 3 + 2]); lastGrabT = grabT.clone();
    for (let c = 0; c < C; c++) {
      const i = id(grabRow, c) * 3; held[id(grabRow, c)] = 1;
      grabOff[c * 3] = pos[i] - grabT.x; grabOff[c * 3 + 1] = pos[i + 1] - grabT.y; grabOff[c * 3 + 2] = pos[i + 2] - grabT.z;
    }
    canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; wake();
  });
  canvas.addEventListener("touchstart", (e) => {
    const t = e.touches[0]; const r = canvas.getBoundingClientRect();
    ndc.set(((t.clientX - r.left) / r.width) * 2 - 1, -((t.clientY - r.top) / r.height) * 2 + 1);
    const hit = pick(t.clientX - r.left, t.clientY - r.top);
    if (hit >= 0 && low(hit)) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener("pointermove", (e) => {
    const p = toNdc(e);
    if (grab >= 0) {
      lastGrabT = grabT; grabT = planePoint(grabT.z);
      wake(); return;
    }
    const now = performance.now(), dtp = Math.max(8, now - wind.t);
    if (wind.t && now - wind.t < 80) {
      const near = pick(p.x, p.y) >= 0;
      if (near) { wind.x = (p.x - wind.px) / dtp * 1.6; wind.y = -(p.y - wind.py) / dtp * 1.2; wind.z = -Math.abs(wind.x) * 0.6; wake(); }
    }
    canvas.style.cursor = pick(p.x, p.y) >= 0 ? "grab" : "default";
    wind.px = p.x; wind.py = p.y; wind.t = now;
  });
  function release() {
    if (grab < 0) return;
    if (lastGrabT) for (let c = 0; c < C; c++) {
      const i = id(grabRow, c) * 3;
      prev[i] = pos[i] - (grabT.x - lastGrabT.x) * 0.5; prev[i + 1] = pos[i + 1] - (grabT.y - lastGrabT.y) * 0.5; prev[i + 2] = pos[i + 2];
    }
    held.fill(0); grabRow = -1; grab = -1; grabT = null; canvas.style.cursor = "default"; wake();
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  function draft() {
    if (out < 1 || out < target || grab >= 0 || tear) return;
    const side = Math.random() < 0.5 ? -1 : 1;
    gust.x = side * (0.25 + Math.random() * 0.25); gust.z = -(0.9 + Math.random() * 0.6);
    gust.until = performance.now() + 420; wake();
  }
  function setTheme(dark) { shadowMat.opacity = dark ? 0.42 : 0.17; wake(); }

  placeInside(); drawTexture();
  const ro = new ResizeObserver(layout); ro.observe(stage);
  layout();
  const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) wake(); else running = false; });
  io.observe(stage);
  return { draft, print, tearOff, prefill, setTheme, layout, isPrinting: () => out < target,
    destroy() { running = false; io.disconnect(); ro.disconnect(); renderer.dispose(); } };
}


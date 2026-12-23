import { Engine } from './singkhmer.js';
import { planCuts } from './plan-cuts.js';
import { printArea } from './print.js';
import { cover } from './cover.js';
import { loom } from './weave.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const css = (name, from = root) => getComputedStyle(from).getPropertyValue(name).trim();
const once = (node, run) => { const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.disconnect(); run(); } }, { threshold: .15 }); seen.observe(node); };
const redraw = [];                                   // canvases that follow the colour and the width

function canvas(node, draw) {
  const paint = () => {
    const w = node.clientWidth, h = node.clientHeight, d = Math.min(devicePixelRatio || 1, 2);
    if (!w) return;
    node.width = w * d; node.height = h * d;
    const c = node.getContext('2d');
    c.scale(d, d);
    draw(c, w, h);
  };
  let last = 0;
  const size = new ResizeObserver(() => { if (node.clientWidth !== last) { last = node.clientWidth; paint(); } });
  size.observe(node);
  return paint;
}

cover({ still });

/* ---------- the colour of the day ---------- */
{
  const days = [['Sunday', 'red', 'ក្រហម'], ['Monday', 'dark yellow', 'លឿងទុំ'], ['Tuesday', 'purple', 'ស្វាយ'], ['Wednesday', 'light green', 'ស៊ីលៀប'],
    ['Thursday', 'green', 'បៃតង'], ['Friday', 'blue', 'ខៀវ'], ['Saturday', 'plum', 'ព្រីងទុំ']];
  const today = +root.dataset.day, box = $('swatches');
  const wear = (n) => {
    root.dataset.day = n;
    const [day, colour, khmer] = days[n];
    $('daytext').replaceChildren(`${n === today ? 'Today is ' : ''}${day}, so the accent is ${colour} (`, el('span', { lang: 'km', textContent: khmer }),
      '). Cambodians traditionally dress in a colour for each day.');
    [...box.children].forEach((b, i) => { b.setAttribute('aria-checked', i === n); b.tabIndex = i === n ? 0 : -1; });
    redraw.forEach((f) => f());
  };
  days.forEach(([day, colour], n) => {
    const swatch = el('i');
    swatch.dataset.day = n;
    const b = el('button', { type: 'button', title: `${day}, ${colour}`, onclick: () => wear(n) }, swatch);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', `${day}, ${colour}`);
    b.style.setProperty('--edge', 'var(--ink)');
    box.append(b);
  });
  box.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = (+root.dataset.day + step + 7) % 7;
    wear(n);
    box.children[n].focus();
  };
  wear(today);
}

/* ---------- the krama ---------- */
const krama = loom({ still, css });
redraw.push(krama.recolour);

/* ---------- Sing Khmer ---------- */
let sentence = $('say').textContent.trim();             // the last finished line, for the printer
{
  const input = $('latin'), say = $('say'), options = $('options');
  const phrases = [['nh nov phnom penh', '“I’m in Phnom Penh.”'], ['jomreabsur', '“Hello”, said politely.'], ['nh rean code', '“I’m learning code.” English words stay English.'], ['orkun bong', '“Thank you”, to someone a little older.']];
  let engine, picks = {}, chosen = -1, shown = [], typing = 0;

  const fit = () => {
    if (!say.children.length) return;
    say.style.flexWrap = 'nowrap'; say.style.fontSize = '100px';
    const wide = [...say.children].reduce((n, b) => n + b.getBoundingClientRect().width, 0);
    const room = say.clientHeight, size = Math.min(99 * (say.clientWidth - 4) / wide, room / 1.78);
    if (size >= 60) { say.style.fontSize = size + 'px'; return; }
    say.style.flexWrap = 'wrap';                        // a long line breaks between words, then shrinks to fit
    for (let n = Math.min(96, room / 1.78); n >= 24; n -= 4) { say.style.fontSize = n + 'px'; if (say.scrollHeight <= room && say.scrollWidth <= say.clientWidth) break; }
  };

  const showOptions = (pieces) => {
    const p = pieces[chosen];
    options.replaceChildren();
    if (!p) return;
    const s = p.segment, list = [...new Set([...s.candidates.map((c) => c.khmer), s.surface])];
    options.append(el('span', { textContent: s.candidates.length ? `${s.surface} can be` : `No Khmer match for ${s.surface}` }));
    if (s.candidates.length) for (const word of list.slice(0, 6)) {
      const b = el('button', { type: 'button', textContent: word });
      b.setAttribute('aria-pressed', word === p.text);
      b.onclick = () => { const at = list.indexOf(word); picks[chosen + ':' + s.surface] = word; render(); options.querySelectorAll('button')[at]?.focus(); };
      options.append(b);
    }
  };

  const render = (typed = false) => {
    const pieces = Engine.pieces(engine.decode(input.value, 6));
    pieces.forEach((p, i) => { const pick = picks[i + ':' + p.segment.surface]; if (pick) p.text = pick; });
    say.classList.toggle('empty', !pieces.length);
    if (typed || chosen >= pieces.length || chosen < 0) chosen = pieces.length - 1;
    say.replaceChildren(...pieces.map((p, i) => {
      const b = el('button', { type: 'button', className: 'w', textContent: p.gap + p.text });
      if (/^[\x20-\x7e]+$/.test(p.text)) { b.classList.add('lat'); b.lang = 'en'; }
      if (shown[i] !== undefined && shown[i] !== p.text) b.classList.add('new');
      b.setAttribute('aria-pressed', i === chosen && pieces.length > 1);
      b.onclick = () => { chosen = i; render(); say.children[i].focus(); };
      return b;
    }));
    shown = pieces.map((p) => p.text);
    $('meaning').textContent = phrases.find(([k]) => k === input.value.trim())?.[1] ?? '';
    if (!typing) sentence = say.textContent.trim();
    showOptions(pieces);
    fit();
  };

  const stop = () => { clearInterval(typing); typing = 0; };
  const type = (text) => {                            // type a phrase out, one key at a time
    stop();
    picks = {};
    if (still) { input.value = text; render(true); return; }
    let n = 0;
    input.value = '';
    typing = setInterval(() => { input.value = text.slice(0, ++n); if (n >= text.length) stop(); render(true); }, 65);
  };

  for (const [text] of phrases) $('tries').append(el('button', { type: 'button', textContent: text, onclick: () => { type(text); remember(text); } }));
  const remember = (text) => { try { localStorage.setItem('typed', text); } catch {} };
  let saved;
  try { saved = localStorage.getItem('typed'); } catch {}

  input.addEventListener('pointerdown', stop);
  input.addEventListener('input', () => { stop(); if (engine) render(true); remember(input.value); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { input.value = ''; render(true); } });

  const vocabulary = await (await fetch('data/vocabulary.json')).json();
  engine = new Engine(vocabulary);
  document.fonts.ready.then(fit);
  new ResizeObserver(fit).observe(say.parentElement);
  if (saved && saved !== 'nh srolanh khmer') { input.value = saved; render(true); } else { render(true); once(input, () => { if (input.value === phrases[0][0]) type(phrases[0][0]); }); }
  // The large dictionary arrives after the first word is on screen.
  fetch('data/suggestions.txt').then((r) => (r.ok ? r.text() : '')).then((text) => { if (text) { engine = new Engine(vocabulary, text); render(); } }).catch(() => {});
}

/* ---------- the print area ---------- */
printArea({ still, typed: () => sentence, edge: krama.edge });

/* ---------- 18 million views ---------- */
{
  const parts = [[16800, '--on-deep'], [1200, '--mid'], [43, '--gold']], total = 18043;
  let done = still ? 1 : 0, at = null, calm = 0;
  const paint = canvas($('crowd'), (c, w, h) => {
    const cell = Math.sqrt((w * h) / total / 1.7), cols = Math.ceil(w / cell), rows = Math.ceil(total / cols), x = w / cols, y = h / rows;
    let i = 0;
    const until = Math.round(total * done);
    for (const [count, name] of parts) {
      c.fillStyle = css(name);
      for (let n = 0; n < count && i < until; n++, i++) {
        let px = (i % cols) * x, py = Math.floor(i / cols) * y;
        if (at) {                                      // the crowd steps aside
          const dx = px - at.x, dy = py - at.y, d = Math.hypot(dx, dy) || 1;
          if (d < 130) { const push = (1 - d / 130) ** 2 * 74 * at.force; px += dx / d * push; py += dy / d * push; }
        }
        c.fillRect(px, py, x * .62, y * .74);
      }
    }
  });
  redraw.push(paint);
  const goal = { x: 0, y: 0, force: 0 };
  const follow = () => {
    at.x += (goal.x - at.x) * .22; at.y += (goal.y - at.y) * .22; at.force += (goal.force - at.force) * .12;
    if (!goal.force && at.force < .01) { at = null; calm = 0; paint(); return; }
    paint(); calm = requestAnimationFrame(follow);
  };
  const enter = (e) => {
    const r = $('crowd').getBoundingClientRect();
    Object.assign(goal, { x: e.clientX - r.left, y: e.clientY - r.top, force: 1 });
    at ??= { ...goal, force: still ? 1 : 0 };
    if (still) { Object.assign(at, goal); paint(); } else if (!calm) calm = requestAnimationFrame(follow);
  };
  const leave = () => { goal.force = 0; if (still) { at = null; paint(); } };
  $('crowd').addEventListener('pointermove', enter); $('crowd').addEventListener('pointerdown', enter);
  for (const end of ['pointerleave', 'pointercancel']) $('crowd').addEventListener(end, leave);
  if (!still) once($('crowd'), () => {
    const from = performance.now();
    const step = (t) => { const p = Math.min((t - from) / 1600, 1); done = 1 - (1 - p) ** 3; paint(); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

/* ---------- the episode planner ---------- */
{
  const film = 38 * 60, speech = [], silences = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let t = 1; t < film - 4;) {                     // made-up dialogue with pauses between lines
    const talk = 4 + rnd() * 10, pause = rnd() < .08 ? 1.6 + rnd() * 2.6 : .5 + rnd() * .8;
    speech.push([t, Math.min(t + talk, film)]);
    if (t + talk + pause < film) silences.push({ start: t + talk, end: t + talk + pause, duration: pause });
    t += talk + pause;
  }
  const loud = Float32Array.from({ length: film * 4 }, () => .3 + rnd() * .7);
  const talking = (t) => speech.find(([a, b]) => t > a && t < b);
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const wave = (c, w, h, from, to, bar) => {
    for (let x = 0; x < w; x += bar * 1.5) {
      const t = from + (x / w) * (to - from), v = talking(t) ? loud[Math.floor(t * 4)] : .03;
      c.fillRect(x, h / 2 - (v * h * .42), bar, Math.max(1, v * h * .84));
    }
  };
  let cuts = [];
  const paint = canvas($('track'), (c, w, h) => {
    const mid = css('--mid'), ink = css('--ink'), bad = css('--bad');
    cuts.forEach((e, i) => {
      c.save();
      c.beginPath(); c.rect((e.start / film) * w, 0, ((e.end - e.start) / film) * w, h); c.clip();
      c.fillStyle = i % 2 ? mid : ink;
      wave(c, w, h - 44, 0, film, 2);
      c.restore();
      const wide = ((e.end - e.start) / film) * w, x = (e.start / film) * w;
      c.fillStyle = ink; c.textAlign = 'center'; c.font = '600 16px Outfit, sans-serif';
      c.fillText(wide > 84 ? `Episode ${i + 1}` : i + 1, x + wide / 2, h - 12);
      if (i) { c.fillStyle = talking(e.start) ? bad : css('--accent'); c.fillRect(x - 1.5, 0, 3, h); }
    });
  });
  let mine = [];                                       // cuts made by hand
  const mode = () => document.querySelector('[name=mode]:checked').value;
  const split = (times) => [0, ...times].map((t, i) => ({ start: t, end: times[i] ?? film }));
  const report = () => {
    const inner = cuts.slice(1).map((e) => e.start), hurt = inner.filter(talking).length, hand = mode() === 'hand';
    $('verdict').textContent = hand && !inner.length ? 'Press the soundtrack to make a cut.'
      : hand ? `${hurt ? `${hurt} of your ${inner.length} ${inner.length > 1 ? 'cuts land' : 'cut lands'} mid-sentence. Drag the close-up until the line sits in a gap.` : inner.length > 1 ? `All ${inner.length} of your cuts land in silence. KhmerDub does this for every film.` : 'Clean cut. Now try another.'}`
      : `${cuts.length} episodes. ` + (hurt && inner.length === 1 ? 'The cut lands in the middle of a sentence.' : hurt ? `${hurt} of ${inner.length} cuts land in the middle of a sentence.` : inner.length === 1 ? 'The cut lands in silence.' : `${inner.length === 2 ? 'Both' : 'All ' + inner.length} cuts land in silence.`);
    $('verdict').classList.toggle('bad', hurt > 0);
  };
  const closeup = (time, i) => {
    const pic = el('canvas'), title = el('b'), note = el('span'), hand = mode() === 'hand';
    let t = time;
    const draw = canvas(pic, (c, w, h) => {
      c.fillStyle = css('--ink'); wave(c, w, h, t - 10, t + 10, 2);
      c.fillStyle = talking(t) ? css('--bad') : css('--accent'); c.fillRect(w / 2 - 2, 0, 4, h);
    });
    const show = () => {
      const bad = talking(t), gap = silences.find((s) => t >= s.start && t <= s.end);
      title.textContent = 'Cut at ' + clock(t);
      note.className = bad ? 'bad' : ''; note.textContent = bad ? 'Mid-sentence' : gap ? `${gap.duration.toFixed(1)} seconds of silence` : 'Silence';
      pic.setAttribute('aria-valuenow', Math.round(t)); pic.setAttribute('aria-valuetext', `${clock(t)}, ${note.textContent}`);
      draw();
    };
    if (hand) {
      const move = (to) => {
        t = Math.max((mine[i - 1] ?? 0) + 5, Math.min((mine[i + 1] ?? film) - 5, to));
        mine[i] = t; cuts = split(mine); show(); report(); paint();
      };
      pic.className = 'grab'; pic.tabIndex = 0;
      for (const [k, v] of Object.entries({ role: 'slider', 'aria-label': `Cut ${i + 1}`, 'aria-valuemin': 0, 'aria-valuemax': film })) pic.setAttribute(k, v);
      let from = null;
      pic.onpointerdown = (e) => { from = [e.clientX, t]; pic.setPointerCapture(e.pointerId); };
      pic.onpointermove = (e) => { if (from) move(from[1] - (e.clientX - from[0]) / pic.clientWidth * 20); };
      pic.onpointerup = pic.onpointercancel = () => { from = null; };
      pic.onkeydown = (e) => { const by = { ArrowRight: .25, ArrowUp: .25, ArrowLeft: -.25, ArrowDown: -.25 }[e.key]; if (by) { e.preventDefault(); move(t + by); } };
    } else pic.setAttribute('aria-hidden', 'true');
    show();
    return el('li', {}, pic, title, note);
  };
  const plan = () => {
    const [minMin, maxMin] = document.querySelector('[name=len]:checked').value.split(',').map(Number), by = mode();
    $('hand').hidden = by !== 'hand'; $('lengths').disabled = by === 'hand';
    $('track').classList.toggle('grab', by === 'hand');
    if (by === 'silence') cuts = planCuts(film, silences, { minMin, maxMin, minRestMin: minMin / 2, maxMergedMin: maxMin * 1.25 });
    else if (by === 'clock') { cuts = []; for (let t = 0; t < film; t += maxMin * 60) cuts.push({ start: t, end: Math.min(t + maxMin * 60, film) }); }
    else cuts = split(mine);
    $('closeups').replaceChildren(...cuts.slice(1).map((e, i) => closeup(e.start, i)));
    report(); paint();
  };
  const cutAt = (t) => {
    if (mine.length >= 6) { $('verdict').textContent = 'Six cuts is enough. Fix the red ones, or start over.'; return; }
    if (t < 5 || t > film - 5 || mine.some((m) => Math.abs(m - t) < 10)) return;
    mine = [...mine, t].sort((a, b) => a - b); plan();
  };
  $('track').addEventListener('click', (e) => { if (mode() === 'hand') { const r = $('track').getBoundingClientRect(); cutAt((e.clientX - r.left) / r.width * film); } });
  $('h-add').onclick = () => { const big = cuts.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a)); cutAt((big.start + big.end) / 2); };
  $('h-clear').onclick = () => { mine = []; plan(); };
  document.querySelector('.cutter .controls').addEventListener('change', plan);
  redraw.push(plan);
  plan();
  document.fonts.ready.then(paint);
}

/* ---------- GoldKh ---------- */
{
  const DAMLUNG_PER_OZ = 31.1034768 / 37.5;             // 1 damlung = 10 chi = 37.5 grams
  const usd = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const slider = $('g-price'), limit = 40;
  const start = () => [[10, 4100], [5, 4600]];          // chi, price per damlung
  let ledger = start(), before = 0, touched = false;
  // Selling lowers how much you hold. It leaves the average cost alone.
  const position = () => ledger.reduce(({ chi, avg }, [n, price]) => (n > 0
    ? { chi: chi + n, avg: (chi * avg + n * price) / (chi + n) } : { chi: chi + n, avg: chi + n ? avg : 0 }), { chi: 0, avg: 0 });
  const amount = (chi) => [Math.floor(chi / 10) && `${Math.floor(chi / 10)} damlung`, chi % 10 && `${chi % 10} chi`].filter(Boolean).join(' ') || 'No gold';
  const render = () => {
    const { chi, avg } = position(), price = +slider.value, gain = (chi / 10) * (price - avg);
    $('g-out').textContent = usd(price);
    slider.setAttribute('aria-valuetext', usd(price));
    $('g-hold').textContent = amount(chi);
    $('g-avg').textContent = chi ? usd(avg) : 'None';
    $('g-gainlabel').textContent = gain < 0 ? 'Loss if sold now' : 'Gain if sold now';
    $('g-gain').textContent = usd(Math.abs(gain));
    if (chi !== before) {
      $('tray').replaceChildren(...Array.from({ length: limit / 10 }, (_, slot) => el('div', { className: 'slot' },
        ...Array.from({ length: Math.max(0, Math.min(10, chi - slot * 10)) }, (_, n) => el('i', { className: before && slot * 10 + n >= before ? 'new' : '' })))));
      $('tray').setAttribute('aria-label', `Gold bars: ${amount(chi)}`);
      before = chi;
    }
    for (const b of document.querySelectorAll('[data-deal]')) b.setAttribute('aria-disabled', chi + +b.dataset.deal < 0 || chi + +b.dataset.deal > limit);
    $('g-undo').setAttribute('aria-disabled', ledger.length <= 2);
  };
  for (const b of document.querySelectorAll('[data-deal]')) b.onclick = () => {
    const n = +b.dataset.deal, { chi, avg } = position(), price = +slider.value;
    if (chi + n < 0) { $('g-status').textContent = 'Nothing left to sell. Buy some first.'; return; }
    if (chi + n > limit) { $('g-status').textContent = 'The tray holds 4 damlung. Sell some first.'; return; }
    ledger.push([n, price]);
    const after = position();
    $('g-status').textContent = n > 0 ? `Bought ${amount(n)} at ${usd(price)} per damlung. Your average is now ${usd(after.avg)}.`
      : after.chi ? `Sold 1 chi for ${usd(price / 10)}. Your average cost stays at ${usd(avg)}.` : 'Sold the last chi.';
    render();
  };
  $('g-undo').onclick = () => { if (ledger.length > 2) { ledger.pop(); $('g-status').textContent = 'Undone.'; render(); } else $('g-status').textContent = 'Nothing to undo.'; };
  slider.oninput = () => { touched = true; render(); };
  const setPrice = (oz, note) => {
    const p = oz * (1 / DAMLUNG_PER_OZ);
    slider.min = Math.round(p * .08) * 10; slider.max = Math.round(p * .12) * 10; slider.value = Math.round(p / 10) * 10;
    $('g-source').textContent = note;
    render();
  };
  setPrice(3606.52, 'Starting price: the market on 23 December 2026.');
  // Live price on the real site. Embedded previews block outside requests, so they keep the dated price.
  if (location.protocol === 'https:' && !/claude/.test(location.hostname) && window.top === window) {
    fetch('https://api.gold-api.com/price/XAU').then((r) => r.json()).then(({ price }) => {
      if (price > 0 && !touched) setPrice(price, 'Starting price: the gold market right now.');
    }).catch(() => {});
  }
}

/* ---------- KAIKOU ---------- */
{
  const shape = { 1: 'M3 4H25', 2: 'M3 12L25 3', 3: 'M3 5L12 12L25 3', 4: 'M3 3L25 12' };   // from KAIKOU's Line.tsx
  const tone = { 1: 'high and flat', 2: 'rising', 3: 'dipping, then rising', 4: 'falling' };
  const line = [['我', 'wǒ', 3, 'I'], ['想', 'xiǎng', 3, 'would like'], ['点', 'diǎn', 3, 'to order'], ['一', 'yì', 4, 'one'], ['杯', 'bēi', 1, 'cup of'], ['咖', 'kā', 1, 'coffee (first half)'], ['啡', 'fēi', 1, 'coffee (second half)']];
  const box = $('hanzi'), gloss = $('gloss');
  const whole = () => gloss.replaceChildren('I’d like to order a coffee. ', el('span', { lang: 'km', textContent: 'ខ្ញុំចង់កុម្ម៉ង់កាហ្វេមួយកែវ។' }));
  const pads = [], wipe = [], results = [], tune = $('tune'), ask = tune.textContent;
  // Reads a drawn line as one of the four tones, from its ends and its lowest point.
  const readTone = (s) => {
    if (s.length < 2 || Math.abs(s.at(-1)[0] - s[0][0]) < .25) return 0;
    const ys = s.map((p) => 1 - p[1]), first = ys[0], last = ys.at(-1), low = Math.min(...ys), where = ys.indexOf(low) / (ys.length - 1);
    if (where > .1 && where < .9 && Math.min(first, last) - low > .1) return 3;
    if (Math.max(...ys) - low < .2) return 1;
    return last > first ? 2 : 4;
  };
  line.forEach(([zh, pinyin, t, means], n) => {
    const b = el('button', { type: 'button' });
    b.dataset.t = t;
    b.innerHTML = `<svg viewBox="0 0 28 15" aria-hidden="true"><path d="${shape[t]}"/></svg><b lang="zh-Hans">${zh}</b><span lang="zh-Latn">${pinyin}</span>`;
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') === 'true';
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      if (on) return whole();
      b.setAttribute('aria-pressed', 'true');
      gloss.textContent = `${zh} ${pinyin}: ${means}. The tone is ${tone[t]}.`;
    };
    const pad = el('canvas', { tabIndex: 0 });
    pad.setAttribute('role', 'img');
    pad.setAttribute('aria-label', `Draw the tone of ${pinyin}, or press 1 to 4`);
    pads.push(pad);
    let stroke = [], drawing = false, right = null;
    const draw = canvas(pad, (c, w, h) => {
      if (!stroke.length) { c.fillStyle = css('--mid'); for (let x = 12; x < w - 10; x += 9) c.fillRect(x, h / 2, 4, 1.5); return; }
      c.strokeStyle = right === true ? css('--t' + t, box) : right === false ? css('--mid') : css('--ink');
      c.lineWidth = 7; c.lineCap = c.lineJoin = 'round';
      c.beginPath(); stroke.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * w, y * h)); c.stroke();
    });
    const judge = () => {
      drawing = false;
      const said = readTone(stroke);
      if (!said) { stroke = []; right = null; draw(); tune.textContent = 'Draw a longer line, from left to right.'; return; }
      right = said === t; results[n] = right; draw();
      const good = results.filter(Boolean).length;
      tune.textContent = good === line.length ? 'All seven right. You just drew the tune of a coffee order.'
        : right ? `Yes, ${pinyin} is ${tone[t]}. ${good} of ${line.length}.` : `You drew ${tone[said]}. ${pinyin} is ${tone[t]}. Try again.`;
    };
    const point = (e) => { const r = pad.getBoundingClientRect(); stroke.push([(e.clientX - r.left) / r.width, Math.max(.05, Math.min(.95, (e.clientY - r.top) / r.height))]); draw(); };
    pad.onpointerdown = (e) => { drawing = true; right = null; stroke = []; pad.setPointerCapture(e.pointerId); point(e); };
    pad.onpointermove = (e) => { if (drawing) point(e); };
    pad.onpointerup = pad.onpointercancel = () => { if (drawing) judge(); };
    pad.onkeydown = (e) => {
      const key = { 1: [[.15, .3], [.85, .3]], 2: [[.15, .8], [.85, .2]], 3: [[.15, .35], [.45, .85], [.85, .2]], 4: [[.15, .2], [.85, .8]] }[e.key];
      if (key) { stroke = key; judge(); }
    };
    wipe.push(() => { stroke = []; right = null; draw(); });
    box.append(el('div', { className: 'col' }, b, pad));
  });
  $('k-wipe').onclick = () => { results.length = 0; wipe.forEach((f) => f()); tune.textContent = ask; };
  const sync = () => { box.classList.toggle('pinyin', $('k-pinyin').checked); box.classList.toggle('tones', $('k-tone').checked); box.classList.toggle('shapes', $('k-shape').checked); };
  $('k-pinyin').onchange = $('k-tone').onchange = $('k-shape').onchange = sync;
  sync(); whole();
  // Only offer sound when this browser has a Mandarin voice.
  if ('speechSynthesis' in window) {
    const look = () => {
      const voice = speechSynthesis.getVoices().find((v) => /^zh[-_](CN|Hans)/i.test(v.lang));
      if (!voice) return;
      $('k-hear').hidden = false;
      $('k-hear').onclick = () => { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance('我想点一杯咖啡。'); u.voice = voice; u.lang = voice.lang; u.rate = .8; speechSynthesis.speak(u); };
    };
    look();
    speechSynthesis.addEventListener?.('voiceschanged', look);
  }
}

/* ---------- timeline ---------- */
{
  const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], gh = 'https://github.com/SrunLyheang/';
  const work = [                                        // name, first month, last month, still going, tools, text, link
    ['Chatle', 0, 3, 0, ['React', 'Node.js', 'MongoDB', 'Socket.IO'], 'Real-time chat with groups, images, read receipts and video calls. My final project for Computer Science A.', gh + 'chat'],
    ['Sing Khmer', 1, 6, 1, ['Swift'], 'The keyboard near the top of this page. 1,244 words picked by hand, checked against 41,551 reference inputs on the Mac.', gh + 'SingKhmer'],
    ['GoldKh', 2, 6, 0, ['TypeScript', 'React', 'PostgreSQL'], 'Gold holdings in chi and damlung against live prices. Built with Next.js and Drizzle.', gh + 'GoldKh'],
    ['Client websites', 2, 6, 1, [], 'MCDA Cambodia and Ekreach Store, built and launched as a freelancer.', null],
    ['Screenshot Mover', 3, 3, 0, ['Python'], 'One click clears the screenshots off your Desktop. An Apple Shortcut.', gh + 'screenshots_mover'],
    ['KhmerDub', 4, 6, 1, ['TypeScript', 'Node.js', 'Python', 'ffmpeg'], 'Chinese drama in, Khmer episodes out. Jobs pick up where they stopped.', gh + 'KhmerDub'],
    ['PDF Engine', 4, 6, 0, ['Java', 'Playwright'], 'Fills HTML templates from a CSV file. In a team of three, I built the HTML-to-PDF part.', gh + 'Java-project'],
    ['KAIKOU', 5, 6, 1, ['TypeScript', 'React', 'Python', 'SQLite', 'Playwright'], 'Spoken Mandarin tutor. I chose the speech model by testing several on my own recordings.', gh + 'KAI-KOU'],
  ];
  $('months').append(...months.map((m) => el('span', { textContent: m })));
  const rows = work.map(([name, a, b, going, tools, text, link]) => {
    const li = el('li');
    li.style.setProperty('--a', a + 1); li.style.setProperty('--b', b + 2);
    const when = a === b ? months[a] + ' 2026' : `${months[a]} 2026 to ${going ? 'now' : months[b]}`;
    const copy = el('p', { textContent: text + ' ' });
    if (link) { const l = el('a', { href: link, textContent: 'Code' }); l.setAttribute('aria-label', name + ' code'); copy.append(l); }
    li.append(el('div', { className: 'bar2' + (going ? ' go' : '') }), el('div', { className: 'txt' }, el('h3', { textContent: name }), el('p', { className: 'meta', textContent: [when, ...tools].join(', ') }), copy));
    return li;
  });
  $('rows').append(...rows);
  const tools = [...new Set(work.flatMap((w) => w[4]))].sort((a, b) => work.filter((w) => w[4].includes(b)).length - work.filter((w) => w[4].includes(a)).length);
  let on = null;
  const buttons = tools.map((tool) => el('button', { type: 'button', className: 'btn', textContent: tool, onclick: () => { on = on === tool ? null : tool; sync(); } }));
  const sync = () => {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', tools[i] === on));
    rows.forEach((r, i) => r.classList.toggle('off', !!on && !work[i][4].includes(on)));
    $('f-status').textContent = on ? `${on}: ${work.filter((w) => w[4].includes(on)).map((w) => w[0]).join(', ')}` : '';
  };
  $('tools').append(...buttons);
  sync();
}

/* ---------- contact ---------- */
{
  const tick = () => { $('clock').textContent = `It’s ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Phnom_Penh' }).format(new Date())} in Phnom Penh.`; };
  tick(); setInterval(tick, 20000);
  let back = 0;
  $('copy').onclick = async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText('Srunlyheangtheapple@gmail.com'); b.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(document.querySelector('.address')); b.textContent = 'Selected, press copy'; }
    clearTimeout(back); back = setTimeout(() => { b.textContent = 'Copy email'; }, 2500);
  };
}

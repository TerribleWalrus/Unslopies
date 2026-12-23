/* The print area. Pick a role, a slip comes out, pull it to tear it off. The paper itself is in paper.js. */
import { createPrinter } from './paper.js';

const $ = (id) => document.getElementById(id);
const gh = 'https://github.com/SrunLyheang/';
const things = {
  gold: ['GoldKh', 'Gold ledger in chi and damlung', 'TypeScript, React, PostgreSQL', gh + 'GoldKh'],
  sites: ['Client websites', 'Two local businesses, live online', 'Built and launched as a freelancer', 'https://mcdacambodia.com'],
  chat: ['Chatle', 'Real-time chat with video calls', 'React, Node.js, MongoDB', gh + 'chat'],
  dub: ['KhmerDub', 'Chinese drama in, Khmer episodes out', 'TypeScript, Python, ffmpeg', gh + 'KhmerDub'],
  kaikou: ['KAIKOU', 'Spoken Mandarin tutor', 'TypeScript, React, Python', gh + 'KAI-KOU'],
  sing: ['Sing Khmer', 'Type Khmer with Latin letters', 'Swift, for Mac', gh + 'SingKhmer'],
};
const roles = {
  any: ['Any role', 'any developer role', ['sing', 'gold', 'dub']],
  web: ['Web', 'web development', ['gold', 'sites', 'chat']],
  full: ['Full stack', 'full-stack work', ['chat', 'gold', 'dub']],
  ai: ['AI and language', 'AI and language tools', ['kaikou', 'dub', 'sing']],
};
const khmerDigits = (n) => String(n).replace(/\d/g, (d) => String.fromCharCode(0x17e0 + +d));
// Written out, because some browsers have no Khmer dates and would print English.
const weekdays = 'អាទិត្យ ចន្ទ អង្គារ ពុធ ព្រហស្បតិ៍ សុក្រ សៅរ៍'.split(' ');
const months = 'មករា កុម្ភៈ មីនា មេសា ឧសភា មិថុនា កក្កដា សីហា កញ្ញា តុលា វិច្ឆិកា ធ្នូ'.split(' ');
const khmerDate = () => {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh' }).format(new Date()).split('-').map(Number);
  return `ថ្ងៃ${weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ទី${khmerDigits(d)} ខែ${months[m - 1]} ឆ្នាំ${khmerDigits(y)}`;
};
const SLIP_W = 640, SLIP_H = 1152;
const ink = '#1b1d1a';
const latin = (weight, size) => `${weight} ${size}px "Anek Latin", "Arial Narrow", sans-serif`;
const khmer = (size) => `400 ${size}px Koulen, "Noto Sans Khmer", sans-serif`;

// Shrinks a line until it fits, so a long sentence never runs off the paper.
function line(c, text, x, y, font, size, width) {
  do { c.font = font(size); size -= 2; } while (c.measureText(text).width > width && size > 20);
  c.fillText(text, x, y);
}

function drawSlip(c, slip, w, h) {
  const m = 40, wide = w - m * 2;
  c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, w, h);
  c.fillStyle = ink; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  // a krama edge, printed the way a thermal printer would: two weights of ink
  const cell = 16;
  for (let y = 0; y < 5; y++) for (let x = 0; x < w / cell; x++) {
    c.globalAlpha = x % 2 && y % 2 ? 1 : x % 2 || y % 2 ? .42 : 0;
    c.fillRect(x * cell, 14 + y * cell, cell, cell);
  }
  c.globalAlpha = 1;
  c.fillRect(0, 104, w, 5);
  line(c, 'ស្រ៊ុន លីហ៊ាង', m, 208, khmer, 88, wide);
  c.font = latin(700, 38); c.fillText('Srun Lyheang', m, 278);
  c.textAlign = 'right'; c.font = khmer(38); c.fillText('លេខ ' + khmerDigits(slip.no), w - m, 278); c.textAlign = 'left';
  c.fillRect(m, 298, wide, 4);
  line(c, 'For ' + slip.role, m, 350, (s) => latin(700, s), 40, wide);
  let y = 350;
  for (const [name, what, tools] of slip.items) {
    y += 70; c.font = latin(800, 50); c.fillText(name, m, y);
    y += 40; line(c, what, m, y, (s) => latin(500, s), 34, wide);
    y += 38; line(c, tools, m, y, (s) => latin(500, s), 34, wide);
  }
  c.fillRect(m, 822, wide, 4);
  c.textAlign = 'center';
  line(c, slip.typed, w / 2, 938, /[\u1780-\u17ff]/.test(slip.typed) ? khmer : (s) => latin(750, s), 84, wide);
  line(c, slip.date, w / 2, 1006, khmer, 34, wide);
  line(c, 'Srunlyheangtheapple@gmail.com', w / 2, 1064, (s) => latin(600, s), 36, wide);
  c.font = latin(500, 34); c.fillText('github.com/SrunLyheang', w / 2, 1108);
  c.textAlign = 'left';
}

const picture = (slip) => {
  const c = document.createElement('canvas');
  c.width = SLIP_W; c.height = SLIP_H;
  drawSlip(c.getContext('2d'), slip, SLIP_W, SLIP_H);
  return c;
};

export function printArea({ still, typed }) {
  const stage = $('stage'), box = $('printer'), flat = $('flat'), tear = $('tear'), keys = $('keys'), kept = $('kept');
  let paper = null, count = 0, role = 'any', busy = true, hanging = null, seen = false;

  const slipFor = (key) => ({
    key, no: ++count, role: roles[key][1], items: roles[key][2].map((k) => things[k]), typed: typed() || 'អរគុណ',
    date: khmerDate(),
  });
  const slotPx = () => box.offsetTop + box.offsetHeight - 9;
  const say = (one, two, text) => { $('lcd1').textContent = one; $('lcd2').textContent = two; if (text) $('p-status').textContent = text; };
  const press = () => { for (const b of keys.children) b.setAttribute('aria-pressed', b.dataset.role === role); };
  const canTear = (yes) => tear.setAttribute('aria-disabled', !yes);

  function onStatus(s) {
    busy = s.state === 'printing';
    if (busy) { canTear(false); say('Printing', roles[role][0]); }
    else if (s.state === 'ready') {
      canTear(true);
      say('Slip ' + s.slip.no, s.full ? 'Paper full' : 'Pull to tear', `Slip ${s.slip.no} is ready, for ${s.slip.role}: ${s.slip.items.map((i) => i[0]).join(', ')}. Pull the end of the paper, or press Tear off slip.`);
    } else if (s.state === 'full') say('Paper full', 'Tear it off', 'Three slips are hanging. Tear them off to print another.');
    else { canTear(false); say('Ready', 'Pick a role'); }
  }

  function keep(slips) {
    for (const slip of slips) {
      const li = document.createElement('li'), side = document.createElement('div'), title = document.createElement('h3');
      const link = (text, href) => { const a = document.createElement('a'); a.href = href; a.textContent = text; side.append(a); };
      title.textContent = `Slip ${slip.no}, for ${slip.role}`;
      side.append(title);
      for (const [name, , , href] of slip.items) link(name, href);
      link('Email me about this', 'mailto:Srunlyheangtheapple@gmail.com?subject=' + encodeURIComponent('About ' + slip.role));
      const pic = picture(slip);
      pic.setAttribute('aria-hidden', 'true');
      if (window.top === window) {                      // embedded previews block the print dialog
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = 'Print it on real paper';
        b.onclick = () => {
          const img = new Image();
          img.className = 'sheet'; img.alt = '';
          img.onload = () => {
            document.body.append(img); document.body.classList.add('printing');
            addEventListener('afterprint', () => { img.remove(); document.body.classList.remove('printing'); }, { once: true });
            print();
          };
          img.src = pic.toDataURL();
        };
        side.append(b);
      }
      li.append(pic, side);
      kept.prepend(li);
    }
    while (kept.children.length > 2) kept.lastChild.remove();
    $('p-status').textContent = slips.length > 1 ? `${slips.length} slips torn off. The latest are below, with links.` : `Slip ${slips[0].no} is yours. It’s below, with links.`;
  }

  // Without 3D, or with reduced motion, the slip simply hangs there.
  function layFlat() {
    if (!hanging) { flat.hidden = true; return; }
    const top = slotPx(), h = Math.min(stage.clientHeight - top - 70, stage.clientWidth * .62 * 1.8, 594), d = Math.min(devicePixelRatio || 1, 2);
    flat.hidden = false;
    flat.style.top = top + 'px'; flat.style.width = h / 1.8 + 'px';
    flat.width = SLIP_W * d / 2 * 2; flat.height = SLIP_H * d / 2 * 2;
    const c = flat.getContext('2d');
    c.scale(flat.width / SLIP_W, flat.height / SLIP_H);
    drawSlip(c, hanging, SLIP_W, SLIP_H);
  }

  function run(key) {
    if (busy) return;
    role = key; press();
    if (paper) { paper.print(key); return; }
    hanging = slipFor(key); layFlat();
    onStatus({ state: 'ready', slip: hanging });
  }
  for (const [key, [name]] of Object.entries(roles)) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.role = key; b.textContent = name; b.onclick = () => run(key);
    keys.append(b);
  }
  press();
  tear.onclick = () => {
    if (tear.getAttribute('aria-disabled') === 'true') { $('p-status').textContent = busy ? 'Still printing. One moment.' : 'Nothing is hanging. Press a key on the printer first.'; return; }
    if (paper) { paper.tearOff(); return; }
    const slip = hanging; hanging = null; layFlat(); onStatus({ state: 'empty' }); keep([slip]);
  };

  const fonts = () => Promise.race([
    Promise.all([document.fonts.load(khmer(40), 'ស្រ៊ុន លេខ ០១២'), ...[500, 600, 700, 750, 800].map((n) => document.fonts.load(latin(n, 40)))]),
    new Promise((done) => setTimeout(done, 2500))]).catch(() => {});
  const three = () => new Promise((done, fail) => {
    const s = document.createElement('script');
    Object.assign(s, { src: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', crossOrigin: 'anonymous', onload: done, onerror: fail,
      integrity: 'sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu' });
    document.head.append(s);
    setTimeout(fail, 8000);
  });

  // Nothing heavy loads until the printer is nearly on screen.
  const near = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    say('Warming up', '');
    await fonts();
    if (!still) try {
      await three();
      paper = createPrinter({ stage, canvas: $('paper'), slipFor, drawSlip, onStatus, onTorn: (slips) => setTimeout(keep, 350, slips), slotPx });
      paper.setTheme(false);
    } catch { paper = null; $('paper').hidden = true; }
    busy = false;
    if (!paper) new ResizeObserver(layFlat).observe(stage);
    const first = new IntersectionObserver(([v]) => {
      seen = v.isIntersecting;
      if (seen && !count) run('any');
    }, { threshold: .3 });
    first.observe(stage);
    if (paper) setInterval(() => { if (seen && !document.hidden) paper.draft(); }, 7000);
  }, { rootMargin: '600px' });
  near.observe(stage);
}

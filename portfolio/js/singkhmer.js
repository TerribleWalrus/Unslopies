// The Sing Khmer engine, ported from Swift (SingKhmerCore/Engine.swift) to the browser.
// Latin letters in, Khmer script out. Same scoring, same dictionary, no server.

const LEN_WEIGHT = 3, UNKNOWN = 2, WORD_COST = 6, PASS_THROUGH = 0.34, REPEAT = '\u17D7';
const less = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function distance(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return null;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < low) low = cur[j];
    }
    if (low > limit) return null;
    prev = cur;
  }
  return prev[b.length] <= limit ? prev[b.length] : null;
}

const runs = (text) => [...text.matchAll(/\S+/g)].map((m) => [m.index, m.index + m[0].length]);

function splitPunctuation(tok) {
  const m = tok.match(/^([^\p{L}\p{N}_]*)([\s\S]*?)([^\p{L}\p{N}_]*)$/u);
  return m[2] ? [m[1], m[2], m[3]] : [tok, '', ''];
}

const best = (s) => (s.space ? ' ' : (s.lead ?? '') + (s.display ?? s.candidates[0]?.khmer ?? s.surface) + (s.trail ?? ''));

export class Engine {
  constructor(vocabulary, suggestions = '') {
    this.index = new Map();
    this.english = new Set();
    this.words = new Set();
    if (suggestions) this.#unpack(suggestions);
    for (const [khmer, score, spellings] of vocabulary) {
      this.words.add(khmer);
      for (const spelling of spellings) {
        const key = spelling.toLowerCase().split(' ').filter(Boolean).join(' ');
        for (const k of new Set([key, key.replaceAll(' ', '')])) {
          const list = (this.index.get(k) ?? []).filter((c) => c.khmer !== khmer);
          list.push({ khmer, score, source: 'collected' });
          this.index.set(k, list.sort((a, b) => b.score - a.score || less(a.khmer, b.khmer)));
        }
      }
    }
    this.maxKey = Math.max(...[...this.index.keys()].map((k) => k.length));
  }

  #unpack(text) {
    const [sources, words, khmer, english, ...lines] = text.split('\n');
    const src = sources.split(' '), w = words.split(' ');
    khmer.split(' ').forEach((k) => this.words.add(k));
    english.split(' ').forEach((k) => this.english.add(k));
    for (const line of lines) {
      const [key, list] = line.split('\t');
      this.index.set(key, list.split(';').map((c) => {
        const [i, score, s] = c.split(',');
        return { khmer: w[parseInt(i, 36)], score: +score, source: src[s] };
      }));
    }
  }

  convert(text, limit = 5, strict = false) {
    const key = text.trim().toLowerCase();
    if (!key) return [];
    const exact = this.index.get(key);
    if (exact?.length) return exact.slice(0, limit);
    const threshold = strict || key.length <= 3 ? 1 : 2, found = new Map();
    for (const [k, candidates] of this.index) {
      const d = distance(key, k, threshold);
      if (d === null) continue;
      for (const c of candidates) {
        if (strict && c.source === 'generated') continue;
        const cur = found.get(c.khmer);
        if (!cur || d < cur.d || (d === cur.d && c.score > cur.score)) found.set(c.khmer, { d, score: c.score });
      }
    }
    return [...found].sort(([ka, a], [kb, b]) => a.d - b.d || b.score - a.score || less(ka, kb))
      .slice(0, limit).map(([khmer, v]) => ({ khmer, score: +(v.score / (1 + v.d)).toFixed(3), source: 'fuzzy' }));
  }

  // The highest-scoring way to cut one run of letters into known spellings.
  #segment(lower) {
    const dp = [{ score: 0 }];
    for (let i = 1; i <= lower.length; i++) {
      let top = { score: dp[i - 1].score - (lower[i - 1] === ' ' ? 0 : UNKNOWN), prev: i - 1, key: null };
      for (let j = Math.max(0, i - this.maxKey); j < i; j++) {
        const key = lower.slice(j, i), hit = this.index.get(key);
        if (!hit) continue;
        if (i - j === 1 || hit[0].source === 'generated') {
          if (!((j === 0 || lower[j - 1] === ' ') && (i === lower.length || lower[i] === ' '))) continue;
        }
        const score = dp[j].score + hit[0].score + LEN_WEIGHT * key.length - WORD_COST;
        if (score > top.score) top = { score, prev: j, key };
      }
      dp[i] = top;
    }
    const spans = [];
    for (let i = lower.length; i > 0; i = dp[i].prev) spans.unshift({ start: dp[i].prev, end: i, key: dp[i].key });
    return spans;
  }

  #isEnglish(word) { return this.english.has(word.trim().toLowerCase()); }

  #lowConfidence(lower, spans) {
    const forced = [];
    for (const [ts, te] of runs(lower)) {
      if (spans.some((s) => s.start < te && s.end > ts && (s.start < ts || s.end > te))) continue;
      const inside = spans.filter((s) => ts <= s.start && s.end <= te);
      const strong = inside.length === 1 && inside[0].key !== null
        && this.index.get(inside[0].key).some((c) => c.source !== 'generated');
      if (this.#isEnglish(lower.slice(ts, te)) && !strong) { forced.push([ts, te]); continue; }
      const unmatched = inside.reduce((n, s) => n + (s.key === null ? s.end - s.start : 0), 0);
      if (inside.some((s) => s.key !== null) && unmatched > 0 && unmatched / (te - ts) >= PASS_THROUGH) forced.push([ts, te]);
    }
    return forced;
  }

  #toSegments(text, spans, limit) {
    const lower = text.toLowerCase(), forced = this.#lowConfidence(lower, spans), out = [];
    let raw = null;
    const flush = (end) => {
      if (raw === null) return;
      const chunk = text.slice(raw, end);
      raw = null;
      for (const [a, b] of runs(chunk)) {
        const tok = chunk.slice(a, b), [lead, core, trail] = splitPunctuation(tok);
        out.push(core.length < 2 ? { surface: tok, candidates: [] }
          : { surface: core, candidates: this.convert(core, limit, true), lead, trail });
      }
    };
    for (let n = 0; n < spans.length;) {
      const { start, end, key } = spans[n];
      const region = forced.find(([a, b]) => a <= start && end <= b);
      if (region) {
        flush(region[0]);
        out.push({ surface: text.slice(...region), candidates: [] });
        while (n < spans.length && region[0] <= spans[n].start && spans[n].end <= region[1]) n++;
        continue;
      }
      if (key !== null) {
        flush(start);
        const surface = text.slice(start, end), candidates = this.index.get(key).slice(0, limit);
        const whole = (start === 0 || lower[start - 1] === ' ') && (end === text.length || lower[end] === ' ');
        if (whole && this.#isEnglish(surface)) candidates.push({ khmer: surface, score: 0, source: 'english' });
        out.push({ surface, candidates });
      } else raw ??= start;
      n++;
    }
    flush(text.length);
    return out;
  }

  // Khmer writes a doubled word once, followed by the repeat sign.
  #repeat(segments) {
    let previous = null;
    return segments.map((s) => {
      const word = s.candidates[0]?.khmer ?? null, fold = word && !s.lead && !s.trail;
      if (fold) {
        const half = word.length / 2, base = word.slice(0, half);
        if (word.length % 2 === 0 && base === word.slice(half) && this.words.has(base)) {
          previous = base;
          return { ...s, display: base + REPEAT };
        }
        if (word === previous) return { ...s, display: REPEAT };
      }
      previous = word;
      return s;
    });
  }

  decode(text, limit = 5) {
    const segments = [];
    text.split(/ {2,}/).forEach((part, n) => {
      if (n) segments.push({ surface: ' ', candidates: [], space: true });
      const tokens = runs(part).map(([a, b]) => part.slice(a, b));
      for (let i = 0; i < tokens.length;) {
        let take = 1;
        for (let j = i + 1; j <= Math.min(i + 3, tokens.length); j++) {
          if (this.index.has(tokens.slice(i, j).join(' ').toLowerCase())) take = j - i;
        }
        const token = tokens.slice(i, i + take).join(' '), lower = token.toLowerCase();
        i += take;
        let spans = this.#segment(lower);
        if (!this.index.has(lower) && spans.some((s) => s.key === null)) {
          spans = [...token].map((_, k) => ({ start: k, end: k + 1, key: null }));
        }
        segments.push(...this.#toSegments(token, spans, limit));
      }
    });
    return this.#repeat(segments);
  }

  // Khmer words run together; Latin words keep their spaces. Returns the pieces with any gap before each.
  static pieces(segments) {
    let any = false, wasKhmer = false, attach = false;
    const out = [];
    for (const s of segments) {
      if (s.space) { out.push({ gap: '', text: any ? ' ' : '', segment: s }); wasKhmer = false; attach = true; continue; }
      const khmer = s.candidates.length > 0, punct = !khmer && s.surface && !/[\p{L}\p{N}]/u.test(s.surface);
      out.push({ gap: !any || attach || punct || (wasKhmer && khmer) ? '' : ' ', text: best(s), segment: s });
      any = true; wasKhmer = khmer; attach = false;
    }
    return out;
  }

  sentence(text) { return Engine.pieces(this.decode(text)).map((p) => p.gap + p.text).join(''); }
}

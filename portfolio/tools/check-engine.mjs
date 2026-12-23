// Checks the browser port against what the Swift project documents.
import fs from 'node:fs';
import { Engine } from '../js/singkhmer.js';
const vocab = JSON.parse(fs.readFileSync('data/vocabulary.json', 'utf8'));
let t = performance.now();
const e = new Engine(vocab, fs.readFileSync('data/suggestions.txt', 'utf8'));
console.log('load ms', Math.round(performance.now() - t), 'keys', e.index.size);
const is = (a, b) => { if (a !== b) { console.log('FAIL', a, '!=', b); process.exitCode = 1; } };
is(e.sentence('nh srolanh bong'), 'ខ្ញុំស្រឡាញ់បង');
for (const s of ['nh', 'knh', 'nhom', 'nhum']) is(e.sentence(s), 'ខ្ញុំ');
is(e.sentence('hello world'), 'hello world');
is(e.sentence('nhslbong'), e.sentence('nh sl bong'));
is(e.sentence('nh srolan'), e.sentence('nh srolanh'));
let n = 0, miss = 0;
for (const [k, , sp] of vocab) for (const s of sp) { n++; if (!e.convert(s, 99).some((c) => c.khmer === k)) miss++; }
is(miss, 0);
console.log('words', vocab.length, 'spelling pairs', n, 'distinct', new Set(vocab.flatMap((v) => v[2])).size, 'missing', miss);
for (const s of ['soksabay te', 'orkun bong', 'nh rean code', 'nh nham bay hz', 'bong nov na', 'nh srolanh khmer', 'tov nham cafe ot', 'nh rean chen', 'min ey te', 'nh ot jes te', 'sursdey', 'orkun', 'jomreabsur bong', 'leng sin']) {
  t = performance.now(); const o = e.sentence(s); console.log(s, '→', o, (performance.now() - t).toFixed(1) + 'ms');
}

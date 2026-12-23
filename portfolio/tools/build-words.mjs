// Packs SingKhmer's two dictionaries into one small text file for the browser.
// Usage: node tools/build-words.mjs /path/to/SingKhmer
import fs from 'node:fs';
const root = process.argv[2];
const read = (f) => JSON.parse(fs.readFileSync(`${root}/Resources/${f}`, 'utf8'));
const s = read('Suggestions.json');
if (s.version !== 1) throw new Error('unsupported version ' + s.version);
const sources = [...new Set(Object.values(s.index).flat().map((c) => c.source))];
const words = [...new Set(Object.values(s.index).flat().map((c) => c.khmer))];
const at = new Map(words.map((w, i) => [w, i.toString(36)]));
const index = Object.entries(s.index).map(([k, cs]) =>
  k + '\t' + cs.map((c) => `${at.get(c.khmer)},${c.score},${sources.indexOf(c.source)}`).join(';'));
fs.writeFileSync('data/vocabulary.json', JSON.stringify(read('Vocabulary.json').map((e) => [e.khmer, e.frequency, e.spellings])).replaceAll('],["', '],\n["'));
fs.writeFileSync('data/suggestions.txt', [sources.join(' '), words.join(' '), s.khmer_words.join(' '), s.english.join(' '), ...index].join('\n'));
console.log({ sources, words: words.length, keys: index.length, english: s.english.length });

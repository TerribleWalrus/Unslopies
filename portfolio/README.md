# Srun Lyheang, portfolio

A static site: no build step, no framework. Each project is shown by a small working piece of itself.

    cd portfolio && python3 -m http.server 8000     # then open http://localhost:8000

Any static host works (GitHub Pages, Vercel, Netlify). It needs a server because it loads `data/` with fetch.

| Part | Where it comes from |
| --- | --- |
| `js/singkhmer.js` | The Swift engine from [SingKhmer](https://github.com/SrunLyheang/SingKhmer), ported to JavaScript |
| `data/` | SingKhmer's two dictionaries. Rebuild with `node tools/build-words.mjs /path/to/SingKhmer` |
| `js/plan-cuts.js` | `planCuts` from [KhmerDub](https://github.com/SrunLyheang/KhmerDub) (GPL-3.0) |
| `js/print.js`, `js/paper.js` | The print area. The hanging paper is from the earlier "Heang's Depot" mockup and loads three.js r128 from cdnjs when it comes near the screen |
| `js/site.js` | Everything else, one block per section. The project list is the `work` array near the end |

`node tools/check-engine.mjs` checks the port against the documented README examples and all 1,476 curated spellings.
The Swift project's 41,551-case reference file has not been run against this port.

The gold section starts at a dated price and switches to the live price on a real https domain.
The colours follow the Cambodian colour of the day, using the date in Phnom Penh.
Word lists keep their own licences, in `licenses/`.

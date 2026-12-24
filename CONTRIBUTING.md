# Contributing

## Reporting a problem that was modelled wrong

Write three things in the issue: the data of the problem (in your own words), the result the app showed, and the result it should have shown. Adding the text of the scene makes the bug much easier to find; ask Claude to "give me the scene text of this problem".

Do not add pages from textbooks or lecture notes to an issue or to the repository. Write example problems in your own words with your own numbers.

## Running the code

You need Node.js 20 or newer.

```sh
npm ci
npm test          # builds and runs the unit tests
```

The browser tests need Python and Playwright: `python3 tests/browser.py` and `python3 tests/live.py`.

`npm run build` generates the `scripts`, `assets` and `examples` folders inside `skills/statics-workshop`; do not edit them by hand.

| Where | What |
|---|---|
| `src/solver.mjs` | General 2D/3D equilibrium solver |
| `src/expression.mjs` | Safe evaluator for expressions such as `L*cos(a)` |
| `src/shorthand.mjs` | Short forms of the scene language: `toward`, `size`, `"A-B"` |
| `src/explain.mjs` | Labels, equation terms and the solution path |
| `src/skeleton.mjs` | The plain lines of the free body |
| `src/view.mjs` | Three.js view and dragging |
| `src/edit.mjs` | Typing over a number on screen |
| `src/draft.mjs` | Live build: the part of a partial scene that can be drawn |
| `src/memory.mjs`, `src/parts.mjs` | Model memory, scenes written as differences, ready-made parts |
| `src/app.mjs`, `src/page.html` | Interface and live connection |
| `src/memory.html` | The page of remembered models |
| `src/cli.mjs` | Command line tool used by the skill |
| `examples/` | Example scenes |

The scene format is described in [scene-language.md](skills/statics-workshop/references/scene-language.md).

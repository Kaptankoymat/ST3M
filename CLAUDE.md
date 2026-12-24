# ST3M (System To 3D Model)

Workshops that turn engineering problems into models you can play with. The first is the Statics Workshop, thermodynamics is next.

Statics Workshop: an app and a Claude skill that turn statics problems into 3D models you can pull. What matters most: the free-body diagram matches the system and is understood at a glance. Keep the screen simple; add no quiz steps.

- Everything in the repository is in English: interface, skill, documentation, code and commit messages.
- The source is in `src/`. The `scripts`, `assets` and `examples` folders in `skills/statics-workshop` are build output; do not edit them, `npm run build` generates them.
- Run `npm test` after every change. If the interface changed, also `python3 tests/browser.py` and `python3 tests/live.py`.
- Numbers always come from code. Never write an answer into a scene by hand.
- If you change the scene language, update `skills/statics-workshop/references/scene-language.md` and keep old scenes opening.
- The rule of the model memory lives in `src/memory.mjs` (3 problems, 10 problems, permanent, archive). Code does the counting, do not leave it to the skill text.
- Scene text comes from outside: write it to the screen only with `textContent`.
- Do not add content from textbooks or lecture notes.
- When the app changes, update only the page of the problem being worked on; leave the pages of earlier problems alone.

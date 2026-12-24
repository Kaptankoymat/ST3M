# ST3M

**System To 3D Model.** For engineering students: turns the systems you study into models you can grab, change and play with, using AI.

![A crane model is built piece by piece, then its load is dragged and its arm length changed](docs/demo.gif)

| Workshop | Status |
|---|---|
| **Statics** | Available |
| Thermodynamics | Next |
| Other courses | [Share an idea](https://github.com/Kaptankoymat/ST3M/issues) |

## Statics Workshop

Send Claude a photo of your problem. You get a 3D model of the system on the left and a clean, textbook-style free-body diagram on the right.

- **Drag a force by its tip.** Reactions and member forces change instantly.
- **Click a number and type a new one.** Loads, dimensions, angles, masses. Expressions such as `28*g` work too.
- **Click a part.** The free body switches to it. In a truss, look at a joint or a section.
- **Read the colours.** Orange is a given load, purple a support reaction, blue tension, red compression.

### Get started

1. Download [statics-workshop.skill](https://github.com/Kaptankoymat/ST3M/raw/main/statics-workshop.skill).
2. Upload it to Claude as a skill ([how to](https://support.claude.com/en/articles/12512180-use-skills-in-claude)).
3. Send a photo of your problem and say "model this problem". Any language works.

Every problem opens on its own page that only you can see. The skill fetches the app's latest files from this repository by itself.

To try it without Claude, download [this file](https://github.com/Kaptankoymat/ST3M/raw/main/skills/statics-workshop/assets/statics-workshop.html) and open it in a browser. It works offline with six examples.

### What does it cover?

| Yes | Not yet |
|---|---|
| Particle and rigid-body equilibrium, 2D and 3D | Friction |
| Trusses: joints and sections | Centroids, moments of inertia |
| Frames, machines, pulleys | Force system reduction |
| Resultants, moment of a force about a point or a line | Diagrams of curved members |
| Cables and springs | |
| N, V, M diagrams of straight beams | |

### How far can you trust the result?

AI builds the model, **code computes the numbers** and checks equilibrium separately. The one thing code cannot catch is a misread figure. So the AI compares every force and support in the finished model with the figure once more. Have a look at the "Problem and data as read" list yourself too.

### It gets faster as you use it

Models are remembered, and for a similar problem only the differences are written. A new model is kept for 3 problems. If it is used in that time it stays for 10 more, and if it is used 2 more times within those 10 it becomes permanent. The memory lives on a page of your own that nobody else sees.

## Contributing

Found a problem that was modelled wrong, or have an idea? [Open an issue](https://github.com/Kaptankoymat/ST3M/issues). If you want to work on the code, start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Use it, change it, share it; just keep the copyright line. 3D rendering uses [three.js](https://threejs.org), also under MIT.

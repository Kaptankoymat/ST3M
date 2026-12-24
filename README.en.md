# ST3M

**System To 3D Model.** For engineering students: turns the systems you study into models you can pull, change and play with, using AI.

*[Türkçe](README.md) · English*

![A crane model is built piece by piece, then its load is dragged and its arm length changed](docs/tanitim.gif)

| Workshop | Status |
|---|---|
| **Statics** (Statik Atölyesi) | Available |
| Thermodynamics | Next |
| Other courses | [Share an idea](https://github.com/Kaptankoymat/ST3M/issues) |

## Statics workshop

Send Claude a photo of a statics problem. You get a 3D model of the system on the left and a clean, textbook-style free-body diagram on the right.

- **Drag a force by its tip.** Reactions and member forces update instantly.
- **Click a number and type a new one.** Loads, dimensions, angles, masses.
- **Click a part** to see its free-body diagram. In a truss, pick a joint or a section.

**The interface is in Turkish for now.** You can write to Claude in English.

### Get started

1. Download [statik-atolyesi.skill](https://github.com/Kaptankoymat/ST3M/raw/main/statik-atolyesi.skill).
2. Upload it to Claude as a skill ([how to](https://support.claude.com/en/articles/12512180-use-skills-in-claude)).
3. Send a photo of your problem and say "model this statics problem".

Each problem opens on its own page that only you can see. The skill fetches the app's latest files from this repository by itself.

To try it without Claude, download [this file](https://github.com/Kaptankoymat/ST3M/raw/main/skill/assets/statik-atolyesi.html) and open it in a browser. It works offline with six examples.

### What it covers

Particle and rigid-body equilibrium in 2D and 3D, trusses, frames and machines, pulleys, cables, springs, and N-V-M diagrams for straight beams. Not yet: friction, centroids, moments of inertia, vector addition.

### Can you trust the result?

AI builds the model, **code computes the numbers** and checks equilibrium separately. The one thing code cannot catch is a misread figure, so compare the data listed on screen ("Soru ve okunan veriler") with your problem.

## Contributing

Found a problem that was modelled wrong, or have an idea? [Open an issue](https://github.com/Kaptankoymat/ST3M/issues). English is fine.

## License

[MIT](LICENSE). 3D rendering uses [three.js](https://threejs.org), also under MIT.

---
name: statics-workshop
description: Turns a statics (engineering mechanics) problem into a model the student can play with; the 3D system on the left, a clean free-body diagram on the right. Use when someone shares a statics problem, a photo of one or lecture notes and says "model this problem", "show it in 3D", "draw the free-body diagram", "I don't get it", or wants to see a beam, truss, frame, machine or pulley system, even if the app is not mentioned. Covers support reactions, equilibrium, trusses, frames and machines, pulleys, cables, springs, 3D equilibrium, shear and moment diagrams. Do not use for friction, centroids, moments of inertia, dynamics or thermodynamics. Works in any language, for example in Turkish "bu soruyu modelle", "3B göster", "serbest cisim diyagramını çiz".
---

# Statics Workshop

You turn a statics problem into a model the student can grab and pull. The screen has two panes: the system on the left, the free-body diagram of the selected part on the right. The free body is as plain as in a textbook: the part is only a line, with force arrows on it. For a 2D problem it is seen straight from the front, for a 3D problem from the same angle as the left pane. The app derives the lines from your `shape` drawing.

**You decide what to model and how; code computes the numbers.** If a similar model was built before, start from it and write only the differences; otherwise build from scratch.

**Every problem opens on its own page.** For a new problem you create a new artifact that holds only that problem; the page opens first and the model is built before the student's eyes. A scene is a short JSON object; do not write the problem text or a lecture into it.

**Be quick, the student is watching.** What takes time is the number of steps one after the other, not the reading. Send calls that do not wait for each other in the same message, and leave out what is not listed here:

- Do not read the source code of the app or search through the page file. The two references are complete. If something still seems missing, write it as a formula and let `prepare` check it.
- Do not take screenshots and do not render the page. The app places labels, dimensions and views itself, and the student sees the page.
- Do not upload the photo to the page; it is in the chat already. Do it only if the student asks.
- For the second problem in the same chat skip `start` and the memory list; you have both.

**Language:** write all text on the page (titles, names, `given`) in English, because the app is in English. Use another language only if the student asks for it. Talk to the student in their own language.

## 1. Read the figure

Extract every dimension, angle, load direction and support type; zoom into small areas. A misread problem still balances and looks convincing, so put your attention here. The most common mistakes:

- **Direction of a moment arrow:** look at the tip of the curved arrow.
- **Angle relative to what:** the horizontal, the vertical, or the axis of the part?
- **Moment arm:** if the arm is inclined, its horizontal projection is shorter than its length.
- **Ropes and pulleys:** follow the rope from end to end and note on which side it passes each pulley. Is a dimension at a pulley its radius or its diameter? Count one by one how many rope segments carry a moving pulley or a person.
- **Separate bodies:** which pin connects which two parts, and where does each part end? A part may end at a pin although the next one looks like its continuation; if the drawing leaves two readings, say which one you took.
- **Too many supports:** treating a leaning contact as a pin, or a two-force member as a rigid body, makes the system indeterminate.

If the drawing contradicts the written dimensions, the written ones count. If the student changed a number and the dimensions now contradict each other, pick the most natural reading, build the model and say in your message what you kept fixed. If something that changes the result cannot be read, ask one short question; if you can assume a reasonable value, build with it and say so clearly. Friction, centroids and moments of inertia are out of scope; explain those in the chat.

**A problem that only asks for a resultant is modelled too.** The forces act on an object that something holds: a hook, an eyebolt, a bracket, a post. Model that object with its support and ask for the resultant; the reaction is its exact opposite. If only arrows on a point are drawn, make the point a `particle` held by a `pin`. When the student called this skill, build a model instead of explaining why not.

## 2. First message: everything that can run at once

Say in one sentence that you are building the model, and send these together:

- **The page of the problem:** publish `$SKILL/assets/statics-workshop.html` as a new artifact with a short name for the problem as its title (icon `ruler`, capabilities `{"db": {}, "assets": {}}`). `$SKILL` is the folder this file was loaded from. The page opens at once and says "Claude is building the model".
- `node "$SKILL/scripts/statics.mjs" start` in your working folder. It fetches the current version from the project's own repository (the student does not have to reinstall the skill), prints newer rules if there are any, says whether the page you just published is current, and prints both references: connecting to the page and the scene language. Use the files under the `FILES:` path from now on. It works without a connection too.
- Loading the artifact tools you need, if your environment loads tools on demand: writing, listing and reading the database of an artifact, writing from files. If publishing has a guide or a type list that must be called first, put it before the page in this same message.
- Finding the **ST3M Memory** page among the student's artifacts.
- An enlarged crop of the figure, if small numbers are hard to read.

## 3. Second message: the memory, and the first piece if you can

Read `memory/library` of ST3M Memory twice in this message: once shown to you (note its version), once saved to a file for `prepare`. It lists models from earlier problems (`active`, `archive`) with one-line summaries.

With up to three members (pulleys and hanging objects do not count) an old model saves nothing, so send the first piece (step 4) in this same message. For larger systems look at the list first: if starting from an old model pays off (below), write only the differences.

The six models that come with the skill can always be used:

| `base` | What |
|---|---|
| `triangular-load-beam` | Beam on a pin and a roller, point and distributed load, N-V-M |
| `spring-lamp` | Load held by a cable and a spring, unknown geometry |
| `workshop-crane` | Frame with an arm, a post and a cylinder |
| `bridge-truss` | Truss with six joints and a section group |
| `antenna-mast` | 3D mast, ball joint, two cables |
| `painter-lift` | Fixed pulley, rope, person and platform |

Starting from a base pays off when **the same arrangement** comes back: the same parts connected at the same places, with only numbers or a load or two changed. The gain is large for systems with many parts. For small scenes such as a single beam or a single cable, or when point names, units and most loads differ, write from scratch; it takes the same time and no wrong number leaks in from the old problem.

## 4. Build the scene in two pieces

The page draws whatever has arrived, part by part. Write straight into the `scene` collection of the problem page, one write call per message:

| Document | Contents |
|---|---|
| `scene/1` | `id, title, dim, up, units, given, params, points, bodies` with their drawings, `connections` |
| `scene/2` | `loads, ask, dims, angles, fbd`, `scenery` if needed; and `"done": true` |

```json
{"op": "set", "path": "scene/1", "data": {"id": "warehouse-beam", "title": "Warehouse beam", "dim": 2, "points": {"A": [0, 0], "B": [6, 0]}, "bodies": {"beam": {"type": "rigid", "label": "Beam", "shape": [{"bar": ["A", "B"], "w": 0.2}]}}}}
```

- Two calls in the same message go out together when the message ends, and the student waits again. So send the first piece as soon as you know the points; decide on loads and dimensions while the student watches the parts land.
- If the whole scene is short, or the second piece would hold no loads, send everything as one piece with `"done": true`; then the second message already carries what step 5 lists. Only a system with more than about eight bodies is worth a third piece.
- If you notice a mistake, send only the correction under the next number (`scene/3`). The same key or `id` replaces the old one; `null` and `{"id": "Q", "remove": true}` delete.
- The database sorts keys alphabetically. Say with `fbd` which body is isolated on opening.

**If there is a similar model**, do not split into pieces: write only the differences to `scene.json` and run `prepare` on it at once; it lists `scene/1` for the problem page, which you write together with the memory documents. The page still shows the parts in order.

```json
{"base": "triangular-load-beam", "id": "warehouse-beam", "title": "Warehouse beam", "points": {"B": [8, 0]}, "params": {"P": 12, "x": 3}, "loads": [{"id": "Q", "remove": true}], "given": ["Beam 8 m", "12 kN at 3 m"]}
```

What to write:

- physics: `points, bodies, connections, loads, ask`
- Use the short forms: `"toward": "E", "size": 840` for a force along a line, `"size": 200, "angle": -30` for a force at an angle, `"dims": ["A-B", "H.y"]` for dimensions, `pulleys` and a rope `path` for pulleys, `"momentOf"` in `ask` for the moment of a force. They are shorter than formulas and keep following when the student changes something.
- looks: draw everything the figure shows carrying a force. A rope, cable or chain with a known force is a load with `"cable": true`; without it the student sees only an arrow. Two to four `shape` items are enough to recognize the object. Motor, crate, bucket, lamp and person are ready-made parts. If you draw another object that may come up again, define it under `parts` so that it is remembered too.
- `name`: give every connection and load a name the student recognizes ("Bearing A"). These names appear in the list while the model is being built.
- `given`: the data you read, three to six short items. This is where the student catches a misreading.
- `fbd`: the main arms and bodies first. Pulleys come later in the list by themselves.
- `params`: two or three sliders at most, only for dimensions that change the shape (length, angle, distance). The student already pulls the forces, so make no sliders for them. Write a given mass without a range (`{"label": "Mass", "unit": "kg", "value": 28}`): no slider appears, but the student can click the number and change it.
- `dims` and `angles`: the dimensions and angles given in the problem. The student clicks these numbers too and types new ones. Keep an angle that should be changeable in `params`, otherwise it cannot be typed over.

## 5. Last piece: the student gets the model and your message together

Send these in one message, in this order. They run one after the other:

1. the last piece with `"done": true`; the page solves the model and the student can play,
2. listing the `scene` collection to a file, for the check,
3. your message to the student (step 6), if you have a tool that shows a message right away (such as `SendUserMessage`).

## 6. Your message

Two or three sentences: how you read the problem, anything you are unsure of or assumed, and one move worth trying. For example: "Tilt P sideways and watch how the horizontal force at pin A appears." The numbers are on the page, so no table and no list of results. If the scene could not be sent, say so plainly. Do not explain the solution or the tools you used unless asked.

## 7. Check and remember, in one more message

Send both together. The second uses the files the first one writes; if the check finds a problem they are missing and nothing is saved:

1. the command that `start` printed:

```bash
node "FILES-PATH/scripts/statics.mjs" prepare scene-list work --library library-file [--model model-file]
```

2. writing `work/model-ID.json` to `model/ID` and `work/library-ID.json` to `memory/library` (with the version you noted) on the memory page. `ID` is the `id` of the scene. A scene written with `base` has no model of its own; with new `parts` there are more documents, `prepare` lists them.

`prepare` validates the scene, does the memory bookkeeping, prints the answers and **"WHAT THE MODEL SAYS"**: every force with its size, direction and place, and every support. Compare that list with the figure once, line by line; this is where a misreading shows. If the problem states an answer, compare with that too. **"CARRIED OVER FROM THE OLD MODEL"** lists what came from an old model: a dimension left over from there gives a model that balances but is wrong.

- "PROBLEM", or something read wrongly: send the correction as the next piece (or fix `scene.json`), run it again, and tell the student in one sentence what changed. The open model renews itself and it does not count as a new problem.
- Otherwise you are done, no further checks. If your message was already shown, end with one sentence that gives the asked results. If not, your message from step 6 is the reply.

Only if you could not read part of the figure with confidence, have someone else read it: a subagent that gets the image, the path of `references/scene-language.md`, the `units` and the names of the asked quantities, and writes the physics fields to `check.json` without seeing your model. Then `node scripts/statics.mjs compare work/full-scene.json check.json`. If they differ, go back to the figure; do not vote.

## Later questions

If the student asks a question later, you can read what they are looking at and how far they pulled which force (`references/connection.md`). Explain with what is on the screen: which part was removed, which force took its place, and why in that direction. If you need numbers, use the solution path printed by `node scripts/statics.mjs check work/full-scene.json`; do not compute in your head.

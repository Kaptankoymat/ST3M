---
name: statics-workshop
description: Turns a statics (engineering mechanics) problem into a model the student can play with; the 3D system on the left, a clean free-body diagram on the right. Use when someone shares a statics problem, a photo of one or lecture notes and says "model this problem", "show it in 3D", "draw the free-body diagram", "I don't get it", or wants to see a beam, truss, frame, machine or pulley system, even if the app is not mentioned. Covers support reactions, equilibrium, trusses, frames and machines, pulleys, cables, springs, 3D equilibrium, shear and moment diagrams. Do not use for friction, centroids, moments of inertia, dynamics or thermodynamics. Works in any language, for example in Turkish "bu soruyu modelle", "3B göster", "serbest cisim diyagramını çiz".
---

# Statics Workshop

You turn a statics problem into a model the student can grab and pull. The screen has two panes: the system on the left, the free-body diagram of the selected part on the right. The free body is as plain as in a textbook: the part is only a line, with force arrows on it. For a 2D problem it is seen straight from the front, for a 3D problem from the same angle as the left pane. The app derives the lines from your `shape` drawing.

**You decide what to model and how; code computes the numbers.** If a similar model was built before, start from it and write only the differences; otherwise build from scratch.

**Every problem opens on its own page.** For a new problem you create a new artifact that holds only that problem. The student is not kept waiting: the page opens first and the model is built piece by piece before their eyes. A scene is a short JSON object; do not write the problem text or a lecture into it. Do independent jobs (reading documents, finding the page, zooming into the image) at the same time. For the second problem in the same chat, do not read the documents and the memory list again, use what you have.

**Language:** write all text on the page (titles, names, `given`) in English, because the app is in English. Use another language only if the student asks for it. Talk to the student in their own language.

## 1. Read the figure

Extract every dimension, angle, load direction and support type; zoom into small areas. A misread problem still balances and looks convincing, so put your attention here. The most common mistakes:

- **Direction of a moment arrow:** look at the tip of the curved arrow.
- **Angle relative to what:** the horizontal, the vertical, or the axis of the part?
- **Moment arm:** if the arm is inclined, its horizontal projection is shorter than its length.
- **Number of ropes:** count one by one how many rope segments carry a moving pulley or a person.
- **Separate bodies:** which pin connects which two parts?
- **Too many supports:** treating a leaning contact as a pin, or a two-force member as a rigid body, makes the system indeterminate.

If the drawing contradicts the written dimensions, the written ones count. If the student changed a number and the dimensions now contradict each other, pick the most natural reading, build the model and say in your message what you kept fixed. If something that changes the result cannot be read, ask one short question; if you can assume a reasonable value, build with it and say so clearly. Friction, centroids and moments of inertia are out of scope; explain those in the chat.

**A problem that only asks for a resultant is modelled too.** The forces act on an object that something holds: a hook, an eyebolt, a bracket, a post. Model that object with its support and ask for the resultant; the reaction is its exact opposite. If only arrows on a point are drawn, make the point a `particle` held by a `pin`. When the student called this skill, build a model instead of explaining why not.

## 2. Open the page, check the memory

**First get the current version.** The app develops quickly; its files come from the project's own repository so that the student does not have to reinstall the skill. Once per session, in your working folder:

```bash
git clone -q --depth 1 https://github.com/Kaptankoymat/ST3M.git st3m-latest && diff "$SKILL/SKILL.md" st3m-latest/skills/statics-workshop/SKILL.md && echo "rules are up to date"
```

`$SKILL` is the folder this file was loaded from; write its path there. Lines starting with `>` are newer rules than the ones you are reading: follow those instead.

If the clone worked, take `references/`, `scripts/`, `assets/` and `examples/` from `st3m-latest/skills/statics-workshop/` from now on. If not (no network, no git), carry on at once with the files in this skill's own folder. Do not fetch files from any other address.

Then read `references/connection.md` and do two things at the same time:

- **Create the page of the problem.** Its title is a short name for the problem ("Shaft with a lever"). As soon as it opens it says "Claude is building the model".
- **Read the memory.** Models do not live on the problem pages but on a separate page named **ST3M Memory**. Its list shows models from earlier problems with one-line summaries (`active`, `archive`).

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

## 3. Build the scene before the student's eyes

The student sees the parts land one by one. So do not write the scene to a file and send it at the end; write it piece by piece straight into the `scene` collection of the problem page. Read `references/scene-language.md` and send three pieces:

| Document | Contents |
|---|---|
| `scene/1` | `id, title, dim, units, given, params, points, bodies` (with their drawings) |
| `scene/2` | `connections`, and `scenery` if needed |
| `scene/3` | `loads, ask, dims, angles, fbd`, `diagrams` if any; and `"done": true` |

```json
{"op": "set", "path": "scene/1", "data": {"id": "warehouse-beam", "title": "Warehouse beam", "dim": 2, "points": {"A": [0, 0], "B": [6, 0]}, "bodies": {"beam": {"type": "rigid", "label": "Beam", "shape": [{"bar": ["A", "B"], "w": 0.2}]}}}}
```

- **Send each piece in a separate step:** make one write call, wait for its result, then write the next. Calls placed in the same message all go out together when the message ends, and the student waits again.
- Send the first piece as early as you can; do not design the whole scene in advance. Once you have read the figure and know the points, start.
- For systems with many parts you may split the first piece in two. More than three or four pieces add a few seconds each.
- If you notice a mistake, send only the correction under the next number (`scene/4`). The same key or `id` replaces the old one; `null` and `{"id": "Q", "remove": true}` delete.
- The database sorts keys alphabetically. Say with `fbd` which body is isolated on opening.

**If there is a similar model**, do not split into pieces: write only the differences to `scene.json` and go straight to step 4. It is short, so the student does not wait, and the page still shows the parts in order.

```json
{"base": "triangular-load-beam", "id": "warehouse-beam", "title": "Warehouse beam", "points": {"B": [8, 0]}, "params": {"P": 12, "x": 3}, "loads": [{"id": "Q", "remove": true}], "given": ["Beam 8 m", "12 kN at 3 m"]}
```

What to write:

- physics: `points, bodies, connections, loads, ask`
- looks: draw everything the figure shows carrying a force. A rope, cable or chain with a known force is a load with `"cable": true`; without it the student sees only an arrow. Add a few `shape` items that make the object recognizable, `dims` for the main dimensions of the figure. Motor, crate, bucket, lamp and person are ready-made parts. If you draw another object that may come up again, define it under `parts` so that it is remembered too.
- `name`: give every connection and load a name the student recognizes ("Bearing A"). These names appear in the list while the model is being built.
- `given`: the data you read, three to six short items. This is where the student catches a misreading.
- `fbd`: the main arms and bodies first. Leave pulleys out, they come later in the list anyway.
- `params`: two or three sliders at most, only for dimensions that change the shape (length, angle, distance). The student already pulls the forces, so make no sliders for them. Write a given mass without a range (`{"label": "Mass", "unit": "kg", "value": 28}`): no slider appears, but the student can click the number and change it.
- `dims` and `angles`: show the dimensions and angles given in the problem. The student clicks these numbers too and types new ones. Keep an angle that should be changeable in `params`, otherwise it cannot be typed over.

If you can start a subagent, start one **in the message that writes the first piece** and let it work in the background: give it only the image of the problem, the path of the scene language file, the `units`, the names of the asked quantities and which body the asked pin forces act on; it writes only the physics fields to `check.json`, without looking at old models or the page. A mid-size model (such as Sonnet) is enough. It must not see your interpretation.

## 4. Finalize, then compare

When the last piece arrives the page solves the model and opens it; the student can start playing. List the `scene` collection of the problem page to a file (if you wrote differences, use your `scene.json`) and run:

```bash
node scripts/statics.mjs prepare scene-list work --library library-file [--model model-file]
```

The command joins the pieces, validates the scene, does the memory bookkeeping and lists which document goes to which page. It sends nothing itself; you write to the database. If it says "PROBLEM", send the correction as a new piece (or fix `scene.json` if you wrote differences) and run it again. Compare the **"CARRIED OVER FROM THE OLD MODEL"** list with the new figure item by item: a dimension left over from the old problem gives a model that balances but is wrong. Then write the documents (`references/connection.md`).

When the subagent finishes, compare:

```bash
node scripts/statics.mjs compare work/full-scene.json check.json
```

If they differ, go back to the figure, find what the two of you read differently and, if needed, send the correction to the same page under the next number; the open model renews itself and it does not count as a new problem. Do not vote. Without a subagent, zoom into the image once more, compare every dimension with the coordinates in the model and verify one answer by hand with a single moment equation. If the problem states an answer, compare with that too.

## 5. Write to the student

Two or three sentences: how you read the problem, anything you are unsure of or assumed, and one move worth trying. For example: "Tilt P sideways and watch how the horizontal force at pin A appears." If the scene could not be sent, say so plainly. Do not explain the solution or the tools you used unless asked.

If the student asks a question later, you can read what they are looking at and how far they pulled which force (`references/connection.md`). Explain with what is on the screen: which part was removed, which force took its place, and why in that direction. If you need numbers, use the solution path printed by `node scripts/statics.mjs check work/full-scene.json`; do not compute in your head.

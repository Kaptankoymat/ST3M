# Scene language

A scene is a single JSON object. Wherever a number is expected you can write a number or an expression: `"L*cos(a)"`. Expressions use `+ - * / ^`, parentheses, `sin cos tan asin acos atan atan2 sqrt abs min max pi` and `g` (9.81). **Angles are in degrees.**

In a live build you send this object in pieces (SKILL.md, step 4). The last piece also has `"done": true`. A part tied to a point that has not arrived yet stays hidden until that point arrives.

## Axes and units

- `dim`: `2` or `3`.
- 2D: +x right, +y up. Moments are positive counterclockwise.
- 3D: use the axes of the figure (right-handed). z is assumed to point up; if another axis points up in the figure write `"up": "y"` or `"up": "x"`.
- `units`: `{"force": "kN", "length": "m"}`. Use one system throughout the scene. If a mass is given write the weight as `m*g`; in a kN scene `m*g/1000`.

## Points and bodies

```json
"points": {"A": [0, 0], "C": ["-b", 1.6]},
"bodies": {"arm": {"type": "rigid", "label": "Arm", "shape": [...]}, "B": "particle"}
```

- `rigid`: force and moment equilibrium.
- `particle`: force equilibrium only. Truss joints, rings, pins, small pulleys and everything whose forces pass through one point.
- The ground and walls are not bodies; they are `"ground"`.
- Point names with a single capital letter are written on the figure. Give helper points names like `M1`.
- Do not make a body out of a part with pins at both ends and no load on it; write it as a `link`.

## Connections (unknowns)

Each has a unique `id` (letters, digits, `_`). The force found is the one **acting on body `a`**; the opposite acts on body `b`. Without `b` it is the ground.

| `type` | Fields | Result |
|---|---|---|
| `pin` | `at, a, b` | `fx, fy` (`fz` in 3D), `mag`. In 3D a ball joint |
| `roller` | `at, a, b, normal` | `N`. Roller, smooth surface, contact. `normal` is the direction that **pushes** body a |
| `fixed` | `at, a, b` | `fx, fy, mz` (six components in 3D). Fixed support |
| `bearing` | `at, a, axis` | 3D radial bearing: two forces square to the axis. For a thrust bearing use `pin` |
| `link` | `from, to, a, b` | `T`, + tension. Truss member, cylinder, two-force member. `from` is on a, `to` on b |
| `cable` | `from, to, a, b` | `T`. Pulls only |
| `rope` | `path`, see [Pulleys and ropes](#pulleys-and-ropes-2d); long form `pulls: [{"body","at","toward"}]` with `route` for drawing | `T`. Continuous rope over pulleys |
| `force` | `at, a, dir` | `F`. External force of unknown size |
| `moment` | `a, at, dir` | `M`. External moment of unknown size |

In 3D the components are `fx fy fz` and for `fixed` also `mx my mz`. `dir` and `normal` can be `[x, y, z]` or `{"from": "A", "to": "D"}`. The `axis` of a bearing must be x, y or z; for an inclined shaft write two `roller`s with `bothSides`, square to the shaft and to each other.

Extra fields: `name` (what the student sees: "Pin C"), `label` (force symbol: "F_AB"), `spring: true` (draws a spring), `look: "piston"` (draws a cylinder), `side: [1, 0]` (direction from the ground to the body; write it for supports on a wall), `bothSides: true` (if a roller can hold in both directions).

`name` appears next to the force in the free-body list: it says which force stands for which part.

### Pulleys and ropes (2D)

Code finds the tangent points, the arcs, the pulley bodies and their pins. Do not compute tangent points yourself.

```json
"pulleys": {"B": {"r": 0.2, "on": "arm"}, "C": {"r": 0.2, "on": ["arm", "strut"]}},
"connections": [{"id": "T", "type": "rope", "name": "Rope", "path": [{"at": "E", "body": "strut"}, {"over": "B", "turn": "cw"}, {"over": "C", "turn": "cw"}, {"weight": "m*g", "drop": 0.4}]}]
```

- `pulleys`: the key names the pulley, its body and its pin; `at` is its centre (without it the point with the same name), `r` the radius. `on` is what carries it: a body, `"ground"` (default, with `side`), or a list when one pin joins several parts and the pulley. The pin force is `B.fx, B.fy`, **acting on the part that carries the pulley** (with `"ground"`: on the pulley itself). With a list the pin is a small body of its own and the forces on the parts are named pulley, underscore, body key: `C_arm.fx`, `C_strut.fx`.
- `path`: from one end of the rope to the other. `{"at", "body"}` is an end tied to a part (no `body`: the ground), `{"over", "turn"}` a pulley. `turn` is how the rope goes around it when you follow the path: `cw` (over the top from left to right) or `ccw`.
- `{"weight": "m*g", "drop": 0.4}` as an end hangs an object from the rope with its load `W`; `drop` is the free length. Optional: `name`, `id` (body), `load` (id of the load). For an object of your own, or one hanging from a moving pulley, use `{"at", "body"}`.
- The tension is `T.T`. `pulls` with `at` and `toward` is the long form for everything this does not cover.

## Loads (knowns)

```json
{"id": "W", "name": "Motor weight", "label": "W", "body": "arm", "at": "G", "force": [0, "-m*g"], "hang": true}
{"id": "Q", "name": "Distributed load", "label": "Q", "body": "beam", "from": "A", "to": "B", "w0": 0, "w1": 4, "dir": [0, -1]}
{"id": "M", "name": "Applied moment", "label": "M", "body": "beam", "at": "C", "moment": -20}
```

- **Short forms for a force** (instead of `force`): `size` with one of
  - `"toward": "E"`: from `at` towards a point. With `"cable": true` the whole cable is drawn up to that point with a small anchor there; `side` turns the anchor to its wall (`[0, 0, 1]`: the wall is behind, facing +z).
  - `"angle": -30`: 2D, degrees counterclockwise from +x.
  - `"dir": [3, 4, 0]` or `"dir": {"from": "A", "to": "B"}`: only the direction counts.

  `{"id": "T", "name": "Cable CE", "label": "T_CE", "body": "pipe", "at": "C", "toward": "E", "size": 840, "cable": true}`
- A distributed load has intensity `w0` at `from` and `w1` at `to`, linear in between. Split a parabolic load into parts or write its resultant.
- In 3D `moment` is a vector: `[0, 200, 0]`. A clockwise 2D moment is negative.
- `hang: true`: the arrow is drawn leaving the point. Use it for hanging weights.
- `cable: true`: the known force pulls through a rope, cable or chain. The left pane draws the rope and puts the arrow at its end; it turns with the force. If the point lies in the opening of a ring or hook, the rope loops around the material. The free body still shows only the arrow. For a rope of a certain length write a number or expression: `"cable": 2`. A rope of **unknown** tension is a `cable` connection instead.
- The student grabs point and distributed loads by the tip. If the point of a load is used in no connection and no `shape`, it can also slide along the part; so give a load on a beam its own point.

## Asked quantities

```json
"ask": [{"name": "F_AB", "of": "AB", "comp": "T"}, {"name": "Length AC", "expr": "d/cos(a)", "unit": "m"}]
```

Expressions may use results of connections (`AB.T`, `C.fx`, `C.mag`), coordinates (`A.x`) and `params`, but not loads.

**Moment of a force**, given or unknown: `{"name": "Moment of T about OA", "momentOf": "T", "about": ["O", "A"]}`. `about` is a point (2D: counterclockwise positive; 3D: the magnitude, or one component with `"comp": "x"`) or a line through two points (positive from the first to the second). `momentOf` is the `id` of a load or connection. The value gets its own line on the screen and follows every change.

## Sliders and unknown geometry

```json
"params": {"m": {"label": "Motor mass", "unit": "kg", "value": 150, "min": 20, "max": 300, "step": 5}, "L0": 0.4}
```

A parameter written as a plain number is a constant. Without `min` and `max` no slider appears, only a number that can be clicked and changed. Keep the range wide but not so wide that the system stops making sense.

If the geometry is unknown (sag, spring extension) write a condition:

```json
"solve": {"params": {"d": {"guess": 0.9, "min": 0.05, "label": "Distance", "message": "The spring touched the wall."}}, "conditions": ["AB.T = k*(D-d-L0)"]}
```

`limits` (optional): with `[{"expr": "L-x", "message": "The load is off the beam."}]` the scene is invalid when the expression becomes negative.

## Free body and text

- `title`, `given: []`, `assumptions: []`. `question` is optional; if you write it, use your own words and one sentence.
- `fbd`: names of the bodies or groups to show first in the right pane. The first one is selected on opening. Without it rigid bodies come in order. All bodies and "Whole system" can be selected anyway.
- `groups`: bodies isolated together. This is how the method of sections works in a truss: `{"left": {"label": "Left of the section (A, B, F)", "bodies": ["A", "B", "F"]}}`.
- `diagrams`: `[{"body": "beam", "from": "A", "to": "B"}]` enables the shear and moment diagram button. Only if the problem asks for it, in 2D and on a straight body. Give applied moments on that body an `at`.

## Drawing

The `shape` list of a body moves with it; the `scenery` list is the fixed surroundings (wall, floor). Points can be names or coordinates. Sizes are in the length unit of the scene.

| Item | Fields |
|---|---|
| `{"bar": ["A", "B", "C"]}` | flat bar, `w` thickness |
| `{"cyl": ["A", "B"]}` | cylinder, `r` |
| `{"tube": ["A", [1, 2], "B"]}` | curved tube, `r` |
| `{"cone": ["base", "tip"]}` | cone, `r` |
| `{"box": "G"}` | box centred at G, `size: [x, y, z]`, `turn` in degrees |
| `{"ball": "A"}` | sphere, `r` |
| `{"disk": "M"}` | pulley or wheel, `r`, `w` thickness, `axis` |
| `{"plate": ["A", "B", "C", "D"]}` | flat plate, `w` thickness |
| `{"part": "motor", "at": "G"}` | ready-made part: `motor crate bucket lamp` (hanging from `at`), `person` (feet at `at`). `scale`, `flip: true` |

You can define your own part: `"parts": {"barrel": [{"cyl": [[0, 0], [0, -0.5]], "r": 0.2}]}`. Coordinates are relative to the attachment point and plain numbers. Once used it enters the memory under its name.

`c` colour: `steel navy light orange teal wood red blue green concrete white black yellow` or `"#rrggbb"`. Without `shape` a body is drawn as bars joining its points. Supports, cables, `link` members and force arrows are drawn automatically; do not repeat them as `shape`. The small base of a support is drawn, but not the wall or floor behind it; add it if you like: `"scenery": [{"box": [-0.25, 1.5], "size": [0.2, 4, 0.8]}]`.

- In a 2D scene you may add a third number to a `shape` coordinate: `[1, 2, 0.15]` brings the part forward. This separates bars that cross without being connected.
- The free-body pane does not show the `shape` drawing; from the axes of `bar`, `cyl` and `tube` it derives lines that join the points where forces act. A pulley becomes the lines from its centre to the points where the rope leaves it, a box or plate its outline. In a group, pulleys and ropes appear only where they carry a load to a member. If the resulting line does not describe the part, write it yourself on the body: `"line": [["A", "B", "C"]]`.
- `dims`: `["A-B", "H.y"]`. `"A-B"` is the distance between two points, `"H.y"` the coordinate of a point measured from the axis plane. The app finds a free place. To choose it yourself: `{"from": "A", "to": "B", "offset": [0, -1]}`, in screen scale along the scene axes.
- The student can click loads, `dims` and `angles` that depend on an angle in `params` and type a new number. If a dimension depends on a parameter the parameter changes, otherwise the points at one end of the dimension shift. A length found by `solve` cannot be typed.
- `angles`: `[{"at": "A", "from": [-1, 0], "to": "C"}]`. `from` and `to`: a direction or a point.
- A 3D scene is seen from the +x and +z side, slightly from the right; the student can rotate it. The app shows the directions of x, y, z; do not draw axes.
- `labels`: names of the points to show; an empty list shows none.

## Starting from an old model

With `"base": "ID"` that model is taken and what you write is applied on top of it. `id` and `title` must be new.

- `points, bodies, params, units`: only the keys you write change, `null` deletes. A plain number for a parameter changes its value and widens the slider range by itself.
- `connections, loads` match by `id`, `ask` by `name`. The fields you write change; `{"id": "Q", "remove": true}` deletes; a new `id` adds.
- `shape, dims, angles, fbd, diagrams`: if you write them they are replaced as a whole, otherwise they stay.
- `given, assumptions, question` are not carried over from the old problem; write new ones.

## Common patterns

- **Truss:** every joint is a `particle`, every member a `link`. Members + reactions = 2 × joints.
- **Frame or machine:** every part is a separate `rigid`, joined by `pin`.
- **Three or more parts on one pin:** make the pin a `particle` and connect each part to it with its own `pin`. Two parts at the same point are connected directly with a `pin`.
- **Moving pulley:** give it `on` the part that hangs from it (hook block, platform); the rope path runs around its underside.
- **Person on a platform:** two separate bodies with a `roller` (contact) between them.
- **Internal forces at a point (N, V, M):** split the body there and join it with `fixed`. Diagrams need no splitting.
- **An arm hanging only from parallel links** can sway; without a horizontal load this is not a problem and equilibrium is solved.
- **A point measured from another point:** points cannot see each other (`"B.x+x"` does not work), so put the shared length into `params` as a constant: `"LB+x"`.
- **Unknown load** ("find the balancing mass"): use a `force` connection and ask for the mass with `"expr": "L.F/g"` in `ask`.
- **Hook, eyebolt or bracket pulled by known forces** ("find the resultant"): the object is a `rigid` held by a `fixed` support at the wall, the ropes are loads with `cable: true`. Ask for the resultant from the reaction: `"expr": "sqrt(A.fx^2+A.fy^2)"`. If the figure gives no distance to the wall, assume one and write in `assumptions` that only the wall moment depends on it.
- **Moment of a cable force about a line** ("about the diagonal AD of the frame"): the frame with its real hinges, the cable as a load with `toward`, `ask` with `momentOf`. Hinges on one line let the frame turn; if the problem gives nothing else that holds it, add `{"id": "M", "type": "moment", "a": "frame", "at": "A", "dir": {"from": "A", "to": "D"}, "name": "Holding moment"}`.
- **Smooth wall:** `roller` with `normal` pointing out of the wall.
- **Pairs of 3D hinges or bearings:** write only the reactions the problem allows, otherwise the system becomes indeterminate.

## Small example

```json
{"v": 1, "id": "sign", "title": "Sign on a cable", "dim": 2, "units": {"force": "N", "length": "m"},
 "given": ["Arm 2 m", "Sign 12 kg, at end B", "Cable at 40° to the horizontal"], "assumptions": ["The arm is weightless"],
 "params": {"m": 12, "a": {"label": "Cable angle", "unit": "°", "value": 40, "min": 15, "max": 70, "step": 1}},
 "points": {"A": [0, 0], "B": [2, 0], "C": [0, "2*tan(a)"]},
 "bodies": {"arm": {"type": "rigid", "label": "Arm", "shape": [{"bar": ["A", "B"], "w": 0.08}, {"plate": [[1.4, -0.2], [2, -0.2], [2, -0.7], [1.4, -0.7]], "w": 0.04, "c": "green"}]}},
 "connections": [{"id": "A", "type": "pin", "at": "A", "a": "arm", "name": "Pin A", "side": [1, 0]}, {"id": "BC", "type": "cable", "from": "B", "to": "C", "a": "arm", "name": "Cable BC", "label": "T_BC"}],
 "loads": [{"id": "W", "name": "Weight of the sign", "label": "W", "body": "arm", "at": "B", "force": [0, "-m*g"], "hang": true}],
 "ask": [{"name": "T_BC", "of": "BC", "comp": "T"}, {"name": "A_x", "of": "A", "comp": "fx"}],
 "angles": [{"at": "B", "from": [-1, 0], "to": "C"}], "dims": [{"from": "A", "to": "B", "offset": [0, -1.4]}]}
```

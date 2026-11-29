# Machine Base: art parts list

Every part, what would need modelling in Blender or drawing in Illustrator, and what should stay drawn by the program.
Nothing has been replaced. All art is still drawn in code (`src/*draw.js`, `src/cozy.js`), except for one trial.

## Trial: the Blender boiler

Select a boiler, then **Part → Drawn as → Blender trial** (Workshop style only; others keep the line art).

| Piece | File in `art/blender/` | In the game |
| --- | --- | --- |
| Body | `boiler-body.webp` | still |
| Fire, 6 frames | `boiler-flames.webp` | cycles; taller with more fire |
| Grate bars | `boiler-grate.webp` | over the fire |
| Needle | `boiler-needle.webp` | turns with steam pressure |

The casing, pipes, shaft and steam puffs stay drawn by the game. The four pictures come to about 32 KB (42 KB inside the HTML file).
At that rate the 21 modules would add roughly 0.9 MB, inside the 2 MB budget.

To change it: edit `boiler.py`, then run

```
blender --background --factory-startup --python art/blender/boiler.py
node art/blender/embed.mjs
node build.mjs
```

This used Blender 5.2 from the command line. The Blender MCP add-on was not used.

## Sheets

`node pieces.mjs` makes `art/machinebase-pieces.png`: 317 separate pieces, each once, with sizes (the list is `art/pieces-list.js`,
redrawn after the game's own drawing code). `node sprites.mjs` makes a sheet of the 97 whole parts.
Both were last made before the kitchen was redrawn to scale with six household things, so the house pieces on them are out of date.

## How new art would get into the game

| Route | Made in | In the browser | Good for | Cost |
| --- | --- | --- | --- | --- |
| **SVG paths** | Illustrator (or any vector editor) | Drawn as vectors, recoloured by the game | Flat parts, items, decor, icons | Very small. Keeps all five styles (Workshop, Blueprint, Ink, Night shift, Silhouette) |
| **Sprites** | Blender, rendered straight on (orthographic) to PNG | Images, one per moving piece | Rounded, solid machinery | Roughly 10 to 40 KB a piece. Blueprint, Ink and Silhouette would need their own renders, or keep the code art for those styles |
| **Code** | stays as it is | Vectors | Anything whose size or shape changes with a setting | Nothing |

**Recommendation:** try one module (the boiler) and one loose item (the barrel) both ways, compare them in the game, then choose.
The current look is flat with layers, which SVG keeps and rendered sprites change.

## Rules for any new part

- 1 game metre = 256 px for sprites (a module is 512 x 410). Front view, no perspective, light from upper left, transparent background.
- Every **moving piece is its own object**, exported separately, with its pivot at the object origin. The game turns and slides it.
- Outlines stay inside the shape the physics uses (the sizes below), or things will seem to float or sink.
- Keep one flat colour area that the game can tint (many parts can be recoloured).
- Whole art budget: under 2 MB, so the single offline HTML file stays quick on an iPad.

## Engine modules (21) — Blender, highest priority

All are 2.0 x 1.6. They share one kit, made once: casing (frame, glass, solid), corner rivets, shaft and coupling collar,
steam and air pipes with joints, drive wheel and pulley, belt deck with rollers (marked **deck**), on/off pip.

| Module | Still pieces | Moving pieces |
| --- | --- | --- |
| Boiler | drum with bands, firebox, chimney, gauge face | flames, gauge needle |
| Steam engine | cylinder, steam pipe | flywheel, connecting rod, crosshead, piston rod |
| Electric motor | finned housing, feet | fan |
| Furnace (deck) | brick body, arch, flue | flames |
| Flywheel | pedestal | spoked wheel (rim thickness follows weight: 2 or 3 versions) |
| Gearbox | case | two cogs (three sizes) |
| Cog train | none | cogs in 4 metals (stays code if cog count keeps varying) |
| Air compressor | cylinder, tank, gauge face | piston, crank cog, needle |
| Piston bank | cylinder (steam and air colours), feed pipe | rod with head |
| Whistle stack | three whistles, manifold, timer face | timer hand |
| Gauge board | wooden board, 3 dial faces | 3 needles, indicator lamps |
| Hopper (deck) | hopper cone, collar | heap of the chosen load (4) |
| Belt deck (deck) | legs | cog |
| Stamping press (deck) | posts, crown | ram, die, cog |
| Flour mill (deck) | funnel, bed stone | runner stone, cog |
| Sawmill (deck) | beam, arm | circular blade |
| Bottling line (deck) | tank | filler nozzle, cog |
| Bucket lift (deck) | rails | sprockets, bucket |
| Water pump | A-frame, water tank | rocking beam, pump rod |
| Chopper (deck) | head beam | blade, ram, cog |
| Dynamo | base, drum shell | armature, lamp (on and off) |

Loads on the decks (SVG or small sprites): ore, grain, logs, glass, brass ingot, flour sack, cut planks, filled bottle.

## Objects for emitters (16) — Illustrator, or Blender

These are cut into pieces while running, so the **cut faces must come from code**. Art is a flat texture clipped to each piece,
which is why SVG is the better fit here.

| Object | Notes |
| --- | --- |
| Ball | shine and seam; any radius |
| Crate | planks and braces; any width and height |
| Domino | pips |
| Weight | ring, number stays as text |
| Triangle, Hexagon, Star | plain painted shapes |
| Stone block | cracks and speckle |
| Loose board | grain, nail heads |
| Axe | handle and head are separate shapes |
| Log | bark side, end grain |
| Barrel | staves, two hoops |
| Anvil | horn and foot |
| Cheese wedge | holes |
| Loose cog | teeth |
| Bottle | glass, label, cork |

## Cutting machines, emitter and lever (6) — Blender

| Part | Still pieces | Moving pieces |
| --- | --- | --- |
| Emitter | funnel body, lip, badge, lamp | badge picture follows the chosen object (code) |
| Throttle lever | base, scale arc | lever with red knob; the figure stays text |
| Slicing wire | two end posts (wire itself: code, any length) | none |
| Spinning saw | motor lamp | blade (any radius: one sprite scaled) |
| Knife wheel | stand, hub | one blade, repeated 2 to 6 times |
| Guillotine | posts, feet, cross head (height varies: tile the posts) | weighted blade, rope |

## Loose drive, linkage, air and track parts (24)

| Part | Route | Notes |
| --- | --- | --- |
| Cog, Motor | code teeth, Blender hubs | tooth count and radius vary |
| Pulley, Crank wheel, Cam, Paddle wheel | Blender hubs and spokes | rim follows radius; cam outline varies |
| Lever, Swing hammer | Blender head, pivot and stand | beam length varies |
| Rail block | Blender block and end stops | rail length varies |
| Compressor, Air tank, Valve | Blender | fan; tank pressure text; valve handle |
| Piston, Bellows | Blender end caps | barrel and folds stretch (code) |
| Air jet, Whistle, Gauge | Blender | gauge needle |
| Ramp, Block, Funnel, Peg, Sliding gate | code, with wood and iron textures | any size |
| Conveyor | Blender roller, tiled belt | any length |
| Ball dropper | Blender | none |

## Switches, signals and signs (7)

| Part | Route | Moving or changing pieces |
| --- | --- | --- |
| Pressure pad, Bump button | Blender | plate and cap, down and up |
| Light beam | Blender end boxes | beam is code |
| Timer | Illustrator face | sweep and hand are code |
| Lamp | Blender | lit and unlit bulb in 4 colours; glow is code |
| Bell | Blender | bell swings, clapper |
| Sign | code | words and size vary |

## Classic mechanisms (6) — Blender

| Part | Pieces |
| --- | --- |
| Rack and pinion | rack tooth (repeated), guide rail |
| Worm drive | worm wheel with spiral |
| Ratchet | toothed wheel (both directions), pawl |
| Geneva drive | star wheel (per step count), drive disc with pin |
| Clutch | two plates, two jaws, shaft, lamp |
| Pendulum clock | case, face, pendulum, escape wheel, anchor |

## Natural power (4) — Blender

| Part | Pieces |
| --- | --- |
| Water wheel | wheel with buckets, A-frame, chute, trough (water is code) |
| Windmill | tower, cap, one sail repeated 4 times |
| Hand crank | stand, wheel, handle |
| Clockwork spring | case, winding bar (spring coil is code) |

## Electricity (3)

| Part | Route |
| --- | --- |
| Knife switch | Blender: base, blade |
| Battery | Blender body; charge bars code |
| String of lights | one bulb sprite; the cord is code |

## Company and decor (8) — the most character per piece

| Part | Route | Pieces |
| --- | --- | --- |
| Workshop cat (4 coats) | Blender or Illustrator | asleep body, awake head, tail |
| Tinkerer (4 overalls) | Blender or Illustrator | body, head, waving arm, oil can |
| Pot plant (fern, cactus, ivy) | Illustrator | pot, leaves |
| Window | code | sky and hills change with the hour; frame texture only |
| Kettle | Blender | steam is code |
| Shelf of jars | Illustrator | 4 jars, bracket; width varies |
| Rug | Illustrator | repeating pattern |
| Lantern | Blender | lit and unlit |

## Connectors, supports and scenery

| Thing | Route |
| --- | --- |
| Belts (flat, V, toothed, chain, cord) | code, with a repeating link or stitch tile per style |
| Pipes, wires, shafts, ropes, rods, springs | code (any path); Blender end fittings and pins |
| Scaffolding (timber, iron lattice, steel beam) | one repeating beam tile each, foot plate, bolt, deck plank, ladder rung |
| Wall brackets | wall plate, bolt, strut end |
| Hangers | chain link, turnbuckle, eye bolt, roof plate |
| Floor, walls, paper | Illustrator textures, optional |
| Steam, sparks, water, glow, daylight | stay as code |
| Toolbar and palette icons | Illustrator (`src/icons.js`) |

## Suggested order

1. Trial: boiler in Blender (done, awaiting a verdict) and a barrel in SVG (not started). Decide the route.
2. The module kit, then the 21 modules.
3. Company and decor.
4. Emitter, lever and cutters; objects.
5. Mechanisms, natural power, electricity.
6. Loose parts, connector fittings, scaffolding tiles, icons.

## Tool connections (checked 29 November 2026)

- No Blender or Illustrator tools are connected to the session that wrote this.
- Installed on this computer: **Blender 4.5.3 and 5.2**, **Illustrator 2026 and 2027**.
- Blender 5.2 already has the **Blender Lab "MCP" add-on** (version 1.0.0). It still needs Blender open with the add-on's server
  running, and the matching MCP server added to Claude, before a session can use it. Neither has been tried.
- A search of the connector registry found no Blender connector. It lists an **Adobe** connector ("Adobe for creativity"), not
  connected; whether it can drive the installed Illustrator has **not** been checked. Without it, SVG files can still be made
  directly and opened in Illustrator to edit.

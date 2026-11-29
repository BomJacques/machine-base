# Machine Base roadmap

The aim: machinery that just runs. Connect modular equipment for different functions, building up to one giant engine of cogs and whistles, with the Rube Goldberg builder kept alongside.

## Done

- First version: chain-reaction parts, six connections, own physics, takes and export, five looks.
- Fixed: parts can always be dragged (after Run or a take, after a held finger, without resizing by accident).
- **Engine and Goldberg tabs.**
- **14 engine modules** that bolt together and share shaft, steam and air, with ore carried between them.
- **Three depth layers.**
- **Connection shaping:** thickness, bendiness, route, colour and pins; thickness of the mains inside modules.
- **Auto connect** and a network view.
- Fixed: belt marks and rope pulleys turn the same way as the wheels.
- **Belt styles and sizes:** five styles, six kinds of marks, width, spacing, two colours, seven ready-made belts, and a usual look for new ones.
- Fixed: belts onto modules sit on a visible drive pulley, and pipes have fittings on both sides of a module.
- **New components:** classic mechanisms, natural power, workshop modules and electricity.
- **Cozy:** day, evening, night and a passing day with glowing lights; gentle workshop sounds; a cat, a tinkerer and decor. (Its tab was later folded into **Look**.)
- **Drive wheels** on modules can be moved, sized and tucked behind; **see-through casings** so that machines can be stacked.
- **Items tab:** things heap up and stay; emitters for any thing; throttle lever; four cutters and a Chopper module that slice for real.
- **Automatic supports:** scaffolding, wall brackets and hangers that fit themselves to the machines.
- **Art parts list** (ART-PARTS.md).
- **Blender trial:** the boiler, switchable beside the line art; sheets of whole parts and of separate pieces.

## The house game

Over-engineered machines under the ground work the household things above. One growing house; requests, puzzles and free play; mishaps are the fun; no engineering rules beyond logical connections; more is more.

- Done: the kitchen, Professor Quill and Dennis the orb, richer scaffolding.
- Done (polish): six household things drawn to scale, water pipes, three ways of connecting, colour coding and chain status, a pointer at what is needed, livelier mishaps.
- Next: play it on a real iPad; then the growing house, more rooms (bathroom, parlour) and puzzle jobs with limited parts.

## Future phase: detail on the units

- More detail and wires: greeble-like graphics on each unit (pipes, cables, valves, plates, gauges and fittings).

## Future phase: the growing house

Asked for on 29 November 2026.

- The house keeps being moved up to make room for all the machines below it, still standing on the automatic scaffolding.
- The owner or the house keeps acquiring new items, and each needs a new route of power.
- So a house can end up a skyscraper, or an efficient builder can keep it a reasonable height.
- Building is a side-scrolling system in the manner of Townscaper: add horizontally or vertically.

Decided on 29 November 2026:

- The house **rises by itself** as machines need room.
- Rooms are **free blocks, added at any time**.
- Height is a matter of **design only** for now: reactions to it, nothing punished.
- It comes after the kitchen has been polished (done; waiting to be played).

Suggested groundwork (not yet agreed):

- Rooms and machine bays as blocks that snap on, sideways or on top, with a ground line that moves.
- A world that scrolls and grows past today's limit of 40 x 24, beyond 250 parts, with areas out of sight resting.
- Scaffolding that carries the house itself and rebuilds as it rises.
- A height measure, so that an efficient house is something to be pleased about.

## Next phase

The direction: a cozy machine game for all ages. Free play: no lessons, scores or unlocking.

1. **Play it and listen:** tune sounds, light and the workshop after a real iPad session.
2. **Belts and connectors, further:** tensioner and idler wheels that really guide a belt; styles for pipes, ropes and wires; tidier wires.
3. **Parts remade in Blender**, kept light enough for the browser. Only after the working version has been seen and approved; nothing is replaced before then.
   - Part list, routes and size budget: ART-PARTS.md. First a trial of one module (Blender) and one object (SVG).
   - Blender 5.2 with its MCP add-on and Illustrator are installed; the add-on still has to be connected to Claude.
   - Keep the drawn versions for the Ink and Blueprint looks.

## Ideas

- More parts: bevel and differential gears, steam hammer, crusher, a train that runs round the workshop, weather in the windows.
- Move or copy a whole coupled engine at once.
- Automation lanes: draw how a fire, a valve or a motor changes over a take.
- A take that loops without a seam.
- Pictures from file as parts or backdrops.
- Real iPad and Pencil check.

## Known limits

- Two dimensions, seen from the side.
- A big heap still on the move (300 or more things, or busy cutters) is the heaviest thing the machine does (about 20 ms a frame on this desktop computer; not measured on an iPad). Settled heaps cost little.
- Supports are drawn only: they do not carry or block anything, and do not steer round belts, pipes or moving parts.
- Modules are one size and cannot be turned.
- A worm can be turned backwards by its cog, which a real one resists. Water wheels need no water supply.
- Belts and pipes do not collide with anything. Pins shape belts, pipes and wires only to the eye; they truly guide ropes.
- Rods and springs cannot be pinned.
- Auto connect takes the shortest way and does not steer around other parts.
- Pressure in a long steam main is nearly the same everywhere.
- The stage is 14 wide, so a row holds seven modules unless the stage is widened.
- Very fast or very thin things can pass through each other.
- Editing a running machine resets it.

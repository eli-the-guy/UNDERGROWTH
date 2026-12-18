# Undergrowth

A side-view colony strategy game. Pick ants or bumblebees, designate tunnels and rooms, command soldiers,
and watch workers pathfind, dig and forage across a randomly generated world.

## Run it
Open `index.html` in a modern browser. No build step or server is needed.
The Google Fonts stylesheet needs internet, otherwise system fonts are used.

## Controls
- Left drag: box select (or paint with a dig/room tool). Right click: move, or attack an enemy.
- D dig, W wall, X cancel, N nursery, P pantry (honey pots for bees), B barracks, A attack-move, V select.
- WASD or arrows pan, mouse wheel zooms, Tab switches World and Colony view, Space pauses.
- Ctrl+1..9 saves a group, 1..9 recalls it. Q stops orders. F trails, H paths, R rooms.

## Files
- `js/state.js` shared game state (settings, colony stores, unit lists)
- `js/world.js` tile data, world generation, terrain drawing
- `js/pathfinding.js` A* search
- `js/units.js` unit stats, creation, movement along paths
- `js/colony.js` rooms, brood life cycle, queen, food use, pheromone decay
- `js/ai.js` worker jobs, forager pheromone behaviour, soldiers, enemies, combat, raids
- `js/render.js` sky, camera, units, overlays, minimap
- `js/input-ui.js` input, selection, orders, HUD, start screen, main loop
- `css/style.css` layout and theme

Scripts are plain (non-module) scripts that share one global scope, so they must load in the order listed in `index.html`.

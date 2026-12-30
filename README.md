# Fathomlight

An original steampunk dungeon crawler for the browser. A salvage crew descends a lighthouse built downward into the sea, one grid step at a time, while the machinery around them runs in real time.

**Status:** early prototype. The first level, the Lamp Room, can be played from start to finish.

## Run it

```
npm install
npm run build
npx serve public
```

Then open the address it prints. Three.js and the fonts load from public CDNs, so you need to be online.

## Controls

| Key | Action |
|---|---|
| W A S D | Step |
| Q, E | Turn |
| Space | Use or take |
| F | Throw |
| R | Put down |
| 1 to 3 | Swap hand with satchel |

On-screen buttons and clicking objects work too.

## Layout

- `src/sim.ts`: the game rules. Deterministic, 20 ticks per second, commands in and events out, no browser code.
- `src/view.ts`: 3D view, sound, input and panel. Textures, models and sounds are all generated in code.
- `public/index.html`: the page and its styles.
- `test.mjs`: plays the level from start to lift. Run it with `npm test`.

## Planned

1. Tide clock: levels that flood and drain
2. First creature and combat
3. Resonance: magic made by tuning pitch, waveform and pulse
4. Crew, saves and more levels

## License

[MIT](LICENSE)

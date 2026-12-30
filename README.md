# Fathomlight

An original steampunk dungeon crawler for the browser. A salvage crew descends a lighthouse built downward into the sea, one grid step at a time, while the machinery around them runs in real time.

**Status:** playable demo with two levels. In the Lamp Room you wake the machinery; in the Tide Stair you work around, and then control, a tide that floods the channels every 20 seconds. Progress saves in your browser.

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
| H | Hint |
| Esc | Menu |

On-screen buttons and clicking objects work too.

## Layout

- `src/levels.ts`: level maps, fixtures and items as plain data.
- `src/sim.ts`: the game rules. Deterministic, 20 ticks per second, commands in and events out, no browser code.
- `src/view.ts`: 3D view, sound, input and panel. Textures, models and sounds are all generated in code.
- `public/index.html`: the page and its styles.
- `test.mjs`: plays the whole demo and checks the puzzles can't be skipped or broken. Run it with `npm test`.

## Planned

1. First creature and combat
2. Resonance: magic made by tuning pitch, waveform and pulse
3. Crew and more levels

## License

[MIT](LICENSE)

# SledFred

A tiny 3D downhill game. Fred rides a sled (or skis, if you prefer) down an endless snowy slope, dodges trees, rocks, stumps, moguls, dogs, skiers and snowboarders, catches air off ramps, and tries not to get eaten.

**Play:** https://sledfred.vercel.app

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | Left/Right arrows or A/D | Drag left/right, or tilt (enable in Pause) |
| Tuck (go faster) | Down arrow or S | Drag down |
| Jump off a ramp / spin in the air | Up arrow or Space; Left/Right in the air to spin | Tap; drag in the air to spin |
| Turbo (classic cheat) | F | |
| Pause | P or Esc, or the pause button | Pause button |

## Modes

- **Freestyle:** just go as far as you can.
- **Slalom:** ski through the red gates. +100 per gate, -50 for a miss.

Around 2000 m something big starts chasing you. Turbo helps you stay ahead. If it catches Fred, well, watch.

## How it stays light

- One page, no build step. Three.js r170-era module is vendored in `vendor/three`.
- Everything is procedural low-poly geometry with vertex colors. No textures, no image files, no shadow maps (blob shadows only).
- Trees, rocks, stumps, moguls, ramps, flags, shadows and ski trails use `InstancedMesh`. The slope is built from pooled chunks that recycle as Fred descends.
- Fog hides the far end of the slope.
- Pixel ratio is capped (1.5 on touch devices, 2 on desktop). If the frame rate stays under 50 FPS, the resolution drops step by step, and it climbs back when things are smooth.
- The game pauses when the tab is hidden.
- Sound effects are synthesized with Web Audio. No audio files.

Add `?debug=1` to spawn the beast right away and show an FPS counter.

## Credits

SledFred is an original homage to **SkiFree**, the 1991 Windows game by Chris Pirih. It is not affiliated with or endorsed by Chris Pirih or Microsoft. All art, models and code here are original; none of the original SkiFree sprites are used.

Three.js is MIT licensed (see `vendor/three/LICENSE`).

## License

MIT. Copyright (c) 2026 der_zuhalter.

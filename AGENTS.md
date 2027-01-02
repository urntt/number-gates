# AGENTS.md

Guidance for future agents working on Number Gates.

## Project

Portrait one-finger web game: Vite + TypeScript + Three.js. Campaign levels live in `src/logic/levels.ts`. Endless generation lives in `src/logic/endless.ts`. Pure rules live in `src/logic/` and must stay framework-free and unit-tested.

## Commands

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
```

Do not add a GitHub Pages deploy workflow unless the owner asks. CI should keep running typecheck, lint, tests, and build.

## Git

- Local identity: `user.name = urntt`, `user.email = urntts@gmail.com`
- Commit with Conventional Commits
- Bypass the VM default commit hook: `git -c core.hooksPath=/dev/null commit ...`
- Before every push, verify `git log -1 --format=%B` contains **no** `Co-authored-by` trailer
- The owner asked for polish rounds to land on `main`

## Code conventions

- Keep gate math, merge/breakdown, combat resolution, save parsing, and endless generation in `src/logic/`
- Army `count` is total combat power; visuals are derived through `visualComposition`
- Counts must never go negative
- Enemy crowds of 16 or fewer must render exactly that many bodies; larger crowds may cap the bodies, show one larger elite, and keep the badge equal to the true count
- The army must stay a visible swarm: body count grows with power up to about 56, with a few larger elites mixed in
- 10, 50, 200, 1200, and 15000 must each draw more bodies than the previous count
- The army formation must stay inside the road and above the bottom HUD in the portrait camera
- Running troops and nearby red enemies keep a readable human silhouette: alternating legs, arm swing, bob, and phase offsets must read at phone size, including after the camera pulls back, with limbs staying attached to the body
- The army stays a wide readable swarm: bodies separate from each other and from the hero instead of merging into one blob
- Troop and enemy shadows stay directional and offset with the key light, including the low-quality fallback
- Pause and debug stepping must not auto-drop quality, so a slow capture keeps the high-quality shadows
- World floaters keep a bright fill and a dark plate until they leave
- A good late-campaign run should finish with damage around 5 to 7 times the starting value, and the HUD should show both damage and DPS
- Gate signs must stay large and readable at least two gates ahead, and weapon gates use the same sign size with an icon and the weapon name
- Night levels keep a night mood with moonlight and warm street-lamp pools, while ambient light and the road stay bright enough for the army, shadows, and gate numbers
- After the castle falls, troops slow to a stop and cheer with raised arms and jumps, while confetti, spark bursts, and a gentle camera drift stay visible above the win sheet
- Combat banners sit in a lane below the boss HP bar and the HUD chips, and they queue instead of overlapping
- Passing a gate flashes the panel, pops the number toward the army count, then shatters the gate before it can clip the camera
- HUD chips stay opaque and single-line at 360×640 and 430×932, including 15000 troops and two-digit damage
- UI text uses the bundled Noto Sans SC subset so small Chinese labels keep their correct glyphs
- Roadside bridges sit above gate signs, with rails and a shallow arch that do not cover the numbers
- Campaign gate rows stay at least 18 apart, and only the next two gate rows stay visible
- Most shootable gates sit beside an alternative gate
- The equipped character is one hero leading a blue army; troops do not all turn gold
- Character collection shows 3D portraits for 8 heroes unlocked by coins, stars, rescues, or endless score, and each hero keeps a distinct hat, pack, weapon, or cape
- The level map draws each biome as an illustrated scene with a visible path and round level nodes, and level captions sit below the nodes so the path stays visible
- Gate signs use a colorblind-safe palette and a shape cue: an up arrow on bonus gates, stripes and a minus on penalty gates. The color-assist toggle defaults on
- The hero aura is a soft circular cyan glow, and the castle strike warning is a translucent pulsing red ring kept off the keep doorway
- The boss HP bar sits below the HUD chips and must not cover them
- Castle collapse uses 3D stone debris, dust, and falling towers, then a short victory beat before the win sheet
- UI defaults to Chinese and can switch to English; reduced motion, settings reset, credits, daily challenge, and achievements stay in the local save
- Rifle shots stay small and warm gold, with tone mapping disabled so they do not wash out to white
- The first level 1 run shows a skippable coach for moving, gates, crates, and shootable gates
- Endless generation must stay seedable: same seed + index => same segment
- Keep endless multiply gates sparse, cap late expected army size, and raise crowds and miniboss HP with the expected army so late runs stay tense without runaway troop counts. After the army cap, crowds and miniboss HP keep rising with distance
- Prefer data edits in level/endless tables over scattering magic numbers through the renderer
- UI copy is Chinese-first, with an English toggle in settings
- Always-multiply should still fail levels 8, 10, 11, and 12 on a fresh save. A fully maxed shop save may clear those late levels on always-multiply, because upgrades should feel powerful. Fresh optimal finishes on levels 11 and 12 stay near 62 and 90. `src/logic/balance.test.ts` enforces the late multiply rule with a headless sim

## Debug

The running game exposes `window.__NG__` with `startCampaign`, `startEndless`, `startDaily`, `getState`, `setArmyX`, `setAutoplay`, `setStrategy`, `runToEnd`, `step`, `pause`, `resume`, `forceWin`, `forceLose`, and `grantPower` for local play-testing. `setStrategy` accepts `optimal`, `add`, `mul`, or `random`. `step` advances a fixed number of frames for capture. Pass `false` as the second argument to advance without drawing. Do not add a deploy workflow unless the owner asks.

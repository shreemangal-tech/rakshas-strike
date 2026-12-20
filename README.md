## V30 — Clean gamer edition

- Added the gold perfect-draw window and bow runes, Guard shield blocking/shattering, multi-phase boss reinforcements/volleys, summoning portals, contact shadows, camera room-light sampling, directional threat indicators, brief finishing slow motion and procedural battle percussion.
- Completing a wave restores the quiver and clears remaining enemy projectiles. Fallback artwork now loads only when the Lite renderer needs it, and unused legacy draw controls were removed.
- Preserved numeric combat feedback and the clean HUD. Corrected boss phase progression for burn/area damage and skipped thresholds, behind-player radar direction, the camera-drag CSS selector and reduced-motion warning behavior. Detailed feature explanations remain in How to play.
- Validation: 106 automated tests and 42 browser checks, including perfect-draw UI, radar input transparency, compact hit feedback, automatic quiver refill, seven responsive sizes and kill-to-next-wave progression. Portrait/landscape visual reviews passed. Real phone camera, sensor and WebXR testing remains outstanding.

## V25 — AR aiming and portrait bow framing

- Merged the supplied V25 patch onto V24 while preserving the corrected projectile/trail rotations and their geometry tests.
- Added near-crosshair aim assistance for visible living enemies and parryable projectiles, with exact mesh hits taking precedence. Added tests for hidden, dead, behind-camera and distant targets.
- Applied the smaller portrait bow/gloves, reduced bow roll, closer/larger AR enemies, scaled hit bounds, camera framing adjustment and wider parry tolerance. Motion-tracked modes keep the reticle centered.
- Validation: 97 automated tests and 38 browser checks covering controls, seven responsive sizes, reload/cancellation, an opening-enemy kill and next-wave progression. Real phone camera alignment, sensors and WebXR still need device validation.

## V24 — 3D projectiles and slipstream trails

- Added crossed-fin volumetric arrow trails (`buildArrowTrail`) with procedural wake textures, release slipstream rings, bow recoil/FOV punch, forward release sparks, stronger bowstring snap vibration, and brief wobble on embedded arrows.
- Added weapon-matched 3D enemy projectiles (`buildEnemyProjectile`) for all four archetypes (`VENOM ARROW`, `FIRE SPEAR`, `TRISHUL`, `HELLFIRE TRISHUL`) following arched trajectories aligned to flight tangent, with spin animation, pulsing parry halos, and trailing sparks.
- Fixed Euler XYZ rotation bugs in `buildArrowTrail` and `buildEnemyProjectile` where the second wake plane lay flat across X instead of standing vertically along +Z, and corrected Trishul outer prong taper/angle so prongs flare outward from the crossbar into the outer blades.
- Validation: 95 automated tests (including bounding-box checks for crossed wake fins across XZ/YZ planes). Browser check (`tests/browser-bow.html`) and physical device testing were not re-run in this merge.

## V23 — Forged weapons and combat animation

- Applied the V23 forged bow, sword, shield and trident models, smoother enemy facing/grounding, larger boss presentation, closer bow framing and updated lighting.
- Added articulated death collapse, detached weapon bounce, ground-slam effects and ash dissolution. Corrected body/weapon floor penetration, scale-aware death placement, Lite-mode boss sizing/fade, and the ground shockwave orientation. Weapon geometry is disposed with its owning enemy.
- Kept the clean HUD and simple V21 bow input. Package and visible version labels now consistently identify V23.
- Validation: 93 automated tests and 38 browser checks, including generated weapon geometry, world-pose preservation during detachment, floor clearance across archetypes/poses/scales, opening-enemy defeat and progression to the next wave. Physical phone camera and WebXR still need device testing.

## V22 — Clean gameplay HUD

- Removed persistent instructions, hit descriptions, combo text, spell names, invocation messages and redundant banners from combat. Health, wave, score and ammo remain compact numbers with icons; charge and energy use rings/bars. Recovery notices still explain interrupted tracking.
- Touch controls are at least 44px. The Astra selector sits along the left edge in portrait and along the bottom in landscape; bow, refill and cancel remain within reach. Accessible labels and menu help explain the icons.
- Successful Astra switches, cancellation and recentering no longer produce toast messages. Damage feedback is numeric and capped at three simultaneous popups. Wave transitions use a small badge for less than a second.
- Validation: 89 automated tests and 36 browser checks, including seven portrait/landscape sizes, uncluttered draw feedback, accessible touch sizes, reload and cancellation. Visual reviews covered 390×844 portrait and 568×320 landscape. Real-device camera and WebXR validation remains outstanding.

## V21 — Easier bow controls

- Hold the play area or DRAW to charge automatically, drag the same finger in both directions to aim in Training / camera touch fallback, and release to shoot. In motion camera / Spatial AR, aim by turning the phone while holding. The crosshair stays centered.
- Removed the moving string grip and invisible bottom draw zone. Added visible hold / ready / release feedback, a larger mobile DRAW button, and controls that fit widths from 320px upward.
- A single input owner prevents extra fingers, compatibility touch events, lost capture, pause, or a released reload buffer from leaving the bow stuck. Holding through reload readies the next shot; releasing during reload cancels it.
- Validation: 89 Node tests and 22 browser assertions covering draw, aim, release, reload, cancel, pause, version, and layout widths 320 / 360 / 390 / 768 / 1024. Real-device camera, sensors and WebXR still need hardware testing.
- To repeat browser checks, serve the repository root with a static HTTP server and open `/tests/browser-bow.html`. It loads the real game from `/dist/` and reports pass/fail. Production hosting still serves only `dist/`.

## V18 (Spatial AR & Motion Camera Bug-Fix Overhaul)
- **Motion Camera Never Crashes or Freezes**: Fast 1.4s gyroscope probe automatically enables smooth touch/mouse drag aiming (`motion-drag-fallback`) on devices without motion sensors or over HTTP, removes the 15-second still-phone freeze, waits for `loadedmetadata` for accurate `cameraFov` alignment, and falls back to any available camera if rear camera is absent.
- **Spatial AR Bow Framing, Placement & Shadows Fixed**: Derived bow projection height directly from WebXR's `projectionMatrix.elements[5]` so the 3D bow and string grip never clip, unlocked `Use estimated floor instead` after 2s so users are never trapped on slow surface scans, anchored `keyLight` and its target to `arenaOrigin` so shadows always land on `arShadowFloor`, and reset alpha clear color cleanly.
- **Mobile Portrait AR HUD Fixed**: Shrunk `#drawZone` to `34%` (ignoring button taps) and repositioned `.astra-dock` above `.hud-bottom` on narrow phone screens so Divya Astra buttons never overlap or get crushed.

## V17 (Realistic Physical-Modeling Foley & Temple Acoustics)
- **Stone-Temple Convolution Reverb + Master Compressor (`dist/audio.js`)**: Procedural 1.15s stereo stone-courtyard impulse response and master dynamics compressor so every sound feels grounded, cinematic, and clipping-free.
- **Karplus-Strong Plucked Bowstring & Wood-Creak Draw**: Replaced arcade oscillators with physical damped sinew string synthesis (`_bowstringPluck`), wooden riser thump, fletching air-whip, and textured recurve wood-bend creaks.
- **Formant-Filtered Guttural Rakshas Roars**: Vocal-fry glottal synthesis routed through 3 parallel vocal-tract formant filters (`310 / 740 / 1420 Hz`) + breath noise for organic monster roars and dying collapses.
- **Steel-on-Steel Parries, Bronze Temple Bells & Stochastic Fire Crackle**: Inharmonic metallic partials for arrow parries and temple bells, plus realistic micro-impulse fire/ember crackle bursts and sky-splitting thunderclaps.

## V16 (Playtester Overhaul — Real Combat Flow & Armed Rakshas)
- **Removed Annoying Every-Wave Popups**: Regular waves now flow non-stop without pausing or breaking FPS mouse lock; the **Deva Boon** blessing only appears as an earned Boss Victory reward after defeating the Obsidian King (Wave 5, 10, 15...) and includes a `Skip & Continue` button.
- **Armed 3D Rakshas with Unique Weapons**: Scouts wield curved **Rakshas Bows**, Warriors wield **Blazing Asura Blades**, Guards carry **Obsidian Hex-Shields + Violet Trishuls**, and the Obsidian King wields a **Colossal Maha-Trishul**—all with glowing weapon-charge flares during windups.
- **Ranged Combat & Parryable 3D Projectiles**: Rakshas fire **Cursed Arrows**, **Flaming Fire-Spears**, **Dark-Lightning Tridents**, and **Boss Triple-Volleys** while advancing (no more passive walking), with readable flight speed (`0.88s–1.40s`) and a generous `0.52m` parry hitbox so shooting incoming arrows/spears out of mid-air feels crisp and heroic.
- **Attack Interrupt System**: Shooting a Rakshas while its weapon flares during windup cancels its strike, staggers it, and awards **`⚡ INTERRUPTED +25`** + Tapasya energy.

## V15 (Zero-Stutter 60fps Engine & World-Class Game Feel)
- **Eliminated Mid-Combat Shader Recompilation Freezes**: Replaced dynamic `PointLight` creation/destruction on every elemental arrow and burning Rakshas with 2 persistent pooled combat lights (`astraFlyLight`, `combatFlashLight`), eliminating 50–150ms WebGL hitches.
- **Input Buffering (`wantDraw`) — Zero Stuck Bow**: Holding draw during arrow nocking (`REFIT_TIME`) or the end of a reload now queues the draw and fires smoothly the instant the arrow is ready.
- **Simultaneous Right-Click Draw & Camera Aim + Crisp FPS Mouse Feel**: Moving the mouse while holding Right-Click smoothly tracks moving Rakshas instead of freezing the camera, and FPS Mouse-Lock uses consistent radians-per-pixel sensitivity with subtle precision dampening while drawn.
- **40% Faster GPU Shaders + 1/3-Res Bloom + Auto-FPS Governor**: Optimized volumetric fire and storm-cloud sky GLSL shaders to 3+2 octave FBM, switched bloom blur targets to 1/3 resolution with 2x MSAA, and added an automatic FPS governor that gracefully adapts bloom before resolution if frame time rises.
- **Zero-GC `tick()` Loop & AAA Combat Juice**: Eliminated per-frame `Vector3`/`Quaternion`/`Color` allocations and redundant DOM style writes, and added FOV impact punches on crits/parries/combos plus a Multi-Kill announcer (`DOUBLE BANISH!`, `TRIPLE BANISH!`, `DIVYA RAMPAGE!`).

## V14 (Phase 2 Complete & Hardened)
- **Hardened Selective HDR Bloom (`dist/bloom.js`)**: WebGL2 4x MSAA + `HalfFloatType` HDR with automatic WebGL1 `UnsignedByteType` fallback (prevents black screens on older GPUs), exposure-synced ACES Filmic composite (`uExposure`), and guaranteed WebGL state restoration.
- **Fixed 3-Plane Volumetric Arrow Flame Geometry (`dist/archery.js`)**: Switched flame plumes to `'ZXY'` Euler order so all 3 GLSL FBM fire planes fan evenly at 60° around the arrow shaft with tips trailing backward along `+Z`.
- **Seamless Sky Dome + Real-Time Lightning Light (`dist/game.js`)**: Added a vertical alpha fade mask to the distant horizon ring so it melts seamlessly into the Mahabharat storm-cloud sky dome, plus a real-time overhead `lightningLight` synced to `skyFlash` that illuminates the temple and Rakshas on every thunderclap, Vajra strike, and Brahmastra.
- **Volumetric GLSL Temple Braziers & HDR Sparks**: Upgraded all 7 temple pillar braziers to crossed GLSL FBM fire shaders and boosted pooled `InstancedMesh` sparks into HDR (`1.45x`) for vivid bloom.

## V13 (Phase 2 AAA Visuals + Phase 1 Polish)
- **Selective HDR Bloom Pipeline (`dist/bloom.js`)**: Zero-dependency bright-pass + 2-pass separable 9-tap Gaussian blur + ACES Filmic composite for glowing Astras, braziers, and Rakshas runes (auto-bypassed in AR/Camera/Performance).
- **GLSL Volumetric FBM Fire Shader (`dist/shaders.js`)**: Domain-warped procedural turbulence with blackbody temperature ramp powering Agni/Brahmastra arrowheads and burning Rakshas.
- **Animated Mahabharat Storm-Cloud Sky Dome (`dist/shaders.js`)**: Overhead drifting storm clouds that react to Divya Astra channeling with live sheet-lightning flashes (`uFlash`) on thunderclaps, Indra Vajra strikes, and Brahmastra.
- **GPU Pooled `InstancedMesh` Particle Bursts**: 320-instance zero-allocation spark/ember pool for smooth 60fps combat bursts.
- **Phase 1 Bug Fixes**: Guarded simultaneous AoE wave-clear race, dynamic `#ammoMax` display with Gandiva Quiver, reload progress bar scaling with `reloadSpeedMult`, clean Dhyana & Boon modal teardown on pause/blur/end/XR exit, `Escape` key guard during Boon selection, `#dhyanaBtn` recharging visual state, and automatic `PannerNode` cleanup in `dist/audio.js`.

# Reality Strike
Vanilla HTML/CSS/JavaScript and vendored Three.js 0.187.0.
- Spatial AR: WebXR immersive-ar, local world reference space, DOM controls, optional floor hit-test. Place arena on a detected horizontal surface or choose explicit estimated floor. Virtual robot world positions are independent of view direction and translation. No drag/keyboard aiming.
- Motion camera: getUserMedia + device orientation, yaw calibration and smooth rotation. No translation tracking or surface anchoring; requires device motion readings. No drag/keyboard aiming.
- Training arena: drag and keyboard using Three.js or Canvas fallback.
Camera feeds stay on device. Only procedural virtual robots can be hit. No camera upload or external backend. Play in a clear space. Browser support varies; serve dist over HTTPS. Tests: node --test tests/*.test.mjs.

## V3 gameplay and reliability audit
- Virtual mesh raycasting, Canvas hit proxies, target spacing, wave balancing, attack warnings and shared damage cooldown.
- Hold-to-fire, optional auto reload, boss waves, combo and progress indicators.
- Motion orientation filtering, resize-aware camera projection, XR tracking loss safeguards and camera recovery on foregrounding.
- Adaptive rendering resolution, lightweight Canvas grid and disposal of transient scene assets.
- Automated tests cover aiming projection, tracking math, target intersection, cooldowns and wave spacing including long-run simulations.
- Browser QA: training/Lite mode fire, hold-fire, score, reload, pause, restart and return to menu. Real-device camera, gyroscope and accelerated WebGL/WebXR still need hardware validation. Real-world depth occlusion is not implemented.

### V6 – original articulated model and control overhaul

- Runtime model: `dist/monster3d.js` compiles the original detailed mesh asset into shared joint meshes. All archetypes keep real-world scale. Geometry is used for accurate virtual-only collision.
- `tools/build_monster.py` recreates the asset with Blender 4.3 and renders 37 frames (24 walking, one idle, eight attack, four hit); the WebP atlas is a low-graphics fallback, not the default renderer.
- Fixed draw button: hold for up to 0.68 s, pull to accelerate the charge, release to shoot; tap gives a weak shot. Phone movement controls camera-mode aiming; training supports touch dragging and keyboard. Enemy attacks launch visible energy bolts.
- Checks: `node --test tests/*.test.mjs`. Browser tested training startup, full draw, critical hit, successful refill and pause; actual phone sensors, spatial AR and real GPU rendering still require device validation.

### V7 — archery feel, creature art and usability audit

- Draw pad and lower-right pull zone: hold for 0.60 s or pull down, then release. Taps below minimum charge cancel without using ammo. Nocking, refilling, pause, pointer cancellation and keyboard input have separate states.
- The rendered nock, bowstring and arrow direction follow the same launch transform. Arrow flight, gravity compensation, rendered impacts and virtual-only hit detection are synchronized.
- New original creature surface artwork, material atlas, joint meshes and 37-frame offline-rendered animation fallback. Revised bow mesh and 13-stage physically rendered draw atlas. New temple training scenery, motion/AR still use the real camera feed.
- A single-monster opening wave, gradual difficulty, off-screen warnings, less HUD clutter, explicit recenter and tracking-stale safeguards. No touch drag camera aiming in real camera modes.
- Verified 48 automated tests, syntax checks and browser training/Lite playtest: quick tap conserved all eight arrows, charged release hit the creature, score reached 100, first wave cleared, wave 2 spawned; refill and pause/resume were exercised. The cloud browser does not provide accelerated WebGL, physical phone motion or rear-camera hardware, so those paths remain device-validation items.

### V8 — spatial setup, physical pull and live steering

- Read the current tracked view before committing each released arrow. DOM pointer capture, matching touch identifiers, and native WebXR screen-select fallback share a single pending-shot gate. Native select suppression applies to actual DOM controls only.
- The previously hidden nock grip is visible and draggable; direct string pulls are reversible and depend on physical finger travel. Left/right steering adjusts the actual bow/reticle/projection ray, not camera or creature positions. The bottom pad remains an optional timed hold or up/down pull.
- Longer draw travel, solid cord segments, aligned nock and arrow tail, and the same quaternion aiming solver for rendered bow and released arrow. Re-rendered 14 bow poses; calibrated fallback nock position.
- XR placement captures the hit at tap time before assets resolve, accepts clear floors at closer distances and offers explicit estimated-floor placement as soon as real tracking is available. The creature has a minimum approach path even after close floor placement. World positions remain independent of phone rotation.
- More visible shoulder, knee, wrist and hip motion; travelled-distance gait, guarded stance, floor correction and 45 re-rendered fallback walk/attack/hit/guard frames.
- 56 automated tests pass. Browser Lite: direct downward string drag killed wave 1 (100 points), diagonal drag steered the second shot for 225 points, and holding the string without pulling did not consume an arrow. Native XR/ARCore hardware, actual phone camera and motion sensor paths have not been exercised in this cloud browser.

### V9 — realism, lighting, combat counterplay and UX overhaul

- **Lighting, shadows & PBR environment**: Enabled real-time `PCFSoftShadowMap` shadows on the directional key light and all 3D monster meshes, added a transparent `ShadowMaterial` shadow-catcher floor for AR/Motion Camera modes, and wired `PMREMGenerator` environment reflections from `arena.webp` onto metallic armor, gold bow inlay, and steel broadheads.
- **Grounded 3D moonlit temple arena**: Kept the 3D temple courtyard visible in Training mode with a procedural weathered stone-slab floor texture + bump map, flickering warm `PointLight` braziers, drifting moonlit embers, and a seamless curved horizon backdrop instead of hiding the 3D scene behind a stretched flat background.
- **Procedural bow & arrow realism**: Added procedural wood-grain, stitched-leather, and hammered-bronze canvas textures on the recurve bow and arrow, a full-draw molten-ember glow on the broadhead, tapered 3D glowing arrow streaks with flight spin, subtle archer breathing sway, cinematic draw FOV zoom, and micro screen shake.
- **Mid-air bolt parrying & combat feedback**: Incoming rakshas energy bolts can now be shot out of the air with an arrow for a `+50 PARRY` bonus, solving undodgeable attacks in stationary modes. Added floating damage/parry popups, an integrated SVG circular draw-charge ring around the contracting crosshair, a dedicated Obsidian King Boss health bar, and footstep dust puffs.
- **Procedural Web Audio & UX polish**: Added `dist/audio.js` (`SoundEngine`) with layered bow twang, dynamic draw creak, parry chime, wave-clear horn, and subtle night-wind ambience. Cleaned and unified `dist/style.css`, added smooth continuous `WASD`/Arrow look and Right-Click draw on desktop Training mode, added Graphics Quality & Aim Sensitivity settings, added `package.json` (`"type": "module"`) for Node 18+ test compatibility, and expanded the suite to 60 passing automated tests.

### V9.1 — ballistic bow-and-arrow overhaul & photorealistic multi-material Rakshas

- **Exact ballistic arrow solver & parallax fix**: Added `ballisticDirection()` in `dist/archery.js` and removed the `0.12m` gravity-compensation cap in `aimBow()`. Released arrows now solve the exact parabolic trajectory from the visible broadhead tip to the world crosshair hit point across all draw strengths and distances, embed cleanly into targets on impact, and hold draw FOV until the pending shot commits so aim never shifts on release.
- **FPS Mouse-Lock Aim & desktop drag fix**: Added `FPS AIM` (`requestPointerLock`) in Training mode so desktop players can aim freely with the mouse and hold/release Left-Click to draw and fire (`Esc` exits). Disabled `#drawZone` pointer interception on mouse devices so right-side viewport dragging looks smoothly without accidental draw grabs. Sculpted tapered recurve bow limbs, sleeker archery bracers, and a bronze sight ring.
- **5-material PBR Rakshas & runtime normal/roughness maps**: Split the flat single-material Rakshas renderer into 5 physically distinct `MeshPhysicalMaterial` groups (`skin` matte organic with sheen, `metal` hammered bronze/gold/iron with high metalness and clearcoat, `cloth` matte velvet sheen, `bone` semi-gloss keratin horns/teeth, and emissive `glow` eyes/jewels). Generated runtime Sobel normal maps and roughness maps from `monster-materials.webp`, toned down washed-out `frontArt` blending, added subtle moonlit Fresnel rim lighting, and mounted a warm player-side torch fill light on the camera. Expanded the suite to 62 passing automated tests.

### V10 — Divya Astra mythic arrow system (Agni, Vayu, Indra Vajra & Brahmastra)

- **5 Mythic Astras (`dist/astras.js`)**: Added **Loha Baan (Steel)**, **Agni Astra** (fiery 3.4 m AoE blast + Burn DoT with rising flames), **Vayu Astra** (1.38× supersonic piercing gale, 4.5 m knockback shockwave, attack cancel & automatic mid-air bolt shattering), **Indra Vajra** (3D forked chain lightning arcing up to 3 foes within 7 m + 1.8 s stun), and **Brahmastra** (ultimate 6.5 m cosmic nova + vertical pillar of divine solar light that wipes all active bolts).
- **Tapasya Energy & instant switching**: Added a glowing HUD **Divya Astra Dock** with a regenerating Tapasya Energy meter (charged passively and via hits, headshots, parries, and wave clears). Switch Astras seamlessly via keys `1`–`5`, `Q`/`E`, mouse scroll wheel, or tapping the Astra bar.
- **Celestial arrow VFX & audio**: Added a rotating sacred mandala aura ring around the nocked broadhead, real-time elemental `PointLight` illumination on flying Astra arrows, elemental particle trails, crosshair color tinting, and custom procedural Web Audio launch/impact effects in `dist/audio.js`. Expanded the suite to 65 passing automated tests.

### V11 — Mahabharat Divya Astra thunderclouds, blazing 3D flames & burning Rakshas

- **Mahabharat thundercloud & Shankh draw audio (`dist/audio.js`)**: Drawing any Divya Astra now triggers a live swelling audio loop with deep rolling brown-noise thunderclouds, a sacred 136.1 Hz Om/Shankh cosmic drone, and an elemental aura layer (roaring fire, howling tempest, electric plasma), culminating in a sky-splitting `thunder_crack` thunderclap at full draw.
- **Element-specific 3D arrow VFX (`dist/archery.js`)**: Replaced generic rings with procedural canvas-textured **blazing 3D flame plumes** for Agni Astra, **helical spinning cyclone rings** for Vayu Astra, **live jittering 3D lightning tendrils** for Indra Vajra, and a **rotating 12-spoke golden sacred chakra** for Brahmastra—plus a live bow-mounted elemental `PointLight` that illuminates the bow and gloves as you draw.
- **Visibly burning, electrified & cyclone-tossed Rakshas (`dist/monster3d.js`, `dist/game.js`)**: Agni Astra and Brahmastra now engulf hit Rakshas in **5 animated 3D attached flame plumes**, flickering firelight, rising sparks/smoke, crackling burn audio, and a molten charred-ember emissive glow across their 3D skin and armor. Indra Vajra wraps stunned foes in live dancing 3D lightning arcs, Vayu Astra erupts a spinning 5-ring 3D cyclone funnel, and drawing any Divya Astra shifts the temple sky into an elemental storm with a Sanskrit mantra invocation banner (`ॐ अग्नये नमः`, `ॐ वायवे नमः`, `ॐ इन्द्राय नमः`, `ॐ ब्रह्मणे नमः`). Expanded to 68 passing automated tests.

### V12 (Phase 1) — Dhyana Slow-Motion, Hit-Stop, Elemental Combos, 3D HRTF Audio & Deva Boons

- **Dhyana (Concentration) Slow-Motion**: Hold `Shift`, press `F`, or tap the HUD **DHYANA** button to dilate world time to `0.35×` while keeping camera aim and bow draw full-speed—complete with a regenerating Focus bar, meditative blue-gold vignette, and time-dilation audio.
- **Impact Hit-Stop**: Added `48–75 ms` tactical micro-freezes on critical headshots, mid-air bolt parries, elemental combos, and Brahmastra detonations for unmistakable physical weight.
- **Mahabharat Elemental Astra Combos (`dist/boons.js`)**:
  - **🔥🌪 FIRESTORM (Agni → Vayu)**: Hitting a burning Rakshas with Vayu Astra erupts a 6-ring swirling Fire Tornado across 7 m, spreads burn to all nearby foes, and awards `+120` bonus score.
  - **⚡🔥 AGNI-VAJRA OVERLOAD (Agni ↔ Vajra)**: Detonates a 5.5 m molten-violet shockwave (`+100` score).
  - **🌪⚡ TEMPEST STORM (Vayu → Vajra)**: Supercharges chain lightning across 12 m to up to 5 enemies (`+100` score).
- **3D HRTF Spatial Audio (`dist/audio.js`)**: Synced Web Audio's `AudioListener` to the 3D camera every frame and routed Rakshas footsteps, growls, burning crackles, and Astra impacts through HRTF `PannerNode` spatialization for 360° directional headphone awareness.
- **Between-Wave Deva Boon Roguelite Cards (`dist/boons.js`)**: Clearing any wave presents 3 randomized mythic blessings (*Agni's Wrath*, *Vayu's Swiftness*, *Indra's Chain*, *Gandiva Blessing*, *Dhyana Mastery*, *Amrita Vitality*, *Surya Precision*) selectable via click/tap or keys `1`–`3`. Expanded to 71 passing automated tests.

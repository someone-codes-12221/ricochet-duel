# RICOCHET DUEL — Master Game Design Document & AI Agent Build Spec

You are building **RICOCHET DUEL**, a fast-paced 1v1 high-contrast arcade web game built for **CrazyGames**.
Follow this document strictly as the single source of truth for gameplay math, architecture, visual style, custom audio wiring, and phased implementation. Do NOT invent extra game modes, ranked ladders, or procedural synth audio.

---

## 1. Core Concept & Scope Lock

- **Genre:** 1v1 Top-Down Arcade Ricochet Brawler (single unified game mode).
- **Core Hook:** Every match merges **ROUNDS-style stacking modifier drafts** (between rounds) with **tactical ricochet arenas** and a quiet `t = 25s` **Sudden Death** border shrink to prevent camping.
- **Single Mode Policy:** There is ONLY ONE core gameplay mode (**DUEL**). Players launch straight into a match against a Smart Bot (Phase 1), Local 2P on one keyboard (Phase 1), or Online 1v1 + Bot Backfill (Phase 2).
- **No Ranked Mode in v1:** Progression is strictly casual/arcade (Shards currency, Win Streak counter, Cosmetic Shop unlocks).
- **Visuals & Audio:** All graphics are procedural HTML5 2D Canvas (zero external image sprites). All SFX and BGM are custom user-supplied `.mp3` files loaded via a resilient Web Audio `AudioManager`. Target production bundle size: under 5 MB total (well under CrazyGames' 20 MB mobile homepage cap).

---

## 2. Tech Stack & Hard Engineering Rules

- **Frontend:** Vite + TypeScript (strict mode) + HTML5 2D Canvas + Web Audio API (`AudioManager` for custom `.mp3` SFX/BGM).
- **Vite Config Rule:** MUST set `base: './'` in `vite.config.ts` so all built asset paths are strictly relative (CrazyGames rejects absolute `/assets/...` paths).
- **Deterministic Simulation Boundary (CRITICAL FOR PHASE 2 WEBSOCKETS):**
  - Everything in `src/sim/` MUST be 100% pure TypeScript.
  - `src/sim/` MUST NOT import `window`, `document`, `CanvasRenderingContext2D`, `AudioContext`, or `Math.random()`.
  - Use a seeded PRNG (`mulberry32`) stored inside `GameState` for all randomness (card rolls, Chaos Event selection, scatter angles).
  - Run simulation on a strict **fixed timestep (`FIXED_DT = 1 / 60`)** with an accumulator capped at `0.1s` so physics behave identically across 60Hz, 120Hz, 144Hz, and 165Hz monitors.
  - All player actions flow through a serializable `PlayerInput` struct (`moveX`, `moveY`, `aimAngle`, `fire`, `dash`, `cardPickIndex`). Bots, Local P2, and future Phase 2 WebSockets all produce the exact same `PlayerInput`.

---

## 3. Gameplay Loop & Combat Math

### 3.1 Match Structure
- **Win Condition:** First player to win **5 rounds** wins the match.
- **Round 1:** Baseline skill round (no modifiers active yet).
- **Between Rounds (Snap Draft):**
  - The **loser of the previous round** enters a **6-second Card Draft** picking 1 of 3 unique random modifier cards.
  - If the timer expires, auto-pick card #1.
  - Selected cards **stack permanently** for the rest of the match.
  - **Match Point Twist (4–4 tie):** Both players receive 1 random bonus card before the final deciding round.
- **Instant Rematch:** End-of-match screen offers **REMATCH** (resets cards & starts new match in 1 click) and **SHOP**.

### 3.2 Numeric Health Bars & Damage Scaling
- **Base HP:** `100 HP` per player (modifiable by cards).
- **HP Display:** Every puck renders a crisp, high-contrast **numeric HP bar** floating cleanly above it (bar fill + delayed white damage-drain trail + bold integer HP text like `100`, `70`, `25`), plus mirrored player HP headers in the top HUD.
- **Base Weapon Stats:**
  - Magazine: `1` active shot base (reloads automatically `0.55s` after firing, or immediately on bullet expiry if faster).
  - Max Bounces: `3` wall ricochets before expiring (base).
  - Base Bullet Speed: `620 px/s` (in `1280x720` logical space).
  - Self-Damage Rule: Your own bullet CANNOT hurt you before its 1st bounce. After **Bounce 1+**, your bullet turns active for BOTH players (self-damage deals 75% damage so bank shots carry thrilling risk).
- **Ricochet Damage Escalation (The Core Skill Reward):**
  - `0 bounces` (Direct hit): **25 DMG**
  - `1 bounce` (**OVERCHARGED** — turns amber, +20% speed): **40 DMG**
  - `2+ bounces` (**SUPERCHARGED** — larger glow/trail, +35% speed): **60 DMG**
  - **Parry-Reflected Shot:** Resets bounce count to `1`, boosts speed by `1.45x`, and adds **+50% DMG** (with 90ms freeze-frame hitstop).
- **Dash / Parry Move:**
  - Cooldown: `1.8s` base.
  - Distance/Duration: Quick `0.14s` burst impulse in movement direction.
  - Built-in **Parry Window:** First `0.11s` of Dash reflects incoming enemy bullets back along the player's aim vector (triggers Parry FX + `parry.mp3` + hitstop). Base Dash does NOT give full invulnerability against body-trapped bullets after the parry window.
- **Hard Entity Cap (Performance Safety):**
  - Max `28` active bullets in the arena simultaneously. If a split/burst exceeds 28, pop the oldest bullet in a small spark burst.

### 3.3 Sudden Death (`t = 25s` Anti-Camping)
To keep rounds brisk and prevent stalemates without intrusive popups:
- **Trigger Timing:** At `t = 25s` into any round, **Sudden Death** begins quietly.
- **Mechanic:** A clean, pulsing red hazard border closes smoothly inward from the arena edges, dealing `15 DMG/sec` (`3 DMG` every `0.2s`) to any puck outside the safe zone.

---

## 4. Exact 15-Card Modifier Pool (Stackable)

Implement all 15 cards as data-driven modifier objects in `src/sim/cards.ts`. Every card has an `id`, `name`, `tag` (`OFFENSE` | `PHYSICS` | `DEFENSE` | `MOBILITY`), concise 1-line description (<= 10 words), and stack limit.

- **CRT Glitch Materialize Draft (`src/ui/draftOverlay.ts`):** Cards enter with a 3-slice chromatic materialize (`75ms` stagger), `200ms` symbol-scramble title decode, hover/focus chromatic jitter & corner bracket tightening, and a `360ms` CRT horizontal light-beam exit that streaks into the picking player's puck. Remote opponents see a non-blocking `OPPONENT DRAFTING...` banner followed by a glitch-decoded `ENEMY EQUIPPED: <CARD>` toast.

| # | Card Name | Tag | Exact Mechanical Effect | Max Stacks |
|---|---|---|---|---|
| 1 | **MITOSIS** | OFFENSE | Bullet splits into 2 shots (±18°) on its 1st bounce (70% dmg each) | 2 |
| 2 | **BACKFIRE** | OFFENSE | Fires a second bullet simultaneously directly behind you (deals 25% self-damage on bounce 1+) | 2 |
| 3 | **SCATTER** | OFFENSE | +2 bullets per shot in a tight fan (±12°), -25% dmg per bullet | 2 |
| 4 | **HEAVY SLUG** | OFFENSE | +15 base DMG, +35% bullet radius, +25% reload time | 3 |
| 5 | **OVERCLOCK** | PHYSICS | Every wall bounce adds +25% speed and +10 bonus DMG | 3 |
| 6 | **PHANTOM WALL** | PHYSICS | Bullets pass straight through the 1st wall they touch | 1 |
| 7 | **MAGNETIC ARC** | PHYSICS | Bullets gently home toward nearest opponent after 1st bounce | 2 |
| 8 | **RICOCHET+** | PHYSICS | +3 max wall bounces and +15% bullet speed | 3 |
| 9 | **VAMPIRIC** | DEFENSE | Dealing bullet damage heals you for 30% of damage dealt | 2 |
| 10 | **AEGIS PLATING** | DEFENSE | +35 Max HP immediately (heals +35 on round start) | 3 |
| 11 | **GLASS CANNON** | DEFENSE | +50% all bullet DMG, -30 Max HP (min 40 HP) | 2 |
| 12 | **SECOND WIND** | DEFENSE | Once per round, surviving fatal hit leaves you at 15 HP + shockwave | 1 |
| 13 | **PARRY MASTER** | MOBILITY | Parry window doubled (`0.22s`); reflected shots deal +100% DMG | 2 |
| 14 | **PHASE BLINK** | MOBILITY | Dash teleports instantly through arena walls | 1 |
| 15 | **DECOY SHELL** | MOBILITY | Dashing drops a 30-HP decoy that blocks shots & explodes (20 DMG) | 2 |

---

## 5. Arena Maps (6 Geometric Layouts)

Logical arena bounds: `1280 × 720` with `80px` HUD header reserve (playable box: `x: 60..1220, y: 90..680`). Rotate maps cleanly each round without repeating back-to-back:
1. **THE BUNKER (Shields & Flanks):** Two mirrored C-shaped hollow bunkers facing away from center, with wide top/bottom flank corridors. Rewards banking shots *inside* the enemy's cover.
2. **PRISM OCTAGON (45° Bank Heaven):** All 4 outer arena corners sliced at 45° to turn the room into an octagon, plus a sharp central diamond block. Turns every edge into a trick-shot mirror.
3. **THE GAUNTLET (S-Curve Corridors):** Two staggered vertical walls forcing an S-shaped layout with zero direct line-of-sight at spawn—players must bounce around corners or push aggressively.
4. **GLASS RUINS (Destructible Maze):** 10 destructible pillars (`40 HP` each) laid out in a tight grid. Starts claustrophobic and transforms into an open arena as shots shatter cover mid-round.
5. **PINBALL PIT (Radial Bumpers):** Open floor with 6 symmetrical high-contrast circular bounce bumpers (clean ricochet reflection, no stacked speed multipliers) and small 45° corner wedges.
6. **TWIN FORTRESS (Split Room + Breakable Window):** A full vertical dividing wall down the center with narrow top & bottom doorways and a `50-HP` destructible glass center barrier. Shoot out the center window to open a sniper lane, or thread bank shots through the doors.

---

## 6. Visual Direction: High-Contrast Arcade (800×450 Readability)

- **Viewport Scaling:** Render logically at `1280 × 720`, letterboxed cleanly to fit any aspect ratio (including CrazyGames' `800 × 450` desktop iframe and mobile landscape). Cap `devicePixelRatio` at `2` on desktop and mobile.
- **Color Palette (Strict Flat High-Contrast — Zero Muddy Gradients):**
  - Arena Floor: `#111319` with subtle `#1B1F2A` 40px crisp geometric grid.
  - Solid Walls: `#F3F4F8` fill with `#090A0E` 4px hard offset shadow and sharp borders.
  - Destructible Walls: `#525B70` with visible crack lines as HP drops.
  - Player 1: `#00E5FF` (Electric Cyan) with `#FFFFFF` core ring.
  - Player 2 / Bot: `#FF2E63` (Crimson Coral) with `#FFFFFF` core ring.
  - Overcharged Bullet: `#FFB800` (Signal Amber) — instantly signals high lethality.
  - Sudden Death Hazard: `#FF3B30` pulsing border.
- **Typography & UI Scale (4-Style System — Zero External CDNs):**
  - **Game Title (`RICOCHET DUEL`):** Extracted directly from the Wrought Gates Gothic Iron Alphabet into `public/assets/title/glyphs/` (`R, I, C, O, H, E, T, D, U, L`) and composed as `./assets/title/ricochet-duel-title.png` (`#F3F4F8` ink with `#090A0E` drop shadow), rendered responsively on the Title Screen (`max-width: min(86vw, 680px)`).
  - **Menu Buttons (`--font-menu` / `FONT_MENU`):** `@fontsource/londrina-outline` (switching to `@fontsource/londrina-solid` on hover/active).
  - **In-Game HUD & Canvas (`--font-game` / `FONT_GAME`):** `@fontsource/syne-tactile` (fallback `@fontsource/metal-mania`), minimum `20px` logical size with `3px+` `#090A0E` stroke behind Canvas text.
  - **Card Selection Overlay (`--font-card` / `FONT_CARD`):** `@fontsource/rubik-glitch` with dual `#00E5FF` / `#FF2E93` chromatic offset on card titles, paired with crisp `20px` sans-serif 1-line descriptions.
  - Crisp floating damage numbers (`-25`, `-40!`, `PARRY!`, `OVERCHARGE!`) pop upward with ease-out fade.
- **Arcade Juice Checklist:**
  - Hitstop: `40ms` on Overcharged hit, `90ms` + 2-frame monochrome invert flash on Parry or Round KO.
  - Screen shake: Subtle, tight, proportional to damage dealt with fast exponential decay.
  - Aim indicator: Clean dotted laser preview showing the **exact 1st wall bounce angle** up to `220px` post-bounce (shown only while aiming).

---

## 7. Custom Audio Architecture (`src/audio/audioManager.ts`)

Do **NOT** generate procedural Web Audio synth sounds. All SFX and BGM are user-supplied `.mp3` files.

### 7.1 AudioManager Rules
- Implement `src/audio/audioManager.ts` using the **Web Audio API (`AudioContext` + `AudioBuffer`)** for low-latency SFX playback and seamless BGM looping.
- Load all audio via strictly relative paths (`./audio/sfx/...`, `./audio/bgm/...`) so Vite (`base: './'`) works on CrazyGames.
- **Zero-Crash Missing File Fallback:** If a file fails to fetch or does not exist yet during development, log a single non-fatal console warning and treat `playSfx(id)` / `playBgm(id)` as a clean no-op. NEVER throw uncaught promise errors or block game boot.
- **Browser Autoplay Unlock:** Resume `AudioContext` on the first pointer/key gesture and start menu BGM immediately after unlock.
- **Bounce Pitch Scaling:** Support an optional `pitch` (`playbackRate`) parameter on `playSfx(id, { pitch, volume })` so wall ricochets scale up cleanly (`1.0`, `1.18`, `1.36`, `1.55`) using a single `bounce.mp3` file.
- **Mix Controls:** Expose separate `sfxVolume`, `bgmVolume`, and a quick HUD mute toggle persisted in storage.
- **CrazyGames Ad & Tab Compliance:** Expose `pauseAll()` / `resumeAll()` (or master gain mute) wired into CrazyGames `adStarted` / `adFinished` / `adError` callbacks AND `document.visibilitychange` (mute cleanly when player switches tabs).

### 7.2 Required Folder & Filename Contract (`public/audio/`)
Wire these exact sound IDs to these file paths inside `src/audio/audioManager.ts`:

**BGM (`public/audio/bgm/`):**
- `menu.mp3` — Title & Shop loop
- `duel.mp3` — Main combat loop

**SFX (`public/audio/sfx/`):**
- `shoot.mp3` — Firing a shot
- `bounce.mp3` — Wall ricochet (pitched up per bounce in code)
- `overcharge.mp3` — Bullet turning Overcharged on bounce
- `hit.mp3` — Normal bullet hit
- `hit_heavy.mp3` — Overcharged / Supercharged hit
- `dash.mp3` — Dash whoosh
- `parry.mp3` — Parry deflect clang (triggers on hitstop)
- `ko.mp3` — Player elimination / round KO
- `pillar_break.mp3` — Destructible wall shatter
- `card_pick.mp3` — Selecting a draft card
- `ui_click.mp3` — Menu / shop button click
- `shop_buy.mp3` — Unlocking a cosmetic
- `victory.mp3` — Match win sting

### 7.3 Cosmetic Audio Hooks
Allow Kill FX and Parry FX cosmetic definitions to specify an optional `sfxOverride` filename (falls back to default `ko.mp3` / `parry.mp3` if omitted or missing).

---

## 8. Controls & Smart Bot AI

### 8.1 Controls
- **Desktop 1P (vs Bot / Future Online):** `WASD` or Arrow Keys to move · Mouse to aim · `LMB` to fire · `Space` or `RMB` to Dash-Parry.
- **Desktop Local 2P (Shared Keyboard):**
  - P1: `WASD` move/aim · `F` fire · `G` Dash-Parry.
  - P2: `Arrow Keys` move/aim · `K` (or `/`) fire · `L` (or `.`) Dash-Parry.
- **Mobile Touch Controls:**
  - ONLY enable when CrazyGames `SDK.user.systemInfo.device.type` is `'mobile'` or `'tablet'` (fallback outside CrazyGames: coarse pointer media query `(pointer: coarse)` — NEVER `ontouchstart`).
  - Left virtual joystick (move), Right virtual joystick (aim + release to fire), dedicated right-thumb `DASH/PARRY` button.

### 8.2 Smart Bot AI (`src/ai/bot.ts`)
- 3 selectable / adaptive tiers (`ROOKIE`, `SHARP`, `TRICKSHOT` — defaults to adaptive based on player win streak).
- **Behaviors:**
  - **Bullet Threat Dodge:** Projects active bullet rays 0.45s ahead; strafes perpendicular or triggers Dash-Parry if impact is imminent.
  - **Bank-Shot Solver:** Samples 12 candidate angles; prioritizes clear direct line-of-sight OR valid 1-bounce wall reflection hitting the player.
  - **Sudden Death Awareness:** Avoids the `t = 25s` closing Sudden Death hazard border.
  - **Humanization:** Adds small aim jitter and reaction delay (`140ms–260ms`) so the bot feels fun and beatable, never frame-perfect aimbot.

---

## 9. Cosmetics Shop & Monetization Economy

All cosmetics are **100% visual/audio only** (zero stat advantages) and rendered procedurally in Canvas 2D so they work cleanly in the shop preview AND in-game.

- **Currency:** **Shards** (`◆`)
  - Match Completion: `+25 ◆` (Loss) / `+60 ◆` (Win)
  - Streak Bonus: `+15 ◆` per consecutive win (capped at `+60 ◆`)
  - **Arcade Bounties (3 Rotating Challenges):** Tracks 3 active goals (e.g., *Land 3 Overcharged Shots (+40 ◆)*, *Parry 2 Incoming Bullets (+50 ◆)*, *Win 2 Matches (+60 ◆)*, *Win 4 Rounds (+40 ◆)*, *Shatter 4 Destructible Blocks (+35 ◆)*) and auto-refreshes once all 3 are claimed.
  - Rewarded Video Ad Button in Shop / Post-Match: `+100 ◆` ("Watch Ad for +100 Shards") OR **"Free 1-Match Mythic Trial"**
- **4 Cosmetic Categories (24 Procedural Items — Exact Prices):**
  1. **Shell Skins (7):** `DEFAULT RING` (Free), `HEX CORE` (`100 ◆`), `CRACKED CERAMIC` (`180 ◆`), `RETRO PIXEL` (`220 ◆`), `TARGET RETICLE` (`300 ◆`), `GOLD CROWN` (`450 ◆`), `VOID SERAPH` (`750 ◆`, Mythic)
  2. **Bullet Trails (6):** `CLEAN LINE` (Free), `DASHED INK` (`120 ◆`), `SPARK STREAM` (`200 ◆`), `PRISM RIBBON` (`320 ◆`), `LIGHTNING ARC` (`450 ◆`), `INK CALLIGRAPHY` (`750 ◆`, Mythic)
  3. **Kill FX (6):** `SHARD BURST` (Free), `GLASS SHATTER` (`150 ◆`), `INK STAMP` (`240 ◆`), `MONOCHROME FLASH` (`350 ◆`), `SHOCKWAVE NOVA` (`500 ◆`), `ECLIPSE CUT` (`800 ◆`, Mythic)
  4. **Parry FX (5):** `WHITE RING` (Free), `COMIC CLASH` (`160 ◆`), `DIAMOND FLARE` (`280 ◆`), `CROSS SLASH` (`420 ◆`), `CHRONO FRACTURE` (`700 ◆`, Mythic)
- **Future IAP Hook:** Define a clean `PurchaseProvider` interface in `src/platform/store.ts` supporting `shards`, `rewarded_ad`, and stubbed `xsolla_iap` SKUs so CrazyGames Full Launch Xsolla IAP plugs in later with zero UI rewrite.

---

## 10. CrazyGames SDK v3 Integration Contract

Include `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>` in `index.html` `<head>`.
Wrap ALL SDK calls inside `src/platform/crazygames.ts` with defensive guards so local `localhost` dev works seamlessly even when offline or `environment === 'disabled'`.

- **Initialization:**
  - Call `await window.CrazyGames.SDK.init()` before mounting game menus.
  - Call `SDK.game.loadingStart()` on boot and `SDK.game.loadingStop()` once ready for title screen.
- **Gameplay Lifecycle:**
  - Call `SDK.game.gameplayStart()` when active round play begins/resumes.
  - Call `SDK.game.gameplayStop()` on menus, Card Draft overlay, Pause, Shop, Match Over, or Ad playback.
  - Call `SDK.game.happytime()` on a Match Victory or 3+ Win Streak.
- **Ads (Mandatory 3-Callback Pattern):**
  - Midgame ad: Trigger `SDK.ad.requestAd('midgame', { adStarted, adFinished, adError })` ONLY between completed matches (never mid-round), with a minimum 3-minute client cooldown.
  - Rewarded ad: Trigger `SDK.ad.requestAd('rewarded', { adStarted, adFinished, adError })` from Shop / Post-Match reward buttons. Grant reward ONLY inside `adFinished`.
  - ALWAYS mute `AudioManager` and pause the simulation loop inside `adStarted`, and resume/unmute inside both `adFinished` and `adError`.
- **Auth & Cloud Save:**
  - Read username via `SDK.user.getUser()` if `SDK.user.isUserAccountAvailable` is true; display guest name otherwise.
  - Persist Shards, unlocked cosmetics, equipped loadout, and win streak using `SDK.data.setItem` / `SDK.data.getItem`, mirroring cleanly to `localStorage` as fallback.
- **Invites (Phase 2 Ready):**
  - Scaffold `getInviteRoomId()` (`SDK.game.getInviteParam('roomId')`), `createInviteLink(roomId)` (`SDK.game.inviteLink({ roomId })`), and `updateRoom()` wrappers in `src/platform/crazygames.ts`.
- **Forbidden UI:** Do NOT add a custom Fullscreen button (CrazyGames provides its own frame button).

---

## 11. Required Project File Structure

```text
ricochet-duel/
├── index.html
├── vite.config.ts            # base: './'
├── tsconfig.json
├── public/
│   └── audio/
│       ├── bgm/              # menu.mp3, duel.mp3
│       └── sfx/              # shoot.mp3, bounce.mp3, parry.mp3, etc.
└── src/
    ├── main.ts               # Boot, SDK init, main RAF loop + fixed-dt accumulator
    ├── sim/                  # 100% PURE DETERMINISTIC SIMULATION (NO DOM/AUDIO)
    │   ├── types.ts          # GameState, Player, Bullet, Wall, Card, PlayerInput
    │   ├── rng.ts            # Seeded mulberry32 PRNG
    │   ├── physics.ts        # Circle-segment raycast, exact ricochet reflection, collisions
    │   ├── cards.ts          # 15-card modifier registry & stat application helpers
    │   ├── maps.ts           # 6 geometric arena layouts
    │   └── engine.ts         # createMatchState(), stepSimulation(state, inputs, dt)
    ├── ai/
    │   └── bot.ts            # Smart Bot AI (dodge raycast + 1-bounce bank shot solver)
    ├── net/
    │   └── transport.ts      # Transport interface + LocalTransport (Phase 2: PartyKitTransport)
    ├── render/
    │   ├── canvas.ts         # 1280x720 scaling, DPR cap, arena & HUD rendering
    │   ├── cosmetics.ts      # Procedural painters for Skins, Trails, Kill FX, Parry FX
    │   └── fx.ts             # Particle pool, hitstop, screen shake, floating damage text
    ├── audio/
    │   └── audioManager.ts   # Custom MP3 Web Audio loader, pitch scaling, silent fallback
    ├── input/
    │   └── controller.ts     # Desktop 1P, Local 2P, and conditional Mobile Dual-Stick input
    ├── ui/
    │   ├── screens.ts        # Title, Card Draft overlay, Post-Match, Shop modal
    │   └── shopState.ts      # Shards economy, unlock/equip persistence
    └── platform/
        ├── crazygames.ts     # Defensive CrazyGames SDK v3 wrapper
        └── store.ts          # Rewarded ad & future Xsolla IAP provider interface
```

---

## 12. Phased Execution Plan (For the AI Agent)

Build strictly one milestone at a time. After completing each milestone, run `npm run build` (and verify zero TypeScript errors) before moving to the next milestone.

- **Milestone 1 — Core Deterministic Duel (`sim/` + `render/` + `audio/`):**
  - Scaffold Vite + TS project with `base: './'`.
  - Implement fixed-dt simulation, circle-segment ricochet physics, numeric HP bars, Overcharged bounces, Dash-Parry with hitstop, 1st-bounce aim preview line, and `src/audio/audioManager.ts` with silent missing-file fallback.
  - Playable with **Local 2P** immediately to verify combat feel.
- **Milestone 2 — 15-Card Loser Draft + 6 Maps + Sudden Death:**
  - Implement `cards.ts`, `maps.ts`, `t = 25s` Sudden Death border shrink, and the 6-second Snap Draft UI.
  - Enforce the 28-bullet cap and test stacking combinations (`MITOSIS` + `OVERCLOCK` + `PARRY MASTER`).
- **Milestone 3 — Smart Bot AI & Polish:**
  - Implement `src/ai/bot.ts` with bullet-ray dodging and bank-shot targeting.
  - Wire 1-click **PLAY (vs BOT)** and **LOCAL 2P** buttons on the high-contrast title screen.
- **Milestone 4 — Cosmetics Shop & Economy:**
  - Build procedural Skin, Trail, Kill FX, and Parry FX painters + live preview canvas inside the Shop modal.
  - Wire Shards rewards, win streaks, and persistence.
- **Milestone 5 — CrazyGames SDK v3 & Mobile Readiness (COMPLETED):**
  - Integrated `src/platform/crazygames.ts` (init, lifecycle hooks, midgame/rewarded ads with audio mute/pause, cloud save, systemInfo-gated touch joysticks, Phase 2 invite stubs) and upgraded all 24 cosmetics (including 4 Mythic items).
  - Verified readability inside an `800 × 450` viewport and confirmed `dist/` uses strictly relative paths.
- **Milestone 6 (Phase 2 — Online Multiplayer — COMPLETED):**
  - Implemented `server/` using Cloudflare Workers Free Tier (`new_sqlite_classes: ["DuelRoom", "Matchmaker"]` in `server/wrangler.jsonc`), `partyserver`, `60Hz` authoritative `src/sim/` execution with `20Hz` state snapshots, `15s` Quickplay Bot backfill (no backfill in private/instant rooms), same-room rematch, and `4s` disconnect grace.
  - Implemented `PartyTransport` (`partysocket`) in `src/net/partyTransport.ts` with `20Hz` input throttling, `60ms` interpolation buffer, cosmetic/username sync, offline Bot fallback, and CrazyGames SDK v3 "Play with Friends" (`getInviteParam`, `isInstantMultiplayer`, `inviteLink`, `updateRoom`, `leftRoom`, `addJoinRoomListener`).

Start now by confirming you understand the architecture constraints, then execute **Milestone 1** only.
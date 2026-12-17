# DEAD PROTOCOL — Top-Down 2D Zombies Survival Shooter

A zero-asset, browser-based top-down 2D survival shooter inspired by **Call of Duty Zombies**, built with **TypeScript**, **Vite**, **HTML5 Canvas 2D**, and the **Web Audio API**.

Every visual (maps, top-down character/weapon silhouettes, dynamic flashlight cone, jagged chain-lightning arcs, blood/scorch decals, shell casings, map preview thumbnails) and every sound effect (weapon reports, Pack-a-Punch laser harmonics, reloads, melee swings, zombie groans, barricade planks, breaker clunk, Mystery Box & Perk jingles, low-HP heartbeat) is generated procedurally in code so the game runs cleanly out of the box at a locked **60 FPS** with **50+ active zombies**.

---

## Core Features

- **Zero External Assets:** Pure procedural Canvas 2D rendering + synthesized Web Audio API sound bank (`0` runtime npm dependencies).
- **Decoupled 60 Hz Simulation & Pathfinding:** Fixed-timestep simulation separated from interpolated rendering, paired with zero-GC **Dijkstra Flow-Field** pathfinding (recomputed on tile change / door open) and `O(N)` **Spatial Hash** zombie separation steering.
- **2 Playable Maps with Map Selection:** Choose between **Sector 9 Facility** (4-zone industrial bunker) and **Oakridge High School** (6-zone campus with low-cover desks/tables and hardwood gymnasium) from an atmospheric Homescreen with procedurally generated miniature map previews.
- **Persistent Per-Map High Scores:** Automatically saves **Highest Round Survived**, **Most Kills**, and **Highest Points Earned** independently per map in `localStorage` (`dead_protocol_highscores_v1`) with `NEW RECORD` Game Over callouts.
- **13 Weapons + Pack-a-Punch Upgrades:** Starter pistol, wall buys, Mystery Box pool, sniper piercing, shotgun range falloff, 3-round burst rifle, heavy weapon weight modifiers, and two distinct Wonder Weapons (**Ray Blaster** & **Tesla Arc Cannon**).
- **Power-Activated Full Lighting & Toggle:** Matches begin in locked **Current Lighting** (darkness + directional flashlight cone). Flipping the map's Power Switch triggers a breaker surge and unlocks toggling between **Full Lighting** and **Current Lighting** via `L` or the Pause Menu.

---

## Tech Stack & Project Structure

- **Runtime:** TypeScript, HTML5 Canvas 2D, Web Audio API, `localStorage`
- **Tooling:** Vite, Vitest (automated headless simulation & regression tests)

```text
src/
├── config/          # Data-driven weapons, perks, power-ups, round scaling & MapRegistry
│   └── maps/        # facility.ts (Sector 9), school.ts (Oakridge High), index.ts
├── core/            # Fixed-timestep GameEngine, InputManager, EventBus, ObjectPool, Math2D
├── map/             # TileMap, circle-vs-tile Collision, FlowField (BFS), SpatialHash
├── sim/             # Pure headless simulation (Player, Weapon, Combat, Wave, ZombieAI, Interaction, PowerUp)
├── render/          # Camera, MapRenderer, DecalLayer, EntityRenderer, EffectsRenderer, LightingRenderer, Thumbnails
├── audio/           # AudioEngine & procedural SoundBank
├── storage/         # Versioned localStorage HighScoreStore
└── ui/              # Homescreen, HUD, Pause & Game Over HudController
tests/               # Vitest unit & stress tests (pathfinding, collision, AI, economy, arsenal, lighting, storage)
```

---

## Getting Started

### Prerequisites
- **Node.js** `v20+` and `npm`

### Commands

```bash
# Install dev dependencies (vite, typescript, vitest)
npm install

# Start local dev server (http://localhost:5173)
npm run dev

# Run all automated tests (Vitest)
npm test

# Strict TypeScript check + production build
npm run build
```

---

## Controls

| Key / Input | Action |
| --- | --- |
| `W` `A` `S` `D` or Arrow Keys | Move (also `←`/`→` switches maps on Homescreen) |
| `Mouse Move` or `O` / `P` | Aim weapon & directional flashlight cone (`O` = turn left, `P` = turn right) |
| `Left Click` or `Space` | Fire equipped weapon (full keyboard play supported) |
| `Shift` | Sprint (consumes stamina bar) |
| `R` | Reload equipped weapon |
| `Q` / `Scroll Wheel` / `1` `2` | Swap between 2 held weapons |
| `V` | Quick melee / knife lunge (cancels reload; one-hit kill Round 1; `+130` pts on kill) |
| `E` or `F` | Interact (tap: doors, Wall Buys, Mystery Box, Power Switch, Perks, Pack-a-Punch · hold: repair barricade planks) |
| `L` | Toggle Lighting Mode (**Full Lighting** ↔ **Current Lighting**) — unlocked once Power is ON |
| `Esc` | Pause / Tactical Hold menu (volume, mute, lighting toggle, restart, main menu) |
| `Enter` | Deploy from Homescreen / Quick Restart on Game Over |

> **Precision Bullseye Crits:** Shots striking the inner **35% core radius** of a zombie's head deal critical damage (`1.25x–4.0x` depending on weapon) and award **`+100` bonus points** on kill (`+10` per bullet hit, `+50` body kill, `+130` melee kill).

---

## Complete Weapon Armory (13 Weapons)

All stats below match [`src/config/weapons.ts`](src/config/weapons.ts). Mystery Box costs **`950` pts** per roll; Pack-a-Punch Upgrade Station costs **`5,000` pts** (requires Power). Wall Buy ammo refills cost **50%** of base weapon price (`4,500` pts for upgraded ammo).

| Weapon | Class | Mode | Source | Base Damage (Crit) | RPM | Mag / Reserve | Reload | Special Mechanics | Pack-a-Punch Variant & Key Boosts |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **M1911** | Pistol | Semi | Starter | `34` (`2.2x`) | `360` | `8 / 80` | `1.40s` | Starting sidearm; fast point builder | **Mustang Mk.II**: `210` dmg, `16 / 128`, `1.05s` rld, **explosive splash (`68px`, `185` dmg)** |
| **B93 Machine Pistol** | Pistol | Auto | School Wall Buy (`1000`) · Box | `62` (`2.4x`) | `760` | `24 / 168` | `1.35s` | Rapid-fire sidearm; crisp crit multiplier | **Viper Tri-Core**: `148` dmg (`2.7x`), `920` RPM, `42 / 336`, `0.95s` rld, pierces `1` |
| **MP5K SMG** | SMG | Auto | Sector 9 & School Wall Buy (`1000`) · Box | `54` (`2.0x`) | `680` | `30 / 180` | `1.65s` | Full mobility (`1.0x`), agile point farmer | **MP-99 Shredder**: `132` dmg (`2.3x`), `820` RPM, `50 / 350`, `1.15s` rld, pierces `1` |
| **M870 Trench** | Shotgun | Semi | Sector 9 & School Wall Buy (`500`) · Box | `42 × 7` (`1.8x`) | `78` | `6 / 48` | `2.10s` | Slow pump; `7` pellets (`294` close), falloff `180–420px` (`0.40x` min) | **Hellfire Trench**: `98 × 9` (`882` close), `110` RPM, `10 / 90`, `1.45s` rld, pierces `2`, `480px` range |
| **AA-12 Drum Shotgun** | Shotgun | Auto | Sector 9 Courtyard Wall Buy (`1500`) · Box | `34 × 6` (`1.75x`) | `260` | `16 / 96` | `2.50s` | Full-auto drum sweeper (`204` close), falloff `150–340px` (`0.35x` min), `0.95x` move speed | **Tempest Sweeper**: `76 × 8` (`608` close), `330` RPM, `28 / 168`, `1.75s` rld, pierces `1`, `400px` range |
| **M14 Carbine** | Rifle | Semi | Sector 9 & School Wall Buy (`500`) | `105` (`2.6x`) | `270` | `8 / 96` | `1.85s` | Precision starter marksman; pierces `1` (`0.90x`), `0.98x` move speed | **Deadeye Mk.II**: `265` dmg (`3.0x`), `360` RPM, `16 / 192`, `1.25s` rld, pierces `3` |
| **STG-44 Rifle** | Rifle | Auto | Sector 9 & School Wall Buy (`1500`) · Box | `88` (`2.2x`) | `520` | `30 / 210` | `1.90s` | Reliable mid-rate full-auto workhorse, `0.97x` move speed | **Valkyrie Mk.II**: `215` dmg (`2.5x`), `620` RPM, `48 / 384`, `1.30s` rld, pierces `2` |
| **M16A4 Burst Rifle** | Rifle | 3-Rd Burst | School Gym Wall Buy (`1250`) · Box | `78` (`2.5x`) | `320` | `30 / 210` | `1.85s` | Crisp **3-round burst** (`52ms` cadence, `234`/burst), ultra-tight spread | **Skullcrusher Mk.II**: `185` dmg (`2.8x`, `555`/burst), `420` RPM, `48 / 384`, `1.25s` rld, pierces `2` |
| **AX-50 Bolt Sniper** | Sniper | Semi | Mystery Box | `420` (`3.5x`) | `48` | `5 / 45` | `2.90s` | Penetrates **4 zombies** (`0.85x` falloff), pinpoint `0.004 rad` accuracy, `0.94x` move speed | **Railbreaker Mk.II**: `1050` dmg (`4.0x` = `4200` crit), `68` RPM, `10 / 90`, `2.00s` rld, pierces **7 zombies** (`0.95x`) |
| **RPD Heavy LMG** | LMG | Auto | Mystery Box | `112` (`2.1x`) | `590` | `80 / 320` | `3.10s` | Sustained squad fire; pierces `1` (`0.88x`), `0.92x` move speed | **Relentless Mk.II**: `255` dmg (`2.4x`), `700` RPM, `135 / 540`, `2.10s` rld, pierces `3` |
| **MG-42 Belt LMG** | LMG | Auto | Mystery Box | `84` (`2.0x`) | `900` | `125 / 500` | `4.40s` | Blistering belt suppression; pierces `1` (`0.85x`), heavy **`0.84x` move speed**, long reload | **Barrage Mk.II**: `188` dmg (`2.3x`), `1080` RPM, `200 / 800`, `2.90s` rld, pierces `2`, `0.89x` speed |
| **Ray Blaster** | Wonder | Auto | Mystery Box | `420` (`1.5x`) | `195` | `20 / 160` | `2.10s` | Explosive plasma orbs (**`84px` splash**, `340` AoE dmg), glowing trails | **Porter's X2 Ray**: `900` dmg, `235` RPM, `40 / 240`, `1.45s` rld, **`112px` splash (`740` dmg)** |
| **Tesla Arc Cannon** | Wonder | Semi | Mystery Box | `1200` (`1.25x`) | `65` | `4 / 24` | `3.40s` | **Chain Lightning:** jumps to **5 zombies** within `185px` (`90%` dmg/hop), `0.93x` speed | **Tempest DG-3**: `3200` dmg, `82` RPM, `6 / 42`, `2.40s` rld, chains **8 zombies** within `230px` (`95%` dmg/hop) |

---

## Perks & Power-Ups

### Perk Machines (Require Main Power)
| Perk | Cost | Effect |
| --- | --- | --- |
| **Vitality Brew** (`+HP`) | `2,500` | Raises Max Health from `100` to `225` (5 hits to down instead of 3) |
| **Sleight Soda** (`RLD`) | `3,000` | Cuts all weapon reload times in half (`2x` speed) |
| **Trigger Tonic** (`2X`) | `2,000` | `+33%` fire rate and `+25%` bullet damage |
| **Stride Spritz** (`SPD`) | `2,000` | `+15%` movement speed (counters heavy LMGs) and `2x` sprint stamina |

### Power-Up Drops (Dropped by Interior Zombies, max 4/round)
- **Max Ammo:** Refills magazines and full reserve ammo for all held weapons.
- **Insta-Kill (`30s`):** Every bullet and knife strike kills zombies instantly.
- **Double Points (`30s`):** Doubles all point gains (hits, kills, repairs, Nuke, Carpenter).
- **Kaboom! (Nuke):** Screen-wide shockwave kills all active zombies and awards `+400` pts.
- **Carpenter:** Rebuilds all barricades across unlocked zones to `6/6` planks and awards `+200` pts.

---

## Map Guides & Future Easter Egg / Objective Hooks

### Map 1: Sector 9 Facility (`facility`)

- **Overview & Theme:** A compact, gritty underground containment bunker (`44×32` tiles, **4 zones**, `12` barricades) designed around a clean 2×2 kiting loop with concrete structural pillars and emergency amber pre-power lighting.
- **Zone Breakdown & Key Locations:**
  1. **Spawn Lobby (Start):** `3` windows; **M14 Carbine (`500`)** & **M870 Trench (`500`)** Wall Buys. Exits to West Hallway (`750`) and Courtyard (`1,000`).
  2. **West Hallway (`750`):** Tighter office partitions, `3` windows, **MP5K SMG (`1,000`)**, **Sleight Soda (`3,000`)**. Leads east to Generator Bay (`1,000`).
  3. **Generator Bay / Power Room (`1,000`):** Industrial steel grates, `3` windows, **Main Power Switch** (north wall), **STG-44 Rifle (`1,500`)**, **Vitality Brew (`2,500`)**. Connects south to Courtyard (`1,250`).
  4. **Courtyard (`1,000` / `1,250`):** Open perimeter yard with a central fountain island ideal for training hordes; `3` windows, **Mystery Box (`950`)**, **Pack-a-Punch (`5,000`)**, **AA-12 Drum Shotgun (`1,500`)**, **Trigger Tonic (`2,000`)**, and **Stride Spritz (`2,000`)**.
- **Tactical Tips:** Open *West Hallway -> Generator Bay* first to flip Power (unlocking Full Lighting + Vitality Brew), then open the *Generator Yard Shutter* to complete the full 4-room figure-8 loop. Hold the Courtyard fountain for high-round kiting and line up collaterals with the AX-50 Sniper or Tesla Arc Cannon.
- **Future Objectives & Easter Egg Hooks:**
  1. **Containment Fuse Triangulation:** Hide 3 pickable ceramic fuses across the Spawn Lobby, West Hallway, and Courtyard to repair a blown auxiliary breaker in the Generator Bay—triggering an overdrive buff or discounted Pack-a-Punch cycle.
  2. **Quarantine Armory Override:** Add 3 numbered security terminals that must be interacted with within 20 seconds of flipping Power to unlock a sealed steel armory locker containing a guaranteed Wonder Weapon or free Perk slot.
  3. **Protocol Lazarus Mainframe Finale:** Multi-step defense objective where players charge a Courtyard telemetry relay with zombie kills inside a glowing ring, culminating in a heavy boss wave and optional extraction ending.

---

### Map 2: Oakridge High School (`school`)

- **Overview & Theme:** An abandoned, sprawling academic campus (`52×36` tiles, **6 zones**, `14` barricades) contrasting narrow locker corridors and tactical **low-cover** classrooms (desks, lab benches, and lunch tables block movement while letting bullets shoot over them) against a massive hardwood basketball **Gymnasium**.
- **Zone Breakdown & Key Locations:**
  1. **Front Entrance (Start):** Terrazzo lobby with a central low-cover reception counter; `3` windows; **M14 Carbine (`500`)** & **M870 Trench (`500`)**. Exits north to Main Locker Hallway (`750`) or east to Cafeteria (`1,000`).
  2. **Main Locker Hallway (`750`):** Long checkered linoleum corridor lined with blue steel lockers (`2` west windows); **MP5K SMG (`1,000`)**. Central spine linking Boiler Room (`1,000`), Classrooms (`750`), and Gymnasium (`1,250`).
  3. **Classrooms & Science Lab (`750`):** History Room & Science Lab separated by an archway, featuring chalkboards and low-cover wooden desks / chemistry benches (`2` north windows); **Mystery Box (`950`)**, **Sleight Soda (`3,000`)**, and **B93 Machine Pistol (`1,000`)**. Side door links west to Boiler Room (`1,000`).
  4. **Boiler Room (`1,000`):** Gritty maintenance wing with twin boiler drums (`2` windows); houses the **Main Power Switch** (unlocking bright fluorescent Full Lighting across the entire school) and **Vitality Brew (`2,500`)**.
  5. **Cafeteria (`1,000`):** Dining hall with 4 low-cover lunch tables creating clean fire-over lanes (`2` windows); **Trigger Tonic (`2,000`)** and **STG-44 Rifle (`1,500`)**. Connects north to Gymnasium (`1,250`).
  6. **Gymnasium (`1,250`):** Largest open arena in the game with polished hardwood planks, painted basketball court markings, and bleachers (`3` windows); houses **Pack-a-Punch (`5,000`)**, **Stride Spritz (`2,000`)**, and **M16A4 Burst Rifle (`1,250`)**.
- **Tactical Tips:** Shoot over the reception desk and Cafeteria lunch tables to thin early rounds safely while zombies route around them. Rush *Locker Hallway -> Boiler Room* for early Power and Vitality Brew, then open the *Gymnasium* for the safest high-round kiting circle in the game.
- **Future Objectives & Easter Egg Hooks:**
  1. **School Bell & PA System Broadcast:** Wire 3 wall-mounted intercom boxes (Front Entrance, Locker Hallway, Gymnasium) that chime in a musical sequence when activated after Power is restored—unlocking a secret Principal's Office supply cache or permanent Double Points round.
  2. **Chalkboard Locker Combination Cipher:** Procedurally write a 3-digit code across the History Room and Science Lab chalkboards each match; interacting with the matching locker in the Main Locker Hallway pops it open for a free Perk bottle or upgraded weapon drop.
  3. **Science Lab Bio-Purge & Gym Roof Beacon:** Collect 3 chemical reagents from the Boiler Room, Cafeteria, and Classrooms to synthesize a purifier at the Science Lab bench, then survive a 60-second Lockdown in the Gymnasium to summon an extraction chopper.

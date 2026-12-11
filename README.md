# Xmas Arcade Advent 2026

30 knitted retro Christmas mini-games in a single Advent Calendar Hub—playable on **Steam Deck Gaming Mode**, **Mobile (portrait & landscape)**, and **Desktop** with zero build step.

## Games Unlocked So Far
- **Day 01 — Backup Claus:** 1–2P *Snow Bros.*-style snowball bowling co-op arcade
- **Day 02 — Silent Night Ops:** 1–2P *Door Kickers*-style cutaway stealth Santa delivery
- **Day 03 — Rooftop Rush:** 1–2P endless rooftop parkour & chimney present runner
- **Day 04 — Santa Survivors:** 1–2P PvZ-elements × Vampire Survivors hold-to-fire & dash arena
- **Day 05 — Sleigh Surfers:** 1–2P pixel-art *Subway Surfers*-style 3-lane snowy sleigh runner with train-roof surfing & jetpacks
- **Day 06 — Sleigh Surfers 3D:** 1–2P true WebGL 3D (Three.js) snow express sleigh runner with real 3D models, shadows, dynamic chase camera & vector HUD (A/B test vs Day 05!)
- **Day 07 — Super Santa Bros.:** 1–2P 2.5D WebGL (*New Super Mario Bros.*-style) endless holiday platformer with `?` Gift Blocks, Peppermint Fireballs, Ground Pound, Nutcracker Shell bowling, co-op Snow-Bubble respawn, rotating Mega Boss checkpoints & Christmas Flagpoles!
- **Day 08 — Paws & Presents:** 1–2P 2D knitted pixel-art random braided-maze delivery chase — outsmart 4 dog breeds & Mega St. Bernard bosses with Dog Bones, Squeaky Tennis Balls, Warp Chimneys, slamming Yard Gates, Ice Speed Strips, Intermittent Blackouts & Sleigh Getaway finales!
- **Day 09 — Light the Night:** 1–2P full-blackout lantern adventure — follow sparking wires in the dark, freeze Shadow Boos with your lantern beam, stun Spark Gremlins, match colored wires inside breaker boxes, and permanently light up the entire Christmas village!

## Playing
- **Desktop / Local:** Open `index.html` directly in any browser (or serve with `python3 -m http.server 4180`).
- **Steam Deck (Auto-Updating):** See [STEAM_DECK.md](STEAM_DECK.md) — clone once, add `launch-steamdeck.sh` to Steam once, and every time you press **Play** it automatically runs `git pull --ff-only` before launching!
- **Mobile / Phone:** Enable GitHub Pages (`Settings → Pages → main / root`) to play on any phone or tablet from one link.

## Adding a New Day (Days 4–30)
1. Create `games/dayXX-<slug>/` with an `index.html` calling `XmasShell.mount(...)` and your game script(s) using `core/`.
2. Register the day in `manifest.js`.
3. `git add . && git commit -m "Add Day XX" && git push` — the Steam Deck pulls it automatically on next Play!

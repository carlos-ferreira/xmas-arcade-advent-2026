# Steam Deck Auto-Updating Setup

Clone this repo **once** on your Steam Deck and add `launch-steamdeck.sh` as a single Non-Steam Game. Every time you press **Play** in Gaming Mode, it automatically pulls new Advent Calendar games from Git (`git pull --ff-only` with a 4-second timeout so offline play still starts immediately) and serves them with `Cache-Control: no-store` so updates show up right away!

## One-Time Setup on Steam Deck (Desktop Mode)

1. **Install a browser** from **Discover** if you don't already have one (**Google Chrome**, **Chromium**, **Microsoft Edge**, or **Firefox**).
2. **Open Konsole** and clone your repo:
   ```bash
   mkdir -p ~/Games
   git clone https://github.com/carlos-ferreira/xmas-arcade-advent-2026.git ~/Games/xmas-arcade-advent-2026
   ```
3. **Add to Steam once:**
   - Open Steam (Desktop Mode) → **Games → Add a Non-Steam Game to My Library...**
   - Click **Browse...**, switch filter to **All Files**, select `~/Games/xmas-arcade-advent-2026/launch-steamdeck.sh`, and click **Add Selected Programs**.
   - Rename the shortcut to **Xmas Arcade Advent 2026**.
4. **Set Custom Steam Deck Artwork** *(included in `steam-art/`!)*:
   - **Icon:** Right-click game → **Properties** → click the square icon box → pick `steam-art/icon.png` (`512×512`)
   - **Hero Banner (Game Page Header):** Right-click the blank header on the game's page → **Set Custom Background** → pick `steam-art/hero-banner.jpg` (`1920×620`)
   - **Vertical Library Cover:** Right-click the tile in your Library grid → **Manage → Set Custom Artwork** → pick `steam-art/cover-portrait.jpg` (`600×900`)
   - **Wide Recent-Games Banner:** Right-click the wide tile on Home/Recent → **Manage → Set Custom Artwork** → pick `steam-art/banner.jpg` (`1280×720`)
5. **Switch back to Gaming Mode** and launch!
   - Keep the default **Gamepad with Joystick Trackpad** controller layout.
   - Use **D-Pad / Left Stick + A** to pick a day; press **B** on any game's Title screen to jump back to the 30-door calendar.
   - Press **Steam → Exit Game** to close cleanly.

## Daily Workflow (All December!)
- **On your PC:** Build the next day's game and `git push`.
- **On the Steam Deck:** Just hit **Play** in Gaming Mode—today's door unlocks automatically!

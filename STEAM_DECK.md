# Steam Deck Auto-Updating Setup

Clone this repo **once** on your Steam Deck and add `launch-steamdeck.sh` as a single Non-Steam Game. Every time you press **Play** in Gaming Mode, it automatically pulls new Advent Calendar games from Git (`git pull --ff-only` with a 4-second timeout so offline play still starts immediately) and serves them with `Cache-Control: no-store` so updates show up right away!

## One-Time Setup on Steam Deck (Desktop Mode)

1. **Install a browser** from **Discover** if you don't already have one (**Google Chrome**, **Chromium**, **Microsoft Edge**, or **Firefox**).
2. **Open Konsole** and clone your repo:
   ```bash
   mkdir -p ~/Games
   git clone <YOUR_REPO_URL> ~/Games/xmas-arcade-advent-2026
   chmod +x ~/Games/xmas-arcade-advent-2026/launch-steamdeck.sh
   ```
   *(If your repo is private, clone with a GitHub personal access token or SSH key—or make the repo public so `git pull` needs zero credentials and you can also enable GitHub Pages for phones!)*
3. **Add to Steam once:**
   - Open Steam (Desktop Mode) → **Games → Add a Non-Steam Game to My Library...**
   - Click **Browse...**, switch filter to **All Files**, select `~/Games/xmas-arcade-advent-2026/launch-steamdeck.sh`, and click **Add Selected Programs**.
   - Rename the shortcut to **Xmas Arcade Advent 2026**.
4. **Switch back to Gaming Mode** and launch!
   - Keep the default **Gamepad with Joystick Trackpad** controller layout.
   - Use **D-Pad / Left Stick + A** to pick a day; press **B** on any game's Title screen to jump back to the 30-door calendar.
   - Press **Steam → Exit Game** to close cleanly.

## Daily Workflow (All December!)
- **On your PC:** Build the next day's game and `git push`.
- **On the Steam Deck:** Just hit **Play** in Gaming Mode—today's door unlocks automatically!

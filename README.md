# ASCII Wallpapers for Antigravity v2 (PocketStudio ASCII Animals Edition)

Live, animated backgrounds for the [Antigravity](https://antigravity.google) desktop app, drawn entirely in text characters. **76 themes** (including all **7 interactive PocketStudio ASCII Animals** + **ASCII Sharks** + **Koi Sakura, Manta, Whale, Lotus Pond, Crow** in both Ink dark & Paper light modes with Liquid Glass UI), a searchable sidebar picker, and nothing leaves your machine.

- Base mod: [erlttt0/antigravity-ascii-wallpapers](https://github.com/erlttt0/antigravity-ascii-wallpapers)
- Interactive ASCII Animals engine: [DesignerStephen1/ascii-animals](https://github.com/DesignerStephen1/ascii-animals) ([pocketstudio.design/ascii-animals-app](https://www.pocketstudio.design/ascii-animals-app))
- Interactive ASCII Sharks engine: [stackedlol/ascii-sharks](https://github.com/stackedlol/ascii-sharks)

![Jellyfish theme with the picker open](assets/picker.jpg)

> Unofficial community mod. Not affiliated with or endorsed by Google. It patches your local copy of the app (with a verified backup), so use it at your own risk.

---

## 🤖 Install with AI (Easy Mode / ให้ AI ลงให้)

Just paste this repo URL to your AI coding assistant (Antigravity, Claude Code, Cursor, Codex, etc.) and say:

> **Prompt:** `Install https://github.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2 for my Google Antigravity desktop app.`
> *(หรือภาษาไทย: `ช่วยลงธีมจาก https://github.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2 ให้ Google Antigravity หน่อย`)*

<details>
<summary><b>AI Agent Instructions (automated steps for assistants)</b></summary>

1. Verify Node.js 18+ (`node -v`).
2. Ensure the Antigravity desktop app is closed (or ask the user to close it before replacing `app.asar`).
3. Clone or download `https://github.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2`.
4. Run `node manage-wallpapers.cjs verify` to confirm safety checks & ASAR integrity hashes pass.
5. Run `node manage-wallpapers.cjs install` (or pass custom app path as argument / `ANTIGRAVITY_APP_PATH`).
6. Default theme is `koi-ink` (`Koi Ink`). Tell the user to reopen Antigravity and press `Ctrl+Alt+W` (`Cmd+Option+W` on macOS) or click **Themes** to switch themes, and click open background areas to drop food / interact with the ASCII animals.

</details>

---

## Features

- **76 live themes**: 35 light and 41 dark.
  - **PocketStudio ASCII Animals, ASCII Sharks & Custom Ocean/Pond/Sky (26 interactive themes with Liquid Glass composer & sidebar)**: Koi Ink, Koi Paper, Butterfly Ink, Butterfly Paper, Jellyfish Ink, Jellyfish Paper, Dragonfly Ink, Dragonfly Paper, Frog Ink, Frog Paper, Crane Ink, Crane Paper, Crab Ink, Crab Paper, Shark Ink, Shark Paper, Koi Sakura Ink, Koi Sakura Paper, Manta Ink, Manta Paper, Whale Ink, Whale Paper, Lotus Pond Ink, Lotus Pond Paper, Crow Ink, Crow Paper.
  - **Original ASCII Scenes (50 themes)**: Cloud Drift, Aurora, Honu Lagoon, Koi Pond, Jellyfish, Paper Boats, Sakura, Fireflies, Moonlit, Ember Dunes, Night Rain, Snowfall, Sky Lanterns, Windy Meadow, Spiral Galaxy, Bamboo Grove, Digital Rain, Morning Tide, Autumn Leaves, Alpine Dawn, Retro Sunset, Lava Lamp, Starry Catnap, Supercell, Black Smokers, Candlelight, Neon Alley, Black Hole, Volcano, Swirling Night, Radar Scope, Ice Giant, Kelp Forest, Signal Glitch, Peacock Feathers, Blueprint, Stained Glass, Ink Wash, Ice Cave, Hot Air Balloons, Coral Reef, Pop Art, Paper Cranes, Matcha, Desert Oasis, Lavender Fields, Windmills, Island Palms, Moire and Zen Garden.
- **Click-to-interact**: On PocketStudio animal themes, click open background areas to drop food pellets for Koi (they swim over and eat them) or startle Frogs, Crabs, Butterflies, Dragonflies, and Jellyfish with water/air ripples.
- **Sidebar picker**: themes open in a panel docked to the right, with live previews, names, search, a Light/Dark filter and Shuffle. Arrow keys move through the grid.
- **Whole-app theming (or wallpaper-only)**: the sidebar, menus, composer, title bar and window controls are recolored to match each scene, or uncheck **Adjust → Theme app** to keep Antigravity's stock UI chrome.
- **Three ways to open or switch**: click **Themes** in the top right, press **Ctrl+Alt+W** (or **Cmd+Option+W** on macOS), or type `/theme` in the composer (including direct commands like `/theme koi-ink`, `/theme butterfly`, `/theme random` or `/theme off`).
- **Controls**: Pause freezes the animation, Adjust sets intensity, glyph style (**ASCII**, **Braille**, **Blocks**, **Katakana**) and grid density (**Fine**, **Normal**, **Chunky**), and Off restores the stock look instantly.
- **Reacts to your agents**: the scene speeds up and brightens while agents are running, with scene-specific touches (PocketStudio animals swim/fly faster and react with a food/ripple scatter on finish; Catnap's ear twitches and tail swishes; Digital Rain adds streams; Aurora flares; Koi and Fireflies liven up). When an agent finishes, a ripple spreads out from the composer. If the window was hidden at the time, the ripple plays when you come back. Turn it off under **Adjust → React to agents**.
- **Model quota on screen**: a small bar in the title bar shows your lowest remaining model quota. Click it to see every model with its percentage and time until reset. It refreshes every minute and after each agent finishes. Turn it off under **Adjust → Show quota**.
- **Stays out of the way**: the background sits behind your text and the composer stays fully interactive. Rendering pauses while the window is hidden, and reduced-motion settings are respected.
- **Private**: no network requests leave your machine. The quota bar only asks Antigravity's own local server (`127.0.0.1`), the same way the app does. Your pick is saved locally in `%APPDATA%\Antigravity\ascii-wallpapers-preferences.json` on Windows, `~/Library/Application Support/Antigravity/ascii-wallpapers-preferences.json` on macOS, or `~/.config/Antigravity/ascii-wallpapers-preferences.json` on Linux.

| | | |
|---|---|---|
| ![Aurora](assets/aurora.jpg) | ![Ember Dunes](assets/dunes.jpg) | ![Koi Pond](assets/koi.jpg) |
| ![Sakura](assets/sakura.jpg) | ![Night Rain](assets/rain.jpg) | ![Retro Sunset](assets/retro.jpg) |

## Requirements

- Linux, macOS, or Windows, with Antigravity installed in a default location (`/opt/Antigravity` or `/usr/share/antigravity` on Linux, `/Applications/Antigravity.app` on macOS, `%LOCALAPPDATA%\Programs\antigravity` or `%ProgramFiles%\Antigravity` on Windows), or passed as an argument / `ANTIGRAVITY_APP_PATH`.
- [Node.js](https://nodejs.org) 18 or newer.

Versions **2.29.0** and **2.28.2** were inspected by hand (also verified on **2.36.0**). Other versions are checked automatically before anything is changed (see [Safety checks](#safety-checks)), and the installer refuses any build that fails them.

## Install

### Quick install (recommended)

Close Antigravity completely, then run one command in Terminal (macOS / Linux) or PowerShell (Windows):

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.ps1 | iex
```

**macOS & Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.sh | bash
```
*(Automatically retries with `sudo` if `/Applications` or `/opt` requires administrator privileges.)*

Reopen Antigravity and click **Themes** (or press **Cmd+Option+W** / **Ctrl+Alt+W**).

Other one-liner commands on macOS & Linux:
```bash
# Check status without changing anything
curl -fsSL https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.sh | bash -s -- status

# Dry-run archive rebuild verification
curl -fsSL https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.sh | bash -s -- verify

# Install to a custom Antigravity path
curl -fsSL https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.sh | bash -s -- install /path/to/Antigravity.app
```

### Manual install (from local clone or ZIP)

1. Download this repository (**Code → Download ZIP**) or `git clone https://github.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2.git`.
2. Close Antigravity completely.
3. Open Terminal (Linux or macOS) or PowerShell (Windows) in the folder and run:

   **Linux / macOS:**
   ```bash
   ./install.sh
   # or directly:
   node manage-wallpapers.cjs install
   ```
   *(If installed in `/opt` or a protected `/Applications` directory, prefix with `sudo` when running `node` directly)*

   **Windows:**
   ```powershell
   .\install.ps1
   # or directly:
   node .\manage-wallpapers.cjs install
   ```

   *(Optional)* If Antigravity is installed in a non-standard location, pass the path directly:
   ```bash
   node manage-wallpapers.cjs install /path/to/Antigravity.app
   ```

4. Reopen Antigravity and click **Themes**.

To check that the archive rebuild works without changing anything, run `node manage-wallpapers.cjs verify` first. `node manage-wallpapers.cjs status` shows the detected app version, whether wallpapers are installed, and whether the build can be patched.

## After an Antigravity update

Updates replace the app archive, which removes the wallpapers. Close Antigravity and re-run the install command:

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.ps1 | iex
```

**macOS & Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.sh | bash
```

The installer detects the new build, runs the safety checks, and keeps the old build's backup next to the new one as `app.asar.ascii-wallpapers.backup.<old version>-<timestamp>`. You can delete that file once the new version works.

## Uninstall

Close Antigravity completely, then run:

**Windows (PowerShell):**
```powershell
$env:ASCII_WALLPAPERS_ACTION = "uninstall"; irm https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.ps1 | iex
```

**macOS & Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/RoxyZ7/ASCII-Wallpapers-Antigravity-v2/main/install.sh | bash -s -- uninstall
```

Or from a local folder: `node manage-wallpapers.cjs restore` (`uninstall` is an alias for `restore`). The original archive is kept next to the app as `app.asar.ascii-wallpapers.backup`. Restore checks hashes first and refuses to overwrite a newer app version.

## Safety checks

Before patching a build that wasn't inspected by hand, the installer requires all of the following and changes nothing if any fails:

- `package.json` names the app as Antigravity, with `dist/main.js` as its entry point.
- `dist/preload.js` and `dist/main.js` are packed in the archive and don't already contain the mod.
- The patched `dist/preload.js` and `dist/main.js` compile. This catches syntax or name clashes with the new app code.
- Electron's `EnableEmbeddedAsarIntegrityValidation` fuse is off. On macOS an unreadable fuse blocks installation; on Linux and Windows it produces a warning. If the fuse is on, an edited archive would stop the app from launching.

It also prints a note if an optional hook is missing. In that case only that feature stops working: saved preferences, title bar colors, or agent reactivity.

## How it works

The installer appends the wallpaper scripts to Antigravity's `dist/preload.js` and `dist/main.js` inside `app.asar`, rebuilds the archive, and updates every integrity hash. It then re-verifies every packed file before replacing the archive. It runs through the app's existing isolated preload: Node integration and context isolation stay as shipped.

Agent reactivity uses the running-agent count that Antigravity already sends from the page to the main process for its tray menu (`agent:update-active-count`). The preload watches that call as it passes through. It doesn't read the page or your conversations.

| File | Purpose |
|---|---|
| `wallpaper-scenes.js` | The 64 scene renderers (50 ASCII scenes + 7 PocketStudio ASCII Animals in Ink/Paper) |
| `ascii-wallpapers.js` | Theme definitions, picker UI, Liquid Glass styling, and app recoloring |
| `wallpapers-main.js` | Saves your preferences in the main process |
| `manage-wallpapers.cjs` | Install, verify, status and restore |

## License

MIT. See [LICENSE](LICENSE).

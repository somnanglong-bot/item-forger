# Item Forge — Vạn Kiếp Tu Tiên Mod Studio

Standalone **React 19 + TypeScript + Vite 6 + Tailwind CSS v4** web application for forging, balancing, bundling, validating, and auto-fixing mod packs (`.zip`) for **Vạn Kiếp Tu Tiên** (`content_keys: en`).

## Features

1. **Forge Items (Luyện Khí & Công Pháp)**
   - Multi-item studio with interactive **5×5 Meridian Grid**, presets, and synchronized `X` / `.` editor.
   - Full support for `artifact` (`phap_khi`) and `technique` (`cong_phap`), Familiar control (`Ngự lực`), shared **Passive + `tested_stat` budget meter** with 1-click Auto-Scale, advanced `More keys` YAML merger, and full Battle Skill configuration (`burn`, `scope`, `detonate`, effect presets).
   - Built-in client-side **128×128 transparent `.webp` optimizer** targeting `<= 70 kB`.
   - Automatic IndexedDB persistence via Zustand (`idb-keyval`) — never lose drafts on refresh.
   - Exports validator-compliant `mod.yaml`, top-level YAML array `content/items/*.yaml`, flat `i18n/vi/items/*.yaml`, `window.tuTienMods.push(...)` `main.js`, `README.md`, and `images.md` inside a `.zip`.

2. **Build a Set (`bộ`)**
   - Combines items forged in Tab 1 with items imported from existing mod `.zip` packs.
   - Enforces game rules automatically: **2–5 items**, **Grade 8 cannot join a set**, and **Grade 1 2-piece passive automatically uses `max_hp`**.
   - Generates `content/sets/<set_id>.yaml` (`bo.<mod_id>_<set_id>`) and `i18n/vi/sets/<set_id>.yaml`.

3. **Check & Auto-Fix Existing Mod**
   - Drop any mod `.zip` and optionally paste the game's validator output (Vietnamese or English).
   - Uses **AJV** JSON Schema validation + **Acorn** JavaScript AST parsing on `main.js`.
   - Repairs `window.tuTienMods.push(...)`, unwraps invalid `items:`/`sets:`/`data:` wrappers, synthesizes missing `id`s, clamps/balances stats, flattens & deduplicates `i18n/vi/*.yaml`, and runs a **Post-Fix Self-Verification** pass before export.
   - Includes a 1-click demo of the `u_anh_ma_kiem` broken mod + validator log, a Fixed Content / Line Diff explorer, and "Load Fixed Items into Forge Editor".

## Quick Start

```bash
npm install
npm run dev
```

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite 6 dev server |
| `npm run typecheck` | Run strict TypeScript checking (`tsc --noEmit`) |
| `npm test` | Run Vitest unit & regression tests (`u_anh_ma_kiem` fixture, balance rules, AST checks) |
| `npm run build` | Build static site into `dist/` (ready for Cloudflare Pages or GitHub Pages) |
| `npm run build:singlefile` | Bundle entire app into a single portable `dist/index.html` |
| `npm run fix-mod -- ./broken.zip ./fixed.zip` | Run the pure-TS auto-fixer from the terminal |

## Deploying to Cloudflare Pages

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** `22`

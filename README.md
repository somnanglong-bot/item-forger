# Item Forge — Vạn Kiếp Tu Tiên Mod Studio

Standalone **React 19 + TypeScript + Vite 6 + Tailwind CSS v4** web application for forging, balancing, bundling, validating, and auto-fixing mod packs (`.zip`) for **Vạn Kiếp Tu Tiên** (`content_keys: en`).

The interface is available in English and Vietnamese (switch at the top right).

## Features

1. **Forge items**
   - Four item types: pháp khí and đấu pháp have a battle skill; bảo vật and tâm pháp have none and give spiritual power and passives. A tâm pháp can also unlock a familiar kind, such as ghosts for luyện hồn.
   - Skills carry up to two of the game's 20 effects, with their options (stacks, whole side, which status to burst or steal, which mark to place), and special rules: pierce, devour, mark bursts, consuming stacks, conditional bonuses (`bonusIf`), acting first, lasting shields, demon form, blood essence, edicts and familiar commands. The export adds the tag a rule needs.
   - Items take up to three traits (`traits`: when something happens, do something), power for one weapon kind (`weapon_power`) and school passives (`school_passive`).
   - Several items per mod, a 5×5 meridian grid, icons shrunk to 128×128 `.webp`, and drafts saved in the browser.
   - Every field shows the limit the game applies. Passives and character stats share one budget per grade, except `spell_power`, which has its own limit; `skill_power` depends on cooldown, targets and effects; `fee` depends on grade and power.
   - **Auto-balance** sets realm, price, fee, skill power and passives by grade. Turn it off to use your own numbers.
   - **Nothing leaves the forge outside the rules.** With or without auto-balance, and also for items of an opened mod, the export corrects what the game would refuse and moves numbers to the nearest accepted value. The page lists each correction next to the download button.
   - Up to 7 upgrades per item. The generated `main.js` adds a panel in the game that gives each item and upgrades it for spirit stones, with the chosen number of years between upgrades.
   - Exports `mod.yaml`, `content/items/*.yaml`, `i18n/vi/items/*.yaml`, `main.js`, `README.md` and `images.md` (icon prompts).

2. **Build a set**
   - Combines 2 to 5 items of the mod or of other mod `.zip` files. Items of other mods are copied under a new id with their icon and translations.
   - Grade 8 items cannot join. In a set with a grade 1 item, a character stat bonus becomes `max_hp`.
   - The combo skill can be of any type, with effects and special rules, and the full set can strengthen the skills of its items (`chieu_bo`). A bonus above the set budget is lowered on export.

3. **Check an existing mod**
   - Reads a mod `.zip` and, optionally, the output of the game's validator.
   - Repairs scripts that do not register the mod, `items:` wrappers, missing or invalid ids, repeated translations and incomplete set steps. Files without problems keep their exact text; files that cannot be read are kept and reported.
   - Numbers outside the limits are reported and moved to accepted values; untick the box to only report them.
   - "Open in the forge" loads the artifacts and techniques and keeps everything else in the mod for the next export.

### Where the limits come from

The numbers in `src/core/rules/gameRules.ts` follow the balance tables in the game's mod docs. They were compared with the 1,173 techniques and artifacts of game version 0.3.6f listed in the [player wiki](https://wiki-myriad-fate.vuhaiquan2k1.workers.dev/), which confirmed the formulas for skill power, fees, passives, spiritual power and cultivation speed.

These values come from the wiki because the docs do not state them:

- **Prices.** Each grade has a price range and a usual price (the median of the game's items). A price outside the range gives a warning.
- **`spell_power`.** Each grade has its own limit, outside the shared passive budget.
- **Grade 8 fee.** The standard is 13.
- **The ±20% range around the standard fee**, for grades 1 to 7.
- **Effects, skill rules and traits** (`src/core/rules/skillRules.ts`). What the game refuses comes from the mod docs. The usual ranges are the lowest and highest numbers in the 732 skills and 267 items with traits; the game does not check them.
- **Grade 8.** The game does not check it, so the app applies the limits of grade 7, with a little more room for skill power and fee.

Estimates: what `spell_power` and a skill bonus (`chieu_bo`) cost in a set. Traits have no known budget, so only their form and ranges are checked.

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
| `npm test` | Run Vitest unit & regression tests (limits, export, generated script, repairs, drafts) |
| `npm run build` | Build static site into `dist/` (ready for Cloudflare Pages or GitHub Pages) |
| `npm run build:singlefile` | Bundle entire app into a single portable `dist/index.html` |
| `npm run fix-mod -- ./broken.zip ./fixed.zip` | Check and repair a mod from the terminal; add `--balance` to also correct numbers |

## Deploying to Cloudflare

**Workers:** `wrangler.jsonc` publishes `dist/` as static files. Use `npm run build` as the build command.

**Pages:**

- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** `22`

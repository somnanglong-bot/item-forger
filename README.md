# Item Forge — Vạn Kiếp Tu Tiên Mod Studio

Standalone **React 19 + TypeScript + Vite 6 + Tailwind CSS v4** web application for forging, balancing, bundling, validating, and auto-fixing mod packs (`.zip`) for **Vạn Kiếp Tu Tiên** (`content_keys: en`).

The interface is available in English and Vietnamese (switch at the top right).

## Features

1. **Forge items**
   - Two ways to forge: **Separate items**, or **A set**. A set is made in one place: forge its 2 to 5 items, open "Set name and bonuses", and download one `.zip` with the items and the set. "Separate items" leaves the set out of the mod but keeps its draft.
   - Four item types: pháp khí and đấu pháp have a battle skill; bảo vật and tâm pháp have none and give spiritual power and passives. A tâm pháp can also unlock a familiar kind, such as ghosts for luyện hồn.
   - Skills carry up to two of the game's 21 effects, with their options (stacks, whole side, which status to burst or steal, which mark to place), and special rules: pierce, devour, mark bursts, consuming stacks, conditional bonuses (`bonusIf`), acting first, lasting shields, demon form, blood essence, edicts and familiar commands. The export adds the tag a rule needs.
   - Items take up to three traits (`traits`: when something happens, do something), power for one weapon kind (`weapon_power`) and school passives (`school_passive`).
   - Several items per mod, a 5×5 meridian grid, icons from images of up to 10 MB shrunk to 128×128 `.webp`, and drafts saved in the browser.
   - Every field shows the limit the game applies. Passives and character stats share one budget per grade, except `spell_power`, which has its own limit; `skill_power` depends on cooldown, targets and effects; `fee` depends on grade and power.
   - **Auto-balance** sets realm, price, fee, skill power and passives by grade. Turn it off to use your own numbers.
   - **Nothing leaves the forge outside the rules.** With or without auto-balance, and also for items of an opened mod, the export corrects what the game would refuse and moves numbers to the nearest accepted value. The page lists each correction next to the download button.
   - Up to 7 upgrades per item. The generated `main.js` adds a panel in the game that gives each item and upgrades it for spirit stones, with the chosen number of years between upgrades.
   - Exports `mod.yaml`, `content/items/*.yaml`, `i18n/vi/items/*.yaml`, `main.js`, `README.md` and `images.md` (icon prompts).

2. **Build a set from zips**
   - For items that already exist in other mod `.zip` files. New sets can be forged directly in the first tab.
   - Combines 2 to 5 items of the mod or of other mod `.zip` files. Items of other mods are copied under a new id with their icon and translations.
   - Grade 8 items cannot join. In a set with a grade 1 item, a character stat bonus becomes `max_hp`.
   - The combo skill can be of any type, with effects and special rules, and the full set can strengthen the skills of its items (`chieu_bo`). A bonus above the set budget is lowered on export.

3. **Events, enemies and more**
   - Every kind of content a mod can hold: 58 kinds, from events, chains, secret realms, enemies and their skills to recipes, all item types, loot tables, characters, dialogue, origins, titles and maps.
   - Starting points for the common ones (a find, a fight, a check, a shop, a bounty, an ambush, a boss with its skill, a pill with its recipe, a whole secret realm…), a blank entry for every other kind, and changes to an entry of the base game (`patch` in `mod.yaml`).
   - The form is built from the game's own types: required fields, allowed values, 307 effects and 257 conditions, each with its explanation. Any entry can also be edited as YAML.
   - Entries that refer to each other follow a new id or mod id. Numbers outside the limits are corrected and listed. An entry the game would refuse is left out of the export, with the reason, because one bad entry costs a mod all its content.

4. **Handbook**
   - Looks up the mod the way players will: where an item comes from (drops, events, shops, loot tables, recipes), what it is used in, what an enemy drops, where an event happens. Search works without accents.
   - Names content a player may never meet, and adds an event or enemy that gives an item.
   - Follows the logic of the game's own Handbook mod (`game_wiki`), applied to the mod being built. Entries of the base game are not included.

5. **Check an existing mod**
   - Reads a mod `.zip` and, optionally, the output of the game's validator.
   - Repairs scripts that do not register the mod, `items:` wrappers, missing or invalid ids, repeated translations and incomplete set steps. Files without problems keep their exact text; files that cannot be read are kept and reported.
   - Numbers outside the limits are reported and moved to accepted values; untick the box to only report them.
   - Entries of all kinds are checked against the game's types: missing fields, unknown names, broken references.
   - "Open in the forge" loads all entries with English keys and keeps the other files of the mod for the next export.

### Where the limits come from

The numbers in `src/core/rules/gameRules.ts` follow the balance tables in the game's mod docs. They were compared with the 1,173 techniques and artifacts of game version 0.3.6f listed in the [player wiki](https://wiki-myriad-fate.vuhaiquan2k1.workers.dev/), which confirmed the formulas for skill power, fees, passives, spiritual power and cultivation speed.

These values come from the wiki because the docs do not state them:

- **Prices.** Each grade has a price range and a usual price (the median of the game's items). A price outside the range gives a warning.
- **`spell_power`.** Each grade has its own limit, outside the shared passive budget.
- **Grade 8 fee.** The standard is 13.
- **The ±20% range around the standard fee**, for grades 1 to 7.
- **Effects, skill rules and traits** (`src/core/rules/skillRules.ts`). What the game refuses comes from the mod docs. The usual ranges are the lowest and highest numbers in the 753 skills and 268 items with traits of game version 0.3.7e; the game does not check them. All 1,200 techniques and artifacts of that version pass these rules unchanged.
- **Grade 8.** The game does not check it, so the app applies the limits of grade 7, with a little more room for skill power and fee.

**Light** (`light`, based on fire). The element, Radiance and the effect `illuminated` come from the mod template of game version 0.3.7e, and the usual numbers from its 27 Light items. The app does not enforce the Radiance bonus: the game adds it in battle.

The structure of all other kinds (`src/core/content/catalogData.ts`) is generated from the official mod template of game version 0.3.7e. To update it, unzip a newer template and run `node scripts/build-content-catalog.mjs <template folder>`.

Not covered: balance constants, mod options, themes and JavaScript hooks. The app does not know the ids of the base game, so it cannot tell whether such an id exists.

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

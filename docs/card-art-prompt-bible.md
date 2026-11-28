# Card Art Prompt Bible — Mèo Nổ Võ Lâm (Style A Locked)

## 1. Locked Visual Identity (Style A — Kiếm Khách Võ Lâm Painterly)
- **Medium & Finish:** Stylized Chinese wuxia fantasy trading card game illustration, rich painterly digital brushwork blended with subtle ink-wash mist and crisp rim lighting. Consistent with the watercolor/painterly landscape aesthetics in `client/public/environments/*.png` and the human wuxia 3D champion avatars.
- **Cast & Tone:** Expressive, charismatic **human Chinese wuxia swordsmen, cultivators, Taoist masters, and Jianghu warriors** wearing flowing silk robes, armor, bamboo hats, or sect sashes — dynamic action poses with strong silhouettes and instant 0.5-second gameplay readability (NO cats/felines/animal characters).
- **Aspect & Framing:** `1:1` square (`512×512` WebP output), **single clear focal subject inside the centered 70% safe zone** so both full-bleed 2D card frames and 3D canvas windows frame the subject cleanly without cropping.
- **Role Palette Cohesion:** Background & lighting must reinforce the card's functional role color (`CARD_ROLE_STYLES`):
  - `bomb`: Obsidian, crimson, blazing orange-gold sparks
  - `defense`: Jade emerald, warm gold, tranquil cyan
  - `attack`: Scarlet red, burning vermilion, dark ink
  - `escape`: Cerulean sky blue, bamboo green, light cloud mist
  - `steal`: Warm amber gold, violet shadow
  - `intel`: Mystic purple, astral indigo, glowing silver-gold
  - `trap`: Venomous green, dark charcoal, warning amber
  - `noDefuse`: Molten bronze, fiery orange, obsidian
  - `lowHand`: Glacial silver, frost blue, pale cyan
  - `ritual`: Royal amethyst purple, crimson altar runes, gold talismans
  - `gamble`: Velvet casino crimson, obsidian black, burnished gold
  - `dawn`: Warm sunrise gold, peach amber, soft morning mist
  - `dusk`: Blood crimson moon, deep indigo twilight, silver fog

## 2. Mandatory Global Prompt Wrapper
**Positive Style Prefix:**
> Stylized Chinese wuxia fantasy trading card game illustration, rich painterly digital brushwork with crisp ink contours and dramatic rim lighting, charismatic human Chinese wuxia martial artist protagonist, dynamic single focal composition centered in a 70% safe zone, readable at small thumbnail scale,

**Mandatory Negative Constraints (always append):**
> STRICTLY NO cats, NO cat ears, NO felines, NO animal-headed characters, NO text, NO typography, NO Chinese or Latin letters, NO numbers, NO card border, NO ornate frame, NO UI elements, NO watermark, NO signature.

## 3. Production Asset Specification
- **Output path:** `client/public/cards/{cardType}.webp`
- **Dimensions:** `512 × 512` pixels (1:1 aspect ratio, center-cropped & downsampled with Lanczos)
- **Encoding:** WebP, `quality=82`, `method=6` (typical size 25–65 KB/card; hard cap 150 KB/card)
- **Manifest sync:** `npm.cmd run sync:cards` regenerates `client/generatedCardImages.ts` (`AVAILABLE_CARD_IMAGES`) directly from `client/public/cards/*.webp`.
- **Environments reuse:** Run `python scripts/sync_card_art.py --sync-envs` to center-crop & encode all 9 `client/public/environments/env*.png` files directly into `client/public/cards/env*.webp`.

## 4. Locked Pilot Prompts (Batch 0 — Human Wuxia)
1. **`exploding`**: Wild-haired dark-robed human Chinese wuxia martial artist mid-qi-deviation with a startled wide-eyed expression, clinging frantically atop a sizzling round black-iron gunpowder bomb with blazing orange-gold fuse sparks, swirling crimson-obsidian ink smoke and glowing embers, explosive high-contrast danger palette.
2. **`defuse`**: Calm human Taoist Chinese wuxia master in flowing jade-emerald and gold martial robes serenely snipping a sparking black iron bomb fuse with ornate golden scissors, surrounded by tranquil jade-green lotus aura, soft misty bamboo grove, and warm golden rim light.
3. **`attack`**: Fierce human Chinese wuxia swordsman mid-leap in crimson and charcoal martial robes dual-wielding glowing twin jian swords, slashing two crossed blazing scarlet sword-qi energy arcs through dramatic dark ink mist and distant mountain silhouettes.
4. **`nope`**: Confident human Chinese wuxia grandmaster in teal-jade and gold robes extending one open palm forward to project a luminous swirling turquoise-jade and gold Tai Chi energy shield that deflects an incoming fiery crimson blast into sparkling ripples.
5. **`ritualSecretArt`**: Mystical human Chinese wuxia ritualist cultivator in royal purple and gold embroidered robes at a carved obsidian altar extending a glowing violet-and-gold ancient martial scroll forward with one hand while swirling amethyst spirit streams pull glowing blank mystic cards out of sacrificial embers.
6. **`dawnSolarShield`**: Heroic human Chinese wuxia guardian in radiant golden sunrise lamellar armor and flowing amber cloak raising an arm to project a blazing circular solar halo shield against warm golden-peach dawn clouds, effortlessly shrugging off an exploding crimson spark impact.

## 5. Batch Import Workflow
```powershell
# Convert the 9 environment artworks + register manifest
python scripts/sync_card_art.py --sync-envs

# Import newly generated PNG/WebP artworks into WebP 512x512 + update manifest
python scripts/sync_card_art.py --import path/to/exploding.png exploding --import path/to/defuse.png defuse
```

# Outfit Manager

A web app that suggests outfits from your own wardrobe, for today's weather and the look you choose for the day.
Built as a BSc diploma work (2026).

**Live:** https://outfit-manager-chi.vercel.app. On a phone, use the browser's "Add to Home screen" to install it like an app.

## What it does

- **Closet:** add a piece with a photo. The background is removed, the colours are found in the photo, and the garment
  type (for example knit, jeans, trench) is suggested from the photo. You confirm or change it.
- **Suggest:** up to ten outfits for the day. Pieces that do not suit the weather or the chosen look are filtered out
  first. The remaining combinations are scored on colour harmony, pattern, fit, freshness and the look's garment types.
  Every card explains its score.
- **Looks:** Everyday, Formal, Night out, Sport, Streetwear and Maximalist. Each look answers where you are going today;
  the rules of every look are in [LOOKS.md](LOOKS.md).
- **Personal taste:** "I wore this" and "I don't like this" (with a reason) adjust later suggestions a little. Older
  feedback counts less over time.
- **Outfits and Plan:** save outfits, build one by hand, and plan them on a calendar.
- **Laundry:** dirty pieces are not suggested until they are washed.

## How it works

- **Rule-based recommender** (`src/lib/recommender.ts`): hard filters for weather and look, then a 100-point score.
  The colour rules follow colour theory on the colour wheel (`colorHarmony.ts`) and each look's colour character
  (`lookColors.ts`). Looks are defined in `looks.ts`.
- **Colour detection** (`colorExtraction.ts`): k-means clustering of the photo's pixels in CIELAB colour space.
- **Garment type** (`typeGuess.ts`): Marqo-FashionCLIP runs in the browser through Transformers.js. The photo is compared
  with a text description of every garment type (`typeVectors.json`, built by `scripts/buildTypeVectors.mjs`).
- **Personalisation** (`personal.ts`): counts what the user wore or disliked, with a shrunk ratio and time decay.

## Tech

SvelteKit and TypeScript, Tailwind CSS, Supabase (authentication and Postgres with row level security), Cloudinary
(image storage and background removal), Open-Meteo (weather), BigDataCloud (place name), Vitest and jsdom (tests).
Deployed on Vercel.

## Run it locally

```sh
npm install
npm run dev
```

Create a `.env` file with:

```
PUBLIC_SUPABASE_URL=
PUBLIC_SUPABASE_ANON_KEY=
VITE_CLOUDINARY_CLOUD_NAME=
VITE_CLOUDINARY_UPLOAD_PRESET=
```

The upload preset must be unsigned. The database changes made after the first four tables (items, outfits,
calendar_entries, profiles) are in `supabase/migrations`; `20261215_rls_policies.sql` lists the access policies of all
tables.

## Tests

```sh
npm test         # unit, scenario and page tests (Vitest)
npm run check    # type check
```

`TESTLER_REHBERI.md` explains the test files by topic.

## Documents

- `DECISIONS.md`: design decisions (problem, alternatives, choice and why).
- `LOOKS.md`: the looks, their rules and sources.
- `KISISELLESTIRME_NASIL.md`: how personalisation works.
- `GERI_BILDIRIM_NOTLARI.md`: user feedback and open items.
- `analysis/`: scripts behind the measurements in the thesis.
- `docs/archive/`: earlier plans, reviews and the first schedule.

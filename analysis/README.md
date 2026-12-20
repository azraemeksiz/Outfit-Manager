# Analyses

These scripts are not used by the app. They produce the numbers quoted in the thesis and in DECISIONS.md.

Run a script from the project folder:

```
npx vite-node --root . analysis/<script>.ts
```

| Script | What it measures |
|---|---|
| `closet.ts` | Builds a reproducible synthetic wardrobe: 182 pieces, 31 types, fixed random seed. The other scripts use it. |
| `sensitivity.ts` | How much the suggestions depend on the point weights, described below. |
| `weights.ts` | The first weight analysis (2026-11-26, with the earlier set of looks). |

## Sensitivity of the weights (`sensitivity.ts`, 2026-12-20)

**Question.** The points (weather 10, colour 30, pattern 15, fit 15, freshness 10, look type 20) are set by hand. Does the result depend on
the exact numbers, and is the score better than a random choice?

**Method.** Six looks at 5, 15, 20 and 30 °C, with 8 synthetic wardrobes of about 45 pieces (192 lists) and 4 of about 90 (96 lists).
Half of the pieces were worn in the last 40 days. New lists are judged with today's weights.

| | 45 pieces | 90 pieces |
|---|---|---|
| Mean score: first three suggestions | 90.2 | 93.0 |
| Mean score: whole list | 87.2 | 89.6 |
| Mean score: random outfit that the hard rules allow | 83.5 | 83.6 |
| Mean score: worst tenth of the allowed outfits | 68.6 | 68.7 |
| A suggestion among the first three beats this share of the allowed outfits | 84% | 94% |

| Change | list kept (45 / 90) | points lost in the first three (45 / 90) | order of all outfits, Spearman (45 / 90) |
|---|---|---|---|
| none, but one day later | 62% / 40% | 0.0 / -0.1 | |
| one weight x 0.5 or x 1.5 | 75-83% / 59-70% | 0.1-0.3 / 0.1-0.4 | 0.92-0.97 / 0.93-0.98 |
| all weights random +-20% (8 draws) | 75-85% / 59-74% | 0.1-0.3 / 0.1-0.3 | 0.93-0.97 / 0.96-0.98 |
| all weights random +-50% (8 draws) | 75-83% / 59-72% | 0.0-0.2 / 0.0-0.3 | 0.91-0.96 / 0.92-0.97 |
| all weights equal | 73% / 57% | 0.2 / 0.4 | 0.92 / 0.93 |
| without colour | 68% / 48% | 0.6 / 1.4 | 0.77 / 0.76 |
| without fit | 71% / 52% | 0.8 / 0.9 | 0.89 / 0.91 |
| without pattern | 73% / 61% | 0.3 / 0.5 | 0.88 / 0.91 |
| without look type | 73% / 53% | 0.1 / 0.6 | 0.92 / 0.94 |
| without freshness | 75% / 57% | 0.2 / 0.6 | 0.91 / 0.92 |
| without weather | 83% / 67% | 0.1 / 0.2 | 0.96 / 0.97 |

Fixed values inside the criteria (45 pieces), list kept: share of the look in the colour score 0.4 or 0.8: 87%; neutral type 0.4 / 0.8:
92% / 84%; neutral colour 0.4 / 0.8: 87% / 84%; repeat penalty 5 / 15: 89% / 95%; off-style limit 0.4 / 0.6: 100% / 93%.

**What it shows.**
1. The exact numbers are not critical: a changed weight swaps outfits for others that score almost the same, and changes the list less
   than one day does.
2. Colour matters most for the order, weather least: the hard rules have already removed what does not suit the weather.
3. The hard rules do most of the work. A random allowed outfit already scores about 84; the score lifts the first three by 7 to 9 points.

**Limits.** The score judges itself here, so this shows robustness, not whether people like the outfits. Only the user study can show that.
The wardrobes are synthetic.

## First weight analysis (`weights.ts`, 2026-11-26)

**Question.** Are the hand-set point weights reasonable? With a look, the points are weather 10, colour 30, pattern 15, fit 15, freshness 10 and look type 20.

**Method.**
- No answer key exists for "the right outfit", so weight sets are compared on proxies.
- **kept:** the share of today's top 10 that a weight set keeps.
- **overlap:** how alike the looks' lists are. Lower means the looks are more distinct.
- **colour, look, fit, weather:** how well the shown outfits meet each criterion. Every outfit is judged with today's table, so a weight set that drops a criterion is still measured on it.
- **Runs:** 8 looks (Indoor has its own table), at 3 °C and 20 °C, on 2 days, with a full wardrobe of 182 pieces and a small one of 46.
- Freshness is constant here, because nothing has been worn yet.

**Results, full wardrobe:**

| Weight set | kept | colour | look | fit | weather |
|---|---|---|---|---|---|
| current (10/30/15/15/10/20) | 100% | 94% | 94% | 95% | 82% |
| equal (all 16.7) | 64% | 93% | 94% | 96% | 82% |
| colour-heavy (colour 45) | 60% | 95% | 93% | 94% | 82% |
| look-heavy (look type 35) | 65% | 93% | 96% | 93% | 82% |
| fit-heavy (fit 30) | 57% | 94% | 93% | 97% | 82% |
| without colour | 34% | **88%** | 96% | 96% | 82% |
| without fit | 45% | 94% | 95% | **83%** | 82% |
| without look type | 38% | 95% | **90%** | 96% | 82% |
| without pattern | 60% | 94% | 94% | 96% | 81% |
| without weather | 68% | 94% | 94% | 96% | 80% |

The small wardrobe shows the same pattern at lower levels (colour, look and fit 87–91%).

**Random ±30% changes to every weight (15 draws):** 55–79% of the top 10 stay, with a median of 67%.

The looks stay distinct under every weight set: their lists overlap by 1–2% in the full wardrobe and 5–6% in the small one. The garment-type filters, not the weights, keep the looks apart.

**What it shows.**
1. **Colour, fit and look type each do real work.** Dropping one of them makes that criterion clearly worse (colour 94 → 88%, fit 95 → 83%, look type 94 → 90%) and changes most of the list.
2. **The exact numbers are not critical.** Sensible alternatives (equal, colour-heavy, look-heavy, fit-heavy) pick partly different outfits, but of the same quality, within 1–3 points on every criterion. The weights choose among many good outfits; they do not make the result good or bad.
3. **The current set is balanced.** Each "heavy" set wins on its own criterion and loses a little elsewhere. The current set stays near the best on all of them.
4. **Weather and pattern points add little.** Dropping weather or pattern hardly changes quality (at most 2 points). The weather is mostly handled by the hard rules (no coat, no bare legs in the cold), so its points only fine-tune.

**Limits.**
- The proxies are the criteria themselves, so this checks balance and robustness, not whether people like the outfits.
- Only a user study can show that.
- The wardrobe is synthetic.

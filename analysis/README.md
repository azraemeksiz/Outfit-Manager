# Analyses

These scripts are not used by the app. They produce the numbers quoted in the thesis and in DECISIONS.md.

Run a script from the project folder:

```
npx vite-node --root . analysis/<script>.ts
```

| Script | What it measures |
|---|---|
| `closet.ts` | Builds a reproducible synthetic wardrobe: 182 pieces, 31 types, fixed random seed. The other scripts use it. |
| `weights.ts` | Weight analysis of the look scoring, described below. |

## Weight analysis (`weights.ts`, 2026-11-26)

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

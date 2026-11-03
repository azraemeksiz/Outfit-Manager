# Algorithm plan v3 (simple model)

Date: 2026-11-02. Status: S1 approved and done (2026-11-03); the other steps still need approval one by one. Each step = its own branch, tests first, commit(s), merge only on approval.
Evidence base: ALGORITHM_REVIEW.md, the three screenshot cases (Minimal + Casual: 72/79/76 "Good" for three-print outfits), two agent simulations on synthetic closets (loud + typical), a style research with weak sources (blogs). All numbers below are STARTING HYPOTHESES, to be set by AHP and checked with the small user test.

## The model in three questions
1. Does it fit the weather? (hard filter, unchanged)
2. Does it fit the occasion? (the occasion tags already on items; no new item field)
3. Does it look good together? (colour + pattern + silhouette, read through the chosen style)

A style never bans anything; it only changes how much each aspect is liked.

## Style = four knobs (replaces the big per-style tables)
| Style | Neutral share wanted | Accent vividness | Patterned load tolerated | Silhouette liked |
|---|---|---|---|---|
| Minimal | high (>= 0.8) | low, one muted accent | low (score halves at load 1.5) | regular, fitted |
| Everyday (replaces Girl casual) | medium (~0.6) | moderate, 1-2 accents | medium (halves at 2) | regular, relaxed |
| Streetwear | medium-low (~0.5) | vivid accent welcome | medium-high (halves at 2.5) | oversized, relaxed |
| Sporty | medium (~0.6) | one pop on a muted base | low (halves at 1.5) | functional: regular, fitted, relaxed |
| Maximalist | low (~0.2) | anything, tied by a shared colour | high (halves at 4) | any, looser slightly ahead |

Pattern load: a patterned piece = 1, patterned shoes = 0.5, a "loud" piece (3+ colours in its photo) +0.5. A patterned top with a plain bottom (load 1) must stay fully acceptable in Everyday/Streetwear; only 3+ loud prints collapse.

## Colour in two layers
- Universal rules (every style): at most 3 colour families; unrelated/far families clash (existing hue-family logic, Itten harmony kept as the vocabulary).
- Style palette: neutral share and accent vividness measured against the style's knobs. Replaces the harmony-type x tone tables.
- Near-neutral fixes: camel/khaki/olive treated like beige/brown when low saturation.

## Occasions (stored values stay, two added, no migration)
Casual (shown "Everyday"), Work (Work/School), Out (Going out), Party, Sport, Indoor (Home), Formal, Any.
Any = coherent everyday suggestions: pieces without a shared occasion tag do not mix (Sport + Formal never together); untagged pieces are neutral. Soft penalty only (the agent test showed a hard rule changes nothing).

## Steps
Each step: write the failing test first, change as little as possible, keep `npm test` + `npm run check` green.

S1. Clean-up and balance (no new data)
 - Remove the favourite-colour bonus (+0.12/item) and the co-occurrence bonus (+0.3).
 - New points with a style: weather 15, colour 30, pattern 15, silhouette 15, freshness 15, occasion 10 (sum 100). Weather is already a hard filter, so it no longer holds ~40 near-constant points. Without a style: weather 25, colour 35, pattern 15, freshness 15, occasion 10.
 - Labels: Excellent >= 85, Good >= 70, Fair >= 50 (SuggestionCard.svelte).
 - Accept: a poor-style-fit outfit no longer lands above 70.

S2. Pattern load
 - patternLoad() + per-style tolerance (knob 3). Pattern score by load, smooth.
 - Accept: tee + plain pants in Everyday >= 0.9 of pattern points; polka + camo + leopard coat in Minimal near 0 and never "Good".

S3. Colour: two layers + near-neutrals
 - Universal family rule + style neutral-share/accent-vividness (knobs 1-2). Drop the 7-type x 4-tone tables.
 - Accept: the three screenshot outfits no longer score "Good" in Minimal; a neutral outfit with one accent scores highest in Minimal; coloured pieces remain possible in Everyday.

   DONE 2026-11-03 (branch stage-v3-s3-colour). Colour score = 0.30 universal harmony (default table, a style forgives part of it via `clash`) + 0.45 neutral-share fit (`neutralMin`/`neutralMax`) + 0.25 vividness (`vivid`). Palettes: minimal 0.8-1 neutral / vivid 0.35 / clash 0; girl-casual 0.4-1 / 0.6 / 0.1; streetwear 0.5-1 / 1 / 0.25; sporty 0.55-1 / 0.75 / 0.15; maximalist 0-0.5 / 1 / 0.85. Olive/khaki/army green and camel count as neutral. ADDED (not in the first plan): an outfit whose pattern or colour score is at or below one half (a clear miss of the style's main rule) is flagged "off-style" and its total capped at 69, so it cannot read "Good"; without this, three loud prints in Minimal still read 71-81 because the other criteria stay high. Measured on approximations of the three screenshot outfits (Minimal + Casual): before 72/79/76 "Good", after all <= 69; a calm outfit stays >= 80.

S4. Side pieces and variety
 - Coat and shoes chosen with pattern-awareness and freshness; reuse penalty capped.
 - Ranking-only penalty (-10) for the same top+bottom pair worn in the last 7 days (the shown score is unchanged).
 - Accept: 14-day simulation on a typical closet: fewer consecutive repeats of coat/shoes; never a worse outfit shown just for variety.

   DONE 2026-11-03 (branch stage-v3-s4-side-pieces). Coat/shoes are picked by `sideValue` = whole-outfit colour + 0.5 x weather + 0.5 x pattern score of the whole outfit (style only) + 0.2 x freshness of the piece (small on purpose: it breaks ties, never beats a clearly better colour match); in-list reuse penalty stays 0.12 per use but stops growing after 2 uses. The extra ranking-only -10 for the same top+bottom pair worn in the last 7 days was NOT added: that pair already gets 0 freshness (and worn pieces score 0-0.2), and the 14-day simulation shows tops and bottoms already rotate. Measured (14 days, typical closet, always wearing the top suggestion): consecutive-day repeats coat 13 -> 4, shoes 13 -> 0, tops 1, bottoms 0; distinct pieces 10 -> 13; lowest daily score 81. Tied scores are now common at the top (hundreds of outfits score 95), so the pruning test compares list quality, not outfit identities.

S5. Occasions
 - Add Work and Out to the add/edit/suggest forms; "Any" coherence rule.
 - Accept: Any never mixes Sport- and Formal-tagged pieces.

S6. Styles
 - Replace girl-casual with everyday in styles.ts and the UI; update tests that name girl-casual.

S7. Measure
 - Keep the diagnostic script (top-10 with score breakdown, 14-day simulation) in the repo (scripts/) so every change is measured; synthetic closets only, real data comes from the user test.
 - AHP for the six criteria weights replaces the provisional points (see improvement plan).

S8. Learning from behaviour (after S7; needs the "Bugün giydim" shortcut first)
 - First the "Bugün giydim" shortcut (planned in the improvement plan, Aşama 3) so that wear data is actually collected.
 - Signals: worn (strong +), disliked (-), "show another" (light -). Learns only a personal-preference criterion (colours, patterned vs plain, silhouette, pairs), small weight (about 10-15 points), neutral with little data (smoothing). The main weights do not change per user. Replaces the old favourite-colour bonus removed in S1.
 - Thesis: "explicit (style choice) + implicit (wear history) personalisation"; with a small pilot the effect is only indicative (state it as a limit).

## Decisions of 2026-11-03
- Styles stay five: Minimal, Everyday (replaces Girl casual), Streetwear, Sporty, Maximalist. "Classic" is NOT added (too close to the Formal occasion).
- Sporty covers looser/comfortable pieces; no second "casual-like" style for now.
- Occasion name for going out ("Hangout" or "Going out") still open (S5).

## Deferred (written as future work, NOT done)
Item `type`/formality field, `pattern_type` field (stripes/floral/animal/graphic), warmth-based outerwear types, onboarding style quiz, "Classic" style.

## Known limits
- Closets used for testing are synthetic; weather fixed at 10 C in the agent runs.
- Thin closets cannot be both varied and on-style (e.g. a single pair of shoes repeats every day); documented trade-off.
- Remaining odd case: "dressy dress + camel coat + loafers" can still read "Good" in Casual + Streetwear (not fixed without formality data).
- Style definitions: "Everyday" has no authoritative source; it is a product label. Say so in the thesis.
- Existing tests that name girl-casual or assume the old maxima/tables must be updated (16 failed against the agent's larger variant; expect a similar set here).

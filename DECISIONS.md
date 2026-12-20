# Decision log (for the thesis chapter "Phases, experiences, problems")

Format: problem -> alternatives -> choice -> why. Numbers marked *hypothesis* are starting values that the user test
must check; they are not ground truth. Dates are 2026. Only things that really happened are listed; anything not measured is marked so.

## 1. Photo and colour pipeline

| Problem | Alternatives | Choice and why |
|---|---|---|
| Background removal in the browser (`@imgly/background-removal`) was slow and froze the page | keep it; do it on the server | Reverted (branch `stage-1-bg-removal`). Cloudinary removes the background on upload instead |
| Colour read from the local original photo let the backdrop colour in (white background, leopard-print trousers gave a wrong colour) | keep local; read the cut-out | Colour is read from the Cloudinary cut-out; falls back to the local photo if the upload fails |
| Average colour was wrong for multi-colour pieces | k-means | Lab k-means, neutrals kept, close shades merged, 1-4 colours; a piece with >= 80% of one colour gets exactly one |
| Automatic colour can be wrong (lighting) | automatic white balance; Cloudinary `e_improve` (not tried); user correction | User correction (eyedropper, "+" to add a colour, x to remove) = human-in-the-loop. Automatic white balance not chosen: it can make a large single-colour piece worse |
| Photo taken while wearing the piece: feet and body stay in the cut-out | crop tool; clothing segmentation model (SegFormer, browser build not verified); retake the photo | Crop written into the Cloudinary address (relative `c_crop`): the original is never changed, no second background removal, works with other transformations (checked on a real address) |

## 2. Garment type from the photo

- **Why:** adding a piece is long (season, occasion, fit, colours); a closet of 200 pieces is too much typing.
- **Rejected:** virtual try-on (generative model, costly, not part of the recommender); training an own model (no data, no time);
  a separate formality field (the occasion tags already say it).
- **Chosen:** Marqo-FashionCLIP (Apache-2.0), zero-shot (the photo is compared with a text description of each type),
  runs in the browser, int8 about 87 MB, no server and no API key. The text vectors of the types are computed once
  (`scripts/buildTypeVectors.mjs`, about 100 KB) so only the image model is downloaded; the download starts when the add form
  opens. If the model cannot run the form works as before.
- **Rule:** probability >= 0.7 -> type (and category) is filled in; below that nothing is filled in and the user sees the two
  most likely types with their percentages. The user always confirms or changes it.
- **Measured (2026-11-17):** 37 pieces of one wardrobe, each guess judged by the author, type chosen within the given category:
  31/37 right (84%); guesses with p >= 0.7: 29/32 (91%). Top 12/15, bottom 10/13, shoes 2/2, dress 3/3, outerwear 4/4.
  Small sample, one wardrobe, one judge: indicative only. Category guessed among all types: **not measured**.
- **Known misses:** a loose (not skin-tight) legging read as another bottom; a pink sweatshirt: T-shirt 51% vs sweater 43%
  (below the threshold, so the user is asked). The leggings description was changed after it was confused with trousers.

## 3. Tags suggested from the type (all *hypotheses*)

Season is suggested only where the type makes it clear; otherwise it stays empty. A piece worn in more than one season gets several.
Occasions come from the type's formality (1 casual -> Casual; 2 smart -> Casual + Work/School; 3 formal -> Formal + Going out),
unless the type lists its own. Fit (slim/loose) is **not** suggested: a flat photo does not tell it reliably.

| Type | Formality | Seasons | Occasions | Reason |
|---|---|---|---|---|
| T-shirt (short sleeve) | 1 | Summer, Spring/Fall | Casual | sleeve length matters for layering |
| Long-sleeve top | 1 | Spring/Fall | Casual | not a winter piece on its own |
| Sweater | 2 | Winter, Spring/Fall | Casual, Work | also worn in spring/autumn |
| Hoodie | 1 | Winter, Spring/Fall | Casual | |
| Jeans | 1 | All Season | Casual | |
| Tailored trousers (was "Trousers") | 3 | All Season | (from formality) | split 2026-11-18: a formal red trouser showed up with a T-shirt in Everyday; "trousers" could mean a suit trouser or a chino. Tailored is not shown in Everyday |
| Casual trousers (chino, linen) | 2 | All Season | (from formality) | the everyday fabric trouser |
| Sweatpants | 1 | none | Casual, Sport | no Party, no Indoor |
| Shorts, tank | 1 | Summer | Casual | |
| Coat, cardigan | 2 | Winter, Spring/Fall | Casual, Work | |
| Puffer | 1 | Winter | Casual | |
| Blazer | 3 | none | Formal, Going out | Casual not yet added: open |
| Sneakers | 1 | All Season | Casual, Work, Going out, Sport | goes with most outfits, not with a formal one |
| Loafers | 2 | none | Casual, Work, Going out, Formal | neat enough for formal outfits |
| Boots | 2 | Winter only | Casual, Work | suggested in the cold only |
| Sandals, slippers/flip-flops | 1 | Summer | Casual | not suggested in winter |
| Heels | 3 | none | Formal, Going out | |

Note on code behaviour (not a design wish): a piece tagged All Season gets a fixed 0.7 weather score in every weather, and All Season
overrides the other seasons; a piece tagged for the current season can get 1.0. So All Season pieces never reach full weather points.

## 4. Light layer on a light top (2026-11-17)

- **Idea:** in spring a T-shirt should get a jacket or cardigan, a sweater not; in winter a coat; something between a coat and nothing.
- **Chosen:** in the "light jacket only" temperature band (cold threshold up to the user's light-jacket limit) a *warm top*
  (tagged winter, not summer, not all-season) gets no jacket; every other top does. Below the cold threshold every top gets a coat.
  Dresses are unchanged. The "layer between coat and nothing" is the Spring/Fall tagged outerwear that already existed:
  no new rule. Not done: a wider band for T-shirts (the light-jacket-limit setting does that).

## 4b. One list of looks, decided by garment type (plan v4, S1 + S2, 2026-11-17/18)

- **Problem:** occasion and style overlapped (Smart was Work/School, Going out was Party) and could contradict each other
  (Formal with a loud top under Maximalist). Occasion tags on pieces decided what appeared, so Work/School showed casual shorts
  and, once made stricter, showed nothing for a wardrobe without Work tags. Garment types were saved but ignored: black leggings
  + T-shirt and sweatpants + shirt scored the same (`scripts/typeCombos.ts`).
- **Choice:** one picker of nine looks (Everyday, Smart, Going out, Formal, Sport, Indoor, Streetwear, Minimal, Maximalist).
  Work/School became **Smart** (semi-formal, not Formal); Going out includes Party. Each look is a row of a table (`src/lib/looks.ts`):
  excluded types (never appear), favoured types (look points 1, others 0.6, 10 of 100 points), a fit preference per outfit shape
  (feeds the existing 15 silhouette points), and its colour/print style. Shoes and outerwear are picked with the same preference.
  The occasion tag is no longer asked for; type, season and (for clothes) fit are required.
- **Fit per look:** Streetwear loose first, regular still possible, slim on slim hardly; Formal slim/regular best, a loose blazer or
  wide trousers with a fitted top fine; Sport and Indoor: fit does not matter.
- **Evidence (quality noted):** Liu et al. 2012, "Hi, magic closet, tell me what to wear!", ACM Multimedia, DOI 10.1145/2393347.2393433
  (occasion-aware clothing recommendation learned from data; abstract only read). University career-centre attire guides:
  Pacific Lutheran University "Work Attire" (full text read), Duke Career Hub attire guide (summary) - support the Smart exclusions
  and "not oversized, not too tight". Streetwear: an industry report by a streetwear publisher (commercial bias) and a blog.
  No peer-reviewed per-type definition of these styles was found; the tables are design hypotheses.
- **Rationale (draft for the thesis):** a learned ranker needs a labelled dataset of outfits from users' own wardrobes, which does not
  exist; closets are small; the user must see why an outfit is proposed. Occasion-aware recommenders learn the link between garment
  category and occasion from annotated data; here the link is written down directly from dress-code guidance as a short, editable
  table. Exclusion removes clear violations (shorts in Smart); a favoured type earns full points while a neutral one keeps 0.6, so
  neutral pieces are acceptable rather than penalised and the type cannot outweigh colour harmony. Limits: dress codes are culturally
  specific (the guides are North American) and historically gendered; small closets may leave only neutral options; style categories
  are subjective. A user test of 20-30 outfit pairs rated good/ok/bad per look checks the tables.
- **Measured (synthetic typed closet, 18 C):** top-5 overlap Everyday vs Streetwear 1/5, Smart vs Formal 0/5 (`scripts/lookCompare.ts`).

## 5. Open problems found while testing (not yet decided)

1. **Work/School shows casual shorts.** Work accepts the Casual tag as "compatible" (0.75). With type-suggested tags almost everything is Casual.
   Proposed: Work accepts only Work and Formal tags, and types get realistic Work tags.
2. **Style and occasion overlap** (Smart is Work; Going out is Party; Formal with a loud top under Maximalist is possible). Proposed: one list of "looks".
3. **Formality is saved but not used.** The type and its formality are stored, but the recommender ignores them. Idea: a "formality fit" of the pieces
   in an outfit (a casual legging with a T-shirt is fine; a casual trouser with a blazer is a bigger gap).
4. Type is not shown in the wardrobe list and cannot be edited yet; old pieces have none.
5. Not tested on a phone yet (87 MB first download on mobile data). The free Supabase project pauses when unused (HTTP 521): a risk for the defence demo.

## 6. Rejected ideas (for "alternatives considered")

Virtual try-on; own model training; deep-learning outfit compatibility (needs a dataset and months); a big combined model of item type + formality scale + caps
(too complicated); logistic regression for the weights; automatic style guess from a photo.

## 7. Algorithm audit and colour per look (2026-11-19)

**Problems measured on a 48-piece test closet -> choice**
- Sweaters and hoodies appeared at 28-35 C (a spring/autumn tag passed the heat filter) -> above the heat threshold no sweater, no hoodie and nothing tagged for winter; at 21-25 C a sweater stays possible with a lower score.
- A thin jacket beat a warm coat at -5 C -> at 5 C and below only a coat or puffer counts; otherwise the card warns.
- An outfit without shoes could score 95 -> at most 84 and a warning (not for Indoor).
- Types that do not go together (sweatpants + heels) -> a short "never together" list (`pairRules.ts`). Exceptions: shorts + blazer only when the shorts are not summer-only; Maximalist allows shorts with heels or a blazer; an evening dress takes heels, loafers or flats.
- An evening dress is shown in Formal only. Blazers are not shown in Everyday.

**Colour: why one universal rule was not enough.** The universal colour model was tested against the 348 palettes of Wada's *A Dictionary of Color Combinations* (open dataset, analysis only) and random palettes built from the same colours: it could not tell them apart (AUC 0.467). Lightness contrast was the one rule with clear support. Laboratory work (Schloss & Palmer 2011) and the book disagree on warm and opposite colours.

**Choice.** Colour score = 60% the look's colour character + 40% general colour theory. A colour family is liked (1), neutral (0.6) or pushed back (0.2); nothing is banned, and a pushed-back colour never makes an outfit off-style by itself. Two warm colours and two bright opposites are held against the calm looks only (Smart, Formal, Minimal). Maximalist prefers colours of similar lightness; the other looks prefer light-dark contrast. All values are design hypotheses for the user test.

| Look | Liked | Pushed back |
|---|---|---|
| Everyday | black, white, grey, navy, denim, beige, brown, olive, muted, pastel | - |
| Smart | navy, grey, beige, white, black, brown, olive, deep tones, muted | bright, red |
| Going out | black, deep tones, red | pastel |
| Formal | black, navy, grey, white, deep tones | bright, pastel, denim |
| Sport | black, white, grey, navy, bright, red | - |
| Indoor | beige, grey, white, navy, olive, muted, pastel | bright, red |
| Streetwear | black, white, grey, olive, brown, beige, bright, red | pastel |
| Minimal | black, white, grey, beige, navy | bright, red |
| Maximalist | bright, red, deep tones, pastel | - |

**Evidence quality.** Mostly career guides, retailers and style editorials (weak). Peer-reviewed support is limited to Hur, Etcoff & Silva 2022 for everyday clothing preferences.

**Rejected.** Skin-tone analysis from a selfie: lighting makes it unreliable and a face photo raises privacy questions.

## 8. Colour theory stays in the colour score (2026-11-25)

**Problem.** The thesis review asked why the general colour score (the colour-theory part: monochrome, analogous, complementary, the warm and cool rules) is 40% of the colour points when it does not separate the Wada book palettes from random ones (AUC 0.467).

**Alternatives tried.**
1. A published harmony model instead (Ou & Luo 2006, CIELAB terms HC + HL) at half of the general part. It did no better on Wada (AUC 0.49), separated colour pairs only a little because colour points are whole numbers, and made the same coat and shoes repeat more (6 → 9 of 14 days). It was removed.
2. Light-dark contrast plus the two named rules only (print colour picked up or two statement pieces, two bright opposites in a calm look). This scored AUC 0.477 on Wada.

**Choice: keep colour theory.** The aim of the system is to match colours by established colour-harmony rules, and that is a design decision.

**Why the Wada result does not decide it.** The Wada book holds art and design palettes, not outfits. None of the variants does better than chance on it (0.467–0.51), so it cannot rank outfit colour rules either way. The thesis reports it as a limitation. The colour rules are to be checked with people: a blind comparison of suggested outfits against random valid outfits.

## 9. Weather zones are the user's own; jackets and boots per look (2026-12-14)

**Problems found while using the app (author and friends).**
- In the cold the shoes were sneakers or loafers, never boots: at -5, 3 and 10 C on the 182-piece synthetic closet Everyday and Streetwear showed sneakers in 10 of 10 outfits, Smart and Minimal loafers. The look's type preference (favoured 1, neutral 0.6) outweighed the weather (half weight, 1 vs 0.7).
- A long wool coat could appear over a T-shirt on a spring day, because it is also tagged spring-fall.
- The light jacket limit had become a fixed "cold threshold + 5 C"; people feel the cold differently.
- Sport had no jacket for spring at all.

**Choice.**
- Three personal limits in Settings: coat (cold) threshold, light jacket limit, heat threshold. No fixed temperature in the rules; without a saved light jacket limit the slider starts at cold + 5.
- Below the coat threshold: only a long coat or puffer; boots are favoured and sneakers and loafers pushed back in every look that allows boots (not banned: a closet without boots still gets shoes). Formal keeps its own shoes. The card reminds to wear a warm layer and a hat (the app has no pieces for them).
- In the light jacket range a long coat or puffer never appears.
- Each look lists the jackets it likes in spring and the coats it likes in the cold (design hypotheses, set with the author):

| Look | Spring / mild | Cold |
|---|---|---|
| Everyday | denim jacket, cardigan, light jacket | puffer, coat |
| Smart | blazer, cardigan, trench | coat |
| Going out | leather jacket, blazer | coat (puffer pushed back) |
| Formal | blazer | coat |
| Sport | light jacket | puffer |
| Streetwear | denim, leather, light jacket | puffer (long coat excluded) |
| Minimal | trench, cardigan, blazer | coat |

- Two garment types added: trench / light coat, light jacket (bomber, windbreaker, track jacket). Their text vectors were added; the vectors of the existing types were kept unchanged.

**Measured after the change (synthetic closet, coat threshold 6, light jacket limit 18).** Below the coat threshold every look that allows boots shows boots in 10 of 10 outfits (Sport sneakers, Formal loafers or heels); no coat or puffer at 12 or 17 C; Everyday 12 C: cardigan 7, denim jacket 3; Streetwear: denim 5, leather 4; in the cold Streetwear only puffers, Going out only long coats.

## 10. Stronger personal learning, still explainable (2026-12-14)

Problem: the personal points learned only colour pairs and garment types, never forgot, and the user could not see what was learned.
Choice: (1) every feedback row loses half its weight every 60 days (TASTE_HALF_LIFE_DAYS), so a changing taste is followed;
(2) a worn outfit also teaches its silhouette (fit) and print level per look, a dislike only teaches colours (its reason is unknown);
(3) the personal points are two equal halves, colours and style (types, fit, print), still at most ±10;
(4) the Settings page lists what was learned in plain words (describeTaste). No trained model: counts with a prior, readable by the user.
Tests: personalK1.test.ts (11). All 671 tests pass.

## 11. Rain and getting colder from the hourly forecast (2026-12-14)

Problem: a raincoat was not a garment type (the photo model chose the nearest one), and the app looked at the temperature only.
Choice: Open-Meteo's hourly precipitation probability is read with the temperature (same free request, two days).
Rain is likely when one of the next 12 hours has a 50% chance or more. Then a raincoat or trench gets a side bonus over other
jackets; on a mild day with no jacket a raincoat still comes; in coat weather the warm coat stays (a raincoat is not warm enough).
On a dry day a raincoat steps back behind other jackets. The page tells the user to take an umbrella, and the user can switch rain
on or off. From the same forecast: when one of the next 8 hours falls into a colder zone than now, the page says to take a jacket
or a coat along. Tests: rain.test.ts (15) and three page tests.

## 12. A dislike asks why; one piece can be swapped (2026-12-14)

Problem: a dislike only taught colours (its reason was unknown), and a whole outfit was lost when one piece was wrong.
Choice: one optional tap for the reason: colours (colours learned, outfit hidden), style (types, fit and print learned in this look,
outfit hidden), weather (nothing learned, the outfit may come back), one piece (that piece is never shown with this top and bottom
again, and the card swaps it right away for the best other piece of its kind that goes with the rest: swapPiece). Skipped or old
rows count as colours. Two nullable columns (reason, piece_id); without them the dislike is still saved and the reason kept for the visit.
Tests: personalK2.test.ts (12) and three page tests.

## 13. Six looks with a clear "when do I wear this" (2026-12-19)

Problem: several looks gave the same outfits (Smart, Minimal and Everyday), jeans and bright sweaters reached the neat looks, and
Formal was often empty for a closet without tailored trousers.
Choice: Everyday, Formal, Night out, Sport, Streetwear, Maximalist (LOOKS.md). Smart became part of Formal, which now means a
presentation, an exam or an interview and takes chinos. Minimal and Indoor left. Night out needs an evening piece in every outfit.
A main piece can now be a last resort: it comes after every other outfit of the list. Feedback saved for a look that no longer
exists still counts for colours, not for types.
Measured (32 lists on small random closets without skirts, dresses and heels): empty Formal lists 6 -> 0; knits in Night out 53% -> 0%.
Tests: sixLooks.test.ts.

Check with other closets (2026-12-19): 16 closets (small, large, a man's, modest, all black, colourful, without a coat, ...) x 6 looks x
5 temperatures x dry and rain x 2 settings = 1920 lists. Found and fixed: a clashing jacket in the closet removed good outfits, Everyday
refused ordinary clothes, a man's dark sweater never counted for Night out, wrong advice on empty lists. Tests: otherClosets.test.ts.

### Small closets and daring outfits (2026-12-19)

- An outfit worn lately steps back in the order (15 points the day after, fading over 14 days); its score stays real. In simulated
  12-piece closets the repeats within a week went from 4.2 to 0.4 in 14 days.
- A piece may come back up to five times when the list would stay short (three before), so two pairs of trousers fill a list.
- Streetwear: loose on loose earns all the fit points, a loose bottom with another top 80%, another bottom none. Streetwear and
  Maximalist show their best outfits first, even when two of them share a piece.
- Formal: a plain black, white, grey, navy or beige sweater goes with chinos too, after the shirts. The app cannot see how dressy a
  sweater is, so the rule looks at colour and print.
- Maximalist: every outfit has two daring pieces (prints or vivid colours); one print or one colour with neutrals looked like an
  ordinary outfit. Print on print leads, and more vivid colours together move up.
- The calendar teaches too. An outfit marked as worn counts in full; a plan counts half once its day has passed, because it is not sure
  that it was worn; a plan for today or later does not count. The calendar does not know the look, so colours and favourite pieces are
  learned for every look.
- Favourite pieces: about three recent wears make a piece a favourite. Freshness alone worked against them, so a favourite counts as
  rested from the third day (others after two weeks), and it adds points in every look. All liking together stays at 5 points at most.
- What goes with what is one table (LOOKS.md, tested in lookPairs.test.ts). A pair that is wrong everywhere is in NEVER_TOGETHER, a pair that
  is wrong in one look in NEVER_TOGETHER_IN. Maximalist leaves out sportswear bottoms, because there only the colours decided.
- Skort is a type that the user picks by hand: in a photo it looks like a skirt, so the model never suggests it.
- Descriptions of denim shorts and skirts changed after a measurement on 297 labelled shop photos: denim shorts 1 to 8 of 8 right, denim skirts
  1 to 9 of 11, jeans still 35 of 35, all types 256 to 269. Two other pieces were lost. The photos also served to choose the texts.
- The colour family 'denim' (a medium blue) is called blue in names, because a piece of any fabric can have it.
- Maximalist: colours must be linked (at most three real colours, a print shares a colour with the next coloured piece). It replaces the rule
  that every extra vivid colour moves an outfit up, which put unrelated prints first. Style guides on print mixing ask for a shared colour;
  the number three is a design value. Print size is not stored, so it cannot be used.
- Streetwear in summer: without hoodies the plain fitted T-shirts made it look like Everyday, so they come last there.

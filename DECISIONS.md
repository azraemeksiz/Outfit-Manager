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

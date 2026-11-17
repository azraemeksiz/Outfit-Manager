# Algorithm plan v4: one "look" list, garment types in the score, variety

Date: 2026-11-17. Status: plan only; each step needs the author's approval before it starts.
Each step = its own branch, tests first, small commits, `npm test` + `npm run check` green, merged only on approval.
All numbers are STARTING HYPOTHESES (see DECISIONS.md). Evidence base: a quick literature/blog pass (snippets only, not full texts),
the measurement in `scripts/typeCombos.ts` (every top x bottom pair of typed pieces scores the same, 86-88 in Casual, so the type is ignored today),
and the author's own examples from testing.

## Why
1. Occasion and style overlap (Smart is Work/School, Going out is Party) and contradict each other (Formal + loud top under Maximalist).
2. The garment type and its formality are saved but not used: black leggings + T-shirt and sweatpants + shirt score the same.
3. Work/School shows casual shorts (the Casual tag counts as "compatible" with Work).
4. The algorithm does not learn and breaks ties by id, so the same outfits come back every day unless pieces are marked as worn.
5. Every style should have pieces it likes (Streetwear: joggers, baggy tees and trousers, oversized leather jacket) so it differs from Everyday.

## The model in one picture
A **look** = one row of a table (easy to edit, nothing hidden in code):
- `tags`: which item occasion tags it accepts (item tags stay as they are: they say where a piece MAY be worn),
- `formality`: target range of the outfit's mean formality (types carry 1-3),
- `exclude`: types that never appear in it (hard filter, like the weather filter),
- `favored`: types it likes (full type score); every other type is neutral,
- the style knobs that exist today: neutral share, vividness, print tolerance, silhouette.

Looks (at most 9): Everyday, Work/School (Smart merged in), Going out (Party merged in), Formal, Sport, Indoor, Streetwear, Minimal, Maximalist.

Examples (hypotheses):
| Look | Formality | Excludes | Favours |
|---|---|---|---|
| Everyday | 1-2 | heels, evening dress, blazer | tee, jeans, hoodie, sneakers, knit |
| Work/School | 1.8-2.4 | tank, shorts, sweatpants, leggings, sandals, slippers (also in summer) | trousers, shirt, knit, loafers, flats; a plain tee is fine (neutral) |
| Formal | 2.7-3 | every formality-1 type | blazer, trousers, shirt, evening dress, heels, loafers |
| Streetwear | 1-2 | heels, evening dress | hoodie, sweatpants/joggers, oversized pieces, leather jacket, puffer, sneakers |

## Steps (in this order)

**S1. One look list (merge occasion + style).** Behaviour kept except two things: Work/School accepts only Work and Formal tags
(untagged pieces still pass), and Smart/Party are folded in. A single picker replaces the two. Item tags and the database do not change.
Accept: the picker shows one list; old saved occasion/style values still work; Work/School no longer offers a Casual-only piece.

**S2. Types in the score.** Types become required in the add form; the recommender may assume a type. Look table above is filled in.
Points: the occasion's 10 points are split: 5 tags, 5 look fit (formality range + favoured types); weather may drop from 15 to 10 if more room is needed (decide then).
Formality spread inside an outfit: small penalty; only a few hard mismatches (sport + formal, evening dress + sneakers); a short list of classic exceptions
(jeans + blazer, trousers + sneakers, leggings + long top).
Accept (from the worked examples): black leggings + T-shirt good; jeans + shirt good; sweatpants + shirt bad; shorts never in Work/School; Formal has no formality-1 piece.

**S3. Make the looks differ.** Fill the favourite types per look and tune with `scripts/typeCombos.ts`-style diagnostics.
Accept: on the same closet the top-10 lists of Everyday and Streetwear differ clearly (measure the overlap); each look's top outfits match its table.

**S4. Variety.** (a) "I wore it today" one-tap button so freshness is actually recorded; (b) among outfits within 2-3 points of each other a day-seeded
rotation instead of "lowest id wins" (stable within a day, different tomorrow). Accept: 14-day simulation shows fewer repeated outfits without a worse top score.

**S5. Existing pieces and forms.** One-time typing of the existing untyped pieces (tool that runs the type model over the closet, the author confirms);
type shown in the wardrobe list and editable in the edit page; type required in the add form.

**S6. Measure.** `scripts/` diagnostic kept in the repo; before/after table (`v1-baseline` vs now); the small user test: 20-30 outfit pairs rated good/ok/bad
compared with the model; AHP for the weights.

**S7. Personalisation (only if time; otherwise written as future work).** Small preference signal from worn history (types, colours), neutral with little data.

## Parallel track (not an algorithm step, needed before the defence)
Deploy (Vercel) + keep the Supabase project from pausing + test on a phone (87 MB first model download) + README + full schema/RLS in the repo.

## Must / nice
Must: S1, S2, S5, S6, deploy. Nice: S3 tuning depth, S4. Future work if no time: S7.

## Open decisions for the author
1. Is the look list above right (names, Sport and Indoor kept)?
2. Weather 15 -> 10 to make room for look fit (decide in S2).
3. Streetwear favourites: joggers/sweatpants, baggy tee and trousers, oversized leather jacket; anything else?
4. Should a plain black T-shirt count as neutral (allowed) or slightly disfavoured in Work/School? (Proposed: neutral.)

# Looks: definitions, sources and coverage

Generated from the code on 2026-11-21 (`src/lib/looks.ts`, `src/lib/lookColors.ts`, `src/lib/styles.ts`). When a look changes, update this file.

## 1. Grounding: Western dress codes

The looks follow the common Western dress-code ladder used on invitations, in workplaces and in etiquette guides. The order from least to most formal is casual, smart casual, business casual, business formal, cocktail (semi-formal), black tie and white tie.

- **Business casual:** Not a suit and tie, but not casual either. Typical pieces are khakis or dress trousers with a button-down shirt or polo.
- **Smart casual:** Upgraded casual wear for meetings and casual evenings. It has no single fixed meaning.
- **Semi-formal / cocktail:** More formal than office wear, less formal than a formal event. Typical pieces are a cocktail dress or a dark suit, usually worn in the late afternoon or evening.
- **Black tie:** Formal evening wear for galas, formal dinners and weddings.

Sources:
- Emily Post Institute, [Attire guide: dress codes from casual to white tie](https://emilypost.com/advice/attire-guide-dress-codes-from-casual-to-white-tie)
- Emily Post Institute, [Black tie dress code](https://emilypost.com/advice/black-tie-dress-code)
- Emily Post Institute, [Wedding guest attire](https://emilypost.com/advice/wedding-guest-attire)
- MasterClass, [A guide to 7 dress codes](https://www.masterclass.com/articles/a-guide-to-dress-codes)
- Harrods, [Cocktail dress code guide](https://www.harrods.com/en-ma/c/stories/women/cocktail-dress-code-guide)
- Wikipedia, [Western dress codes](https://en.wikipedia-on-ipfs.org/wiki/Western_dress_codes)

The career-centre dress guides already listed in docs/archive/SOURCES.md support the Smart look.

Sources differ in places. Most are etiquette or retail guides rather than academic work, and they do not agree on where "cocktail" ends and "black tie optional" begins.

| Look | Dress-code level | Grounding |
|---|---|---|
| Everyday | Casual | Bottom of the ladder |
| Smart | Business casual / smart casual | Dress trousers or chinos with a shirt or knit, no sportswear |
| Formal | Business formal; the evening dress covers black tie | Tailored pieces, dark neutral colours |
| Going out | Semi-formal / cocktail (open question, see section 5) | Evening, dressier than office wear |
| Sport, Indoor | Outside the ladder (activity and home) | Defined by function |
| Streetwear, Minimal, Maximalist | Style families, not formality levels | Defined by silhouette, colour and print |

## 2. What each look takes

"Favours" earns the 20 look points. "Excluded" never appears in the look. "Pushed back" is used only when nothing else suits.

| Look | Favours | Excluded | Colours it likes / pushes back | Extra rules |
|---|---|---|---|---|
| Everyday | T-shirt, long-sleeve, knit, jeans, casual trousers, sneakers, casual dress, cardigan | evening dress, tailored trousers, tailored skirt, blazer, going-out top | neutrals, denim, muted, pastel / none | none |
| Smart | tailored and casual trousers, button-up shirt, knit, tailored skirt, smart dress, loafers, flats, cardigan, coat, blazer | tank, shorts, sweatpants, leggings, sandals, slippers, hoodie, evening dress | neutrals, deep, muted / bright, red | sneakers pushed back; calm palette (no two warm colours, no bright colour next to another shade of it) |
| Going out | going-out top, casual skirt, smart dress, heels, boots, leather jacket, blazer, button-up shirt | sweatpants, slippers, evening dress, hoodie, leggings | black, deep, red / pastel | none |
| Formal | blazer, evening dress, smart dress, heels, tailored trousers, tailored skirt, button-up shirt, loafers, coat | every casual type (formality 1), chinos, cardigan | black, navy, grey, white, deep / bright, pastel, denim | formal palette: neutral base, one fitting accent, little print |
| Sport | T-shirt, tank, hoodie, sweatpants, shorts, leggings, sneakers | everything except T-shirt, long-sleeve, hoodie, tank, sweatpants, shorts, leggings, puffer, sneakers | neutrals, bright, red / none | fit does not count |
| Indoor | sweatpants, hoodie, T-shirt, long-sleeve, leggings, slippers, cardigan | everything except home clothes (also knit, tank, shorts, casual dress) | soft neutrals, muted, pastel / bright, red | no weather and no fit points; shoes optional |
| Streetwear | hoodie, sweatpants, tank, leather, puffer, denim jacket, sneakers; T-shirt, jeans and casual trousers when loose | heels, flats, evening and smart dress, leggings, tailored trousers and skirt, blazer, loafers | neutrals, bright, red / pastel | one statement piece is favoured |
| Minimal | knit, tailored and casual trousers, T-shirt, coat, loafers | evening dress, sweatpants, leggings, hoodie, slippers | black, white, grey, beige, navy / bright, red | no prints; at most one colour (or tones of it) next to neutrals; no loud piece |
| Maximalist | (anything) | evening dress | bright, red, deep, pastel / none | needs some colour; similar lightness is preferred |

All looks except Maximalist also follow these rules:
- One statement piece per outfit.
- No beige next to a colour it washes out.

## 3. Weather (all looks except Indoor)

The user sets a cold threshold (C) and a heat threshold (H).

| Temperature | Outerwear | Left out |
|---|---|---|
| Below C | Long coat or puffer (required) | Short sleeves, skirts, shorts, dresses, ballet flats, sandals and slippers, unless tagged Winter (a tights note appears) |
| C to C+5 | Light jacket or cardigan over a light top | Shorts unless tagged Winter; a tights note appears with bare legs |
| C+5 to H | None | Sweaters fade in the last 4 degrees before H |
| Above H | None | Sweaters, hoodies and winter-only pieces |

## 4. Coverage: which pieces never reach a list

The test closet has 182 pieces of 31 types, with random colours and 15% prints.

**Every look at 3, 13, 20 and 28 °C, seven days each:**
- 173 of 182 pieces appear at least once.
- No piece is left out because of its type or the weather alone.
- The 9 pieces never shown were always beaten by better outfits: 3 of 4 blazers, 3 casual dresses, 1 smart dress, 1 cardigan and 1 pair of sneakers.
- Every patterned piece appeared somewhere.

**One simulated month** (a user picking mostly Everyday and Smart, in autumn or in spring):
- 137 to 142 of 200 pieces appeared.
- Pieces go missing mainly because of the season and the looks the user picks, not because of the rules.

**Why blazers are rare:** A blazer is never an outer layer below the cold threshold, because it does not keep you warm. Above the light-jacket range no outerwear is added at all. That leaves only the 5 degrees above the cold threshold, where blazers compete with coats and cardigans.

## 5. Scores

**Why the shown scores are high:**
- Scores in the lists are mostly 85 to 97.
- A 200-piece wardrobe gives hundreds of possible outfits, and the list shows the best ten.
- Weak outfits do get low scores (off-style outfits at most 69, a weak colour score at most 84), but they rarely make the list.
- So the score measures how good the outfit is, not its rank in the list.

**Identical pieces:** Two identical pieces (for example two black boots with the same tags) always get the same score. Only their worn dates tell them apart.

## 6. Open questions

- **Going out:** Should it become "Cocktail / Evening" (semi-formal, grounded in section 1) and leave party outfits to Streetwear and Maximalist?
- **Formal:** It allows the going-out top and ballet flats. Should the going-out top stay there?
- **Blazers:** Should a blazer stay possible under a coat in the cold? Today only one outer layer is picked.

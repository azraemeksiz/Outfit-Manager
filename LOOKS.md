# Looks

A look answers one question: **where are you going today?** It decides which garment types may appear, which ones are
preferred, which colours fit and how the clothes should sit. The rules live in `src/lib/looks.ts`, the colours in
`src/lib/lookColors.ts` and the colour, print and fit profiles in `src/lib/styles.ts`. When a look changes, update this file.

| Look | When do I wear it? |
|---|---|
| **Everyday** | School, shopping, coffee with friends |
| **Formal** | A presentation, an oral exam, a job interview |
| **Night out** | A party, a birthday, a bar, a nice dinner |
| **Sport** | Training, a walk, a day on the move |
| **Streetwear** | A loose, relaxed street style |
| **Maximalist** | Colour and prints on purpose |

Everyday, Formal, Night out and Sport are occasions. Streetwear and Maximalist are styles, for the days when the mood
matters more than the place.

## 1. What each look takes

- **Likes:** these types earn the 20 look points.
- **Last resort:** shown only after every other outfit of the list.
- **Never:** the type does not appear in the look.

### Everyday
- **Likes:** T-shirt, long-sleeve top, blouse, polo, knit, jeans, casual trousers, casual dress, sneakers
- **Also fine:** every other allowed piece, such as a shirt, hoodie, skirt or shorts; only a whole tracksuit is not Everyday
- **Over it:** denim jacket, cardigan, light jacket; in the cold a puffer or long coat
- **Never:** suit trousers, pencil / office skirt, blazer, satin / lace / corset top, party skirt, evening dress
- **Colours:** neutrals, denim, muted and pastel tones; nothing is pushed back

### Formal
- **Likes:** button-up shirt, sleeveless blouse, suit trousers, pencil / office skirt, smart dress, loafers, flats, heels
- **Fine:** plain casual trousers (chinos) in black, white, grey, navy, beige, brown or olive; boots in the cold
- **After the shirts:** a knit, and only a plain one in black, white, grey, navy or beige, with suit trousers, chinos or a pencil skirt;
  a cardigan comes after a blazer
- **Over it:** blazer, trench; in the cold a long coat, also over a pencil skirt or a smart dress with tights
- **Never:** every casual type (T-shirt, jeans, hoodie, sneakers, shorts, ...), polo, blouse without buttons, satin / lace / corset top, party skirt, evening dress
- **Colours:** black, navy, grey, white, beige, brown and deep tones; bright colours and denim blue are pushed back; a bright or red coat or blazer is used only when there is no calmer one
- **Also:** a neutral base with at most one accent, at most one calm print, no two warm colours together

### Night out
- **Every outfit needs an evening piece:** satin / lace / corset top, halter top, shirt, blouse, sleeveless blouse, skirt,
  party skirt, smart dress, leather jacket, blazer, a dark polo, or a plain dark knit with dark fabric trousers. A tank or long-sleeve top comes with one of
  these (a tank under a blazer, for example) and only plain; a T-shirt only plain and in black, white, grey, navy or beige.
- **In the cold:** a satin, halter or sleeveless top goes under a long coat with covered legs; a skirt goes under a long
  coat with a covered top and tights, a smart dress with tights. Without a long coat they stay at home, unless they are tagged
  Winter; a satin or lace top that is not tagged for summer may also go under a puffer.
- **Likes:** the evening pieces, dark suit trousers, dark jeans, heels, boots
- **Last resort:** T-shirt, light knit, light trousers and jeans, shorts, sneakers, evening dress; a puffer comes after a long coat, and a denim jacket,
  light jacket or cardigan after a leather jacket or blazer
- **Never:** hoodie, sweatshirt, sweatpants, leggings, cargo trousers, slippers, raincoat (the jacket of the look and an umbrella)
- **Prints:** at most one printed piece per outfit
- **Colours:** black, deep tones and red; pastel is pushed back. A bright or red coat, blazer or jacket is used only when there is no calmer one

### Sport
- **Likes:** T-shirt, tank, hoodie, sweatshirt, sweatpants, shorts, skort, leggings, sneakers
- **Over it:** light jacket; in the cold a puffer
- **Never:** everything that is not sportswear
- **Colours:** neutrals, bright colours, red
- **Also:** the fit does not count

### Streetwear
- **Every outfit needs a street piece:** hoodie, sweatshirt, sweatpants, cargo trousers, denim shorts, or any loose top or bottom.
  Regular basics with regular jeans are Everyday.
- **Shape:** loose on loose earns all the fit points, a loose bottom with another top 80%, and so does a loose top over a skirt or
  shorts; another slim or regular bottom gets none
- **Order:** the best outfits come first, even when they share a piece
- **Likes:** hoodie, sweatshirt, tank, sneakers; a T-shirt and every bottom only when they are loose
- **Last resort:** a shirt; a knit or polo, unless it is loose; a T-shirt or long-sleeve top that is neither loose nor printed; cardigan, sandals
- **Over it:** denim, leather or light jacket; in the cold a puffer
- **Never:** suit trousers, pencil skirt, blazer, long coat, trench, satin / lace / corset top, halter top, blouse, sleeveless blouse, dresses,
  leggings, heels, flats, loafers, slippers; a party skirt comes only with a loose T-shirt
- **Colours:** black, white, grey, olive, brown, beige, bright colours and red; pastel is pushed back
- **Also:** one statement piece is welcome

### Maximalist
- **Every outfit holds two daring pieces:** prints or vivid colours, as top and bottom, or one of them with a daring coat. A printed
  dress counts alone, and so does a print in several vivid colours, but that one comes last with a plain piece. Shoes do not count.
  One ordinary print or one colour with neutrals is a normal outfit and stays out.
- **Vivid:** CIELAB chroma 25 and lightness 30 or more, so burgundy, dusty tones and an off-white with a hint of blue do not count.
  Burgundy with a bright red does: two shades of one colour, one of them bright.
  Leopard, camouflage and black-and-white prints count as prints.
- **Order:** print on print first. The colours must be linked: an outfit with more than three real colours, or with a print that shares no
  colour with another coloured piece, comes later, and a loud coat is left for a calm one when it would cause that. Neutrals, plain denim
  and shoes do not count.
- **Likes:** no type more than another; colour and print decide
- **Never:** evening dress, slippers, leggings, sweatpants; sport or fabric shorts with a button-up shirt, a blouse, a satin / lace / corset or
  halter top, heels, loafers or flats (denim shorts go with them); a party or halter top with suit trousers; heels with a puffer;
  a party top in coat weather, unless it is tagged for winter
- **Colours:** bright, red, deep and pastel

In every look, dressy pieces (satin or halter top, party skirt) never meet sweatpants, leggings or a hoodie, and a satin or halter top
never meets cargo trousers. Above the warm limit long sweatpants and long-sleeve tops come last in every look, and Formal still takes trousers
tagged Winter and Spring/Autumn, after the summer ones. Other pairs that never come up:

- leggings with a shirt, blouse, heels, loafers or sandals
- cargo trousers with a blouse, sleeveless blouse, loafers, flats or heels
- a pencil skirt with a T-shirt, sneakers or sandals (a tank is fine)
- a party skirt with a polo, or with a loose T-shirt outside Streetwear
- in Everyday: sweatpants with a polo, and slippers with jeans, trousers, a skirt, a smart dress, a shirt or a blouse

Every look except Maximalist also keeps two rules: one statement piece per outfit, and no beige next to a colour it washes out.

When no outfit suits the look, the page says what to add, or that the colours are in the way, instead of showing a weak outfit.

## 2. Everyone's closet

No look depends on a skirt, a dress or heels. Formal works with a shirt, chinos and loafers; Night out with a shirt and
dark jeans, or a dark knit and dark trousers. On 16 random closets without skirts, dresses and heels, at 5 and 20 °C, Formal, Night out,
Everyday, Streetwear and Maximalist always gave at least one outfit. Sport stayed empty in 2 of 32 lists, because those
closets had too little sportswear.

## 3. Weather (all looks)

The user sets a cold threshold (C) and a heat threshold (H).

| Temperature | Outerwear | Left out |
|---|---|---|
| Below C | Long coat or puffer (required) | Short sleeves, skirts, shorts, dresses, ballet flats, sandals and slippers, unless tagged Winter (a tights note appears) |
| C to C+5 (or the user's own limit) | Light jacket or cardigan over a light top | Shorts unless tagged Winter; a tights note appears with bare legs |
| C+5 to H | None | Sweaters fade in the last 4 degrees before H |
| Above H | None | Sweaters, hoodies and winter-only pieces |

Over a light top or a dress the look's own jacket is added between C and the light jacket limit. A jacket that clashes with the
outfit stays at home. When no jacket fits, the card says to take one; a halter top is then not shown at all. Below C bare tops appear only in Night out, under a long coat.

An outfit without a coat in the cold, or without shoes, is incomplete and gets at most 84. In the rain closed shoes come before
sandals and ballet flats.

## 4. Coverage and scores

Measured on the synthetic closet of `analysis/closet.ts` (182 pieces of 31 types, random colours, 15% prints), every look at
3, 13, 20 and 28 °C on seven days:

- 163 of the 182 pieces appear at least once.
- The other 19 are mostly pieces with few chances (dresses, cardigans, pencil skirts) that better outfits always beat.
  The two evening dresses and both pairs of slippers are among them: a gown is a last resort, and no look favours slippers.
- The shown scores run from about 88 to 96. A large closet gives hundreds of outfits and the list shows the best ten, so weak
  outfits (an off-style one gets at most 69, a weak colour score at most 84) rarely reach it.

A blazer is never the outer layer below the cold threshold, because it does not keep you warm.

## 5. Grounding: Western dress codes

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

The career-centre dress guides listed in docs/archive/SOURCES.md support the Formal look. Most sources are etiquette or retail
guides rather than academic work, and they differ on where one level ends and the next begins.

| Look | Dress-code level | Grounding |
|---|---|---|
| Everyday | Casual | Bottom of the ladder |
| Formal | Business casual to business formal | Dress trousers or chinos with a button-up shirt, a neat dress, a blazer |
| Night out | Smart casual to cocktail | Evening wear, dressier than the day, below a gala |
| Sport | Outside the ladder | Defined by the activity |
| Streetwear, Maximalist | Outside the ladder | Style families, defined by silhouette, colour and print |

# Koffein — Product Development Cycle 01

**Status:** prototype hypotheses for bench testing. Nothing in this file is an approved commercial recipe or a sensory test result.

## 1. Koffein product and catalogue audit

The connected repository has these assets:
- A transcribed menu document.
- A structured educational content model with 27 drink/extras entries.
- Three retail-coffee records.
- Historical HTML prototypes V5/V7/V8/V9/V10.
- Design-system, editorial, data-validation and V12 roadmap documents.

No V12 application source was present in the root tree at the time of audit; therefore this cycle adds a separate research foundation and does not modify the historic menu prototypes.

### Three coffee records that matter first

#### Bourbune Ámbar — natural, Puebla
The existing repository content model records the Koffein listing as:
- Producer: Fermín Luis Vázquez.
- Altitude: 1,300 m.
- Process: natural.
- Koffein-listed varietal string: "Bourbune" (spelling/identity must be confirmed; do not silently normalize to Bourbon).
- Koffein-listed sensory description: strawberry, blackberry, lemon, mandarin and milk chocolate; medium body; medium-high bright acidity; clean, short finish.

Use: test fruit/citrus and chocolate pairings against this lot's own approved description. Do not state that the coffee chemically contains strawberry, lemon or chocolate; these are sensory descriptors.

#### Dinastía Altamirano — washed, Veracruz
The repository content model records Koffein's listing as:
- Finca El Estribo; 1,300 m.
- Varietals listed by Koffein: Típica, Bourbon, Caturra and Geisha.
- Koffein-listed sensory description: juicy citrus acidity, strawberry/red fruit, dulce de leche, chocolate and nuts.

**Critical conflict:** the same repository records an AMECAFÉ profile for a "Finca Dinastía Altamirano" in Zongolica, with Samuel Altamirano Juárez, Bourbon and Geisha, 1,450–1,500 m. This may be another farm/lot or inconsistent records. Do not combine the two sets of facts until Koffein or the producer confirms identity.

#### El Mirador — washed, Zapotitlán de Méndez, Puebla
The repository records:
- Origin and washed process.
- Koffein describes the coffee as balanced and versatile for espresso, filter and cold brew.
- No formal, lot-specific tasting-note set in the repository.
- "Blood orange" and "dried cranberries" appear only in one customer review, not in the official tasting profile.

Use: the strongest first experiment is a controlled method comparison rather than inventing tasting notes.

## 2. Product/menu data quality findings

The transcribed menu and the educational catalogue disagree on a number of prices. Examples:
- Transcription: Doble $38; catalogue: $49.
- Transcription: Americano $40; catalogue: $50.
- Transcription: Cappuccino $45; catalogue: $59.
- Transcription: Latte $50; catalogue: $65.
- Transcription: Mocha $55; catalogue: $75.
- Transcription: Affogato $60; catalogue: $85.
- The two menu photographs themselves contain conflicting bagel and dessert prices.

All values are historical transcription/educational content, not confirmed live POS prices. No margin calculation should use them. The existing validation register remains authoritative for what needs reconciliation.

## 3. First prototype candidates

### Prototype A — Bourbune Ámbar / cacao / citrus aroma

**Purpose:** test whether the coffee's documented berry-citrus-milk-chocolate sensory profile works with a chocolate accompaniment, and whether a restrained citrus aroma helps or distracts.

**Hypothesis:** cacao/chocolate may connect with the coffee's own chocolate descriptor, while an orange or mandarin peel aroma may echo the citrus descriptors. This is sensory congruence by tasting-note alignment, not proof of shared volatile molecules and not a validated preference.

**Bench comparison:**
1. Control: Bourbune Ámbar served using the barista's current approved recipe.
2. Pairing 1: same coffee + 5 g of a single-ingredient or clearly specified dark chocolate sample served separately.
3. Pairing 2: same as Pairing 1 + a weighed microplane trace (start at 0.05 g per tasting setup) of clean citrus zest presented separately; avoid pith and do not add juice in the first pass.
4. Optional comparison: milk-chocolate sample versus dark-chocolate sample, keeping all other conditions fixed.

**Record:** chocolate percentage and ingredients, coffee dose/output, brew temperature, sample temperature, zest mass, coffee lot/bag ID, sensory ratings and order of presentation.

**Risk:** additional cacao may increase bitterness/astringency; citrus oil from peel can dominate at low doses; zest is not equivalent to citrus juice.

**Acceptance question:** does the pairing increase overall liking or perceived balance without masking the coffee's identifiable profile?

### Prototype B — Cacao + cardamom dose curve

**Purpose:** develop the existing Koffein cacao/cardamom idea without assuming that the product name "Fermentado con cardamomo" means cardamom participated in fermentation.

**Hypothesis:** green cardamom's volatile oil contains substantial oxygenated monoterpenes; one published essential-oil analysis reports 1,8-cineole and alpha-terpinyl acetate as major constituents. This supports a distinct aromatic profile, not a proven cacao pairing.

**Bench comparison (powdered culinary cardamom, not essential oil):**
- Prepare one batch of the currently approved cacao base.
- Split into equal 100 mL aliquots.
- Control: 0.00 g added cardamom.
- Test A: 0.03 g cardamom / 100 mL.
- Test B: 0.06 g cardamom / 100 mL.
- Test C: 0.10 g cardamom / 100 mL.
- Mix identically and allow the same short infusion/rest period; document the actual time and serving temperature.

These are exploratory dose points only. They are not a final recipe or a safety claim for concentrated cardamom oil. Use only a culinary-grade ingredient from an approved supplier. Confirm Koffein's base recipe and allergen/cross-contact controls before the test.

**Acceptance question:** what dose produces a clearly perceptible but non-dominant spice profile and the highest balance/liking ratings?

### Prototype C — El Mirador method flight + approved bakery pairing

**Purpose:** use the coffee's published "balanced/versatile" positioning and compare methods without inventing lot-specific tasting notes.

**Control design:**
- Same El Mirador lot and roast batch.
- Prepare espresso, a filter method already used by the bar, and cold brew only if a validated bar recipe exists.
- Record coffee mass, water mass, ratio, grind setting, water temperature, brew time, TDS and extraction yield where equipment permits.
- Taste samples at matched, recorded temperatures; do not compare hot espresso directly with ice-cold cold brew as if temperature were controlled.
- Add a separate paired condition with one currently approved bakery item (e.g., brownie or cookie only after ingredients/allergens are confirmed).

**Acceptance question:** which method gives the most reproducible and preferred expression for the target consumer, and does the bakery item increase, decrease or leave liking unchanged?

**Risk:** the three methods change extraction, strength, temperature and aroma release simultaneously. This is a product-method comparison, not a causal test of one individual variable.

## 4. Initial opportunity ranking

| Candidate | Evidence basis | Differentiation | Operational risk | Recommendation |
|---|---|---:|---:|---|
| Bourbune + chocolate + optional citrus-zest pairing | Lot descriptor + chemistry literature for coffee/cocoa families | High | Low–medium | First pairing experiment |
| Cacao + cardamom controlled dose | Existing menu item + cardamom composition evidence | Medium–high | Low | First formulation experiment |
| El Mirador method flight + approved pastry | Koffein positioning + controlled extraction comparison | High | Medium | First experience experiment |
| Coffee + roasted hazelnut dessert | Coffee/hazelnut shared roasted sensory families in literature | Medium | Medium | Add only after nut-allergen and product feasibility review |
| Espresso tonic + citrus | Existing tonic/espresso menu entries; citrus aroma hypothesis | Medium | Medium | Later; monitor bitterness/acidity balance |

These rankings are prioritization decisions, not consumer-validated scores.

## 5. What must be confirmed before public release

- Current live Koffein menu and product names.
- Current coffee lots, roast dates and stock.
- Official lot facts and Dinastía Altamirano identity discrepancy.
- Exact ingredients, recipe, allergens and supplier specs.
- Approved preparation recipe and target cup volume.
- Current WooCommerce product/variation/price/stock values.
- Actual cost per portion and service time.
- Approval of product photo and copy by Koffein.

## 6. Output of Cycle 01

Completed:
- Repository and data audit.
- Initial scientific evidence register.
- Seed ingredient atlas and relationship graph.
- Three prototype experiment cards.
- Sensory testing protocol.

Not completed:
- 300 ingredient target.
- Chemical analysis of Koffein's own products.
- Physical preparation or tasting.
- Consumer validation.
- Costed final recipes.
- V12 front-end integration.

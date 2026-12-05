# KOFFEIN — Data Validation Register

## Data policy
Names/prices from the supplied transcription are preserved. Do not silently correct or reconcile. Unclear details remain visible to the team and are not represented as confirmed facts.

| Product / field | Issue | Required validation |
|---|---|---|
| Tea | The heading-level $40 near black tea is not clearly assigned. | Confirm product-price pair. |
| Jazmín | Individual price not legible. | Confirm current price. |
| Third smoothie | $55 visible, name unreadable. | Confirm or omit. |
| Granel | 1 kg, 500 g and 250 g visible; prices unreadable. | Confirm variants/prices. |
| Mediterranean bowl | Part of ingredient line obscured. | Confirm ingredients/allergens and price. |
| Second bowl | Name unreadable; ingredients and $130 transcribed. | Confirm commercial name. |
| Bagel Serrano | $95 vs $108 across two images. | Reconcile with store. |
| Bagel Veggie/Vegetariano | $85 vs $98. | Reconcile. |
| Bagel Pavo | $92 vs $104. | Reconcile. |
| Bagel Roast Beef | $98 vs $116. | Reconcile. |
| Bagel Salmón | $115 vs $125. | Reconcile. |
| Strudel | $45 vs $48; vanilla ice cream +$25 in second image. | Confirm base/add-on pricing. |
| Cheesecake | $50 vs $60. | Reconcile. |
| Panqué | $36 vs $40. | Reconcile. |
| P. Spice | Abbreviated name. | Confirm full name/recipe. |
| Helado | $18 as an extra and +$25 as strudel accompaniment. | Confirm if portion sizes differ. |

## Technical issues carried forward
The V11 segmented-menu smoke test observed that the initial page rendered subcategory tabs but did not call `renderMenu()`, so Bebidas could initially appear empty until changing segment. Correct this before further UI work. Add safe localStorage handling for restricted/private browsing contexts.

## Education policy
- Lot-specific producer/farm/variety data requires official source.
- Beverage history is not automatically the history of Koffein's specific recipe.
- Recipe ratios, machine telemetry, water chemistry, roast curves and Agtron values are simulations unless measured/approved.
- “Fermentado con cardamomo” is a menu label; do not claim cardamom is part of fermentation without confirmation.
- Generated images do not verify recipe or ingredients.

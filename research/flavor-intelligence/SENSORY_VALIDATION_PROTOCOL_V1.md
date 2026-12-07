# Koffein Sensory Validation Protocol V1

**Purpose:** turn flavor-engine hypotheses into reproducible decisions for drinks and food pairings.

## 1. Test types

### A. Descriptive screening
Used to identify the sensory changes participants notice. Small internal panels are exploratory and must not be reported as representative of all customers.

### B. Difference test
Use a triangle test when the question is whether two formulations are perceptibly different. Randomly serve three coded samples: two identical and one different. Record the participant's selection and analyze against chance using the appropriate binomial method.

### C. Preference / liking
Use a hedonic scale (for example 9 points) to compare overall liking. Do not infer broad market preference from a very small convenience sample.

### D. Commercial validation
Test purchase intent and willingness-to-pay only after a product is technically stable, priced from verified costs and served consistently. Stated intent is not equivalent to actual purchase.

## 2. Standardization

Record for every sample:
- Ingredient supplier, product/lot, batch and use-by date.
- Exact ingredient mass and beverage yield.
- Coffee lot, roast date, dose, beverage mass, grind setting, water temperature, TDS and extraction yield where available.
- Milk/plant drink brand, fat/protein specification if available, and temperature.
- Preparation order, mixing method, infusion/rest time and serving vessel.
- Serving temperature at tasting.
- Sample code, order and time of service.
- Allergen profile and cross-contact controls.

Use a calibrated scale; record masses in grams and liquids in grams or millilitres consistently. Do not mix volume and mass units without documenting density/conversion.

## 3. Randomization and blinding

- Use randomized three-digit codes unrelated to recipe names.
- Counterbalance sample order across participants.
- Keep the person serving from revealing the hypothesis.
- Use identical vessels, fill levels and temperature windows.
- Separate tasting sessions when fatigue/adaptation is likely.
- Provide water and a neutral palate cleanser; avoid strongly flavored cleansers.
- Record any dietary restriction or allergy screening without collecting unnecessary personal data.

## 4. Descriptive scale

Rate each attribute from 0 (not perceived) to 10 (extremely intense):
- Aroma intensity.
- Perceived sweetness.
- Perceived acidity/sourness.
- Bitterness.
- Astringency/drying.
- Body/viscosity.
- Creaminess.
- Spice intensity.
- Fruit/citrus character.
- Roasted/cocoa/nut character.
- Aftertaste/persistence.

Then rate:
- Balance (0–10).
- Overall liking (1–9).
- Preference rank among samples.
- Free-text descriptor and any defect.

Avoid implying there is a correct tasting note. Consumers report what they perceive.

## 5. Pilot sample size and inference

- Internal exploratory screening can begin with a small trained or semi-trained group, but label it exploratory.
- Consumer preference tests should use a sample size justified by the expected effect, desired power, number of conditions and target population. Do not choose a convenient number and call it statistically representative.
- If the team cannot run a power calculation, treat results as directional only and repeat with a broader, more diverse customer sample.
- Report sample count, recruitment method, confidence intervals and limitations.

## 6. Acceptance gates

A prototype may progress only if:
1. The exact recipe can be reproduced.
2. No unresolved food-safety or allergen issue remains.
3. It does not show a material increase in defects (burnt, harsh, excessive sourness, excessive bitterness, unstable separation, etc.).
4. Its liking/balance scores meet a pre-registered threshold agreed before the test.
5. It is feasible at the bar and has a verified cost model.
6. Koffein approves its description, photo and availability.

## 7. Data record template

```json
{
  "test_id": "KOF-SENS-YYYYMMDD-001",
  "hypothesis": "",
  "panel_type": "exploratory|trained|consumer",
  "n": null,
  "recruitment": "",
  "samples": [
    {
      "blind_code": "381",
      "recipe_version": "",
      "ingredient_lots": [],
      "preparation_parameters": {},
      "serving_temperature_c": null
    }
  ],
  "attributes_0_to_10": [
    "aroma", "sweetness", "acidity", "bitterness",
    "astringency", "body", "creaminess", "persistence"
  ],
  "overall_liking_1_to_9": null,
  "order_randomization": "",
  "results": {},
  "limitations": [],
  "decision": "pending"
}
```

## 8. Safety

Use only culinary ingredients from suppliers approved by Koffein. Do not dose essential oils or concentrated flavor chemicals based on a literature composition table. Maintain allergen declarations and cross-contact controls. Keep time/temperature controls and sanitation consistent with the café's food-safety procedures and applicable Mexican requirements.

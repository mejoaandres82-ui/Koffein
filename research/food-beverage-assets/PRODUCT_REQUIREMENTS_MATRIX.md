# Product asset requirement matrix

The generated matrix lives at catalog/food-beverage-requirements.v1.json.

It is built from the existing V13 files:

- catalog/koffein_content_model_v7.json
- catalog/product_3d_asset_registry.json
- catalog/food-beverage-asset-library.v1.json

The builder tools/asset-intelligence/build-requirements-matrix.mjs checks that the content catalog and 3D asset registry have one-to-one product IDs, then emits one requirement record per product. It preserves the product's source ingredients, technical note, verification flag, price and source status.

## Interpretation

The candidate archetype is a planning category only. It is not a confirmed recipe or a claim that an exact visual model exists.

For each product, the matrix explicitly records:

- Separate product-specific geometry requirement.
- Required beverage liquid component, where the source category is a beverage.
- Ingredient modules only when an ingredient appears in the source list.
- Conditional foam / latte-art and surface requirements where the menu or barista has not confirmed them.
- The serving-vessel identity and inner profile as unresolved.
- External candidate assets as reference / ingredient candidates only, always storefront_approved false.
- Existing V13 product registry state and source uncertainty.

The matrix also records menu-transcription categories missing from the 27-item structured product list (methods, additional tisanas/frappés/smoothies, matcha preparations, selected hot drinks and food/bakery). These entries are not assigned invented product IDs. Retail coffee packaging is tracked separately from beverage geometry.

## Automated checks

GitHub Actions rebuilds the matrix and tests:
- Every source product has exactly one registry record.
- No registry product is silently dropped.
- Beverage families remain separate from add-ons.
- Ingredients such as milk, ice, tonic and cocoa drive only their explicit component requirements.
- Vessel profile / fill height stay null until measured source data exists.

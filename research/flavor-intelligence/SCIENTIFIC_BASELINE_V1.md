# Koffein Scientific Flavor Intelligence — Scientific Baseline V1

**Status:** research foundation / first cycle  
**Branch:** `feat/flavor-intelligence-foundation-v1`  
**Date:** 2026-12-07  
**Scope:** evidence review + Koffein-specific data audit + initial hypotheses. No physical tasting, laboratory analysis, recipe approval, costing, or live commerce integration was performed.

## Executive findings

1. Koffein's repository currently provides documentation, a 27-item educational content model, a transcribed menu, archived prototypes, and a V12 roadmap. It does **not** yet contain a V12 production application source to integrate a runtime flavor engine into.
2. The coffee, cocoa, and hazelnut literature supports useful **processing/aroma-family links**, particularly pyrazines and other Maillard-derived volatiles. These links are candidate generators, not evidence that a pairing will be liked.
3. Coffee + milk is a matrix interaction, not merely a flavor pairing: coffee chlorogenic acids can interact with milk proteins, and lipid/protein interfaces can affect volatile retention, astringency and texture.
4. Sucrose suppresses other taste qualities in controlled taste-mixture experiments, but the size and direction of the effect must be validated in Koffein's actual recipes.
5. Koffein's own lot descriptions create a useful starting segmentation: Bourbune Ámbar is described in the project catalogue with berry/citrus/milk-chocolate notes; Dinastía Altamirano with citrus/red-fruit/dulce-de-leche/chocolate/nut notes; El Mirador is described as balanced and versatile but does not have an official lot-specific tasting-note set in the repository.
6. The catalogue and transcribed-menu documents contain conflicting prices and some recipe/ingredient uncertainties. These records must not be merged into a single "truth" or used for costing until reconciled with the café and current WooCommerce data.

## 1. What the science supports

### 1.1 Roasted coffee aroma

A 2025 study characterized coffee samples using SAFE, GC-MS/olfactometry, AEDA, OAV analysis and HPLC. It identified 85 aroma compounds; furans, ketones and pyrazines were prominent in the studied coffees. The paper associates furfuryl alcohol/furfuryl acetate with bread/fruity impressions, pyrazines with nutty/earthy attributes, and 2-methylpyrazine, 2,5-dimethylpyrazine and 2,6-dimethylpyrazine with cocoa/nut/roasted notes. It also found 2,3-pentanedione associated with buttery/creamy aroma in the studied samples.

Important limitation: the study used four specific commercial coffee samples. Its compound concentrations and OAVs are **not** transferable to Koffein's lots without analysis. OAV calculations in that paper use odor thresholds in water where available, which is not the same as measuring the threshold in espresso or a milk beverage.

The authors also performed aroma recombination with 17 odorants having OAV > 1. The recombined aroma was broadly similar to the original, but smoky, roasted and woody intensities remained weaker for some samples. This is strong evidence that aroma is a mixture-level phenomenon and that a short compound list may not reproduce the full sensory profile.

### 1.2 Cocoa and chocolate aroma

A 2026 review describes the evolution of cocoa volatile and non-volatile compounds during fermentation, drying and roasting. It identifies pyrazines, esters, aldehydes, alcohols, acids, ketones and terpenes as relevant families. Maillard chemistry during roasting generates pyrazines and Strecker aldehydes associated with chocolate, nutty, malty and roasted impressions. The review also stresses that genotype and post-harvest processing influence the final profile and that important stage-specific knowledge gaps remain.

Implication for Koffein: "cacao" is not one fixed chemical profile. Fermentation, drying, roasting, cocoa percentage, sugar, fat and formulation need to be recorded before claiming that a specific cacao product has a given aromatic composition.

### 1.3 Roasted hazelnut

A comparative study of raw and roasted Turkish Tombul hazelnut detected a wider set of volatile compounds after roasting and reported higher sensory ratings for roast, coffee/chocolate-like, sweet and aftertaste attributes in the roasted sample. Pyrazines, pyrroles, terpenes, acids, ketones, aldehydes and furans were identified. This makes roasted hazelnut a plausible aromatic-congruence candidate for coffee/cacao, but not a validated Koffein pairing.

### 1.4 Milk-coffee matrix

A 2025 review of milk-coffee systems discusses interactions among dairy proteins, lipids and coffee polyphenols. It identifies non-covalent protein–polyphenol complexes and fat-globule interfaces as relevant to volatile retention, astringency, droplet structure and texture. It specifically discusses interactions between chlorogenic acids and milk proteins such as caseins and beta-lactoglobulin.

Practical implication: switching from black coffee to a latte changes more than dilution. Milk composition, protein, fat, temperature and microfoam can change aroma release and mouthfeel. A plant beverage must be treated as its own matrix; it is not a drop-in sensory equivalent to dairy milk.

### 1.5 Taste mixture suppression

A controlled psychophysical study compared sucrose, sodium chloride, citric acid and quinine sulfate in binary, ternary and quaternary mixtures. Sucrose sweetness was the least suppressed quality and the strongest suppressor of the other tastes in those model solutions.

Practical limitation: this does not prove that adding a fixed amount of sugar will reduce coffee bitterness by a predictable amount in a complex drink. Coffee concentration, acids, aroma, milk, serving temperature and individual sensitivity change the result. Use it as a formulation hypothesis and test it.

### 1.6 Coffee-food pairing evidence

A 2022 study evaluated four coffees using descriptive sensory analysis and consumer liking before/after exposure to basic-taste solutions and alongside sweet or savoury foods. The authors found coffee-attribute changes depended on the coffee and taste condition. Consumer liking was sample-specific; perceived sourness was associated with lower liking in the tested context. Pairing contributed to liking but did not override the coffee's intrinsic sensory characteristics.

Practical implication: do not use a universal pairing law. A coffee with bright acidity may be excellent for a consumer who seeks that profile, even if a particular study found sourness reduced liking for its sample set.

## 2. A correct interpretation of molecular links

The engine must distinguish at least these edge types:

- **Exact shared molecule:** the same compound is analytically documented in both specified ingredients under comparable conditions.
- **Shared chemical family:** both contain a class such as pyrazines, but exact shared members or levels may not be established.
- **Processing convergence:** similar thermal or fermentation processes create related compound families.
- **Aromatic congruence:** sensory descriptions can form a coherent perceptual pattern; molecular identity is not implied.
- **Taste balance/suppression:** one taste stimulus can suppress another in a stated matrix and concentration range.
- **Matrix interaction:** protein, lipid, water, pH, foam or emulsion changes partitioning/release/texture.
- **Sensory preference evidence:** consumers or trained assessors actually evaluated the combination.
- **Negative/risk edge:** a possible dominance, bitterness, acidity, astringency, texture clash, instability or safety concern.

A relation must store its evidence level, test conditions and limitations. Do not turn a family-level edge into an exact-molecule claim.

## 3. Initial ingredient priority for Koffein

Priority 1 (directly relevant to current menu and coffee retail):
- roasted coffee / espresso / cold brew;
- cocoa and chocolate;
- milk and plant-based milk alternatives;
- sucrose and piloncillo;
- cardamom;
- citrus peel/juice;
- berries and strawberry;
- hazelnut and almond;
- vanilla and ice cream;
- tonic and mineral water.

Priority 2 (food menu and pairing work):
- apple and strudel;
- lemon and lemon pie;
- brownie/cookies;
- spinach, tomato, onion, pesto/basil;
- smoked salmon, capers, cucumber;
- goat cheese, apple, cranberry, raspberry, sesame and almond;
- roasted squash, mushroom and sauerkraut.

The Priority 2 list is an inventory queue, not a declaration that every ingredient is currently available or has an approved recipe. Check the current menu and allergens before publication.

## 4. Evidence register

| ID | Source | Type | Use in this baseline |
|---|---|---|---|
| S01 | Chen et al. (2025), *Foods* 14(18):3192. DOI: 10.3390/foods14183192 | Experimental coffee chemistry; GC-O/AEDA/OAV/recombination | Coffee volatile families, sample-specific odorants, mixture limitation |
| S02 | Mori-Mestanza et al. (2026), *European Food Research and Technology* 252:147. DOI: 10.1007/s00217-026-05088-7 | Review | Cocoa processing, Maillard chemistry and compound families |
| S03 | Li et al. (2025), *Foods* 14(23):4043. DOI: 10.3390/foods14234043 | Review | Milk-coffee matrix, protein/polyphenol/lipid interactions |
| S04 | Green et al. (2010), *Physiology & Behavior* 101(5):731–737. DOI: 10.1016/j.physbeh.2010.08.013 | Human psychophysics with model taste mixtures | Taste suppression, sucrose |
| S05 | Birke Rune et al. (2022), *International Journal of Gastronomy and Food Science* 30:100591. DOI: 10.1016/j.ijgfs.2022.100591 | Descriptive analysis + consumer study | Coffee/food pairing is sample- and consumer-dependent |
| S06 | Alasalvar et al. (2003), *Journal of Agricultural and Food Chemistry* 51(17):5067–5072. DOI: 10.1021/jf0300846 | Experimental hazelnut volatile and sensory study | Roasting changes hazelnut volatile profile and sensory attributes |
| S07 | The aroma volatile repertoire in strawberry fruit: a review (2018), PubMed PMID 29603275 | Review | Strawberry furanones, esters, sulfur compounds and terpenoids |
| S08 | Chemical and Biological Evaluation of Essential Oils from Cardamom Species (2018), PMC | Experimental essential-oil composition | Cardamom essential-oil profile; do not equate oil composition to ground spice or a safe beverage dose |

### Direct source links

- S01: https://pmc.ncbi.nlm.nih.gov/articles/PMC12469716/
- S02: https://link.springer.com/article/10.1007/s00217-026-05088-7
- S03: https://pmc.ncbi.nlm.nih.gov/articles/PMC12691986/
- S04: https://pubmed.ncbi.nlm.nih.gov/20800076/
- S05: https://www.sciencedirect.com/science/article/pii/S1878450X22001263
- S06: https://pubmed.ncbi.nlm.nih.gov/12903971/
- S07: https://pubmed.ncbi.nlm.nih.gov/29603275/
- S08: https://pmc.ncbi.nlm.nih.gov/articles/PMC6278479/

## 5. Measurement principles

- OAV = concentration / odor threshold only when units, matrix, method and threshold basis are compatible.
- A threshold measured in water must not silently be treated as a threshold in espresso, milk, oil or an emulsion.
- An OAV > 1 suggests a compound may contribute; it does not prove it dominates the aroma or acts independently.
- GC-MS detects compounds; GC-O connects chromatographic fractions to human odor perception. Sensory recombination/omission is a stronger check of causal contribution.
- A descriptor such as "chocolate" is a sensory label, not proof that chocolate molecules are present.
- Ingredient names, cultivar, geographic origin and processing must be attached to every analytical result.

## 6. Decisions for the next cycle

1. Obtain the live approved Koffein menu and ingredient/allergen lists.
2. Reconcile the catalogue's 27 educational items against the transcribed menu, POS/WooCommerce and actual recipes.
3. Get current technical sheets for all three coffees; resolve the Dinastía Altamirano/AMECAFÉ discrepancy.
4. Standardize coffee preparation control samples before designing pairings.
5. Run exploratory sensory tests for (a) Bourbune Ámbar + cacao/chocolate + optional citrus aroma, (b) cacao + cardamom dose, and (c) El Mirador across brew methods with one approved pastry.
6. Expand the atlas only when each new record carries traceable evidence and a clearly stated scope.

## 7. Explicit non-results

This cycle did not:
- identify Koffein's actual volatile compounds through laboratory GC-MS/GC-O;
- measure the cafe's coffee TDS, extraction yield, water chemistry, roast curve or Agtron;
- taste the ingredients or run a consumer panel;
- validate recipes, preparation times, costs, margins or availability;
- connect WooCommerce, CRM, POS, inventory or a production menu application.

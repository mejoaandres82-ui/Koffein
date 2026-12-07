# Koffein — Winter Rituals 2026

## Purpose
Winter Rituals is a small seasonal presentation layer for the existing Koffein Coffee Experience. It is not a replacement menu, alternate storefront, new theme engine or separate commerce flow.

The permanent Koffein identity remains espresso-dark, warm ivory, copper and cream-gold, with editorial typography and cinematic product presentation.

## Customer-facing changes
- A compact “WINTER RITUALS · 2026” editorial label in the existing hero.
- A restrained copper/gold ambient glow and softly lit details around the existing hero visual.
- No new products, ingredients, recipes, discounts, availability claims or prices.
- No changes to catalogue segments, product cards, concept labels, Koffein Match, Pairing, Coffee Lab, favorites, WooCommerce cart or checkout.

## Activation
A WordPress administrator can turn the layer on or off under **Settings → Koffein Experience → Winter Rituals 2026**.

The setting is disabled by default. When enabled, the seasonal CSS and JavaScript are enqueued only on pages rendering the `[koffein_experience]` shortcode. When disabled, the additional assets are not loaded and the existing experience remains unchanged.

## Implementation
- Scoped CSS under `.kcx-app.kcx-winter-2026`; no global body or theme overrides.
- A small local JavaScript initializer waits for the existing hero markup and adds only a campaign label and a scoped class.
- One locally hosted Tabler Icons `sparkles` SVG, recolored to Koffein cream-gold.
- No external animation CDN, third-party runtime, additional package dependency or new network request.
- Existing `prefers-reduced-motion` behavior is respected; decorative details never receive pointer events.

### Third-party asset attribution

The seasonal sparkle artwork is adapted from [Tabler Icons — sparkles](https://github.com/tabler/tabler-icons/blob/main/icons/outline/sparkles.svg), distributed under the MIT License. Copyright (c) 2020-2026 Paweł Kuna. The SVG is locally hosted and its stroke is recolored to Koffein cream-gold (#D8B78E).

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## QA and release gates
The automated regression test checks opt-in activation, isolated selectors, reduced-motion support, the local SVG and third-party notice. CI also checks JavaScript syntax, PHP syntax and builds the versioned ZIP.

Before publication on the real Koffein site, the regular supervised-pilot gates remain mandatory: HTTPS staging, owner content approval, SKU and price reconciliation, controlled checkout/payment test, privacy/CMP review, mobile/accessibility checks and a rollback plan.

## Commercial packaging
For the first client cohort, Winter Rituals can be presented as a seasonal launch bonus included with the initial premium implementation. It improves the perceived completeness of the launch package without discounting the core product or making unsupported claims about sales lift. It can be switched off after the campaign without removing the permanent Koffein experience.

Suggested positioning:

> **Winter Launch Edition** — Koffein's premium digital coffee experience, with a limited seasonal presentation layer prepared for the holiday period.

Avoid claiming a specific revenue increase, menu conversion lift or special seasonal products until the business approves the content and those outcomes are measured.

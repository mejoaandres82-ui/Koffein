# KOFFEIN — Menu Information Architecture

## Primary navigation
1. **Bebidas**
2. **Alimentos**
3. **Café en grano**
4. **Extras**

Switching segments should not reload the page or needlessly lose context.

## Secondary categories
### Bebidas
Espresso; Métodos; Té; Tisanas; Bebidas calientes; Agua y soda/refrescos; Frappé; Smoothies; Matcha; Cacao.

### Alimentos
Bagels; Bowls; Postres.

### Café en grano
Cafés de origen; Presentaciones a granel.

### Extras
Helado; carga de espresso; leche vegetal; aderezos y complementos.

## Product discovery
- Clear category title and one short editorial introduction.
- Secondary filters with horizontal scrolling on mobile.
- Search within the active segment.
- Responsive product photography.
- Product name, current verified price and short description.
- Visible “por confirmar” or unavailable states where appropriate.

## Product detail
Open a modal/drawer with product photo, name, WooCommerce price, confirmed ingredients/allergens, short description, optional cultural/science information, optional sensory prompt, quantity selector and order CTA.

Educational content is optional and must never gate ordering.

## Cart and checkout
Show item name and selected variation, quantity, live price, subtotal, ability to update/remove and checkout handoff to WooCommerce. Never claim an order succeeded until WooCommerce returns success.

## Usability
Mobile-first navigation; keyboard-operable tabs/cards; visible focus; dialogs close with Escape and restore focus; empty/loading/unavailable states; no hover-only controls; respect reduced-motion.

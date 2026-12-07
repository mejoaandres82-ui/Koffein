import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildCoffeeLabPayload } from "../tools/sync-kcx-coffee-lab.mjs";

const source = JSON.parse(await readFile(
  new URL("../catalog/koffein_content_model_v7.json", import.meta.url),
  "utf8"
));

test("the learning manifest includes 27 optional educational cards and three origin coffees", () => {
  const result = buildCoffeeLabPayload(source);
  assert.equal(result.item_count, 27);
  assert.equal(result.retail_coffee_count, 3);
  assert.equal(result.technical_concept_count, 3);
  assert.equal(result.policy.learning_is_optional, true);
  assert.equal(result.policy.no_checkout_or_order_actions, true);
});

test("learning cards carry explicit simulation status and HTTPS sources", () => {
  const result = buildCoffeeLabPayload(source);
  for (const item of result.items) {
    assert.ok(item.educational_layer.status.length > 0);
    assert.ok(item.educational_layer.sources.length > 0);
    assert.ok(item.educational_layer.sources.every((url) => url.startsWith("https://")));
    assert.equal(item.educational_layer.learning_is_optional, true);
    assert.equal(item.educational_layer.purchase_pressure, "NONE");
  }
});

test("no transcribed prices, recipes, or unresolved menu entries enter the learning manifest", () => {
  const result = buildCoffeeLabPayload(source);
  assert.equal("unresolved_items" in result, false);
  for (const item of result.items) {
    assert.equal("price" in item, false);
    assert.equal("ingredients" in item, false);
    assert.equal("tech" in item, false);
  }
  for (const coffee of result.retail_coffees) {
    assert.equal("price" in coffee, false);
    assert.equal("producer" in coffee, false);
    assert.equal("altitude" in coffee, false);
    assert.ok(coffee.caveats.length > 0);
  }
});

test("the Altamirano conflict never promotes a lot sensory profile as a verified fact", () => {
  const result = buildCoffeeLabPayload(source);
  const altamirano = result.retail_coffees.find((coffee) => coffee.id === "KOF-RETAIL-002");
  assert.equal(altamirano.published_profile, "");
  assert.match(altamirano.status, /discrepancia/i);
  assert.ok(altamirano.caveats.length >= 2);
});

test("retail references are restricted to official Koffein product URLs or HTTPS research links", () => {
  const result = buildCoffeeLabPayload(source);
  for (const coffee of result.retail_coffees) {
    assert.ok(!coffee.product_url || coffee.product_url.startsWith("https://koffein.mx/"));
    assert.ok(coffee.research_links.every((link) => link.url.startsWith("https://")));
  }
});

test("the source requires optional learning and source provenance for every card", () => {
  const invalid = structuredClone(source);
  delete invalid.items[0].educational_layer.sources;
  assert.throws(() => buildCoffeeLabPayload(invalid), /incompleta o sin fuentes/);
  const required = structuredClone(source);
  required.items[0].order_optional = false;
  required.items[0].optional_order = false;
  assert.throws(() => buildCoffeeLabPayload(required), /incompleta o sin fuentes/);
});


test("CVA, Agtron and water chemistry cards carry independent sources and no Koffein measurements", () => {
  const result = buildCoffeeLabPayload(source);
  const concepts = new Map(result.technical_concepts.map((item) => [item.id, item]));
  assert.ok(concepts.has("coffee-value-assessment"));
  assert.ok(concepts.has("agtron-roast-color"));
  assert.ok(concepts.has("water-mineralization"));
  for (const item of concepts.values()) {
    assert.match(item.status, /SIN|SIN MEDICIÓN|SIN EVALUACIÓN|SIN LECTURAS|SIN MEDICIÓN DE AGUA/);
    assert.ok(item.sources.length > 0);
    assert.ok(item.sources.every((url) => url.startsWith("https://")));
    assert.equal(item.learning_is_optional, true);
  }
  assert.match(concepts.get("agtron-roast-color").technical, /No existe lectura Agtron/);
  assert.match(concepts.get("water-mineralization").technical, /No se han aportado análisis de agua/);
  assert.match(concepts.get("coffee-value-assessment").technical, /No se presenta una puntuación CVA/);
});

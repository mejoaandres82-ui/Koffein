import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const SOURCE_PATH = "catalog/koffein_content_model_v7.json";
export const OUTPUT_PATH = "wordpress-plugin/koffein-coffee-experience/assets/kcx-coffee-lab.v7.json";

function httpsLinks(values) {
  return (Array.isArray(values) ? values : [])
    .filter((value) => typeof value === "string" && /^https:\/\//i.test(value))
    .map((url) => url.trim());
}

function researchLinks(values) {
  return (Array.isArray(values) ? values : [])
    .filter((item) => item && typeof item.url === "string" && /^https:\/\//i.test(item.url))
    .map((item) => ({
      label: String(item.label || "Fuente").slice(0, 100),
      url: item.url.trim()
    }));
}

export function buildCoffeeLabPayload(source) {
  if (!source || source.brand !== "Koffein" || !Array.isArray(source.items) || !Array.isArray(source.retail_coffees)) {
    throw new Error("El modelo Coffee Lab fuente no tiene la estructura esperada.");
  }

  const categories = Array.isArray(source.menu_categories)
    ? source.menu_categories.map((category) => ({
        id: String(category.id || ""),
        label: String(category.label || ""),
        subtitle: String(category.subtitle || "")
      })).filter((category) => category.id && category.label)
    : [];

  const items = source.items.map((item) => {
    const education = item && item.educational_layer;
    if (!item || !item.id || !item.name || !education || !education.status ||
        !Array.isArray(education.sources) || !education.sources.length ||
        !item.order_optional && !item.optional_order) {
      throw new Error("Ficha Coffee Lab incompleta o sin fuentes/orden opcional: " + String(item && item.id));
    }
    return {
      id: String(item.id),
      name: String(item.name),
      category: String(item.category || "other"),
      validation_required: Boolean(item.verify),
      educational_layer: {
        short: String(education.short || ""),
        what: String(education.what || ""),
        science: String(education.science || ""),
        culture: String(education.culture || ""),
        experiment: String(education.experiment || ""),
        question: String(education.question || ""),
        technical: String(education.technical || ""),
        status: String(education.status),
        sources: httpsLinks(education.sources),
        learning_is_optional: true,
        purchase_pressure: "NONE"
      }
    };
  });

  const retailCoffees = source.retail_coffees.map((coffee) => {
    if (!coffee || !coffee.id || !coffee.name || !coffee.status || !Array.isArray(coffee.caveats)) {
      throw new Error("Ficha de café de origen incompleta: " + String(coffee && coffee.id));
    }
    const hasIdentityConflict = /discrepancia|diferente|confirmar identidad/i.test(String(coffee.status));
    const publishedProfile = !hasIdentityConflict && coffee.published_facts && coffee.published_facts.sensory_profile
      ? String(coffee.published_facts.sensory_profile)
      : "";
    return {
      id: String(coffee.id),
      name: String(coffee.name),
      origin: String(coffee.origin || "Origen por validar"),
      process: String(coffee.process || "Proceso por validar"),
      status: String(coffee.status),
      caveats: coffee.caveats.map((value) => String(value)),
      origin_story: String(coffee.origin_story || ""),
      process_story: String(coffee.process_story || ""),
      learn: String(coffee.learn || ""),
      question: String(coffee.question || ""),
      published_profile: publishedProfile,
      profile_status: publishedProfile ? "DESCRIPCIÓN PUBLICADA · VALIDAR LOTE VIGENTE" : "SIN PERFIL SENSORIAL CONFIRMADO",
      product_url: typeof coffee.url === "string" && /^https:\/\/koffein\.mx\//i.test(coffee.url) ? coffee.url : "",
      research_links: researchLinks(coffee.research_links)
    };
  });

  return {
    schema_version: "1.0.0",
    content_source_version: String(source.version || "7"),
    brand: "Koffein",
    purpose: "EDUCACIÓN VOLUNTARIA · NO AUTORIDAD COMERCIAL",
    policy: {
      learning_is_optional: true,
      no_checkout_or_order_actions: true,
      no_transcribed_prices: true,
      no_recipe_claims_without_owner_validation: true,
      retain_simulation_status: true,
      external_sources_https_only: true
    },
    categories,
    item_count: items.length,
    items,
    retail_coffee_count: retailCoffees.length,
    retail_coffees: retailCoffees
  };
}

export async function syncCoffeeLabAssets(options = {}) {
  const root = options.root || ROOT;
  const check = Boolean(options.check);
  const sourcePath = resolve(root, SOURCE_PATH);
  const outputPath = resolve(root, OUTPUT_PATH);
  const source = JSON.parse(await readFile(sourcePath, "utf8"));
  const payload = buildCoffeeLabPayload(source);
  const next = JSON.stringify(payload, null, 2) + "\n";

  if (check) {
    let current;
    try {
      current = await readFile(outputPath, "utf8");
    } catch {
      throw new Error("Falta el payload Coffee Lab del plugin: " + OUTPUT_PATH);
    }
    if (current !== next) throw new Error("El payload Coffee Lab del plugin está desactualizado.");
    return { mode: "check", items: payload.item_count, retail: payload.retail_coffee_count, output: OUTPUT_PATH };
  }

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, next, "utf8");
  return { mode: "write", items: payload.item_count, retail: payload.retail_coffee_count, output: OUTPUT_PATH };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await syncCoffeeLabAssets({ check: process.argv.includes("--check") });
  process.stdout.write("Coffee Lab asset " + result.mode + ": " + result.items + " learning cards, " +
    result.retail + " origin coffees -> " + result.output + "\n");
}

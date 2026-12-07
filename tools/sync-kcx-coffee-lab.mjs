import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const SOURCE_PATH = "catalog/koffein_content_model_v7.json";
export const OUTPUT_PATH = "wordpress-plugin/koffein-coffee-experience/assets/kcx-coffee-lab.v7.json";

const TECHNICAL_CONCEPTS = [
  {
    id: "coffee-value-assessment",
    name: "Coffee Value Assessment",
    category: "technical",
    short: "Un marco de evaluación que mira el café desde cuatro dimensiones complementarias, en lugar de reducirlo a una sola puntuación.",
    what: "La Specialty Coffee Association describe el Coffee Value Assessment (CVA) mediante cuatro evaluaciones: física, descriptiva, afectiva y extrínseca. Se pueden realizar una o varias según el propósito. La evaluación descriptiva caracteriza atributos sensoriales; la afectiva recoge impresiones de calidad o preferencia; la extrínseca registra información como origen, trazabilidad y proceso.",
    science: "El CVA distingue atributos medibles del café, descriptores sensoriales, impresiones de valor y datos informativos. No equivale a una calificación única ni se puede atribuir a un lote sin ejecutar y documentar el protocolo correspondiente.",
    culture: "La evaluación del café evoluciona hacia una descripción más amplia del valor: qué tiene el café, cómo se percibe, qué información acompaña al lote y qué busca el mercado.",
    experiment: "Al degustar, separa lo que observas directamente —aroma, textura, acidez percibida— de tu preferencia personal y de la información que conoces sobre el origen.",
    question: "¿Qué parte de tu valoración viene de la taza y cuál viene de lo que sabes del lote?",
    technical: "Koffein no ha aportado formularios CVA ni resultados de una evaluación formal de sus lotes en este repositorio. No se presenta una puntuación CVA de Koffein.",
    status: "MARCO EDUCATIVO SCA · SIN EVALUACIÓN CVA DE KOFFEIN",
    sources: ["https://sca.coffee/value-assessment"],
    learning_is_optional: true
  },
  {
    id: "agtron-roast-color",
    name: "Agtron y color del tueste",
    category: "technical",
    short: "La medición del color del café tostado puede ayudar a documentar consistencia entre lotes, pero no reemplaza una evaluación sensorial.",
    what: "Agtron fabrica analizadores que convierten la respuesta óptica del café en una lectura de color/desarrollo del tueste. La compañía describe sus analizadores como instrumentos de medición por reflectancia; su manual M-BASIC II explica su tecnología de análisis de energía cercana al infrarrojo.",
    science: "Una lectura instrumental permite comparar muestras bajo un procedimiento consistente. El valor debe interpretarse junto con la preparación de la muestra, la escala usada y la evaluación sensorial. El color por sí solo no demuestra aroma, sabor ni calidad en taza.",
    culture: "Los tostadores utilizan registros y referencias de color para comunicar y controlar lotes. La SCA ha publicado material sobre el uso de Agtron y otras medidas de color en educación y control del tueste.",
    experiment: "Compara fotografías de dos muestras solo bajo la misma iluminación y reconoce que la comparación visual es orientativa. Una lectura Agtron real exige el instrumento, preparación y escala apropiados.",
    question: "¿Qué aporta una medición repetible que no puede garantizar una fotografía del grano?",
    technical: "No existe lectura Agtron, perfil de tueste, calibración ni registro de equipo verificado de Koffein en este proyecto. No se asignan números ni perfiles House Espresso, Filtro Frutal o Base Cold Brew.",
    status: "REFERENCIA INSTRUMENTAL · SIN LECTURAS AGTRON DE KOFFEIN",
    sources: [
      "https://www.agtroninc.com/product-applications/coffee/",
      "https://www.agtroninc.com/s/M-BASIC-II-OM.pdf",
      "https://sca.coffee/sca-news/25/issue-21/what-color-is-your-coffee-37lk7"
    ],
    learning_is_optional: true
  },
  {
    id: "water-mineralization",
    name: "Agua y mineralización",
    category: "technical",
    short: "El agua no es un recipiente neutro: minerales y alcalinidad pueden influir en la extracción y en la percepción de la bebida.",
    what: "El agua de preparación contiene minerales disueltos. Entre los iones relevantes para su química aparecen calcio, magnesio, sodio, potasio, cloruros, sulfatos y bicarbonatos. La alcalinidad actúa como capacidad tampón y puede influir en cómo se perciben los ácidos del café.",
    science: "La composición mineral y la alcalinidad modifican el comportamiento solvente del agua y su interacción con compuestos extraídos del café. No existe una receta universal de mineralización para todos los cafés, métodos y máquinas. Las referencias históricas de agua no deben convertirse automáticamente en objetivos operativos actuales.",
    culture: "La química del agua es parte del oficio del barista y de la tostadora: medir antes de ajustar evita atribuir a la receta cambios que pueden venir del agua o del equipo.",
    experiment: "Si la barra dispone de muestras identificadas, compara de forma guiada dos aguas. No cambies la mineralización del equipo de Koffein sin autorización técnica y medición.",
    question: "¿Qué variables del agua necesitas conocer antes de afirmar que una receta está calibrada?",
    technical: "No se han aportado análisis de agua, TDS, dureza, alcalinidad, pH ni reportes de laboratorio de Koffein. La referencia SCAA de 2009 se conserva como documento histórico; verificar el estándar vigente antes de definir setpoints.",
    status: "REFERENCIA EDUCATIVA · SIN MEDICIÓN DE AGUA DE KOFFEIN",
    sources: [
      "https://sca.coffee/sca-news/news-from-our-partners/water-and-the-taste-of-coffee-ay9gh",
      "https://static1.squarespace.com/static/587af1d4db29d69a1a226b95/t/62d5e2682f806f1ecf0501d4/1658184296410/SCAE%2Bwater-standards.pdf"
    ],
    learning_is_optional: true
  }
];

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
    technical_concept_count: TECHNICAL_CONCEPTS.length,
    technical_concepts: TECHNICAL_CONCEPTS.map((concept) => ({
      ...concept,
      sources: httpsLinks(concept.sources),
      learning_is_optional: true
    })),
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

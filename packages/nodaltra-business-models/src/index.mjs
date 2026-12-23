const MODULES = Object.freeze({
  identity_access: {
    status: "implemented",
    name: "Identidad y permisos",
    limitation: null
  },
  catalog_basic: {
    status: "implemented",
    name: "Catálogo básico",
    limitation: "Categorías avanzadas, variantes, modificadores e historial completo siguen en desarrollo."
  },
  orders_basic: {
    status: "implemented",
    name: "Pedidos básicos",
    limitation: "No incluye todavía todos los estados comerciales, descuentos ni pagos."
  },
  kitchen_kds: {
    status: "implemented",
    name: "Cocina y KDS",
    limitation: "La experiencia KDS requiere validación en terminales físicas y estaciones reales."
  },
  inventory_ingredient_ledger: {
    status: "implemented",
    name: "Inventario por ledger de ingredientes",
    limitation: "Almacenes, lotes, caducidades, transferencias, conteos y valoración avanzada siguen pendientes."
  },
  inventory_goods_ledger: {
    status: "planned",
    name: "Inventario de mercancía y producto terminado",
    limitation: "El ledger actual opera sobre ingredientes y recetas; el inventario de mercancía/stock comercial todavía no está implementado."
  },
  inventory_mixed_ledger: {
    status: "planned",
    name: "Inventario mixto",
    limitation: "La conciliación entre insumos, producto terminado y mercancía no está implementada."
  },
  multi_location_scope: {
    status: "partial",
    name: "Alcance multi-sucursal",
    limitation: "La autorización soporta múltiples ubicaciones, pero faltan los flujos completos de alta, edición y administración de sucursales."
  },
  procurement: {
    status: "implemented",
    name: "Proveedores, compras y recepción",
    limitation: "Incluye órdenes, aprobación, recepciones parciales y contabilización opcional de ingredientes; no incluye aún contratos EDI ni compras automatizadas."
  },
  carrier_network: {
    status: "implemented",
    name: "Transportistas y flota",
    limitation: "Administra transportistas propios o terceros; la contratación automática y tarifas externas requieren integraciones."
  },
  logistics_dispatch: {
    status: "implemented",
    name: "Rutas, paradas y entregas",
    limitation: "Incluye planificación manual, despacho y eventos de entrega; la optimización geoespacial automática requiere un proveedor de mapas/rutas."
  },
  production_bom: {
    status: "planned",
    name: "Producción y listas de materiales",
    limitation: "No está implementado en el runtime NODALTRA."
  },
  finance_cash_payments: {
    status: "implemented",
    name: "Pagos registrados y conciliación",
    limitation: "Registra cuentas por pagar/cobrar, métodos, estados y conciliación manual; no ejecuta transferencias, cobros con tarjeta ni dispersión bancaria."
  },
  b2b_network: {
    status: "implemented",
    name: "Marketplace y comercio B2B",
    limitation: "Incluye catálogo publicable y órdenes entre dos tenants con snapshots y estados; no incluye escrow, crédito ni liquidación automática."
  },
  analytics_advanced: {
    status: "planned",
    name: "Analítica y predicción avanzada",
    limitation: "No está implementado en el runtime NODALTRA."
  },
  workforce: {
    status: "planned",
    name: "Personal, turnos y asistencia",
    limitation: "No está implementado en el runtime NODALTRA."
  },
  agro_production: {
    status: "implemented",
    name: "Producción agropecuaria y lotes",
    limitation: "Unidades productivas, ciclos, lotes, inventario físico y mermas."
  },
  agro_marketplace: {
    status: "implemented",
    name: "Oferta, demanda y matching Agro",
    limitation: "Ofertas ancladas a lotes y pedidos B2B con reserva transaccional."
  },
  agro_traceability: {
    status: "implemented",
    name: "Calidad y trazabilidad por lote",
    limitation: "Evidencia append-only y secuencia de eventos con hashes."
  },
  agro_intelligence: {
    status: "partial",
    name: "Inteligencia Agro",
    limitation: "Indicadores y series oficiales; pronósticos productivos requieren histórico consolidado y backtesting."
  }
});

const INDUSTRIES = Object.freeze({
  cafe: {
    code: "cafe",
    name: "Cafetería / tostador",
    description: "Barra, bebidas, catálogo, pedidos, inventario de ingredientes y flujo de preparación.",
    defaultModules: ["identity_access", "catalog_basic", "orders_basic", "kitchen_kds", "inventory_ingredient_ledger"],
    plannedModules: ["inventory_goods_ledger", "inventory_mixed_ledger", "analytics_advanced", "workforce"],
    optionalModules: ["procurement", "carrier_network", "logistics_dispatch", "finance_cash_payments", "b2b_network"],
    defaultSettings: { currencyCode: "MXN", timeZone: "America/Mexico_City", channels: ["counter","pickup"], inventoryMode: "ingredients" }

  },
  restaurant: {
    code: "restaurant",
    name: "Restaurante",
    description: "Servicio, catálogo, pedidos, cocina e inventario de ingredientes.",
    defaultModules: ["identity_access", "catalog_basic", "orders_basic", "kitchen_kds", "inventory_ingredient_ledger"],
    plannedModules: ["inventory_goods_ledger", "inventory_mixed_ledger", "analytics_advanced", "workforce"],
    optionalModules: ["procurement", "carrier_network", "logistics_dispatch", "finance_cash_payments", "b2b_network"],
    defaultSettings: { currencyCode: "MXN", timeZone: "America/Mexico_City", channels: ["counter","table_service","pickup","delivery"], inventoryMode: "ingredients" }

  },
  bakery: {
    code: "bakery",
    name: "Panadería / obrador",
    description: "Venta de producto e inventario de ingredientes; lotes y producción requieren módulos futuros.",
    defaultModules: ["identity_access", "catalog_basic", "orders_basic", "inventory_ingredient_ledger"],
    plannedModules: ["inventory_goods_ledger", "production_bom", "analytics_advanced"],
    optionalModules: ["procurement", "carrier_network", "logistics_dispatch", "finance_cash_payments", "b2b_network"],
    defaultSettings: { currencyCode: "MXN", timeZone: "America/Mexico_City", channels: ["counter","pickup"], inventoryMode: "ingredients" }

  },
  supplier_distributor: {
    code: "supplier_distributor",
    name: "Proveedor / distribuidor",
    description: "Catálogo comercial y canal mayorista; compras, proveedores y comercio B2B están disponibles como módulos opcionales. Inventario de mercancía y analítica avanzada siguen pendientes.",
    defaultModules: ["identity_access", "catalog_basic"],
    plannedModules: ["inventory_goods_ledger", "inventory_mixed_ledger", "analytics_advanced"],
    optionalModules: ["procurement", "carrier_network", "logistics_dispatch", "finance_cash_payments", "b2b_network"],
    defaultSettings: { currencyCode: "MXN", timeZone: "America/Mexico_City", channels: ["wholesale"], inventoryMode: "none" }

  },
  producer_manufacturer: {
    code: "producer_manufacturer",
    name: "Productor / fabricante",
    description: "Catálogo e inventario de insumos; producción, producto terminado, calidad y trazabilidad siguen en desarrollo.",
    defaultModules: ["identity_access", "catalog_basic", "inventory_ingredient_ledger"],
    plannedModules: ["inventory_goods_ledger", "inventory_mixed_ledger", "production_bom", "analytics_advanced"],
    optionalModules: ["procurement", "carrier_network", "logistics_dispatch", "finance_cash_payments", "b2b_network"],
    defaultSettings: { currencyCode: "MXN", timeZone: "America/Mexico_City", channels: ["wholesale"], inventoryMode: "ingredients" }

  },
  hybrid_food_network: {
    code: "hybrid_food_network",
    name: "Operación híbrida / red alimentaria",
    description: "Combina servicio, distribución y producción bajo una organización o grupo.",
    defaultModules: ["identity_access", "catalog_basic", "orders_basic", "inventory_ingredient_ledger"],
    plannedModules: ["kitchen_kds", "inventory_goods_ledger", "inventory_mixed_ledger", "production_bom", "analytics_advanced", "workforce"],
    optionalModules: ["procurement", "carrier_network", "logistics_dispatch", "finance_cash_payments", "b2b_network"],
    defaultSettings: { currencyCode: "MXN", timeZone: "America/Mexico_City", channels: ["counter","wholesale"], inventoryMode: "ingredients" }
  },
  crop_producer: {
    code: "crop_producer", name: "Productor agrícola",
    description: "Fincas, ciclos agrícolas, cosechas, lotes, mermas y venta B2B.",
    defaultModules: ["identity_access","agro_production","agro_marketplace","agro_traceability","b2b_network"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["procurement","carrier_network","logistics_dispatch","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  livestock_producer: {
    code: "livestock_producer", name: "Productor pecuario",
    description: "Unidades pecuarias, ciclos, lotes, inventario, calidad, mermas y comercialización.",
    defaultModules: ["identity_access","agro_production","agro_marketplace","agro_traceability","b2b_network"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["procurement","carrier_network","logistics_dispatch","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  mixed_agro_producer: {
    code: "mixed_agro_producer", name: "Productor agropecuario mixto",
    description: "Combina cultivos y producción animal con inventario trazable por lote.",
    defaultModules: ["identity_access","agro_production","agro_marketplace","agro_traceability","b2b_network"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["procurement","carrier_network","logistics_dispatch","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  cooperative_aggregator: {
    code: "cooperative_aggregator", name: "Cooperativa / centro de acopio",
    description: "Consolida oferta de productores, recepción, calidad y pedidos mayoristas.",
    defaultModules: ["identity_access","agro_production","agro_marketplace","agro_traceability","b2b_network","procurement","logistics_dispatch"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["carrier_network","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  packing_processor: {
    code: "packing_processor", name: "Empacadora / procesador",
    description: "Recepción, calidad, lotes, transformación y trazabilidad comercial.",
    defaultModules: ["identity_access","agro_production","agro_marketplace","agro_traceability","b2b_network","procurement","logistics_dispatch"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["carrier_network","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  wholesale_buyer: {
    code: "wholesale_buyer", name: "Comprador mayorista",
    description: "Solicitudes de abastecimiento y matching por producto, precio, destino, calidad y fecha.",
    defaultModules: ["identity_access","agro_marketplace","b2b_network"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["procurement","logistics_dispatch","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  food_processor: {
    code: "food_processor", name: "Industria alimentaria",
    description: "Abastecimiento B2B, recepción, calidad, trazabilidad y logística.",
    defaultModules: ["identity_access","agro_marketplace","agro_traceability","b2b_network","procurement","logistics_dispatch"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["carrier_network","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  agro_input_supplier: {
    code: "agro_input_supplier", name: "Proveedor de insumos agropecuarios",
    description: "Semillas, fertilizantes, alimento, medicamentos veterinarios y servicios a productores.",
    defaultModules: ["identity_access","catalog_basic","b2b_network"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["procurement","carrier_network","logistics_dispatch","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  logistics_operator: {
    code: "logistics_operator", name: "Operador logístico agroalimentario",
    description: "Transporte, rutas, entregas y evidencias de cadena de suministro.",
    defaultModules: ["identity_access","agro_marketplace","b2b_network","carrier_network","logistics_dispatch"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  },
  cold_storage_operator: {
    code: "cold_storage_operator", name: "Almacenamiento y cadena de frío",
    description: "Conservación por lote, controles de calidad y evidencias de temperatura.",
    defaultModules: ["identity_access","agro_production","agro_traceability","logistics_dispatch"],
    plannedModules: ["analytics_advanced"],
    optionalModules: ["carrier_network","agro_marketplace","finance_cash_payments","agro_intelligence"],
    defaultSettings: { currencyCode:"MXN",timeZone:"America/Mexico_City",channels:["wholesale"],inventoryMode:"none" }
  }
});

const ORGANIZATION_STRUCTURES = Object.freeze({
  single_location: {
    code: "single_location",
    name: "Negocio independiente",
    status: "implemented",
    limitation: null

  },
  multi_location: {
    code: "multi_location",
    name: "Grupo multi-sucursal",
    status: "partial",
    limitation: "El aislamiento y la selección de sucursal existen; la administración integral de entidades legales, marcas y sucursales sigue pendiente."
  },
  franchise: {
    code: "franchise",
    name: "Franquicia",
    status: "planned",
    limitation: "No están implementados los contratos de franquicia, regalías ni políticas delegadas."
  },
  multi_entity_group: {
    code: "multi_entity_group",
    name: "Grupo multiempresa / multi-entidad legal",
    status: "planned",
    limitation: "Faltan entidades legales y unidades de negocio en el runtime NODALTRA."
  }
});

const DEFAULT_SETTINGS = Object.freeze({
  currencyCode: "MXN",
  timeZone: "America/Mexico_City",
  channels: ["counter", "pickup"],
  inventoryMode: "ingredients"
});

const clone = value => JSON.parse(JSON.stringify(value));
const fail = (code, message, status = 400) => Object.assign(new Error(message), { code, status });
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function listBusinessModels() {
  return Object.values(INDUSTRIES).map(industry => ({
    ...clone(industry),
    modules: [...new Set([...industry.defaultModules, ...(industry.optionalModules || []), ...industry.plannedModules])].map(code => ({
      code,
      ...clone(MODULES[code])
    })),
    organizationStructures: Object.values(ORGANIZATION_STRUCTURES).map(clone)
  }));
}

export function assertBusinessModelModule(profile, moduleCode) {
  if (!isRecord(profile) || !Array.isArray(profile.enabledModules)) {
    throw fail("BUSINESS_MODEL_NOT_CONFIGURED", "El propietario debe configurar el modelo de negocio antes de operar.", 409);
  }
  const module = MODULES[moduleCode];
  if (!module) throw fail("UNKNOWN_MODULE", "El módulo solicitado no existe.");
  if (module.status === "planned") {
    throw fail("MODULE_NOT_IMPLEMENTED", "El módulo " + moduleCode + " aún no está disponible.", 403);
  }
  if (!profile.enabledModules.includes(moduleCode)) {
    throw fail("MODULE_NOT_ENABLED", "Este módulo no está habilitado para el modelo de negocio de la organización.", 403);
  }
  return true;
}

export function getBusinessModel(industryCode) {
  const model = INDUSTRIES[industryCode];
  return model ? {
    ...clone(model),
    modules: [...new Set([...model.defaultModules, ...(model.optionalModules || []), ...model.plannedModules])].map(code => ({
      code,
      ...clone(MODULES[code])
    }))
  } : null;
}

export function resolveBusinessModel(input) {
  if (!isRecord(input)) throw fail("INVALID_BUSINESS_MODEL", "La configuración del modelo de negocio debe ser un objeto.");
  const industry = INDUSTRIES[input.industryCode];
  if (!industry) throw fail("UNKNOWN_INDUSTRY", "El giro de negocio seleccionado no existe.");

  const structureCode = input.organizationStructure ?? "single_location";
  const structure = ORGANIZATION_STRUCTURES[structureCode];
  if (!structure) throw fail("UNKNOWN_ORGANIZATION_STRUCTURE", "La estructura organizacional seleccionada no existe.");
  if (structure.status === "planned") {
    throw fail("ORGANIZATION_STRUCTURE_NOT_IMPLEMENTED", structure.limitation);
  }

  const requested = input.enabledModules ?? industry.defaultModules;
  if (!Array.isArray(requested) || requested.length > Object.keys(MODULES).length || requested.some(code => typeof code !== "string")) {
    throw fail("INVALID_MODULE_SELECTION", "La selección de módulos no es válida.");
  }
  const selected = new Set([...industry.defaultModules, ...requested]);
  for (const code of selected) {
    const module = MODULES[code];
    if (!module) throw fail("UNKNOWN_MODULE", "La configuración contiene un módulo desconocido: " + code + ".");
    if (module.status === "planned") {
      throw fail("MODULE_NOT_IMPLEMENTED", "El módulo " + code + " aún no está disponible para activarse.");
    }
  }

  const settings = validateSettings({ ...industry.defaultSettings, ...(input.settings ?? {}) }, selected);
  const selectedModules = [...selected].sort();
  const partialModules = selectedModules.filter(code => MODULES[code].status === "partial");
  return {
    schemaVersion: 1,
    industryCode: industry.code,
    industryName: industry.name,
    organizationStructure: structure.code,
    structureStatus: structure.status,
    structureLimitation: structure.limitation,
    enabledModules: selectedModules,
    modules: selectedModules.map(code => ({ code, ...clone(MODULES[code]) })),
    plannedModules: [...industry.plannedModules],
    availableModules: [...new Set([...industry.defaultModules, ...(industry.optionalModules || []), ...industry.plannedModules])].sort(),
    partialModules,
    settings
  };
}

function validateSettings(settings, selectedModules) {
  if (!isRecord(settings)) throw fail("INVALID_MODEL_SETTINGS", "Los ajustes del modelo deben ser un objeto.");
  const allowed = new Set(["currencyCode", "timeZone", "channels", "inventoryMode"]);
  const unknown = Object.keys(settings).filter(key => !allowed.has(key));
  if (unknown.length) throw fail("UNKNOWN_MODEL_SETTING", "Ajuste no permitido: " + unknown[0] + ".");

  const currencyCode = settings.currencyCode ?? DEFAULT_SETTINGS.currencyCode;
  if (typeof currencyCode !== "string" || !/^[A-Z]{3}$/.test(currencyCode)) {
    throw fail("INVALID_CURRENCY", "La moneda debe ser un código ISO de tres letras en mayúsculas.");
  }

  const timeZone = settings.timeZone ?? DEFAULT_SETTINGS.timeZone;
  if (typeof timeZone !== "string" || timeZone.length > 80) throw fail("INVALID_TIME_ZONE", "La zona horaria no es válida.");
  try { new Intl.DateTimeFormat("en", { timeZone }).format(0); }
  catch { throw fail("INVALID_TIME_ZONE", "La zona horaria indicada no existe."); }

  const allowedChannels = new Set(["counter", "table_service", "pickup", "delivery", "wholesale"]);
  const channels = settings.channels ?? DEFAULT_SETTINGS.channels;
  if (!Array.isArray(channels) || channels.length < 1 || channels.length > allowedChannels.size ||
      channels.some(channel => typeof channel !== "string" || !allowedChannels.has(channel)) ||
      new Set(channels).size !== channels.length) {
    throw fail("INVALID_CHANNELS", "Los canales de operación contienen valores inválidos o duplicados.");
  }

  const inventoryMode = settings.inventoryMode ?? DEFAULT_SETTINGS.inventoryMode;
  if (!new Set(["ingredients", "none", "goods", "mixed"]).has(inventoryMode)) {
    throw fail("INVALID_INVENTORY_MODE", "El modo de inventario no es válido.");
  }
  if (inventoryMode === "ingredients" && !selectedModules.has("inventory_ingredient_ledger")) {
    throw fail("INVENTORY_MODULE_REQUIRED", "El modo de ingredientes requiere habilitar el ledger de insumos.");
  }
  if (inventoryMode === "none" && selectedModules.has("inventory_ingredient_ledger")) {
    throw fail("INVENTORY_MODE_CONFLICT", "Este perfil tiene activo el ledger de ingredientes; no puede declarar inventario desactivado.");
  }
  if (inventoryMode === "goods" || inventoryMode === "mixed") {
    throw fail("INVENTORY_MODE_NOT_IMPLEMENTED", "El ledger disponible actualmente controla ingredientes y recetas. Mercancía y operación mixta siguen en desarrollo.", 403);
  }

  return { currencyCode, timeZone, channels: [...channels].sort(), inventoryMode };
}

export const BUSINESS_MODEL_CAPABILITIES = clone(MODULES);
export const ORGANIZATION_MODEL_CAPABILITIES = clone(ORGANIZATION_STRUCTURES);

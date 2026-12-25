export class AgroInputError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "AgroInputError";
    this.code = code;
    this.status = status;
  }
}

export const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
export const isUuid = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export const requiredText = (value, field, max = 180) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new AgroInputError("INVALID_FIELD", "El campo " + field + " es obligatorio y no puede exceder " + max + " caracteres.");
  }
  return value.trim();
};
export const optionalText = (value, field, max = 500) => {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > max) {
    throw new AgroInputError("INVALID_FIELD", "El campo " + field + " no es válido.");
  }
  return value.trim();
};
export const positiveNumber = (value, field, { allowZero = false, max = 1_000_000_000 } = {}) => {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || (allowZero ? number < 0 : number <= 0) || number > max) {
    throw new AgroInputError("INVALID_NUMBER", "El campo " + field + " debe ser " + (allowZero ? "mayor o igual a cero" : "mayor que cero") + ".");
  }
  return number;
};
export const currencyCode = value => {
  const code = value ?? "MXN";
  if (typeof code !== "string" || !/^[A-Z]{3}$/.test(code)) {
    throw new AgroInputError("INVALID_CURRENCY", "La moneda debe ser un código ISO de tres letras.");
  }
  return code;
};
export const stateCode = value => {
  if (typeof value !== "string" || !/^MX-[A-Z]{3}$/.test(value)) {
    throw new AgroInputError("INVALID_STATE", "Selecciona una entidad federativa válida de México.");
  }
  return value;
};
export const enumValue = (value, allowed, field, fallback = null) => {
  const chosen = value ?? fallback;
  if (!allowed.includes(chosen)) {
    throw new AgroInputError("INVALID_" + field.toUpperCase(), "El valor de " + field + " no está permitido.");
  }
  return chosen;
};
export const isoTimestamp = (value, field) => {
  if (value == null || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) throw new AgroInputError("INVALID_DATE", "La fecha y hora de " + field + " no es válida.");
  return date.toISOString();
};
export const isoDate = (value, field, { optional = true } = {}) => {
  if (value == null || value === "") {
    if (optional) return null;
    throw new AgroInputError("INVALID_DATE", "Indica una fecha válida para " + field + ".");
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value + "T00:00:00Z"))) {
    throw new AgroInputError("INVALID_DATE", "La fecha de " + field + " debe usar el formato AAAA-MM-DD.");
  }
  return value;
};
export const safeJsonObject = (value, field, fallback = {}) => {
  const object = value == null ? fallback : value;
  if (!isRecord(object)) throw new AgroInputError("INVALID_JSON", "El campo " + field + " debe ser un objeto.");
  if (JSON.stringify(object).length > 20_000) throw new AgroInputError("JSON_TOO_LARGE", "El campo " + field + " excede el tamaño permitido.");
  return object;
};

export function parseProductionUnit(body) {
  const types = ["farm","ranch","greenhouse","orchard","apiary","dairy","poultry_house","feedlot","aquaculture_farm","packing_house","processing_plant","cold_storage","cooperative_center","warehouse","other"];
  return {
    code: requiredText(body.code, "código", 64),
    name: requiredText(body.name, "nombre", 180),
    unitType: enumValue(body.unitType, types, "unit_type"),
    stateCode: stateCode(body.stateCode),
    stateName: requiredText(body.stateName, "estado", 100),
    municipalityCode: optionalText(body.municipalityCode, "municipio", 8),
    municipalityName: optionalText(body.municipalityName, "municipio", 100),
    locality: optionalText(body.locality, "localidad", 120),
    latitude: body.latitude == null ? null : positiveNumber(Math.abs(Number(body.latitude)), "latitud", { allowZero: true, max: 90 }) * (Number(body.latitude) < 0 ? -1 : 1),
    longitude: body.longitude == null ? null : positiveNumber(Math.abs(Number(body.longitude)), "longitud", { allowZero: true, max: 180 }) * (Number(body.longitude) < 0 ? -1 : 1),
    productiveArea: body.productiveArea == null ? null : positiveNumber(body.productiveArea, "superficie", { allowZero: true }),
    areaUnit: body.areaUnit == null ? null : enumValue(body.areaUnit, ["ha","m2","acre"], "area_unit"),
    metadata: safeJsonObject(body.metadata, "metadatos")
  };
}

export function parseProductionCycle(body) {
  const cycleTypes = ["crop","livestock","apiculture","aquaculture","mixed","processing"];
  const categories = ["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];
  const systems = ["conventional","organic","regenerative","integrated","other"];
  return {
    productionUnitId: requiredText(body.productionUnitId, "unidad productiva", 64),
    cycleType: enumValue(body.cycleType, cycleTypes, "cycle_type"),
    productCategory: enumValue(body.productCategory, categories, "product_category"),
    productName: requiredText(body.productName, "producto", 180),
    productCode: optionalText(body.productCode, "código de producto", 80),
    speciesName: optionalText(body.speciesName, "especie", 120),
    varietyOrBreed: optionalText(body.varietyOrBreed, "variedad o raza", 120),
    productionSystem: body.productionSystem == null ? null : enumValue(body.productionSystem, systems, "production_system"),
    startsOn: isoDate(body.startsOn, "inicio", { optional: false }),
    expectedEndsOn: isoDate(body.expectedEndsOn, "fin esperado"),
    plannedQuantity: body.plannedQuantity == null ? null : positiveNumber(body.plannedQuantity, "cantidad planeada", { allowZero: true }),
    quantityUnit: requiredText(body.quantityUnit, "unidad de medida", 30),
    areaPlanted: body.areaPlanted == null ? null : positiveNumber(body.areaPlanted, "superficie sembrada", { allowZero: true }),
    metadata: safeJsonObject(body.metadata, "metadatos")
  };
}

export function parseProductionLot(body) {
  const categories = ["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];
  return {
    productionUnitId: requiredText(body.productionUnitId, "unidad productiva", 64),
    productionCycleId: body.productionCycleId == null ? null : requiredText(body.productionCycleId, "ciclo", 64),
    lotCode: requiredText(body.lotCode, "código de lote", 100),
    productCategory: enumValue(body.productCategory, categories, "product_category"),
    productName: requiredText(body.productName, "producto", 180),
    productCode: optionalText(body.productCode, "código de producto", 80),
    speciesName: optionalText(body.speciesName, "especie", 120),
    varietyOrBreed: optionalText(body.varietyOrBreed, "variedad o raza", 120),
    quantityProduced: positiveNumber(body.quantityProduced, "cantidad producida"),
    quantityUnit: requiredText(body.quantityUnit, "unidad de medida", 30),
    indicativePriceMinor: body.indicativePriceMinor == null ? null : Math.round(positiveNumber(body.indicativePriceMinor, "precio indicativo", { allowZero: true })),
    currency: currencyCode(body.currency),
    producedOn: isoDate(body.producedOn, "fecha de producción"),
    harvestOn: isoDate(body.harvestOn, "fecha de cosecha"),
    bestBefore: isoDate(body.bestBefore, "consumo o vigencia"),
    stateCode: stateCode(body.stateCode),
    municipalityCode: optionalText(body.municipalityCode, "municipio", 8),
    municipalityName: optionalText(body.municipalityName, "municipio", 100),
    attributes: safeJsonObject(body.attributes, "atributos"),
    certifications: Array.isArray(body.certifications) ? body.certifications.slice(0, 50) : []
  };
}

export function parseCase(body) {
  const types = ["government_support","water_rights","energy","insurance","climate_loss","crop_health","animal_health","movement_compliance","finance","commercial","input_supply","labor","security","machinery","other"];
  const priorities = ["low","normal","high","critical"];
  const linkedTypes = ["production_unit","production_cycle","production_lot","supply_offer","demand","order","animal","document"];
  return {
    caseType: enumValue(body.caseType, types, "case_type"),
    title: requiredText(body.title, "asunto", 180),
    description: optionalText(body.description, "descripción", 4000) || "",
    priority: enumValue(body.priority, priorities, "priority", "normal"),
    dueAt: isoTimestamp(body.dueAt, 'vencimiento'),
    workflowCode: optionalText(body.workflowCode, "flujo", 100),
    linkedEntityType: body.linkedEntityType == null ? null : enumValue(body.linkedEntityType, linkedTypes, "linked_entity_type"),
    linkedEntityId: optionalText(body.linkedEntityId, "referencia vinculada", 120),
    idempotencyKey: optionalText(body.idempotencyKey, "clave de idempotencia", 180),
    metadata: safeJsonObject(body.metadata, "metadatos")
  };
}

export function parseTask(body) {
  const priorities = ["pending","in_progress","blocked","completed","waived"];
  return {
    title: requiredText(body.title, "tarea", 180),
    description: optionalText(body.description, "descripción", 2000) || "",
    dueAt: body.dueAt == null ? null : new Date(body.dueAt).toISOString(),
    status: enumValue(body.status, priorities, "status", "pending"),
    required: body.required !== false,
    sortOrder: Number.isInteger(body.sortOrder) ? body.sortOrder : 100
  };
}

export function parseDocument(body) {
  const mode = enumValue(body.storageMode, ["not_attached","external_reference"], "storage_mode", "not_attached");
  const storageRef = optionalText(body.storageRef, "referencia de almacenamiento", 1500);
  if (mode === "external_reference" && !storageRef) {
    throw new AgroInputError("DOCUMENT_REFERENCE_REQUIRED", "Indica una referencia externa segura para el documento.");
  }
  if (storageRef) {
    let parsed;
    try { parsed = new URL(storageRef); } catch { parsed = null; }
    if (!parsed || parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) {
      throw new AgroInputError("INVALID_DOCUMENT_REFERENCE", "La referencia documental debe ser HTTPS, sin credenciales ni fragmentos.");
    }
  }
  return {
    documentType: requiredText(body.documentType, "tipo de documento", 80),
    fileName: requiredText(body.fileName, "nombre de archivo", 240),
    mimeType: optionalText(body.mimeType, "tipo MIME", 120),
    byteSize: body.byteSize == null ? null : Math.round(positiveNumber(body.byteSize, "tamaño del archivo", { allowZero: true })),
    issuer: optionalText(body.issuer, "emisor", 180),
    documentNumber: optionalText(body.documentNumber, "folio documental", 120),
    issuedAt: isoDate(body.issuedAt, "emisión"),
    expiresAt: isoDate(body.expiresAt, "vencimiento"),
    storageMode: mode, storageRef,
    sha256: body.sha256 == null ? null : (/^[0-9a-f]{64}$/.test(body.sha256) ? body.sha256 : (() => { throw new AgroInputError("INVALID_HASH", "El hash SHA-256 debe contener 64 caracteres hexadecimales."); })()),
    linkedEntityType: body.linkedEntityType == null ? null : enumValue(body.linkedEntityType, ["case","production_unit","production_cycle","production_lot","animal","supply_offer","order"], "linked_entity_type"),
    linkedEntityId: optionalText(body.linkedEntityId, "referencia vinculada", 120),
    metadata: safeJsonObject(body.metadata, "metadatos")
  };
}

export function parseCost(body) {
  const types = ["seed","fertilizer","crop_protection","feed","veterinary","labor","machinery","fuel","electricity","water","irrigation","packaging","storage","transport","rent","insurance","finance","repair","other"];
  return {
    expenseType: enumValue(body.expenseType, types, "expense_type"),
    description: requiredText(body.description, "concepto", 240),
    amountMinor: Math.round(positiveNumber(body.amountMinor, "importe", { max: Number.MAX_SAFE_INTEGER })),
    currency: currencyCode(body.currency),
    quantity: body.quantity == null ? null : positiveNumber(body.quantity, "cantidad", { allowZero: true }),
    quantityUnit: optionalText(body.quantityUnit, "unidad", 40),
    productionUnitId: optionalText(body.productionUnitId, "unidad productiva", 64),
    productionCycleId: optionalText(body.productionCycleId, "ciclo", 64),
    productionLotId: optionalText(body.productionLotId, "lote", 64),
    supplierName: optionalText(body.supplierName, "proveedor", 180),
    invoiceReference: optionalText(body.invoiceReference, "factura", 120),
    occurredAt: isoDate(body.occurredAt, "fecha del gasto", { optional: false }),
    documentId: body.documentId == null ? null : requiredText(body.documentId, "documento", 64),
    idempotencyKey: requiredText(body.idempotencyKey, "clave de idempotencia", 180)
  };
}

export function parseDemand(body) {
  const categories = ["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];
  const visibility = enumValue(body.visibility, ["private","public"], "visibility", "private");
  return {
    productCategory: enumValue(body.productCategory, categories, "product_category"),
    productCode: optionalText(body.productCode, "código de producto", 80),
    productName: requiredText(body.productName, "producto", 180),
    quantityRequested: positiveNumber(body.quantityRequested, "cantidad requerida"),
    quantityUnit: requiredText(body.quantityUnit, "unidad de medida", 30),
    targetPriceMinor: body.targetPriceMinor == null ? null : Math.round(positiveNumber(body.targetPriceMinor, "precio objetivo", { allowZero: true })),
    currency: currencyCode(body.currency),
    destinationStateCode: stateCode(body.destinationStateCode),
    destinationMunicipalityCode: optionalText(body.destinationMunicipalityCode, "municipio destino", 8),
    destinationMunicipalityName: optionalText(body.destinationMunicipalityName, "municipio destino", 100),
    deliveryFrom: isoDate(body.deliveryFrom, "entrega desde"),
    deliveryUntil: isoDate(body.deliveryUntil, "entrega hasta"),
    visibility
  };
}

export function parseOffer(body) {
  return {
    productionLotId: requiredText(body.productionLotId, "lote", 64),
    quantityOffered: positiveNumber(body.quantityOffered, "cantidad ofrecida"),
    minimumQuantity: positiveNumber(body.minimumQuantity, "cantidad mínima"),
    priceMinor: Math.round(positiveNumber(body.priceMinor, "precio", { allowZero: true, max: Number.MAX_SAFE_INTEGER })),
    currency: currencyCode(body.currency),
    deliveryFrom: isoDate(body.deliveryFrom, "entrega desde"),
    deliveryUntil: isoDate(body.deliveryUntil, "entrega hasta")
  };
}

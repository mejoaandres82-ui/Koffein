export class AgroInputError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "AgroInputError";
    this.code = code;
    this.status = status;
  }
}

export const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
export const isUuid = value => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const INEGI_STATE_CODES = new Map([
 ["MX-AGS","01"],["MX-BCN","02"],["MX-BCS","03"],["MX-CAM","04"],
 ["MX-COA","05"],["MX-COL","06"],["MX-CHP","07"],["MX-CHH","08"],
 ["MX-CMX","09"],["MX-DUR","10"],["MX-GUA","11"],["MX-GRO","12"],
 ["MX-HID","13"],["MX-JAL","14"],["MX-MEX","15"],["MX-MIC","16"],
 ["MX-MOR","17"],["MX-NAY","18"],["MX-NLE","19"],["MX-OAX","20"],
 ["MX-PUE","21"],["MX-QRO","22"],["MX-ROO","23"],["MX-SLP","24"],
 ["MX-SIN","25"],["MX-SON","26"],["MX-TAB","27"],["MX-TAM","28"],
 ["MX-TLA","29"],["MX-VER","30"],["MX-YUC","31"],["MX-ZAC","32"]
]);
const STATES = new Map([
  ["MX-AGS","Aguascalientes"],["MX-BCN","Baja California"],["MX-BCS","Baja California Sur"],
  ["MX-CAM","Campeche"],["MX-CHP","Chiapas"],["MX-CHH","Chihuahua"],["MX-CMX","Ciudad de México"],
  ["MX-COA","Coahuila"],["MX-COL","Colima"],["MX-DUR","Durango"],["MX-GUA","Guanajuato"],
  ["MX-GRO","Guerrero"],["MX-HID","Hidalgo"],["MX-JAL","Jalisco"],["MX-MEX","México"],
  ["MX-MIC","Michoacán"],["MX-MOR","Morelos"],["MX-NAY","Nayarit"],["MX-NLE","Nuevo León"],
  ["MX-OAX","Oaxaca"],["MX-PUE","Puebla"],["MX-QRO","Querétaro"],["MX-ROO","Quintana Roo"],
  ["MX-SLP","San Luis Potosí"],["MX-SIN","Sinaloa"],["MX-SON","Sonora"],["MX-TAB","Tabasco"],
  ["MX-TAM","Tamaulipas"],["MX-TLA","Tlaxcala"],["MX-VER","Veracruz"],["MX-YUC","Yucatán"],
  ["MX-ZAC","Zacatecas"]
]);

export const normalizeProductName = value => String(value ?? "")
  .normalize("NFKD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toLocaleLowerCase("es-MX");

export const requiredText = (value, field, max = 180) => {
  if (typeof value !== "string") throw new AgroInputError("INVALID_FIELD", "El campo " + field + " no es válido.");
  const text = value.normalize("NFKC").trim();
  if (!text || text.length > max || /[\u0000-\u001F\u007F]/.test(text)) {
    throw new AgroInputError("INVALID_FIELD", "El campo " + field + " es obligatorio y debe tener como máximo " + max + " caracteres.");
  }
  return text;
};
export const optionalText = (value, field, max = 500) => {
  if (value == null || value === "") return null;
  return requiredText(value, field, max);
};
export const enumValue = (value, allowed, field, fallback = null) => {
  const chosen = value ?? fallback;
  if (!allowed.includes(chosen)) throw new AgroInputError("INVALID_" + field.toUpperCase(), "El valor de " + field + " no está permitido.");
  return chosen;
};
export const stateCode = value => {
  if (typeof value !== "string" || !STATES.has(value)) {
    throw new AgroInputError("INVALID_STATE", "Selecciona una de las 32 entidades federativas de México.");
  }
  return value;
};
export const stateNameForCode = code => STATES.get(stateCode(code));
export const inegiStateCode = code => {
  const valid=stateCode(code);
  const inegi=INEGI_STATE_CODES.get(valid);
  if(!inegi)throw new AgroInputError("INVALID_STATE","La entidad no tiene una clave geoestadística configurada.");
  return inegi;
};
const municipalityCode = (value,field) => {
  const code=optionalText(value,field,3);
  if(code!==null&&!/^\d{3}$/.test(code))throw new AgroInputError("INVALID_MUNICIPALITY_CODE","La clave municipal debe tener exactamente tres dígitos.");
  return code;
};
export const currencyCode = value => {
  const code = value ?? "MXN";
  if (typeof code !== "string" || !/^[A-Z]{3}$/.test(code)) {
    throw new AgroInputError("INVALID_CURRENCY", "La moneda debe utilizar un código de tres letras.");
  }
  try { new Intl.NumberFormat("en-US",{style:"currency",currency:code}).format(1); }
  catch { throw new AgroInputError("INVALID_CURRENCY", "La moneda indicada no es reconocida por el motor de moneda."); }
  return code;
};
export const positiveNumber = (value, field, { allowZero = false, max = 1_000_000_000, scale = 6 } = {}) => {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(number) || (allowZero ? number < 0 : number <= 0) || number > max) {
    throw new AgroInputError("INVALID_NUMBER", "El campo " + field + " debe ser " + (allowZero ? "mayor o igual a cero" : "mayor que cero") + " y no exceder el límite permitido.");
  }
  if (Math.abs(number * (10 ** scale) - Math.round(number * (10 ** scale))) > 1e-5) {
    throw new AgroInputError("INVALID_PRECISION", "El campo " + field + " admite como máximo " + scale + " decimales.");
  }
  return number;
};
export const minorUnits = (value, field, { allowZero = false } = {}) => {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isSafeInteger(number) || (allowZero ? number < 0 : number <= 0)) {
    throw new AgroInputError("INVALID_MINOR_UNITS", "El campo " + field + " debe ser un importe entero en unidades menores (centavos), sin decimales.");
  }
  return number;
};
const UNIT_CANONICAL = new Map([
  ...["kg","kilo","kilos","kilogramo","kilogramos"].map(x=>[normalizeProductName(x),"kg"]),
  ...["g","gr","gramo","gramos"].map(x=>[normalizeProductName(x),"g"]),
  ...["t","ton","tonelada","toneladas"].map(x=>[normalizeProductName(x),"t"]),
  ...["l","lt","litro","litros"].map(x=>[normalizeProductName(x),"l"]),
  ...["ml","mililitro","mililitros"].map(x=>[normalizeProductName(x),"ml"]),
  ...["cabeza","cabezas","animal","animales"].map(x=>[normalizeProductName(x),"head"]),
  ...["pieza","piezas","unidad","unidades"].map(x=>[normalizeProductName(x),"piece"]),
  ...["caja","cajas"].map(x=>[normalizeProductName(x),"box"]),
  ...["costal","costales","bulto","bultos"].map(x=>[normalizeProductName(x),"sack"]),
  ...["paca","pacas"].map(x=>[normalizeProductName(x),"bale"]),
  ...["ha","hectarea","hectareas"].map(x=>[normalizeProductName(x),"ha"]),
  ...["m2","metro cuadrado","metros cuadrados"].map(x=>[normalizeProductName(x),"m2"])
]);
export const quantityUnit = (value, field = "unidad de medida") => {
  const raw = requiredText(value,field,30);
  const canonical = UNIT_CANONICAL.get(normalizeProductName(raw));
  if (!canonical) {
    throw new AgroInputError("INVALID_UNIT", "La unidad «"+raw+"» no está homologada. Define su equivalencia antes de registrar o comparar cantidades.");
  }
  return canonical;
};
export const idempotencyKey = value => {
  const key = requiredText(value,"clave de idempotencia",180);
  if (key.length < 12) throw new AgroInputError("IDEMPOTENCY_REQUIRED","La clave de idempotencia debe tener al menos 12 caracteres.");
  return key;
};
export const isoTimestamp = (value, field, { optional = true } = {}) => {
  if (value == null || value === "") {
    if (optional) return null;
    throw new AgroInputError("INVALID_DATE","Indica fecha y hora para " + field + ".");
  }
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new AgroInputError("INVALID_DATE","La fecha y hora de " + field + " debe incluir zona horaria ISO 8601.");
  }
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) throw new AgroInputError("INVALID_DATE","La fecha y hora de " + field + " no es válida.");
  return date.toISOString();
};
export const isoDate = (value, field, { optional = true } = {}) => {
  if (value == null || value === "") {
    if (optional) return null;
    throw new AgroInputError("INVALID_DATE","Indica una fecha válida para " + field + ".");
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AgroInputError("INVALID_DATE","La fecha de " + field + " debe usar el formato AAAA-MM-DD.");
  }
  const [year,month,day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year,month-1,day));
  if (parsed.getUTCFullYear()!==year || parsed.getUTCMonth()!==month-1 || parsed.getUTCDate()!==day) {
    throw new AgroInputError("INVALID_DATE","La fecha de " + field + " no existe en el calendario.");
  }
  return value;
};
export const safeJsonObject = (value, field, fallback = {}) => {
  const object = value == null ? fallback : value;
  if (!isRecord(object)) throw new AgroInputError("INVALID_JSON","El campo " + field + " debe ser un objeto.");
  let encoded;
  try { encoded = JSON.stringify(object); } catch { throw new AgroInputError("INVALID_JSON","El campo " + field + " no se puede serializar."); }
  if (encoded.length > 20_000) throw new AgroInputError("JSON_TOO_LARGE","El campo " + field + " excede el tamaño permitido.");
  return JSON.parse(encoded);
};
const requiredUuid = (value, field) => {
  if (!isUuid(value)) throw new AgroInputError("INVALID_ID","El identificador de " + field + " no es un UUID válido.");
  return value;
};
const certificationList = value => {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 50) throw new AgroInputError("INVALID_CERTIFICATIONS","Las certificaciones deben ser una lista de hasta 50 elementos.");
  return value.map((item,i) => requiredText(item,"certificación "+(i+1),120));
};

export function parseProductionUnit(body) {
  const unitTypes = ["farm","ranch","greenhouse","orchard","apiary","dairy","poultry_house","feedlot","aquaculture_farm","packing_house","processing_plant","cold_storage","cooperative_center","warehouse","other"];
  const code = requiredText(body.code,"código",64).toLocaleUpperCase("en-US");
  if (!/^[A-Z0-9][A-Z0-9._-]{1,63}$/.test(code)) throw new AgroInputError("INVALID_CODE","El código de la unidad solo admite letras, números, punto, guion y guion bajo.");
  const codeState = stateCode(body.stateCode);
  const canonicalState = stateNameForCode(codeState);
  if (body.stateName != null && normalizeProductName(body.stateName)!==normalizeProductName(canonicalState)) {
    throw new AgroInputError("STATE_NAME_MISMATCH","El nombre de la entidad no corresponde al código estatal.");
  }
  const latitude = body.latitude == null || body.latitude === "" ? null : positiveNumber(Math.abs(Number(body.latitude)),"latitud",{allowZero:true,max:90});
  const longitude = body.longitude == null || body.longitude === "" ? null : positiveNumber(Math.abs(Number(body.longitude)),"longitud",{allowZero:true,max:180});
  if ((latitude == null)!==(longitude == null)) throw new AgroInputError("COORDINATES_INCOMPLETE","La latitud y longitud deben enviarse juntas.");
  const productiveArea = body.productiveArea == null || body.productiveArea === "" ? null : positiveNumber(body.productiveArea,"superficie/capacidad",{allowZero:true});
  const areaUnit = body.areaUnit == null || body.areaUnit === "" ? null : enumValue(body.areaUnit,["ha","m2","acre"],"area_unit");
  if ((productiveArea == null)!==(areaUnit == null)) throw new AgroInputError("AREA_UNIT_REQUIRED","La superficie y su unidad (ha, m² o acre) deben indicarse juntas.");
  return {
    code,
    name: requiredText(body.name,"nombre",180),
    unitType: enumValue(body.unitType,unitTypes,"unit_type"),
    stateCode: codeState,
    stateName: canonicalState,
    municipalityCode: municipalityCode(body.municipalityCode,"código municipal"),
    municipalityName: optionalText(body.municipalityName,"municipio",100),
    locality: optionalText(body.locality,"localidad",120),
    latitude: latitude == null ? null : (Number(body.latitude)<0 ? -latitude : latitude),
    longitude: longitude == null ? null : (Number(body.longitude)<0 ? -longitude : longitude),
    productiveArea,
    areaUnit,
    metadata: safeJsonObject(body.metadata,"metadatos"),
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

export function parseProductionCycle(body) {
  const cycleTypes = ["crop","livestock","apiculture","aquaculture","mixed","processing"];
  const categories = ["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];
  const systems = ["conventional","organic","regenerative","integrated","other"];
  const cycleType = enumValue(body.cycleType,cycleTypes,"cycle_type");
  const productCategory = enumValue(body.productCategory,categories,"product_category");
  const compatible = {
    crop:["crop","other"],livestock:["livestock","dairy","eggs","feed","other"],
    apiculture:["honey","other"],aquaculture:["aquaculture","other"],
    mixed:categories,processing:["processed","other"]
  };
  if (!compatible[cycleType].includes(productCategory)) {
    throw new AgroInputError("PRODUCT_CATEGORY_MISMATCH","La categoría del producto no corresponde al tipo de ciclo productivo.");
  }
  const startsOn = isoDate(body.startsOn,"inicio",{optional:false});
  const expectedEndsOn = isoDate(body.expectedEndsOn,"fin esperado");
  if (expectedEndsOn && expectedEndsOn < startsOn) throw new AgroInputError("INVALID_DATE_RANGE","El fin esperado no puede preceder al inicio.");
  return {
    productionUnitId: requiredUuid(body.productionUnitId,"unidad productiva"),
    cycleType,productCategory,
    productName: requiredText(body.productName,"producto/especie",180),
    productCode: optionalText(body.productCode,"código de producto",80),
    speciesName: optionalText(body.speciesName,"especie",120),
    varietyOrBreed: optionalText(body.varietyOrBreed,"variedad/raza",120),
    productionSystem: body.productionSystem == null || body.productionSystem === "" ? null : enumValue(body.productionSystem,systems,"production_system"),
    startsOn,expectedEndsOn,
    plannedQuantity: body.plannedQuantity == null || body.plannedQuantity === "" ? null : positiveNumber(body.plannedQuantity,"cantidad planeada",{allowZero:true}),
    quantityUnit: quantityUnit(body.quantityUnit),
    areaPlanted: body.areaPlanted == null || body.areaPlanted === "" ? null : positiveNumber(body.areaPlanted,"superficie sembrada",{allowZero:true}),
    metadata: safeJsonObject(body.metadata,"metadatos"),
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

export function parseProductionLot(body) {
  const categories = ["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];
  const producedOn = isoDate(body.producedOn,"fecha de producción");
  const harvestOn = isoDate(body.harvestOn,"cosecha");
  const bestBefore = isoDate(body.bestBefore,"vigencia");
  if (producedOn && harvestOn && harvestOn < producedOn) throw new AgroInputError("INVALID_DATE_RANGE","La cosecha/producción no puede preceder a la fecha de producción.");
  if (bestBefore && (harvestOn || producedOn) && bestBefore < (harvestOn || producedOn)) throw new AgroInputError("INVALID_DATE_RANGE","La vigencia no puede preceder a la producción/cosecha.");
  return {
    productionUnitId: requiredUuid(body.productionUnitId,"unidad productiva"),
    productionCycleId: body.productionCycleId == null || body.productionCycleId === "" ? null : requiredUuid(body.productionCycleId,"ciclo"),
    lotCode: requiredText(body.lotCode,"código de lote",100).toLocaleUpperCase("en-US"),
    productCategory: enumValue(body.productCategory,categories,"product_category"),
    productName: requiredText(body.productName,"producto",180),
    productCode: optionalText(body.productCode,"código de producto",80),
    speciesName: optionalText(body.speciesName,"especie",120),
    varietyOrBreed: optionalText(body.varietyOrBreed,"variedad/raza",120),
    quantityProduced: positiveNumber(body.quantityProduced,"cantidad producida"),
    quantityUnit: quantityUnit(body.quantityUnit),
    indicativePriceMinor: body.indicativePriceMinor == null || body.indicativePriceMinor === "" ? null : minorUnits(body.indicativePriceMinor,"precio indicativo",{allowZero:true}),
    currency: currencyCode(body.currency),
    producedOn,harvestOn,bestBefore,
    stateCode: body.stateCode == null || body.stateCode === "" ? null : stateCode(body.stateCode),
    municipalityCode: municipalityCode(body.municipalityCode,"código municipal"),
    municipalityName: optionalText(body.municipalityName,"municipio",100),
    attributes: safeJsonObject(body.attributes,"atributos"),
    certifications: certificationList(body.certifications),
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

export function parseCase(body) {
  const types = ["government_support","water_rights","energy","insurance","climate_loss","crop_health","animal_health","movement_compliance","finance","commercial","input_supply","labor","security","machinery","other"];
  const priorities = ["low","normal","high","critical"];
  const linkedTypes = ["production_unit","production_cycle","production_lot","supply_offer","demand","order","document"];
  const linkedEntityType = body.linkedEntityType == null || body.linkedEntityType === "" ? null : enumValue(body.linkedEntityType,linkedTypes,"linked_entity_type");
  const linkedEntityId = body.linkedEntityId == null || body.linkedEntityId === "" ? null : requiredUuid(body.linkedEntityId,"referencia vinculada");
  if (Boolean(linkedEntityType)!==Boolean(linkedEntityId)) throw new AgroInputError("LINK_REFERENCE_INCOMPLETE","El tipo y el UUID de la referencia deben enviarse juntos.");
  return {
    caseType: enumValue(body.caseType,types,"case_type"),
    title: requiredText(body.title,"asunto",180),
    description: optionalText(body.description,"descripción",4000) || "",
    priority: enumValue(body.priority,priorities,"priority","normal"),
    dueAt: isoTimestamp(body.dueAt,"vencimiento"),
    workflowCode: optionalText(body.workflowCode,"flujo",100),
    linkedEntityType,linkedEntityId,
    idempotencyKey: idempotencyKey(body.idempotencyKey),
    metadata: safeJsonObject(body.metadata,"metadatos")
  };
}


function parseSupplierEvidence(value,field,{requireHash=false}={}){
 const items=value==null?[]:value;
 if(!Array.isArray(items)||items.length>20)throw new AgroInputError("INVALID_EVIDENCE","La evidencia debe ser una lista de hasta 20 referencias.");
 return items.map((item,index)=>{
  if(!isRecord(item))throw new AgroInputError("INVALID_EVIDENCE","Cada evidencia debe ser un objeto.");
  const kind=requiredText(item.kind,field+" tipo "+(index+1),40);
  const reference=requiredText(item.reference,field+" referencia "+(index+1),500);
  let parsed;
  try{parsed=new URL(reference);}catch{parsed=null;}
  if(!parsed||parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.hash)
   throw new AgroInputError("INVALID_EVIDENCE_REFERENCE","La evidencia debe usar HTTPS, sin credenciales ni fragmentos.");
  let sha256=null;
  if(item.sha256!=null&&item.sha256!==""){
   if(typeof item.sha256!=="string"||!/^[0-9a-f]{64}$/i.test(item.sha256))
    throw new AgroInputError("INVALID_HASH","El SHA-256 de la evidencia debe contener 64 caracteres hexadecimales.");
   sha256=item.sha256.toLowerCase();
  }
  if(requireHash&&!sha256)throw new AgroInputError("EVIDENCE_HASH_REQUIRED","La verificación requiere evidencia con hash SHA-256.");
  return {kind,reference,sha256};
 });
}
const httpsReference=(value,field)=>{
 const reference=requiredText(value,field,500);
 let parsed;
 try{parsed=new URL(reference);}catch{parsed=null;}
 if(!parsed||parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.hash)
  throw new AgroInputError("INVALID_EVIDENCE_REFERENCE","La referencia de aprobación debe usar HTTPS, sin credenciales ni fragmentos.");
 return reference;
};

export function parseSourcingSpecification(body){
 const categories=["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];
 const deliveryFrom=isoDate(body.deliveryFrom,"inicio de entrega",{optional:false});
 const deliveryUntil=isoDate(body.deliveryUntil,"fin de entrega",{optional:false});
 if(deliveryUntil<deliveryFrom)throw new AgroInputError("INVALID_DATE_RANGE","La fecha final no puede preceder a la inicial.");
 if(body.allowPartial!=null&&typeof body.allowPartial!=="boolean")
  throw new AgroInputError("INVALID_BOOLEAN","allowPartial debe ser booleano.");
 const targetUnitPriceMinor=body.targetUnitPriceMinor==null||body.targetUnitPriceMinor===""?null:minorUnits(body.targetUnitPriceMinor,"precio objetivo",{allowZero:true});
 const expectedVersion=body.expectedVersion==null?0:Number(body.expectedVersion);
 if(!Number.isInteger(expectedVersion)||expectedVersion<0)
  throw new AgroInputError("VERSION_REQUIRED","La versión esperada debe ser un entero igual o mayor que cero.");
 return {
  productCategory:enumValue(body.productCategory,categories,"categoría del producto"),
  productName:requiredText(body.productName,"producto requerido",180),
  productCode:optionalText(body.productCode,"código del producto",80),
  gradeOrStandard:optionalText(body.gradeOrStandard,"grado o estándar",180),
  variety:optionalText(body.variety,"variedad o especificación",120),
  requestedQuantity:positiveNumber(body.requestedQuantity,"cantidad requerida"),
  quantityUnit:quantityUnit(body.quantityUnit),
  currency:currencyCode(body.currency),
  packaging:optionalText(body.packaging,"presentación o empaque",120),
  allowPartial:body.allowPartial??false,
  destinationStateCode:stateCode(body.destinationStateCode),
  destinationDescription:requiredText(body.destinationDescription,"destino de entrega",240),
  deliveryFrom,deliveryUntil,targetUnitPriceMinor,
  qualityRequirements:optionalText(body.qualityRequirements,"estándar/calidad requerida",1000),
  documentRequirements:optionalText(body.documentRequirements,"documentos requeridos",1000),
  notes:optionalText(body.notes,"notas de compra",2000),
  expectedVersion,
  idempotencyKey:idempotencyKey(body.idempotencyKey)
 };
}

export function parseSupplierQuote(body){
 const deliveryFrom=isoDate(body.deliveryFrom,"inicio de entrega");
 const deliveryUntil=isoDate(body.deliveryUntil,"fin de entrega");
 if(deliveryFrom&&deliveryUntil&&deliveryUntil<deliveryFrom)
  throw new AgroInputError("INVALID_DATE_RANGE","La fecha final de entrega no puede preceder a la inicial.");
 const leadTimeDays=body.leadTimeDays==null||body.leadTimeDays===""?null:Number(body.leadTimeDays);
 if(leadTimeDays!==null&&(!Number.isInteger(leadTimeDays)||leadTimeDays<0||leadTimeDays>3650))
  throw new AgroInputError("INVALID_LEAD_TIME","El plazo de entrega debe ser un número entero de días entre 0 y 3650.");
 const minimumQuantity=body.minimumQuantity==null||body.minimumQuantity===""?null:positiveNumber(body.minimumQuantity,"cantidad mínima");
 const freightMinor=body.freightMinor==null||body.freightMinor===""?null:minorUnits(body.freightMinor,"flete",{allowZero:true});
 const otherCostsMinor=body.otherCostsMinor==null||body.otherCostsMinor===""?null:minorUnits(body.otherCostsMinor,"otros cargos",{allowZero:true});
 return {
  outreachId:body.outreachId==null||body.outreachId===""?null:(()=>{if(!isUuid(body.outreachId))throw new AgroInputError("INVALID_RFQ_ID","El RFQ de origen no tiene un identificador válido.");return body.outreachId;})(),
  supplierName:requiredText(body.supplierName,"proveedor",180),
  sourceType:enumValue(body.sourceType,["producer_network","referral","direct_outreach","supplier_submission","other"],"origen del proveedor","direct_outreach"),
  supplierContact:optionalText(body.supplierContact,"contacto del proveedor",240),
  productCategory:enumValue(body.productCategory,["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"],"categoría del producto"),
  productName:requiredText(body.productName,"producto cotizado",180),
  productCode:optionalText(body.productCode,"código de producto",80),
  gradeOrStandard:optionalText(body.gradeOrStandard,"grado o estándar",180),
  variety:optionalText(body.variety,"variedad",120),
  quantity:positiveNumber(body.quantity,"cantidad cotizada"),
  quantityUnit:quantityUnit(body.quantityUnit),
  unitPriceMinor:minorUnits(body.unitPriceMinor,"precio unitario"),
  currency:currencyCode(body.currency),
  packaging:optionalText(body.packaging,"presentación o empaque",120),
  minimumQuantity,
  freightMinor,otherCostsMinor,leadTimeDays,
  deliveryFrom,deliveryUntil,
  deliveryDestinationConfirmed:(()=>{
   if(typeof body.deliveryDestinationConfirmed!=="boolean")throw new AgroInputError("DESTINATION_CONFIRMATION_REQUIRED","Confirma si el proveedor entrega en el destino solicitado.");
   return body.deliveryDestinationConfirmed;
  })(),
  quoteValidUntil:isoDate(body.quoteValidUntil,"vigencia de cotización"),
  notes:optionalText(body.notes,"notas",2000),
  evidence:parseSupplierEvidence(body.evidence,"cotización"),
  idempotencyKey:idempotencyKey(body.idempotencyKey)
 };
}
export function parseSupplierOutreach(body){
 const supplierName=requiredText(body.supplierName,"proveedor",180);
 const supplierContact=requiredText(body.supplierContact,"contacto del proveedor",240);
 const contactChannel=enumValue(body.contactChannel,["email","phone","whatsapp","portal","in_person","other"],"canal de contacto");
 if(contactChannel==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supplierContact))
  throw new AgroInputError("INVALID_SUPPLIER_EMAIL","El correo del proveedor no tiene un formato válido.");
 if(["phone","whatsapp"].includes(contactChannel)&&! /^\+?[0-9][0-9()\s.-]{6,30}$/.test(supplierContact))
  throw new AgroInputError("INVALID_SUPPLIER_PHONE","El teléfono del proveedor no tiene un formato válido.");
 const responseDueAt=isoTimestamp(body.responseDueAt,"fecha límite de respuesta",{optional:false});
 if(Date.parse(responseDueAt)<=Date.now())throw new AgroInputError("INVALID_RESPONSE_DEADLINE","La fecha límite de respuesta debe estar en el futuro.");
 return {supplierName,supplierContact,contactChannel,responseDueAt,notes:requiredText(body.notes,"resumen de RFQ",2000),idempotencyKey:idempotencyKey(body.idempotencyKey)};
}
export function parseSupplierOutreachTransition(body){
 const outreachStatus=enumValue(body.outreachStatus,["sent","responded","declined","no_response","cancelled"],"estado de RFQ");
 const transitionNotes=requiredText(body.transitionNotes,"nota de transición",2000);
 const messageReference=body.messageReference==null||body.messageReference===""?null:httpsReference(body.messageReference,"referencia de envío/respuesta");
 const expectedVersion=Number(body.expectedVersion);
 if(!Number.isInteger(expectedVersion)||expectedVersion<1)throw new AgroInputError("VERSION_REQUIRED","Se requiere la versión actual del registro RFQ.");
 return {outreachStatus,transitionNotes,messageReference,expectedVersion};
}

export function parseSupplierVerification(body){
 const verificationStatus=enumValue(body.verificationStatus,["under_review","verified","rejected"],"estado de verificación");
 const verificationNotes=requiredText(body.verificationNotes,"notas de verificación",2000);
 const evidence=parseSupplierEvidence(body.evidence,"verificación",{requireHash:verificationStatus==="verified"});
 if(verificationStatus==="verified"&&!evidence.length)
  throw new AgroInputError("VERIFICATION_EVIDENCE_REQUIRED","No se puede verificar un proveedor sin evidencia documentada y su hash.");
 const expectedVersion=Number(body.expectedVersion);
 if(!Number.isInteger(expectedVersion)||expectedVersion<1)
  throw new AgroInputError("VERSION_REQUIRED","Se requiere la versión actual de la cotización.");
 return {verificationStatus,verificationNotes,evidence,expectedVersion};
}
export function parseSupplierAvailabilityCheck(body){
 const availabilityStatus=enumValue(body.availabilityStatus,["confirmed","unavailable"],"disponibilidad");
 const availabilityNotes=requiredText(body.availabilityNotes,"notas de disponibilidad",2000);
 const availabilityQuantity=availabilityStatus==="confirmed"?positiveNumber(body.availabilityQuantity,"volumen confirmado"):null;
 const evidence=parseSupplierEvidence(body.evidence,"confirmación de disponibilidad",{requireHash:availabilityStatus==="confirmed"});
 if(availabilityStatus==="confirmed"&&!evidence.length)
  throw new AgroInputError("AVAILABILITY_EVIDENCE_REQUIRED","Confirmar disponibilidad requiere evidencia HTTPS con SHA-256.");
 const expectedVersion=Number(body.expectedVersion);
 if(!Number.isInteger(expectedVersion)||expectedVersion<1)
  throw new AgroInputError("VERSION_REQUIRED","Se requiere la versión actual de la cotización.");
 return {availabilityStatus,availabilityQuantity,availabilityNotes,evidence,expectedVersion};
}

export function parseSupplierQuoteDecision(body){
 const comparisonStatus=enumValue(body.comparisonStatus,["shortlisted","selected","rejected"],"decisión de comparación");
 const buyerApprovalReference=body.buyerApprovalReference==null||body.buyerApprovalReference===""?null:httpsReference(body.buyerApprovalReference,"aprobación del comprador");
 if(comparisonStatus==="selected"&&!buyerApprovalReference)
  throw new AgroInputError("BUYER_APPROVAL_REQUIRED","Seleccionar una cotización requiere la referencia HTTPS de la aprobación escrita del comprador.");
 const expectedVersion=Number(body.expectedVersion);
 if(!Number.isInteger(expectedVersion)||expectedVersion<1)
  throw new AgroInputError("VERSION_REQUIRED","Se requiere la versión actual de la cotización.");
 return {comparisonStatus,buyerApprovalReference,expectedVersion};
}

export function parseTask(body) {
  if (body.status != null && body.status !== "pending") {
    throw new AgroInputError("INVALID_INITIAL_TASK_STATUS","Una tarea nueva siempre empieza pendiente; usa la ruta de actualización para cambiar su estado.");
  }
  if (body.required != null && typeof body.required !== "boolean") {
    throw new AgroInputError("INVALID_REQUIRED_FLAG","El campo required debe ser booleano.");
  }
  const dependencies = body.dependsOn == null ? [] : body.dependsOn;
  if (!Array.isArray(dependencies) || dependencies.length>20 || !dependencies.every(isUuid) ||
      new Set(dependencies).size!==dependencies.length) {
    throw new AgroInputError("INVALID_TASK_DEPENDENCIES","Las dependencias deben ser hasta 20 UUID únicos.");
  }
  const sortOrder = body.sortOrder == null ? 100 : body.sortOrder;
  if (!Number.isInteger(sortOrder) || sortOrder<0 || sortOrder>100000) {
    throw new AgroInputError("INVALID_SORT_ORDER","El orden debe ser un entero entre 0 y 100000.");
  }
  return {
    title: requiredText(body.title,"tarea",180),
    description: optionalText(body.description,"descripción",2000) || "",
    dueAt: isoTimestamp(body.dueAt,"vencimiento"),
    status:"pending",
    required: body.required ?? true,
    sortOrder,
    dependsOn: dependencies
  };
}

export function parseDocument(body) {
  const mode = enumValue(body.storageMode,["not_attached","external_reference"],"storage_mode","not_attached");
  if (mode!=="not_attached" || body.storageRef) {
    throw new AgroInputError("DOCUMENT_STORAGE_NOT_CONFIGURED","El almacenamiento privado de archivos aún no está conectado. No se aceptan enlaces externos porque no se puede verificar su privacidad.");
  }
  const linkedEntityType = body.linkedEntityType == null || body.linkedEntityType === "" ? null :
    enumValue(body.linkedEntityType,["case","production_unit","production_cycle","production_lot","supply_offer","order"],"linked_entity_type");
  const linkedEntityId = body.linkedEntityId == null || body.linkedEntityId === "" ? null : requiredUuid(body.linkedEntityId,"registro relacionado");
  if (Boolean(linkedEntityType)!==Boolean(linkedEntityId)) throw new AgroInputError("LINK_REFERENCE_INCOMPLETE","El tipo y el UUID del registro relacionado deben enviarse juntos.");
  const issuedAt = isoDate(body.issuedAt,"emisión");
  const expiresAt = isoDate(body.expiresAt,"vencimiento");
  if (issuedAt && expiresAt && expiresAt < issuedAt) throw new AgroInputError("INVALID_DATE_RANGE","El vencimiento no puede preceder a la emisión.");
  const sha = body.sha256 == null || body.sha256 === "" ? null : requiredText(body.sha256,"hash SHA-256",64).toLowerCase();
  if (sha && !/^[0-9a-f]{64}$/.test(sha)) throw new AgroInputError("INVALID_HASH","El hash SHA-256 debe contener 64 caracteres hexadecimales.");
  return {
    documentType: requiredText(body.documentType,"tipo de documento",80),
    fileName: requiredText(body.fileName,"nombre de archivo",240),
    mimeType: optionalText(body.mimeType,"tipo MIME",120),
    byteSize: body.byteSize == null || body.byteSize === "" ? null : minorUnits(body.byteSize,"tamaño del archivo",{allowZero:true}),
    issuer: optionalText(body.issuer,"emisor",180),
    documentNumber: optionalText(body.documentNumber,"folio documental",120),
    issuedAt,expiresAt,
    storageMode:"not_attached",storageRef:null,sha256:sha,
    linkedEntityType,linkedEntityId,
    metadata:safeJsonObject(body.metadata,"metadatos"),
    idempotencyKey:idempotencyKey(body.idempotencyKey)
  };
}

export function parseCost(body) {
  const types = ["seed","fertilizer","crop_protection","feed","veterinary","labor","machinery","fuel","electricity","water","irrigation","packaging","storage","transport","rent","insurance","finance","repair","other"];
  const productionUnitId = body.productionUnitId == null || body.productionUnitId === "" ? null : requiredUuid(body.productionUnitId,"unidad productiva");
  const productionCycleId = body.productionCycleId == null || body.productionCycleId === "" ? null : requiredUuid(body.productionCycleId,"ciclo");
  const productionLotId = body.productionLotId == null || body.productionLotId === "" ? null : requiredUuid(body.productionLotId,"lote");
  const quantity = body.quantity == null || body.quantity === "" ? null : positiveNumber(body.quantity,"cantidad",{allowZero:true});
  const quantityUnitValue = body.quantityUnit == null || body.quantityUnit === "" ? null : quantityUnit(body.quantityUnit);
  if ((quantity == null)!==(quantityUnitValue == null)) throw new AgroInputError("QUANTITY_UNIT_REQUIRED","La cantidad y su unidad deben capturarse juntas.");
  if ((productionCycleId || productionLotId) && !productionUnitId) {
    throw new AgroInputError("COST_UNIT_REQUIRED","Asocia primero el gasto a una unidad productiva cuando selecciones un ciclo o lote.");
  }
  if (productionCycleId && productionLotId) throw new AgroInputError("COST_LINK_CONFLICT","Selecciona un ciclo o un lote, no ambos en la misma partida.");
  return {
    expenseType: enumValue(body.expenseType,types,"expense_type"),
    description: requiredText(body.description,"concepto",240),
    amountMinor: minorUnits(body.amountMinor,"importe"),
    currency: currencyCode(body.currency),
    quantity,
    quantityUnit: quantityUnitValue,
    productionUnitId,productionCycleId,productionLotId,
    supplierName: optionalText(body.supplierName,"proveedor",180),
    invoiceReference: optionalText(body.invoiceReference,"factura",120),
    occurredAt: isoDate(body.occurredAt,"fecha del gasto",{optional:false}),
    documentId: body.documentId == null || body.documentId === "" ? null : requiredUuid(body.documentId,"documento"),
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

export function parseLoss(body) {
  const types = ["weather","drought","flood","pest","disease","mortality","spoilage","storage","transport","quality_rejection","theft","handling","other"];
  const occurredAt = isoTimestamp(body.occurredAt,"fecha y hora de la pérdida",{optional:false});
  if (new Date(occurredAt).valueOf() > Date.now()+60_000) throw new AgroInputError("FUTURE_LOSS_EVENT","Una pérdida no puede registrarse con fecha futura.");
  const evidence = body.evidence == null ? [] : body.evidence;
  if (!Array.isArray(evidence) || evidence.length>20) throw new AgroInputError("INVALID_EVIDENCE","La evidencia debe ser una lista de hasta 20 referencias.");
  return {
    productionLotId: requiredUuid(body.productionLotId,"lote"),
    eventType: enumValue(body.eventType,types,"event_type"),
    quantity: positiveNumber(body.quantity,"cantidad afectada"),
    quantityUnit: quantityUnit(body.quantityUnit),
    estimatedValueMinor: body.estimatedValueMinor == null || body.estimatedValueMinor === "" ? null : minorUnits(body.estimatedValueMinor,"valor estimado",{allowZero:true}),
    currency: currencyCode(body.currency),
    rootCause: optionalText(body.rootCause,"causa",1000),
    correctiveAction: optionalText(body.correctiveAction,"acción correctiva",1000),
    occurredAt,
    evidence: evidence.map((item,i)=>isRecord(item)?{
      kind:requiredText(item.kind,"tipo de evidencia "+(i+1),40),
      reference:requiredText(item.reference,"referencia de evidencia "+(i+1),500)
    }:(()=>{throw new AgroInputError("INVALID_EVIDENCE","Cada evidencia debe contener tipo y referencia.");})()),
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

export function parseQualityCheck(body) {
  const status = enumValue(body.status,["passed","failed","conditional"],"quality_status");
  const evidence = body.evidence;
  if (!Array.isArray(evidence) || evidence.length<1 || evidence.length>30) {
    throw new AgroInputError("QUALITY_EVIDENCE_REQUIRED","Una inspección debe incluir al menos una referencia de evidencia.");
  }
  return {
    productionLotId: requiredUuid(body.productionLotId,"lote"),
    status,
    checkType: requiredText(body.checkType,"tipo de inspección",80),
    method: requiredText(body.method,"método de inspección",160),
    results: safeJsonObject(body.results,"resultados"),
    evidence: evidence.map((item,i)=>{
      if(!isRecord(item))throw new AgroInputError("INVALID_EVIDENCE","Cada evidencia debe ser un objeto.");
      return {
        kind:requiredText(item.kind,"tipo de evidencia "+(i+1),40),
        reference:(()=>{const ref=requiredText(item.reference,"referencia de evidencia "+(i+1),500);let parsed;try{parsed=new URL(ref);}catch{parsed=null;}if(!parsed||parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.hash)throw new AgroInputError("INVALID_EVIDENCE_REFERENCE","La evidencia debe usar HTTPS, sin credenciales ni fragmentos.");return ref;})(),
        sha256:item.sha256==null?null:(/^[0-9a-f]{64}$/i.test(item.sha256)?item.sha256.toLowerCase():(()=>{throw new AgroInputError("INVALID_HASH","El hash de la evidencia no es válido.");})())
      };
    }),
    notes: optionalText(body.notes,"notas",1200),
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

export function parseDemand(body) {
  const categories = ["crop","livestock","dairy","eggs","honey","aquaculture","processed","inputs","feed","other"];
  const deliveryFrom = isoDate(body.deliveryFrom,"entrega desde");
  const deliveryUntil = isoDate(body.deliveryUntil,"entrega hasta");
  if (deliveryFrom && deliveryUntil && deliveryUntil<deliveryFrom) throw new AgroInputError("INVALID_DATE_RANGE","La fecha final de entrega no puede preceder a la inicial.");
  return {
    productCategory: enumValue(body.productCategory,categories,"product_category"),
    productCode: optionalText(body.productCode,"código de producto",80),
    productName: requiredText(body.productName,"producto",180),
    quantityRequested: positiveNumber(body.quantityRequested,"cantidad requerida"),
    quantityUnit: quantityUnit(body.quantityUnit),
    targetPriceMinor: body.targetPriceMinor == null || body.targetPriceMinor === "" ? null : minorUnits(body.targetPriceMinor,"precio objetivo",{allowZero:true}),
    currency: currencyCode(body.currency),
    destinationStateCode: stateCode(body.destinationStateCode),
    destinationMunicipalityCode: municipalityCode(body.destinationMunicipalityCode,"código municipal destino"),
    destinationMunicipalityName: optionalText(body.destinationMunicipalityName,"municipio destino",100),
    deliveryFrom,deliveryUntil,
    visibility: enumValue(body.visibility,["private","public"],"visibility","private"),
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

export function parseOffer(body) {
  const deliveryFrom = isoDate(body.deliveryFrom,"entrega desde");
  const deliveryUntil = isoDate(body.deliveryUntil,"entrega hasta");
  if (deliveryFrom && deliveryUntil && deliveryUntil<deliveryFrom) throw new AgroInputError("INVALID_DATE_RANGE","La fecha final de entrega no puede preceder a la inicial.");
  const quantityOffered = positiveNumber(body.quantityOffered,"cantidad ofrecida");
  const minimumQuantity = positiveNumber(body.minimumQuantity,"cantidad mínima");
  if (minimumQuantity>quantityOffered) throw new AgroInputError("INVALID_MINIMUM_QUANTITY","La cantidad mínima no puede superar la cantidad ofrecida.");
  return {
    productionLotId: requiredUuid(body.productionLotId,"lote"),
    quantityOffered,minimumQuantity,
    priceMinor: minorUnits(body.priceMinor,"precio",{allowZero:true}),
    currency: currencyCode(body.currency),
    deliveryFrom,deliveryUntil,
    idempotencyKey: idempotencyKey(body.idempotencyKey)
  };
}

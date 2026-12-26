import {
  AgroInputError,parseProductionUnit,parseProductionCycle,parseProductionLot,
  parseCase,parseDocument,parseCost,parseLoss,parseDemand,parseOffer,
  parseQualityCheck,parseSupplierQuote,isoDate,normalizeProductName
} from "./domain.mjs";

export const INTELLIGENCE_VERSION = "agro-rules-1.0.0";
const RULE_DEFINITIONS = Object.freeze([
  ["ID-001","Identidad","Cada registro se vincula a organización, ubicación y autor autenticados.","block"],
  ["ID-002","Identidad","Los códigos de unidad productiva y lote no pueden duplicarse dentro de su organización y ubicación.","block"],
  ["SRC-001","Procedencia","Cada captura conserva quién la registró, cuándo y mediante qué canal.","block"],
  ["SRC-002","Procedencia","Una declaración del productor no equivale a un documento oficial verificado.","review"],
  ["QTY-001","Cantidades","Las cantidades deben ser numéricas y positivas, salvo operaciones que admitan cero.","block"],
  ["QTY-002","Cantidades","Los decimales no pueden superar la precisión realmente almacenada.","block"],
  ["QTY-003","Cantidades","La unidad debe ser explícita y homogénea entre ciclo, lote, oferta, demanda y pedido.","block"],
  ["QTY-004","Cantidades","No se convierten costales, cajas, bultos o pacas sin definir su equivalencia.","review"],
  ["STK-001","Inventario","Disponible + reservado + vendido + perdido nunca supera lo producido.","block"],
  ["STK-002","Inventario","Una merma descuenta el inventario disponible en la misma transacción.","block"],
  ["STK-003","Inventario","Una oferta no puede exceder el inventario no reservado del lote.","block"],
  ["STK-004","Inventario","Una reserva concurrente no puede vender dos veces la misma cantidad.","block"],
  ["DATE-001","Fechas","Las fechas deben existir y usar formatos admitidos.","block"],
  ["DATE-002","Fechas","Producción, cosecha, caducidad y entrega deben respetar su secuencia.","block"],
  ["DATE-003","Fechas","Una observación ocurrida no puede fecharse en el futuro.","block"],
  ["GEO-001","Geografía","El estado debe pertenecer al catálogo de las 32 entidades federativas.","block"],
  ["GEO-002","Geografía","Código y nombre de estado/municipio no pueden contradecirse.","block"],
  ["GEO-003","Geografía","El origen del lote se hereda de la unidad productiva, no del texto libre.","block"],
  ["PROD-001","Producción","La categoría debe ser compatible con el sistema productivo.","block"],
  ["PROD-002","Producción","Un ciclo y su lote deben pertenecer a la misma unidad productiva.","block"],
  ["PROD-003","Producción","Unidades, ciclos y lotes inactivos no reciben operaciones nuevas.","block"],
  ["LOSS-001","Mermas","La cantidad perdida no puede exceder la existencia disponible.","block"],
  ["LOSS-002","Mermas","Una clave de idempotencia no puede generar dos eventos de pérdida.","block"],
  ["COST-001","Costos","Los importes se almacenan en unidades monetarias menores enteras.","block"],
  ["COST-002","Costos","Un costo vinculado a ciclo/lote también identifica su unidad productiva.","block"],
  ["COST-003","Costos","Reintentar una captura no duplica un gasto.","block"],
  ["DOC-001","Documentos","Un metadato o URL no demuestra que un archivo exista, sea privado o auténtico.","review"],
  ["DOC-002","Documentos","Un documento requiere archivo, hash y emisor comprobables para marcarse verificado.","block"],
  ["QUAL-001","Calidad","No se publica una oferta sin inspección aprobada, evidencia y lote vigente.","block"],
  ["QUAL-002","Calidad","Una inspección fallida o condicional no se transforma en aprobada por texto libre.","block"],
  ["B2B-001","Comercial","Una coincidencia requiere producto y unidad compatibles; categoría sola no basta.","block"],
  ["B2B-002","Comercial","No se permite auto-compraventa dentro de la misma organización.","block"],
  ["B2B-003","Comercial","Precio, moneda, cantidad, mínimo y vigencia se comprueban al reservar.","block"],
  ["B2B-004","Comercial","Pedido, reserva e inventario se actualizan atómicamente.","block"],
  ["B2B-005","Comercial","Rechazo libera reserva y recepción confirma venta una sola vez.","block"],
  ["ANM-001","Pecuaria","Cada animal requiere identificador único, especie, ubicación, fecha y autor.","block"],
  ["ANM-002","Pecuaria","Nacimiento, pesaje, reproducción, movimiento y muerte siguen cronología válida.","block"],
  ["ANM-003","Pecuaria","Un movimiento necesita origen, destino, fecha, identificador y soporte aplicable.","block"],
  ["ANM-004","Pecuaria","No se infieren raza, edad, peso, sexo ni estatus sanitario sin evidencia.","review"],
  ["TRACE-001","Trazabilidad","Cada evento relaciona lote, evento, fecha, ubicación y responsable.","block"],
  ["TRACE-002","Trazabilidad","Los lotes de entrada/salida conservan vínculos al transformar producto.","block"],
  ["ENV-001","Sensores","Una observación incluye fuente, variable, valor, unidad, ubicación y timestamp.","block"],
  ["ENV-002","Sensores","Un pronóstico nunca se registra como medición observada.","block"],
  ["ENV-003","Sensores","Datos satelitales/climáticos sin fecha, resolución, cobertura o fuente no son verificables.","review"],
  ["ML-001","Modelos","Una predicción requiere versión, variables, ventana, horizonte y fecha de ejecución.","block"],
  ["ML-002","Modelos","Toda predicción presenta incertidumbre, validación y límites de aplicabilidad.","block"],
  ["ML-003","Modelos","Una sugerencia predictiva nunca modifica inventario, tratamientos o pedidos automáticamente.","block"],
  ["GOV-001","Trámites","La elegibilidad o permiso solo la confirma la autoridad competente.","block"],
  ["GOV-002","Trámites","Plantillas normativas validan jurisdicción, vigencia, convocatoria y fuente oficial.","block"],
  ["SEC-001","Seguridad","Organización y ubicación provienen de la sesión, nunca del texto del usuario.","block"],
  ["SEC-002","Seguridad","Una clave de idempotencia reutilizada con otro contenido se rechaza.","block"],
  ["SEC-003","Seguridad","Un dato ambiguo o faltante no se completa con una conjetura generativa.","block"]
]);
const ENFORCED_RULE_CODES = new Set([
 "ID-001","ID-002","SRC-001","QTY-001","QTY-002","QTY-003",
 "STK-001","STK-002","STK-003","STK-004","DATE-001","DATE-002","DATE-003",
 "GEO-001","GEO-002","GEO-003","PROD-001","PROD-002","PROD-003",
 "LOSS-001","LOSS-002","COST-001","COST-002","COST-003","QUAL-002",
 "B2B-001","B2B-002","B2B-003","B2B-004","B2B-005","SEC-001","SEC-002","SEC-003"
]);
const ADVISORY_RULE_CODES = new Set([
 "SRC-002","QTY-004","DOC-001","QUAL-001","GOV-001","GOV-002"
]);
export const AGRO_RULES = Object.freeze(RULE_DEFINITIONS.map(
 ([code,domain,description,severity])=>Object.freeze({
  code,domain,description,severity,
  executionStatus:ENFORCED_RULE_CODES.has(code)?"enforced":
   ADVISORY_RULE_CODES.has(code)?"advisory":"planned"
 })
));

const UNIT_ALIASES = Object.freeze({
  kg:["kg","kilo","kilos","kilogramo","kilogramos"],
  g:["g","gr","gramo","gramos"],
  t:["t","ton","tonelada","toneladas"],
  l:["l","lt","litro","litros"],
  ml:["ml","mililitro","mililitros"],
  head:["cabeza","cabezas","animal","animales"],
  piece:["pieza","piezas","unidad","unidades"],
  box:["caja","cajas"],
  sack:["costal","costales","bulto","bultos"],
  bale:["paca","pacas"],
  ha:["ha","hectárea","hectáreas"],
  m2:["m2","metro cuadrado","metros cuadrados"]
});
const UNIT_MAP = new Map(Object.entries(UNIT_ALIASES).flatMap(([canonical,aliases])=>aliases.map(alias=>[normalizeProductName(alias),canonical])));
const PRODUCT_TERMS = Object.freeze([
  [/ma[ií]z|elote/i,{productName:"Maíz",productCategory:"crop"}],
  [/frijol/i,{productName:"Frijol",productCategory:"crop"}],
  [/trigo/i,{productName:"Trigo",productCategory:"crop"}],
  [/sorgo/i,{productName:"Sorgo",productCategory:"crop"}],
  [/alfalfa/i,{productName:"Alfalfa",productCategory:"crop"}],
  [/tomate|jitomate/i,{productName:"Tomate",productCategory:"crop"}],
  [/chile/i,{productName:"Chile",productCategory:"crop"}],
  [/aguacate/i,{productName:"Aguacate",productCategory:"crop"}],
  [/mango/i,{productName:"Mango",productCategory:"crop"}],
  [/lim[oó]n/i,{productName:"Limón",productCategory:"crop"}],
  [/cebolla/i,{productName:"Cebolla",productCategory:"crop"}],
  [/papa\b/i,{productName:"Papa",productCategory:"crop"}],
  [/naranja/i,{productName:"Naranja",productCategory:"crop"}],
  [/manzana/i,{productName:"Manzana",productCategory:"crop"}],
  [/café|cafe/i,{productName:"Café",productCategory:"crop"}],
  [/leche/i,{productName:"Leche",productCategory:"dairy"}],
  [/huevo|huevos/i,{productName:"Huevo",productCategory:"eggs"}],
  [/miel/i,{productName:"Miel",productCategory:"honey"}],
  [/ganado bovino|bovino|vaca|vacas|reses|novillo|becerro/i,{productName:"Ganado bovino",productCategory:"livestock"}],
  [/cerdo|cerdos|porcino/i,{productName:"Ganado porcino",productCategory:"livestock"}],
  [/oveja|ovino/i,{productName:"Ganado ovino",productCategory:"livestock"}],
  [/cabra|caprino/i,{productName:"Ganado caprino",productCategory:"livestock"}],
  [/pollo|gallina|aves de corral/i,{productName:"Aves de corral",productCategory:"livestock"}],
  [/tilapia/i,{productName:"Tilapia",productCategory:"aquaculture"}]
]);
const REQUIRED = Object.freeze({
  production_unit:["code","name","unitType","stateCode","idempotencyKey"],
  production_cycle:["productionUnitId","cycleType","productCategory","productName","startsOn","quantityUnit","idempotencyKey"],
  production_lot:["productionUnitId","lotCode","productCategory","productName","quantityProduced","quantityUnit","idempotencyKey"],
  loss:["productionLotId","eventType","quantity","quantityUnit","occurredAt","idempotencyKey"],
  cost:["expenseType","description","amountMinor","currency","occurredAt","idempotencyKey"],
  demand:["productCategory","productName","quantityRequested","quantityUnit","destinationStateCode","idempotencyKey"],
  offer:["productionLotId","quantityOffered","minimumQuantity","priceMinor","currency","idempotencyKey"],
  supplier_quote:["supplierName","sourceType","productName","quantity","quantityUnit","unitPriceMinor","currency","idempotencyKey"],
  case:["caseType","title","idempotencyKey"]
});
const localDate=(days=0)=>{
  const now=new Date(Date.now()+days*86400000);
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const get=k=>parts.find(x=>x.type===k)?.value;
  return [get("year"),get("month"),get("day")].join("-");
};
function issue(ruleCode,severity,title,message,field=null){
  return {ruleCode,severity,title,message,...(field?{field}:{})};
}
function localizedNumber(raw){
  const value=String(raw).trim().replace(/\s/g,"");
  if(!/^\d[\d.,]*$/.test(value))return {value:null,ambiguous:true};
  const commas=(value.match(/,/g)||[]).length,dots=(value.match(/\./g)||[]).length;
  if(commas&&dots){
    const decimal=value.lastIndexOf(",")>value.lastIndexOf(".")?",":".";
    const grouping=decimal===","?".":",";
    const n=Number(value.split(grouping).join("").replace(decimal,"."));
    return {value:Number.isFinite(n)?n:null,ambiguous:!Number.isFinite(n)};
  }
  if(commas||dots){
    const sep=commas?",":".",parts=value.split(sep);
    if(parts.length>2){
      if(parts.slice(1).every(x=>x.length===3))return {value:Number(parts.join("")),ambiguous:false};
      return {value:null,ambiguous:true};
    }
    if(parts[1]?.length===3)return {value:null,ambiguous:true};
    const n=Number(value.replace(sep,"."));
    return {value:Number.isFinite(n)?n:null,ambiguous:!Number.isFinite(n)};
  }
  const n=Number(value);
  return {value:Number.isFinite(n)?n:null,ambiguous:!Number.isFinite(n)};
}
function extractQuantity(text,findings){
  const aliases=Object.values(UNIT_ALIASES).flat().sort((a,b)=>b.length-a.length);
  const re=new RegExp("(?:^|\\s)(\\d[\\d.,]*)\\s*("+aliases.join("|")+")\\b","i");
  const match=text.match(re);
  if(!match){
    const generic=text.match(/(?:^|\s)(\d[\d.,]*)\s+([a-záéíóúñ]+)/i);
    if(generic&& !UNIT_MAP.has(normalizeProductName(generic[2]))){
      findings.push(issue("INT-UNIT-UNKNOWN","block","Unidad no reconocida","La unidad «"+generic[2]+"» no está homologada y no se transformará automáticamente.","quantityUnit"));
      return {quantityRaw:generic[1],unitRaw:generic[2]};
    }
    return {};
  }
  const parsed=localizedNumber(match[1]);
  if(parsed.ambiguous||parsed.value===null){
    findings.push(issue("INT-AMBIGUOUS-NUMBER","block","Cantidad ambigua","«"+match[1]+"» puede significar dos cantidades. Escríbela sin separador de miles o confirma el formato."));
    return {quantityRaw:match[1],unitRaw:match[2]};
  }
  return {quantity:parsed.value,quantityUnit:UNIT_MAP.get(normalizeProductName(match[2])),quantityRaw:match[1],unitRaw:match[2]};
}
function extractMoney(text,findings){
  const match=text.match(/(?:\$\s*)?(\d[\d.,]*)\s*(?:pesos?|mxn)\b/i);
  if(!match)return {};
  const parsed=localizedNumber(match[1]);
  if(parsed.ambiguous||parsed.value===null||parsed.value>9e12){
    findings.push(issue("INT-AMBIGUOUS-AMOUNT","block","Importe ambiguo","El importe no se convierte a centavos porque su formato no es inequívoco."));
    return {amountRaw:match[1]};
  }
  return {amountMinor:Math.round(parsed.value*100),currency:"MXN",amountRaw:match[1]};
}
function detectEntity(text){
  const t=normalizeProductName(text);
  if(/\b(merma|perdi|perdida|se echo a perder|mortandad|granizo|sequia|inundacion|plaga)\b/.test(t))return "loss";
  if(/\b(gaste|gasto|pague|pago|costo|compre|compra|factura)\b/.test(t))return "cost";
  if(/\b(ofrezco|vendo|disponible|venta|publicar oferta)\b/.test(t))return "offer";
  if(/\b(necesito|busco|requiero|demanda|solicito producto)\b/.test(t))return "demand";
  if(/\b(coseche|cosecha|produje|produccion|lote|recoleccion)\b/.test(t))return "production_lot";
  if(/\b(siembra|sembre|ciclo productivo|temporada de cultivo|engorda)\b/.test(t))return "production_cycle";
  if(/\b(rancho|parcela|unidad productiva|granja|invernadero|apiario)\b/.test(t))return "production_unit";
  if(/\b(tramite|permiso|apoyo|concesion|seguro)\b/.test(t))return "case";
  return null;
}
function detectProduct(text){
  for(const [pattern,product] of PRODUCT_TERMS)if(pattern.test(text))return {...product};
  return {};
}
function detectDate(text,findings){
  const iso=text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if(iso)return iso[1];
  if(/\bhoy\b/i.test(text))return localDate();
  if(/\bayer\b/i.test(text))return localDate(-1);
  const dmy=text.match(/\b([0-3]?\d)[/-]([0-1]?\d)[/-](20\d{2})\b/);
  if(dmy){
    const date=[dmy[3],String(dmy[2]).padStart(2,"0"),String(dmy[1]).padStart(2,"0")].join("-");
    try{return isoDate(date,"fecha");}catch{}
  }
  const ambiguous=text.match(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/);
  if(ambiguous)findings.push(issue("INT-AMBIGUOUS-DATE","block","Fecha ambigua","No se confirmó el orden día/mes/año. Usa AAAA-MM-DD o DD/MM/AAAA con año de cuatro dígitos."));
  return null;
}
function detectLossType(text){
  const t=normalizeProductName(text);
  if(/granizo|viento|helada/.test(t))return "weather";
  if(/sequia/.test(t))return "drought";
  if(/inundacion|desbordamiento/.test(t))return "flood";
  if(/plaga|insecto/.test(t))return "pest";
  if(/enfermedad|hongo|virus/.test(t))return "disease";
  if(/mortandad|murieron|muerte de/.test(t))return "mortality";
  if(/podrid|descomp|caduc/.test(t))return "spoilage";
  if(/transporte|flete/.test(t))return "transport";
  if(/almacenamiento|bodega|camara fria/.test(t))return "storage";
  if(/manejo|manipulacion/.test(t))return "handling";
  if(/robo|hurto/.test(t))return "theft";
  if(/otra causa|otro motivo/.test(t))return "other";
  return null;
}
function detectCostType(text){
  const t=normalizeProductName(text);
  if(/fertiliz|abono/.test(t))return "fertilizer";
  if(/semilla/.test(t))return "seed";
  if(/herbicida|plaguicida|fungicida|insecticida/.test(t))return "crop_protection";
  if(/alimento|forraje|concentrado/.test(t))return "feed";
  if(/veterin|vacuna|medicamento/.test(t))return "veterinary";
  if(/jornal|trabajador|mano de obra/.test(t))return "labor";
  if(/diesel|gasolina|combustible/.test(t))return "fuel";
  if(/flete|transporte/.test(t))return "transport";
  if(/agua|riego/.test(t))return "water";
  if(/luz|electricidad/.test(t))return "electricity";
  if(/otra causa|otro gasto|otros gastos/.test(t))return "other";
  return null;
}

const OPERATION_RULES = Object.freeze({
 production_unit:["ID-001","ID-002","GEO-001","GEO-002","SEC-001","SEC-002"],
 production_cycle:["ID-001","QTY-001","QTY-002","QTY-003","DATE-001","DATE-002","PROD-001","PROD-002","PROD-003","SEC-001","SEC-002"],
 production_lot:["ID-001","QTY-001","QTY-002","QTY-003","STK-001","DATE-001","DATE-002","GEO-001","GEO-002","GEO-003","PROD-002","PROD-003","SEC-001","SEC-002"],
 loss:["ID-001","QTY-001","QTY-002","QTY-003","STK-001","STK-002","DATE-001","DATE-003","LOSS-001","LOSS-002","SEC-001","SEC-002"],
 cost:["ID-001","COST-001","COST-002","COST-003","DATE-001","SEC-001","SEC-002"],
 demand:["ID-001","QTY-001","QTY-002","QTY-003","DATE-001","GEO-001","B2B-001","B2B-003","SEC-001","SEC-002"],
 offer:["ID-001","QTY-001","QTY-002","QTY-003","STK-001","STK-003","DATE-001","B2B-001","B2B-002","B2B-003","QUAL-001","SEC-001","SEC-002"],
 supplier_quote:["ID-001","SRC-001","SRC-002","QTY-001","QTY-002","QTY-003","COST-001","B2B-003","SEC-001","SEC-002","SEC-003"],
 case:["ID-001","GOV-001","GOV-002","SEC-001","SEC-002"],
 document:["ID-001","SRC-001","SRC-002","DOC-001","SEC-001","SEC-002"],
 quality_check:["ID-001","QUAL-001","QUAL-002","SEC-001","SEC-002"]
});

export function interpretProducerText(input,{targetType=null}={}){
  const findings=[];
  if(typeof input!=="string"||!input.trim())return {engineVersion:INTELLIGENCE_VERSION,entityType:targetType,status:"blocked",proposedRecord:{},missingFields:[],findings:[issue("INT-EMPTY","block","Texto vacío","Escribe una descripción.")],needsHumanConfirmation:true};
  if(input.length>3000)return {engineVersion:INTELLIGENCE_VERSION,entityType:targetType,status:"blocked",proposedRecord:{},missingFields:[],findings:[issue("INT-LENGTH","block","Texto demasiado largo","Divide la captura en operaciones independientes de hasta 3,000 caracteres.")],needsHumanConfirmation:true};
  const type=targetType||detectEntity(input);
  if(!type||!REQUIRED[type])return {engineVersion:INTELLIGENCE_VERSION,entityType:null,status:"needs_classification",proposedRecord:{},missingFields:[],findings:[issue("INT-INTENT","review","Operación no identificada","Selecciona si describes producción, merma, gasto, oferta, demanda o trámite.")],needsHumanConfirmation:true};
  const proposed={},product=detectProduct(input),quantity=extractQuantity(input,findings),date=detectDate(input,findings);
  Object.assign(proposed,product);
  if(type==="production_lot"){
    if(quantity.quantity!==undefined){proposed.quantityProduced=quantity.quantity;proposed.quantityUnit=quantity.quantityUnit;}
    if(date){proposed.producedOn=date;proposed.harvestOn=date;}
  }else if(type==="loss"){
    if(quantity.quantity!==undefined){proposed.quantity=quantity.quantity;proposed.quantityUnit=quantity.quantityUnit;}
    const loss=normalizeProductName(input);
    if(/granizo|viento|helada/.test(loss))proposed.eventType="weather";
    else if(/sequia/.test(loss))proposed.eventType="drought";
    else if(/inundacion|desbordamiento/.test(loss))proposed.eventType="flood";
    else if(/plaga|insecto/.test(loss))proposed.eventType="pest";
    else if(/enfermedad|hongo|virus/.test(loss))proposed.eventType="disease";
    else if(/mortandad|murieron|muerte de/.test(loss))proposed.eventType="mortality";
    else if(/podrid|descomp|caduc/.test(loss))proposed.eventType="spoilage";
    else if(/transporte|flete/.test(loss))proposed.eventType="transport";
    else if(/almacenamiento|bodega|camara fria/.test(loss))proposed.eventType="storage";
    else if(/manejo|manipulacion/.test(loss))proposed.eventType="handling";
    else if(/robo|hurto/.test(loss))proposed.eventType="theft";
    else if(/otra causa|otro motivo/.test(loss))proposed.eventType="other";
    if(date){
      proposed.occurredOn=date;
      findings.push(issue("INT-LOSS-TIME","review","Hora de la merma pendiente","Se reconoció la fecha, pero no se inventará una hora. Completa la fecha y hora del evento en el formato ISO 8601 con zona horaria.","occurredAt"));
    }
    if(!proposed.eventType)findings.push(issue("INT-LOSS-CAUSE","block","Causa no identificada","No se pudo clasificar la causa de la merma con seguridad. Selecciona el tipo de evento en el catálogo.","eventType"));
  }else if(type==="cost"){
    Object.assign(proposed,extractMoney(input,findings));
    const expenseType=detectCostType(input);
    if(expenseType){
      proposed.expenseType=expenseType;
      const labels={seed:"semillas",fertilizer:"fertilizante",crop_protection:"protección de cultivos",feed:"alimento o forraje",veterinary:"servicios veterinarios",labor:"mano de obra",fuel:"combustible",transport:"transporte",water:"agua",electricity:"electricidad",other:"otro concepto"};
      proposed.description="Gasto de "+labels[expenseType];
    }else{
      findings.push(issue("INT-COST-TYPE","block","Concepto del gasto no identificado","No se pudo clasificar el concepto con seguridad. Selecciónalo en el catálogo antes de registrar.","expenseType"));
    }
    if(date)proposed.occurredAt=date;
  }else if(type==="demand"){
    if(quantity.quantity!==undefined){proposed.quantityRequested=quantity.quantity;proposed.quantityUnit=quantity.quantityUnit;}
  }else if(type==="offer"){
    if(quantity.quantity!==undefined){proposed.quantityOffered=quantity.quantity;proposed.quantityUnit=quantity.quantityUnit;}
  }
  if(quantity.unitRaw&&!quantity.quantityUnit&&!findings.some(x=>x.ruleCode==="INT-UNIT-UNKNOWN"))findings.push(issue("INT-UNIT-UNKNOWN","block","Unidad no reconocida","La unidad no se encuentra en el catálogo y no se convertirá automáticamente.","quantityUnit"));
  if(["box","sack","bale"].includes(quantity.quantityUnit))findings.push(issue("QTY-004","review","Equivalencia de empaque pendiente","Se conservará la unidad comercial «"+quantity.unitRaw+"» sin convertirla a kg o toneladas. Define la equivalencia por empaque antes de consolidar comparaciones."));

  if(["production_lot","demand","offer"].includes(type)&&!product.productName)findings.push(issue("INT-PRODUCT-UNKNOWN","block","Producto no identificado","Selecciona el producto en el catálogo; no se asignó categoría por suposición.","productName"));
  const missing=REQUIRED[type].filter(key=>proposed[key]===undefined||proposed[key]===null||proposed[key]==="");
  if(missing.length)findings.push(issue("INT-MISSING-FIELDS","review","Faltan datos obligatorios","Completa: "+missing.join(", ")+". No se guardará nada todavía."));
  return {
    engineVersion:INTELLIGENCE_VERSION,entityType:type,status:findings.some(x=>x.severity==="block")?"blocked":missing.length?"needs_completion":"requires_confirmation",
    proposedRecord:proposed,extractedFields:Object.keys(proposed),missingFields:missing,findings,
    needsHumanConfirmation:true,
    disclaimer:"La interpretación es una propuesta estructurada, no una verificación de campo. Revisa cada dato y confirma antes de registrar."
  };
}
function parseWithDomain(type,data){
  switch(type){
    case "production_unit":return parseProductionUnit(data);
    case "production_cycle":return parseProductionCycle(data);
    case "production_lot":return parseProductionLot(data);
    case "loss":return parseLoss(data);
    case "cost":return parseCost(data);
    case "demand":return parseDemand(data);
    case "offer":return parseOffer(data);
    case "supplier_quote":return parseSupplierQuote(data);
    case "case":return parseCase(data);
    case "document":return parseDocument(data);
    case "quality_check":return parseQualityCheck(data);
    default:throw new Error("Tipo de operación no habilitado.");
  }
}
export function evaluateAgroRecord(type,data){
  const findings=[];
  let normalizedRecord=null;
  try{
    if(!data||typeof data!=="object"||Array.isArray(data))throw new Error("El registro debe ser un objeto.");
    normalizedRecord=parseWithDomain(type,data);
  }catch(error){
    findings.push(issue(error.code||"INVALID_RECORD","block","Dato inválido",error.message||"El registro no superó la validación."));
  }
  if(normalizedRecord){
    if(type==="production_lot"&&!normalizedRecord.stateCode)findings.push(issue("GEO-ORIGIN","review","Origen heredado","El servidor tomará estado y municipio de la unidad productiva."));
    if(type==="production_lot"&&normalizedRecord.certifications?.length)findings.push(issue("QUAL-CERTS","review","Certificaciones declaradas","Se conservan como declaraciones; no se consideran verificadas."));
    if(type==="cost"&&normalizedRecord.documentId)findings.push(issue("DOC-UNVERIFIED","review","Comprobante no verificado","La referencia no demuestra que el comprobante sea auténtico."));
    if(type==="document")findings.push(issue("DOC-METADATA-ONLY","review","Documento sin archivo","Solo se guardarán metadatos; todavía no se validará un archivo privado."));
    if(type==="case"&&normalizedRecord.workflowCode)findings.push(issue("GOV-AUTHORITY","review","Decisión de autoridad","El sistema prepara el expediente, pero no determina elegibilidad ni sustituye la resolución oficial."));
    if(type==="quality_check"&&normalizedRecord.status==="passed")findings.push(issue("QUAL-HUMAN-APPROVAL","review","Aprobación responsable","La inspección requiere responsable autorizado y evidencia verificable."));
    if(type==="supplier_quote")findings.push(issue("SRC-002","review","Proveedor y cotización declarados","La recepción de una cotización no verifica la identidad del proveedor, su capacidad ni la disponibilidad física. Mantén el estado como declarado hasta que una persona revise evidencia."));
  }
  const status=findings.some(x=>x.severity==="block")?"blocked":findings.some(x=>x.severity==="review")?"requires_review":"ready_for_confirmation";
  return {
    engineVersion:INTELLIGENCE_VERSION,ruleSetVersion:INTELLIGENCE_VERSION,entityType:type,status,
    canRegister:status==="ready_for_confirmation",requiresHumanConfirmation:true,normalizedRecord,findings,
    ruleCatalogCount:AGRO_RULES.length,
    evaluatedRuleCodes:OPERATION_RULES[type]||[],
    evaluatedRuleCount:(OPERATION_RULES[type]||[]).length,
    enforcedRuleCount:AGRO_RULES.filter(x=>x.executionStatus==="enforced").length,
    advisoryRuleCount:AGRO_RULES.filter(x=>x.executionStatus==="advisory").length,
    plannedRuleCount:AGRO_RULES.filter(x=>x.executionStatus==="planned").length,
    qualityDimensions:["completitud","validez","consistencia","unicidad","procedencia","vigencia","trazabilidad","autorización"]
  };
}

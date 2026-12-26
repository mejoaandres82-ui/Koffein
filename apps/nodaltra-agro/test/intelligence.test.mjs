import test from "node:test";
import assert from "node:assert/strict";
import {AGRO_RULES,INTELLIGENCE_VERSION,interpretProducerText,evaluateAgroRecord} from "../src/intelligence.mjs";
import { compareSupplierQuoteToSpecification } from "../src/sourcing.mjs";
import {AgroInputError,parseProductionUnit,parseProductionLot,parseLoss,parseQualityCheck,parseCost,parseDemand,parseOffer,parseSupplierQuote,parseSupplierVerification,parseSupplierQuoteDecision,parseSourcingSpecification,normalizeProductName,inegiStateCode} from "../src/domain.mjs";

const id="1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
const key="agro-test-request-0001";

test("el catálogo de reglas tiene identificadores únicos y severidades controladas",()=>{
 const codes=AGRO_RULES.map(x=>x.code);
 assert.ok(codes.length>=50);
 assert.equal(new Set(codes).size,codes.length);
 assert.ok(AGRO_RULES.every(x=>["block","review","warning","info"].includes(x.severity)));
 assert.equal(INTELLIGENCE_VERSION,"agro-rules-1.0.0");
});

test("la normalización de productos neutraliza diferencias de acentos y espacios",()=>{
 assert.equal(normalizeProductName("  MAÍZ   blanco "),"maiz blanco");
});

test("la interpretación reconoce cosecha, producto, cantidad y unidad sin guardar automáticamente",()=>{
 const result=interpretProducerText("Coseché 2 toneladas de maíz el 2026-10-01");
 assert.equal(result.entityType,"production_lot");
 assert.equal(result.proposedRecord.productName,"Maíz");
 assert.equal(result.proposedRecord.productCategory,"crop");
 assert.equal(result.proposedRecord.quantityProduced,2);
 assert.equal(result.proposedRecord.quantityUnit,"t");
 assert.equal(result.needsHumanConfirmation,true);
 assert.notEqual(result.status,"registered");
 assert.ok(result.missingFields.includes("productionUnitId"));
});

test("la interpretación bloquea separadores numéricos ambiguos",()=>{
 const result=interpretProducerText("Tuve una merma de 1,200 kg de maíz por granizo ayer");
 assert.equal(result.entityType,"loss");
 assert.equal(result.status,"blocked");
 assert.ok(result.findings.some(x=>x.ruleCode==="INT-AMBIGUOUS-NUMBER"));
 assert.equal(result.proposedRecord.quantity,undefined);
});

test("la interpretación no convierte unidades comerciales en masa",()=>{
 const result=interpretProducerText("Coseché 20 costales de frijol ayer");
 assert.equal(result.proposedRecord.quantityUnit,"sack");
 assert.ok(result.findings.some(x=>x.ruleCode==="QTY-004"&&x.severity==="review"));
});

test("una unidad desconocida impide la interpretación silenciosa",()=>{
 const result=interpretProducerText("Coseché 20 cubetas de tomate ayer");
 assert.equal(result.status,"blocked");
 assert.ok(result.findings.some(x=>x.ruleCode==="INT-UNIT-UNKNOWN"));
});

test("los gastos se interpretan en centavos y con fecha explícita",()=>{
 const result=interpretProducerText("Pagué 3500 pesos de fertilizante el 2026-11-01");
 assert.equal(result.entityType,"cost");
 assert.equal(result.proposedRecord.amountMinor,350000);
 assert.equal(result.proposedRecord.currency,"MXN");
 assert.equal(result.proposedRecord.expenseType,"fertilizer");
});

test("el importe con separador ambiguo no se convierte a centavos",()=>{
 const result=interpretProducerText("Pagué 1,200 pesos de fertilizante");
 assert.equal(result.status,"blocked");
 assert.ok(result.findings.some(x=>x.ruleCode==="INT-AMBIGUOUS-AMOUNT"));
});

test("la evaluación de lote bloquea fechas imposibles",()=>{
 const result=evaluateAgroRecord("production_lot",{
  productionUnitId:id,lotCode:"LOTE-01",productCategory:"crop",productName:"Maíz",
  quantityProduced:10,quantityUnit:"kg",harvestOn:"2026-02-30",idempotencyKey:key
 });
 assert.equal(result.status,"blocked");
 assert.ok(result.findings.some(x=>x.ruleCode==="INVALID_DATE"));
});

test("la evaluación bloquea dinero fraccionado en centavos",()=>{
 const result=evaluateAgroRecord("cost",{
  expenseType:"fertilizer",description:"Fertilizante",amountMinor:123.45,
  currency:"MXN",occurredAt:"2026-11-01",idempotencyKey:key
 });
 assert.equal(result.status,"blocked");
});

test("las unidades se homologan o se rechazan",()=>{
 assert.equal(parseCost({expenseType:"fertilizer",description:"Abono",amountMinor:12500,currency:"MXN",occurredAt:"2026-11-01",idempotencyKey:key,quantity:2,quantityUnit:"kilogramos"}).quantityUnit,"kg");
 assert.throws(()=>parseCost({expenseType:"fertilizer",description:"Abono",amountMinor:12500,currency:"MXN",occurredAt:"2026-11-01",idempotencyKey:key,quantity:2,quantityUnit:"bote"}),AgroInputError);
});

test("el catálogo de entidades federativas no acepta claves inventadas",()=>{
 assert.throws(()=>parseProductionUnit({code:"FINCA01",name:"Finca",unitType:"farm",stateCode:"MX-XYZ",idempotencyKey:key}),AgroInputError);
});

test("un lote con fecha de consumo anterior a cosecha se bloquea",()=>{
 assert.throws(()=>parseProductionLot({
  productionUnitId:id,lotCode:"L-2",productCategory:"crop",productName:"Tomate",
  quantityProduced:100,quantityUnit:"kg",harvestOn:"2026-11-02",bestBefore:"2026-11-01",idempotencyKey:key
 }),AgroInputError);
});

test("la oferta no permite cantidad mínima mayor que ofrecida",()=>{
 assert.throws(()=>parseOffer({
  productionLotId:id,quantityOffered:5,minimumQuantity:6,priceMinor:100,currency:"MXN",idempotencyKey:key
 }),AgroInputError);
});

test("la demanda conserva unidad y moneda explícitas",()=>{
 const demand=parseDemand({
  productCategory:"crop",productName:"Maíz",quantityRequested:2,quantityUnit:"toneladas",
  destinationStateCode:"MX-QRO",currency:"MXN",idempotencyKey:key
 });
 assert.equal(demand.quantityUnit,"t");
 assert.equal(demand.currency,"MXN");
});


test("la clave INEGI de la entidad es estable y el municipio exige tres dígitos",()=>{
 assert.equal(inegiStateCode("MX-QRO"),"22");
 assert.throws(()=>parseProductionUnit({
  code:"FINCA02",name:"Finca",unitType:"farm",stateCode:"MX-QRO",
  municipalityCode:"1",idempotencyKey:key
 }),AgroInputError);
});

test("superficie y unidad de área deben capturarse juntas",()=>{
 assert.throws(()=>parseProductionUnit({
  code:"FINCA03",name:"Finca",unitType:"farm",stateCode:"MX-QRO",
  productiveArea:3,idempotencyKey:key
 }),AgroInputError);
 assert.equal(parseProductionUnit({
  code:"FINCA04",name:"Finca",unitType:"farm",stateCode:"MX-QRO",
  productiveArea:3,areaUnit:"ha",idempotencyKey:key
 }).areaUnit,"ha");
});

test("una cantidad de gasto siempre requiere unidad",()=>{
 assert.throws(()=>parseCost({
  expenseType:"feed",description:"Alimento",amountMinor:10000,currency:"MXN",
  occurredAt:"2026-11-01",quantity:2,idempotencyKey:key
 }),error=>error instanceof AgroInputError&&error.code==="QUANTITY_UNIT_REQUIRED");
});

test("las mermas no aceptan una fecha por defecto",()=>{
 assert.throws(()=>parseLoss({
  productionLotId:id,eventType:"weather",quantity:10,quantityUnit:"kg",
  currency:"MXN",idempotencyKey:key
 }),error=>error instanceof AgroInputError&&error.code==="INVALID_DATE");
});

test("la evidencia de calidad exige HTTPS",()=>{
 assert.throws(()=>parseQualityCheck({
  productionLotId:id,status:"passed",checkType:"visual",method:"Inspección",
  results:{},evidence:[{kind:"photo",reference:"http://example.com/evidence.jpg"}],
  idempotencyKey:key
 }),error=>error instanceof AgroInputError&&error.code==="INVALID_EVIDENCE_REFERENCE");
});

test("una causa de merma desconocida bloquea la interpretación",()=>{
 const result=interpretProducerText("Tuve una merma de 20 kg de maíz ayer");
 assert.equal(result.proposedRecord.eventType,undefined);
 assert.ok(result.findings.some(x=>x.ruleCode==="INT-LOSS-CAUSE"&&x.severity==="block"));
});
test("un gasto sin categoría reconocible bloquea la clasificación",()=>{
 const result=interpretProducerText("Pagué 3500 pesos");
 assert.equal(result.proposedRecord.expenseType,undefined);
 assert.ok(result.findings.some(x=>x.ruleCode==="INT-COST-TYPE"&&x.severity==="block"));
 assert.ok(!JSON.stringify(result.proposedRecord).includes("Pagué"));
});
test("el catálogo separa las reglas ejecutadas de las pendientes",()=>{
 assert.equal(AGRO_RULES.filter(x=>x.executionStatus==="enforced").length,33);
 assert.equal(AGRO_RULES.filter(x=>x.executionStatus==="advisory").length,6);
 assert.equal(AGRO_RULES.filter(x=>x.executionStatus==="planned").length,13);
});


test("Managed Supply valida cotizaciones sin convertir unidades ni declarar proveedor verificado",()=>{
 const quote=parseSupplierQuote({
  supplierName:"Productores del Bajío",sourceType:"producer_network",productCategory:"crop",productName:"Maíz blanco",
  quantity:20,quantityUnit:"toneladas",unitPriceMinor:480000,currency:"MXN",
  packaging:"Granel",freightMinor:250000,otherCostsMinor:0,leadTimeDays:4,
  deliveryFrom:"2027-01-10",deliveryUntil:"2027-01-14",deliveryDestinationConfirmed:true,quoteValidUntil:"2027-01-05",
  idempotencyKey:"supplier-quote-0001"
 });
 assert.equal(quote.quantityUnit,"t");
 assert.equal(quote.unitPriceMinor,480000);
 assert.equal(quote.freightMinor,250000);
 assert.equal(quote.idempotencyKey,"supplier-quote-0001");
 assert.throws(()=>parseSupplierQuote({
  supplierName:"Proveedor",productName:"Maíz",quantity:2,quantityUnit:"kg",
  unitPriceMinor:100,currency:"MXN",deliveryFrom:"2027-02-01",deliveryUntil:"2027-01-01",
  idempotencyKey:"supplier-quote-0002"
 }),AgroInputError);
});
test("Managed Supply rechaza cotización con unidad no homologada o evidencia HTTP",()=>{
 const base={supplierName:"Proveedor",productCategory:"crop",productName:"Maíz",quantity:2,quantityUnit:"kg",unitPriceMinor:100,currency:"MXN",deliveryDestinationConfirmed:true,idempotencyKey:"supplier-quote-0003"};
 assert.throws(()=>parseSupplierQuote({...base,quantityUnit:"camion"}),AgroInputError);
 assert.throws(()=>parseSupplierQuote({...base,evidence:[{kind:"quote",reference:"http://example.com/q.pdf"}]}),AgroInputError);
});
test("la verificación exige hash y decisión final exige aprobación HTTPS",()=>{
 assert.throws(()=>parseSupplierVerification({verificationStatus:"verified",verificationNotes:"Revisado",evidence:[{kind:"identidad",reference:"https://example.com/id.pdf"}],expectedVersion:1}),AgroInputError);
 const verified=parseSupplierVerification({verificationStatus:"verified",verificationNotes:"Identidad y capacidad contrastadas",evidence:[{kind:"identidad",reference:"https://example.com/id.pdf",sha256:"a".repeat(64)}],expectedVersion:1});
 assert.equal(verified.evidence[0].sha256,"a".repeat(64));
 assert.throws(()=>parseSupplierQuoteDecision({comparisonStatus:"selected",buyerApprovalReference:"http://example.com/approval",expectedVersion:1}),AgroInputError);
 assert.equal(parseSupplierQuoteDecision({comparisonStatus:"selected",buyerApprovalReference:"https://example.com/approval.pdf",expectedVersion:2}).comparisonStatus,"selected");
});
test("la inteligencia evalúa cotizaciones como declaraciones que requieren revisión",()=>{
 const result=evaluateAgroRecord("supplier_quote",{
  supplierName:"Productores del Bajío",sourceType:"producer_network",productCategory:"crop",productName:"Maíz blanco",
  quantity:10,quantityUnit:"kg",unitPriceMinor:500,currency:"MXN",deliveryDestinationConfirmed:true,idempotencyKey:key
 });
 assert.equal(result.status,"requires_review");
 assert.ok(result.evaluatedRuleCodes.includes("B2B-003"));
 assert.ok(result.findings.some(x=>x.ruleCode==="SRC-002"));
});



test("la especificación de compra exige ventana logística y destino confirmables",()=>{
 const spec=parseSourcingSpecification({
  productCategory:"crop",productName:"Maíz blanco",gradeOrStandard:"Grado 2",variety:"Blanco",
  requestedQuantity:20,quantityUnit:"t",currency:"MXN",packaging:"Granel",allowPartial:false,
  destinationStateCode:"MX-QRO",destinationDescription:"Parque industrial Querétaro",
  deliveryFrom:"2027-02-01",deliveryUntil:"2027-02-10",targetUnitPriceMinor:500000,
  expectedVersion:0,idempotencyKey:"sourcing-spec-0001"
 });
 assert.equal(spec.quantityUnit,"t");
 assert.equal(spec.destinationStateCode,"MX-QRO");
 assert.equal(spec.expectedVersion,0);
 assert.throws(()=>parseSourcingSpecification({
  productCategory:"crop",productName:"Maíz",requestedQuantity:20,quantityUnit:"t",currency:"MXN",
  destinationStateCode:"MX-QRO",destinationDescription:"Querétaro",
  deliveryFrom:"2027-02-10",deliveryUntil:"2027-02-01",idempotencyKey:"sourcing-spec-0002"
 }),AgroInputError);
});
test("la comparación rechaza incompatibilidades de producto, unidad, estándar y ventana",()=>{
 const spec={
  productCategory:"crop",productName:"Maíz blanco",productCode:"MAIZ-B",
  gradeOrStandard:"Grado 2",variety:"Blanco",requestedQuantity:20,quantityUnit:"t",
  currency:"MXN",packaging:"Granel",allowPartial:false,
  deliveryFrom:"2027-02-01",deliveryUntil:"2027-02-10",targetUnitPriceMinor:500000
 };
 const valid={
  productCategory:"crop",productName:"Maíz blanco",productCode:"MAIZ-B",
  gradeOrStandard:"Grado 2",variety:"Blanco",quantity:20,quantityUnit:"t",
  currency:"MXN",packaging:"Granel",deliveryFrom:"2027-02-02",deliveryUntil:"2027-02-08",deliveryDestinationConfirmed:true,
  unitPriceMinor:490000,minimumQuantity:10,evidence:[{kind:"quote",reference:"https://example.com/quote"}]
 };
 assert.equal(compareSupplierQuoteToSpecification(spec,valid).status,"compatible");
 assert.equal(compareSupplierQuoteToSpecification(spec,{...valid,quantityUnit:"kg"}).status,"blocked");
 assert.equal(compareSupplierQuoteToSpecification(spec,{...valid,gradeOrStandard:"Grado 3"}).status,"blocked");
 assert.equal(compareSupplierQuoteToSpecification(spec,{...valid,productCode:"MAIZ-A"}).status,"blocked");
 assert.equal(compareSupplierQuoteToSpecification(spec,{...valid,deliveryFrom:"2027-03-01",deliveryUntil:"2027-03-04"}).status,"blocked");
});
test("los volúmenes parciales y precios superiores se muestran como revisión, no compatibilidad total",()=>{
 const spec={productCategory:"crop",productName:"Maíz",requestedQuantity:20,quantityUnit:"t",currency:"MXN",allowPartial:true,deliveryFrom:"2027-03-01",deliveryUntil:"2027-03-10",targetUnitPriceMinor:400000};
 const quote={productCategory:"crop",productName:"Maíz",quantity:10,quantityUnit:"t",currency:"MXN",deliveryFrom:"2027-03-02",deliveryUntil:"2027-03-05",deliveryDestinationConfirmed:true,unitPriceMinor:450000,evidence:[]};
 const result=compareSupplierQuoteToSpecification(spec,quote);
 assert.equal(result.status,"partial");
 assert.ok(result.findings.some(x=>x.ruleCode==="SRC-PARTIAL-VOLUME"));
 assert.ok(result.findings.some(x=>x.ruleCode==="SRC-OVER-TARGET-PRICE"));
});

test("una cotización sin confirmar entrega al destino del comprador no es comparable",()=>{
 const spec={productCategory:"crop",productName:"Maíz",requestedQuantity:10,quantityUnit:"t",currency:"MXN",allowPartial:false,deliveryFrom:"2027-04-01",deliveryUntil:"2027-04-10"};
 const quote={productCategory:"crop",productName:"Maíz",quantity:10,quantityUnit:"t",currency:"MXN",deliveryFrom:"2027-04-02",deliveryUntil:"2027-04-05",deliveryDestinationConfirmed:false,unitPriceMinor:500};
 const result=compareSupplierQuoteToSpecification(spec,quote);
 assert.equal(result.status,"blocked");
 assert.ok(result.findings.some(x=>x.ruleCode==="SRC-DESTINATION-NOT-CONFIRMED"));
});

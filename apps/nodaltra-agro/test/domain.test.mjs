import test from "node:test";
import assert from "node:assert/strict";
import {AgroInputError,isUuid,parseProductionUnit,parseProductionCycle,parseProductionLot,parseCase,parseDocument,parseCost,parseDemand,parseOffer,parseSupplierQuote,parseSupplierAvailabilityCheck,parseSupplierOutreach,parseSupplierOutreachTransition} from "../src/domain.mjs";
const id="1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
test("UUID",()=>{assert.equal(isUuid(id),true);assert.equal(isUuid("../../tenant"),false);});
test("unidad productiva",()=>{assert.equal(parseProductionUnit({code:"RANCHO-01",name:"Rancho",unitType:"ranch",stateCode:"MX-QRO",stateName:"Querétaro",idempotencyKey:"unit-create-0001",productiveArea:12.5,areaUnit:"ha"}).stateCode,"MX-QRO");assert.throws(()=>parseProductionUnit({code:"x",name:"x",unitType:"ranch",stateCode:"QRO",stateName:"Qro"}),AgroInputError);});
test("ciclo",()=>{assert.equal(parseProductionCycle({productionUnitId:id,cycleType:"crop",productCategory:"crop",productName:"Maíz",startsOn:"2026-06-01",quantityUnit:"kg",idempotencyKey:"cycle-create-0001"}).productName,"Maíz");assert.throws(()=>parseProductionCycle({productionUnitId:id,cycleType:"crop",productCategory:"crop",productName:"Maíz",startsOn:"2026-13-01",quantityUnit:"kg"}),AgroInputError);});
test("lote",()=>{const x={productionUnitId:id,lotCode:"LOTE-1",productCategory:"crop",productName:"Maíz",quantityProduced:10,quantityUnit:"kg",stateCode:"MX-QRO",idempotencyKey:"lot-create-00001"};assert.equal(parseProductionLot(x).quantityProduced,10);assert.throws(()=>parseProductionLot({...x,quantityProduced:-1}),AgroInputError);});
test("expediente",()=>{assert.throws(()=>parseCase({caseType:"invalid",title:"Caso",idempotencyKey:"case-create-0001"}),AgroInputError);assert.throws(()=>parseCase({caseType:"water_rights",title:"Agua",dueAt:"mañana",idempotencyKey:"case-create-0001"}),AgroInputError);});
test("documento",()=>{assert.throws(()=>parseDocument({documentType:"titulo",fileName:"x.pdf",storageMode:"external_reference"}),AgroInputError);assert.throws(()=>parseDocument({documentType:"titulo",fileName:"x.pdf",storageRef:"http://example.com"}),AgroInputError);assert.throws(()=>parseDocument({documentType:"titulo",fileName:"x.pdf",sha256:"abc"}),AgroInputError);});
test("costo",()=>{const x={expenseType:"fertilizer",description:"Fertilizante",amountMinor:150000,currency:"MXN",occurredAt:"2026-12-20",idempotencyKey:"request-unique-001"};assert.equal(parseCost(x).amountMinor,150000);assert.throws(()=>parseCost({...x,amountMinor:0}),AgroInputError);});
test("demanda",()=>{const x={productCategory:"crop",productName:"Maíz",quantityRequested:20,quantityUnit:"ton",destinationStateCode:"MX-QRO",idempotencyKey:"demand-create-0001"};assert.equal(parseDemand(x).visibility,"private");assert.throws(()=>parseDemand({...x,destinationStateCode:"QRO"}),AgroInputError);const {idempotencyKey,...withoutKey}=x;assert.throws(()=>parseDemand(withoutKey),AgroInputError);});
test("oferta",()=>{const x={productionLotId:id,quantityOffered:10,minimumQuantity:1,priceMinor:50000,currency:"MXN",idempotencyKey:"offer-create-0001"};assert.equal(parseOffer(x).quantityOffered,10);assert.throws(()=>parseOffer({...x,quantityOffered:0}),AgroInputError);const {idempotencyKey,...withoutKey}=x;assert.throws(()=>parseOffer(withoutKey),AgroInputError);});

test("cotización declarada puede registrarse sin vigencia; su selección se bloquea en la capa de compra",()=>{
 const quote={supplierName:"Productor de prueba",productCategory:"crop",productName:"Maíz blanco",quantity:20,quantityUnit:"t",unitPriceMinor:480000,currency:"MXN",deliveryDestinationConfirmed:true,quoteValidUntil:"2027-02-01",idempotencyKey:"quote-test-key-0001"};
 assert.equal(parseSupplierQuote(quote).quoteValidUntil,"2027-02-01");
 assert.equal(parseSupplierQuote({...quote,outreachId:id}).outreachId,id);
 assert.throws(()=>parseSupplierQuote({...quote,outreachId:"not-a-uuid"}),e=>e instanceof AgroInputError&&e.code==="INVALID_RFQ_ID");
 const {quoteValidUntil,...withoutValidity}=quote;
 assert.equal(parseSupplierQuote(withoutValidity).quoteValidUntil,null);
});
test("confirmación de disponibilidad exige volumen y evidencia con hash",()=>{
 const confirmed={availabilityStatus:"confirmed",availabilityQuantity:25,availabilityNotes:"El proveedor confirmó existencia disponible para esta entrega.",evidence:[{kind:"stock_confirmation",reference:"https://supplier.example/availability.pdf",sha256:"a".repeat(64)}],expectedVersion:1};
 const parsed=parseSupplierAvailabilityCheck(confirmed);
 assert.equal(parsed.availabilityStatus,"confirmed");assert.equal(parsed.availabilityQuantity,25);
 assert.equal(parsed.evidence[0].sha256,"a".repeat(64));
 assert.throws(()=>parseSupplierAvailabilityCheck({...confirmed,evidence:[{kind:"stock_confirmation",reference:"https://supplier.example/availability.pdf"}]}),AgroInputError);
 assert.throws(()=>parseSupplierAvailabilityCheck({...confirmed,availabilityQuantity:0}),AgroInputError);
 assert.throws(()=>parseSupplierAvailabilityCheck({...confirmed,evidence:[{kind:"stock_confirmation",reference:"http://supplier.example/availability.pdf",sha256:"a".repeat(64)}]}),AgroInputError);
});
test("no disponible se registra sin inventar una cantidad",()=>{
 const unavailable=parseSupplierAvailabilityCheck({availabilityStatus:"unavailable",availabilityNotes:"El proveedor informó que ya agotó el lote.",expectedVersion:2});
 assert.equal(unavailable.availabilityQuantity,null);assert.equal(unavailable.evidence.length,0);
});

test("RFQ contact requires channel, valid contact and future response deadline",()=>{
 const future=new Date(Date.now()+60_000).toISOString();
 const parsed=parseSupplierOutreach({supplierName:"Productor Querétaro",supplierContact:"compras@example.com",contactChannel:"email",responseDueAt:future,notes:"Pedir precio y disponibilidad según la especificación.",idempotencyKey:"rfq-request-00001"});
 assert.equal(parsed.contactChannel,"email");assert.equal(parsed.supplierContact,"compras@example.com");assert.ok(Date.parse(parsed.responseDueAt)>Date.now());
 assert.throws(()=>parseSupplierOutreach({supplierName:"Productor",supplierContact:"no-es-email",contactChannel:"email",responseDueAt:future,notes:"RFQ",idempotencyKey:"rfq-request-00002"}),AgroInputError);
 assert.throws(()=>parseSupplierOutreach({supplierName:"Productor",supplierContact:"555-123-4567",contactChannel:"fax",responseDueAt:future,notes:"RFQ",idempotencyKey:"rfq-request-00003"}),AgroInputError);
 assert.throws(()=>parseSupplierOutreach({supplierName:"Productor",supplierContact:"555-123-4567",contactChannel:"phone",responseDueAt:new Date(Date.now()-60_000).toISOString(),notes:"RFQ",idempotencyKey:"rfq-request-00004"}),AgroInputError);
});
test("RFQ transition requires valid result, notes, version and HTTPS reference",()=>{
 const sent=parseSupplierOutreachTransition({outreachStatus:"sent",transitionNotes:"El operador confirmó el envío manual.",messageReference:"https://mail.example/thread/123",expectedVersion:1});
 assert.equal(sent.outreachStatus,"sent");assert.equal(sent.expectedVersion,1);
 assert.throws(()=>parseSupplierOutreachTransition({outreachStatus:"sent",transitionNotes:"Enviado",messageReference:"http://mail.example/thread/123",expectedVersion:1}),AgroInputError);
 assert.throws(()=>parseSupplierOutreachTransition({outreachStatus:"draft",transitionNotes:"Borrador",expectedVersion:1}),AgroInputError);
 assert.throws(()=>parseSupplierOutreachTransition({outreachStatus:"responded",transitionNotes:"Respondió",expectedVersion:0}),AgroInputError);
});

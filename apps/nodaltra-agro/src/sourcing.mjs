import { normalizeProductName } from "./domain.mjs";

const normalized=value=>normalizeProductName(String(value??""));
const same=(a,b)=>normalized(a)===normalized(b);
const overlap=(aStart,aEnd,bStart,bEnd)=>{
 const start=aStart||"0001-01-01",end=aEnd||"9999-12-31";
 const otherStart=bStart||"0001-01-01",otherEnd=bEnd||"9999-12-31";
 return start<=otherEnd&&otherStart<=end;
};

/** Deterministic, fail-closed comparison. Does not infer packaging conversions or substitutions. */
export function compareSupplierQuoteToSpecification(spec,quote){
 const findings=[];
 const block=(ruleCode,message)=>findings.push({ruleCode,severity:"block",message});
 const review=(ruleCode,message)=>findings.push({ruleCode,severity:"review",message});

 if(spec.productCode){
  if(!quote.productCode||quote.productCode!==spec.productCode)block("SRC-PRODUCT-CODE","El código del producto cotizado no coincide con el código solicitado.");
 }else if(!same(spec.productName,quote.productName)){
  block("SRC-PRODUCT-NAME","El producto cotizado no coincide con el producto solicitado.");
 }
 if(spec.productCategory!==quote.productCategory)block("SRC-PRODUCT-CATEGORY","La categoría del producto no coincide con la solicitud.");
 if(spec.quantityUnit!==quote.quantityUnit)block("SRC-UNIT-MISMATCH","La unidad de la cotización no coincide con la unidad solicitada. No se realizará conversión automática.");
 if(spec.currency!==quote.currency)block("SRC-CURRENCY-MISMATCH","La moneda cotizada no coincide con la moneda solicitada.");
 if(spec.gradeOrStandard&&!same(spec.gradeOrStandard,quote.gradeOrStandard))
  block("SRC-GRADE-MISMATCH","El grado o estándar solicitado falta o no coincide.");
 if(spec.variety&&!same(spec.variety,quote.variety))
  block("SRC-VARIETY-MISMATCH","La variedad o especificación requerida falta o no coincide.");
 if(spec.packaging&&!same(spec.packaging,quote.packaging))
  block("SRC-PACKAGING-MISMATCH","La presentación o empaque no coincide con la solicitud.");
 if(!overlap(spec.deliveryFrom,spec.deliveryUntil,quote.deliveryFrom,quote.deliveryUntil))
  block("SRC-DELIVERY-WINDOW-MISMATCH","La ventana de entrega cotizada no coincide con la ventana requerida.");
 if(quote.deliveryDestinationConfirmed!==true)
  block("SRC-DESTINATION-NOT-CONFIRMED","El proveedor no confirmó la entrega en el destino solicitado por el comprador.");
 if(!quote.deliveryFrom||!quote.deliveryUntil)
  review("SRC-DELIVERY-WINDOW-INCOMPLETE","La cotización no confirma una ventana completa de entrega.");
 if(quote.quantity<spec.requestedQuantity){
  if(spec.allowPartial)review("SRC-PARTIAL-VOLUME","El proveedor cotizó un volumen parcial; requiere aprobación explícita del comprador.");
  else block("SRC-INSUFFICIENT-VOLUME","El volumen cotizado es inferior al requerido y la solicitud no permite entregas parciales.");
 }
 if(quote.minimumQuantity!=null&&quote.minimumQuantity>quote.quantity)
  block("SRC-MINIMUM-EXCEEDS-OFFER","La cantidad mínima supera el volumen realmente cotizado.");
 if(spec.targetUnitPriceMinor!=null&&quote.unitPriceMinor>spec.targetUnitPriceMinor)
  review("SRC-OVER-TARGET-PRICE","El precio unitario supera el objetivo del comprador; requiere comparación y autorización.");
 if(spec.qualityRequirements&&!quote.gradeOrStandard)
  review("SRC-QUALITY-EVIDENCE-PENDING","La cotización aún no especifica cómo satisface los requisitos de calidad del comprador.");
 if(spec.documentRequirements&&!quote.evidence?.length)
  review("SRC-DOCUMENT-EVIDENCE-PENDING","La cotización no incluye referencias documentales para los requisitos del comprador.");

 const blocked=findings.some(x=>x.severity==="block");
 const partial=findings.some(x=>x.ruleCode==="SRC-PARTIAL-VOLUME");
 return {status:blocked?"blocked":partial?"partial":findings.length?"requires_review":"compatible",findings};
}

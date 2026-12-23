import { Hono } from "hono";
import { randomUUID, createHash } from "node:crypto";
import { createPgPool, withTransaction } from "./db.mjs";
import { requireOrigin, requireUser } from "./auth.mjs";
import { AuthorizationError, authorizeScope } from "./authorization.mjs";
import { HttpInputError, readJson, scopeHeaders } from "./http.mjs";
import { assertBusinessModelModule } from "../../../packages/nodaltra-business-models/src/index.mjs";

const api = new Hono();
const poolFor = env => createPgPool(env);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const CURRENCY = /^[A-Z]{3}$/;
const DECIMAL = /^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,6})?$/;

function inputError(code, message, status = 400) {
  throw new HttpInputError(code, message, status);
}
function record(value, name = "El cuerpo") {
  if (!value || typeof value !== "object" || Array.isArray(value)) inputError("INVALID_BODY", name + " debe ser un objeto JSON.");
  return value;
}
function requiredString(value, name, max = 180) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) inputError("INVALID_" + name.toUpperCase().replace(/[^A-Z0-9]+/g,"_"), name + " es obligatorio y no puede superar " + max + " caracteres.");
  return value.trim();
}
function optionalString(value, max = 500) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > max) inputError("INVALID_TEXT", "Un campo de texto supera el límite permitido.");
  return value.trim();
}
function validUuid(value, name) {
  if (typeof value !== "string" || !UUID.test(value)) inputError("INVALID_" + name.toUpperCase(), "El identificador " + name + " no es válido.");
  return value;
}
function decimal(value, name, { positive = true } = {}) {
  const raw = typeof value === "number" && Number.isFinite(value) ? String(value) : value;
  if (typeof raw !== "string" || !DECIMAL.test(raw) || (positive && Number(raw) <= 0)) inputError("INVALID_" + name.toUpperCase().replace(/[^A-Z0-9]+/g,"_"), name + " debe ser una cantidad decimal válida con hasta seis decimales.");
  return raw;
}

function dateValue(value, name) {
  if (value == null || value === "") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) inputError("INVALID_" + name.toUpperCase().replace(/[^A-Z0-9]+/g,"_"), name + " debe ser una fecha ISO válida.");
  return parsed;
}
function integerMoney(value, name, { positive = false } = {}) {
  if (!Number.isSafeInteger(value) || value < (positive ? 1 : 0)) inputError("INVALID_" + name.toUpperCase().replace(/[^A-Z0-9]+/g,"_"), name + " debe expresarse como entero no negativo en unidades menores.");
  return value;
}
function currency(value, fallback = "MXN") {
  const result = value ?? fallback;
  if (typeof result !== "string" || !CURRENCY.test(result)) inputError("INVALID_CURRENCY", "La moneda debe ser un código ISO de tres letras.");
  return result;
}
function idempotency(value) {
  if (typeof value !== "string" || value.trim().length < 12 || value.trim().length > 180) {
    inputError("IDEMPOTENCY_REQUIRED", "Se requiere una clave de idempotencia de 12 a 180 caracteres.");
  }
  return value.trim();
}
function minorForQuantity(quantity, unitPriceMinor) {
  const [whole, fraction = ""] = quantity.split(".");
  const scale = 1_000_000n;
  const quantityScaled = BigInt(whole) * scale + BigInt((fraction + "000000").slice(0,6));
  const result = (quantityScaled * BigInt(unitPriceMinor) + scale / 2n) / scale;
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) inputError("AMOUNT_TOO_LARGE", "El importe supera el límite seguro.");
  return Number(result);
}
async function authorized(context, permission, moduleCode, handler) {
  const env = context.env || {};
  const user = await requireUser(context, env);
  const scope = scopeHeaders(context);
  if (!scope.tenantId || !scope.locationId) {
    throw new AuthorizationError("SCOPE_REQUIRED", "Selecciona una organización y sucursal antes de continuar.", 400);
  }
  return withTransaction(poolFor(env), async client => {
    const auth = await authorizeScope(client, {
      userId: user.userId, tenantId: scope.tenantId, locationId: scope.locationId
    }, permission);
    const profile = await client.query(
      "SELECT profile_json FROM nodaltra_business_model_profiles WHERE tenant_id=$1",
      [auth.tenantId]
    );
    assertBusinessModelModule(profile.rows[0]?.profile_json ?? null, moduleCode);
    return handler(client, auth, user);
  });
}
function requireArray(value, name, min = 1, max = 100) {
  if (!Array.isArray(value) || value.length < min || value.length > max) inputError("INVALID_" + name.toUpperCase(), name + " debe contener de " + min + " a " + max + " elementos.");
  return value;
}
function statusTransition(current, next, allowed) {
  if (!allowed[current]?.includes(next)) inputError("INVALID_STATE_TRANSITION", "No se permite cambiar el estado de " + current + " a " + next + ".", 409);
}

api.get("/suppliers", async context => {
  const suppliers = await authorized(context, "procurement.read", "procurement", async (client, auth) => {
    const result = await client.query(
      "SELECT supplier_id AS \"supplierId\",partner_tenant_id AS \"partnerTenantId\",display_name AS \"displayName\",legal_name AS \"legalName\",tax_id AS \"taxId\",email,phone,status,verification_status AS \"verificationStatus\",payment_terms_days AS \"paymentTermsDays\",default_currency AS \"defaultCurrency\",notes,created_at AS \"createdAt\",updated_at AS \"updatedAt\" FROM nodaltra_supplier_accounts WHERE tenant_id=$1 AND location_id=$2 ORDER BY display_name LIMIT 500",
      [auth.tenantId,auth.locationId]
    );
    return result.rows;
  });
  return context.json({ suppliers });
});

api.post("/suppliers", async context => {
  requireOrigin(context, context.env || {});
  const body = record(await readJson(context, 16 * 1024));
  const supplier = await authorized(context, "procurement.manage", "procurement", async (client, auth, user) => {
    const partnerTenantId = body.partnerTenantId == null ? null : requiredString(body.partnerTenantId,"partnerTenantId",128);
    if (partnerTenantId && !ID.test(partnerTenantId)) inputError("INVALID_PARTNER_TENANT","La organización contraparte no es válida.");
    const result = await client.query(
      "INSERT INTO nodaltra_supplier_accounts(tenant_id,location_id,supplier_id,partner_tenant_id,display_name,legal_name,tax_id,email,phone,status,verification_status,payment_terms_days,default_currency,notes,created_by) " +
      "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) " +
      "RETURNING supplier_id AS \"supplierId\",display_name AS \"displayName\",status,verification_status AS \"verificationStatus\",created_at AS \"createdAt\"",
      [auth.tenantId,auth.locationId,randomUUID(),partnerTenantId,requiredString(body.displayName,"displayName"),optionalString(body.legalName,240),optionalString(body.taxId,24),optionalString(body.email,254),optionalString(body.phone,40),body.status==="inactive"?"inactive":body.status==="blocked"?"blocked":"active","pending",Number.isSafeInteger(body.paymentTermsDays)?Math.max(0,Math.min(365,body.paymentTermsDays)):0,currency(body.defaultCurrency),optionalString(body.notes,2000),user.userId]
    );
    return result.rows[0];
  });
  return context.json({ ok: true, supplier }, 201);
});


api.get("/suppliers/:supplierId/items", async context => {
  const items = await authorized(context, "procurement.read", "procurement", async (client, auth) => {
    const result = await client.query(
      "SELECT supplier_item_id AS \"supplierItemId\",supplier_sku AS \"supplierSku\",name,description,base_unit AS \"baseUnit\",purchase_unit AS \"purchaseUnit\",inventory_quantity_per_purchase_unit::text AS \"conversionFactor\",unit_price_minor AS \"unitPriceMinor\",currency,minimum_order_quantity::text AS \"minimumOrderQuantity\",lead_time_days AS \"leadTimeDays\",status FROM nodaltra_supplier_items WHERE tenant_id=$1 AND location_id=$2 AND supplier_id=$3 ORDER BY name LIMIT 500",
      [auth.tenantId, auth.locationId, validUuid(context.req.param("supplierId"), "supplier")]
    );
    return result.rows;
  });
  return context.json({ items });
});

api.post("/suppliers/:supplierId/items", async context => {
  requireOrigin(context, context.env || {});
  const body = record(await readJson(context, 8 * 1024));
  const supplierItem = await authorized(context, "procurement.manage", "procurement", async (client, auth) => {
    const supplierId = validUuid(context.req.param("supplierId"),"supplier");
    const result = await client.query(
      "INSERT INTO nodaltra_supplier_items(tenant_id,location_id,supplier_item_id,supplier_id,supplier_sku,name,description,base_unit,purchase_unit,inventory_quantity_per_purchase_unit,unit_price_minor,currency,minimum_order_quantity,lead_time_days,status) " +
      "SELECT $1,$2,$3,s.supplier_id,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'active' FROM nodaltra_supplier_accounts s " +
      "WHERE s.tenant_id=$1 AND s.location_id=$2 AND s.supplier_id=$4 AND s.status='active' RETURNING supplier_item_id AS \"supplierItemId\",name,unit_price_minor AS \"unitPriceMinor\",currency,status",
      [auth.tenantId,auth.locationId,randomUUID(),supplierId,optionalString(body.supplierSku,80),requiredString(body.name,"name"),optionalString(body.description,1200)||"",(() => { const unit=requiredString(body.baseUnit,"baseUnit",10); if(!["g","kg","ml","l","unit","box","case"].includes(unit)) inputError("INVALID_BASE_UNIT","La unidad base no es válida."); return unit; })(),requiredString(body.purchaseUnit,"purchaseUnit",40),decimal(body.inventoryQuantityPerPurchaseUnit ?? "1","conversion factor"),integerMoney(body.unitPriceMinor,"unitPriceMinor"),currency(body.currency),decimal(body.minimumOrderQuantity ?? "1","minimumOrderQuantity"),Number.isSafeInteger(body.leadTimeDays)?Math.max(0,Math.min(365,body.leadTimeDays)):0]
    );
    if (!result.rowCount) inputError("SUPPLIER_NOT_FOUND","El proveedor no existe o no está activo.",404);
    return result.rows[0];
  });
  return context.json({ ok: true, supplierItem }, 201);
});

api.get("/purchase-orders", async context => {
  const orders = await authorized(context, "procurement.read", "procurement", async (client, auth) => {
    const result = await client.query(
      "SELECT p.purchase_order_id AS \"purchaseOrderId\",p.order_number AS \"orderNumber\",p.supplier_id AS \"supplierId\",s.display_name AS \"supplierName\",p.status,p.currency,p.subtotal_minor AS \"subtotalMinor\",p.tax_minor AS \"taxMinor\",p.total_minor AS \"totalMinor\",p.expected_at AS \"expectedAt\",p.created_at AS \"createdAt\",p.updated_at AS \"updatedAt\" " +
      "FROM nodaltra_purchase_orders p JOIN nodaltra_supplier_accounts s ON s.tenant_id=p.tenant_id AND s.location_id=p.location_id AND s.supplier_id=p.supplier_id " +
      "WHERE p.tenant_id=$1 AND p.location_id=$2 ORDER BY p.created_at DESC LIMIT 200",
      [auth.tenantId,auth.locationId]
    );
    return result.rows;
  });
  return context.json({ purchaseOrders: orders });
});


api.get("/purchase-orders/:purchaseOrderId", async context => {
  const purchaseOrder = await authorized(context, "procurement.read", "procurement", async (client, auth) => {
    const id = validUuid(context.req.param("purchaseOrderId"), "purchaseOrder");
    const header = await client.query(
      "SELECT purchase_order_id AS \"purchaseOrderId\",order_number AS \"orderNumber\",supplier_id AS \"supplierId\",status,currency,subtotal_minor AS \"subtotalMinor\",tax_minor AS \"taxMinor\",total_minor AS \"totalMinor\",expected_at AS \"expectedAt\",notes,created_at AS \"createdAt\",submitted_at AS \"submittedAt\",approved_at AS \"approvedAt\",ordered_at AS \"orderedAt\" FROM nodaltra_purchase_orders WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3",
      [auth.tenantId, auth.locationId, id]
    );
    if (!header.rowCount) inputError("PURCHASE_ORDER_NOT_FOUND", "La orden de compra no existe.", 404);
    const lines = await client.query(
      "SELECT line_id AS \"lineId\",line_number AS \"lineNumber\",supplier_item_id AS \"supplierItemId\",sku_snapshot AS sku,name_snapshot AS name,quantity_ordered::text AS \"quantityOrdered\",quantity_received::text AS \"quantityReceived\",purchase_unit AS \"purchaseUnit\",inventory_ingredient_id AS \"inventoryIngredientId\",unit_price_minor AS \"unitPriceMinor\",line_total_minor AS \"lineTotalMinor\",notes FROM nodaltra_purchase_order_lines WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3 ORDER BY line_number",
      [auth.tenantId, auth.locationId, id]
    );
    return { ...header.rows[0], lines: lines.rows };
  });
  return context.json({ purchaseOrder });
});

api.post("/purchase-orders", async context => {
  requireOrigin(context, context.env || {});
  const body = record(await readJson(context, 64 * 1024));
  const order = await authorized(context, "procurement.manage", "procurement", async (client, auth, user) => {
    const supplierId = validUuid(body.supplierId,"supplier");
    const key = idempotency(body.idempotencyKey);
    const existing = await client.query(
      "SELECT purchase_order_id AS \"purchaseOrderId\",order_number AS \"orderNumber\",status,total_minor AS \"totalMinor\" FROM nodaltra_purchase_orders WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",
      [auth.tenantId,auth.locationId,key]
    );
    if (existing.rowCount) return { ...existing.rows[0], replayed: true };
    const supplier = await client.query(
      "SELECT default_currency FROM nodaltra_supplier_accounts WHERE tenant_id=$1 AND location_id=$2 AND supplier_id=$3 AND status='active' FOR SHARE",
      [auth.tenantId,auth.locationId,supplierId]
    );
    if (!supplier.rowCount) inputError("SUPPLIER_NOT_FOUND","El proveedor no existe o no está activo.",404);
    const currencyCode = currency(body.currency,supplier.rows[0].default_currency.trim());
    const lines = requireArray(body.lines,"lines",1,100);
    const normalized = [];
    let subtotal = 0;
    for (let i=0;i<lines.length;i++) {
      const line = record(lines[i],"Cada línea de compra");
      let item = null;
      if (line.supplierItemId) {
        const itemResult = await client.query(
          "SELECT supplier_item_id,name,supplier_sku,purchase_unit,inventory_quantity_per_purchase_unit,unit_price_minor,currency,status FROM nodaltra_supplier_items WHERE tenant_id=$1 AND location_id=$2 AND supplier_id=$3 AND supplier_item_id=$4 AND status='active' FOR SHARE",
          [auth.tenantId,auth.locationId,supplierId,validUuid(line.supplierItemId,"supplierItem")]
        );
        if (!itemResult.rowCount) inputError("SUPPLIER_ITEM_NOT_FOUND","Un artículo no pertenece al proveedor seleccionado o está inactivo.",404);
        item = itemResult.rows[0];
        if (item.currency.trim() !== currencyCode) inputError("CURRENCY_MISMATCH","La moneda del artículo no coincide con la orden.");
      }
      const quantity = decimal(line.quantity,"quantity");
      const name = item?.name || requiredString(line.name,"line name");
      const unit = item?.purchase_unit || requiredString(line.purchaseUnit,"purchaseUnit",40);
      const unitPrice = item ? Number(item.unit_price_minor) : integerMoney(line.unitPriceMinor,"unitPriceMinor");
      const lineTotal = minorForQuantity(quantity,unitPrice);
      subtotal += lineTotal;
      if (!Number.isSafeInteger(subtotal)) inputError("AMOUNT_TOO_LARGE","El subtotal supera el límite seguro.");
      normalized.push({
        supplierItemId: item?.supplier_item_id || null,
        sku: item?.supplier_sku || optionalString(line.sku,80),
        name,quantity,unit,
        factor: item?.inventory_quantity_per_purchase_unit || decimal(line.inventoryQuantityPerPurchaseUnit ?? "1","conversion factor"),
        ingredientId: line.inventoryIngredientId ? requiredString(line.inventoryIngredientId,"inventoryIngredientId",128) : null,
        unitPrice,lineTotal,notes: optionalString(line.notes,500)
      });
    }
    const taxMinor = integerMoney(body.taxMinor ?? 0,"taxMinor");
    const totalMinor = subtotal + taxMinor;
    if (!Number.isSafeInteger(totalMinor)) inputError("AMOUNT_TOO_LARGE","El total supera el límite seguro.");
    const purchaseOrderId = randomUUID();
    const orderNumber = typeof body.orderNumber === "string" && body.orderNumber.trim()
      ? requiredString(body.orderNumber,"orderNumber",64)
      : "PO-" + new Date().toISOString().slice(0,10).replace(/-/g,"") + "-" + purchaseOrderId.slice(0,8).toUpperCase();
    const created = await client.query(
      "INSERT INTO nodaltra_purchase_orders(tenant_id,location_id,purchase_order_id,supplier_id,order_number,status,currency,subtotal_minor,tax_minor,total_minor,expected_at,notes,idempotency_key,created_by) " +
      "VALUES($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9,$10,$11,$12,$13) RETURNING purchase_order_id AS \"purchaseOrderId\",order_number AS \"orderNumber\",status,total_minor AS \"totalMinor\"",
      [auth.tenantId,auth.locationId,purchaseOrderId,supplierId,orderNumber,currencyCode,subtotal,taxMinor,totalMinor,dateValue(body.expectedAt,"expectedAt"),optionalString(body.notes,2000),key,user.userId]
    );
    for (let i=0;i<normalized.length;i++) {
      const line=normalized[i];
      await client.query(
        "INSERT INTO nodaltra_purchase_order_lines(tenant_id,location_id,purchase_order_id,line_id,line_number,supplier_item_id,sku_snapshot,name_snapshot,quantity_ordered,purchase_unit,inventory_ingredient_id,inventory_quantity_per_purchase_unit,unit_price_minor,line_total_minor,notes) " +
        "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)",
        [auth.tenantId,auth.locationId,purchaseOrderId,randomUUID(),i+1,line.supplierItemId,line.sku,line.name,line.quantity,line.unit,line.ingredientId,line.factor,line.unitPrice,line.lineTotal,line.notes]
      );
    }
    return { ...created.rows[0], replayed: false };
  });
  return context.json({ ok: true, purchaseOrder: order }, order.replayed ? 200 : 201);
});

async function transitionPurchaseOrder(client, auth, user, purchaseOrderId, action) {
  validUuid(purchaseOrderId,"purchaseOrder");
  const transitions = {
    submit: { from:"draft",to:"submitted" },
    approve: { from:"submitted",to:"approved" },
    order: { from:"approved",to:"ordered" },
    cancel: { from:["draft","submitted","approved"],to:"cancelled" }
  };
  const transition = transitions[action];
  const from = Array.isArray(transition.from) ? transition.from : [transition.from];
  const result = await client.query(
    "UPDATE nodaltra_purchase_orders SET status=$4,submitted_at=CASE WHEN $4='submitted' THEN now() ELSE submitted_at END,approved_by=CASE WHEN $4='approved' THEN $5 ELSE approved_by END,approved_at=CASE WHEN $4='approved' THEN now() ELSE approved_at END,ordered_at=CASE WHEN $4='ordered' THEN now() ELSE ordered_at END,cancelled_at=CASE WHEN $4='cancelled' THEN now() ELSE cancelled_at END,updated_at=now() " +
    "WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3 AND status=ANY($6::text[]) RETURNING purchase_order_id AS \"purchaseOrderId\",status",
    [auth.tenantId,auth.locationId,purchaseOrderId,transition.to, user.userId,from]
  );
  if (!result.rowCount) inputError("PURCHASE_ORDER_STATE_CONFLICT","La orden no existe o su estado ya cambió.",409);
  return result.rows[0];
}
for (const action of ["submit","approve","order","cancel"]) {
  api.post("/purchase-orders/:purchaseOrderId/" + action, async context => {
    requireOrigin(context, context.env || {});
    const result = await authorized(context,"procurement.manage","procurement",async (client,auth,user) => transitionPurchaseOrder(client,auth,user,context.req.param("purchaseOrderId"),action));
    return context.json({ ok:true,purchaseOrder:result });
  });
}

api.post("/purchase-orders/:purchaseOrderId/receive", async context => {
  requireOrigin(context, context.env || {});
  const body = record(await readJson(context, 32 * 1024));
  const receipt = await authorized(context,"procurement.manage","procurement",async (client,auth,user) => {
    const purchaseOrderId=validUuid(context.req.param("purchaseOrderId"),"purchaseOrder");
    const key=idempotency(body.idempotencyKey);
    const prior=await client.query(
      "SELECT receipt_id AS \"receiptId\",purchase_order_id AS \"purchaseOrderId\" FROM nodaltra_goods_receipts WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",
      [auth.tenantId,auth.locationId,key]
    );
    if(prior.rowCount) {
      if(prior.rows[0].purchaseOrderId!==purchaseOrderId) inputError("IDEMPOTENCY_KEY_REUSED","La clave de recepción ya pertenece a otra orden.",409);
      return { ...prior.rows[0],replayed:true };
    }
    const po=await client.query(
      "SELECT status FROM nodaltra_purchase_orders WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3 FOR UPDATE",
      [auth.tenantId,auth.locationId,purchaseOrderId]
    );
    if(!po.rowCount || !["ordered","partially_received"].includes(po.rows[0].status)) inputError("PURCHASE_ORDER_NOT_RECEIVABLE","La orden debe estar emitida y tener saldo pendiente.",409);
    const lines=requireArray(body.lines,"receipt lines",1,100);
    const receiptId=randomUUID();
    await client.query(
      "INSERT INTO nodaltra_goods_receipts(tenant_id,location_id,receipt_id,purchase_order_id,reference,idempotency_key,received_by) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [auth.tenantId,auth.locationId,receiptId,purchaseOrderId,optionalString(body.reference,120),key,user.userId]
    );
    for(const input of lines) {
      const line=record(input,"Cada línea recibida");
      const poLineId=validUuid(line.purchaseOrderLineId,"purchaseOrderLine");
      const accepted=decimal(line.acceptedQuantity ?? "0","acceptedQuantity",{positive:false});
      const rejected=decimal(line.rejectedQuantity ?? "0","rejectedQuantity",{positive:false});
      if(Number(accepted)+Number(rejected)<=0) inputError("EMPTY_RECEIPT_LINE","Cada línea debe tener cantidad aceptada o rechazada.");
      const poLine=await client.query(
        "SELECT line_id,quantity_ordered::text AS ordered,quantity_received::text AS accepted_total,inventory_ingredient_id,inventory_quantity_per_purchase_unit::text AS factor,unit_price_minor FROM nodaltra_purchase_order_lines WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3 AND line_id=$4 FOR UPDATE",
        [auth.tenantId,auth.locationId,purchaseOrderId,poLineId]
      );
      if(!poLine.rowCount) inputError("PURCHASE_ORDER_LINE_NOT_FOUND","Una línea no pertenece a esta orden.",404);
      const delivered=await client.query(
        "SELECT COALESCE(sum(accepted_quantity),0)::text AS quantity FROM nodaltra_goods_receipt_lines WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3 AND purchase_order_line_id=$4",
        [auth.tenantId,auth.locationId,purchaseOrderId,poLineId]
      );
      const remaining=Number(poLine.rows[0].ordered)-Number(delivered.rows[0].quantity);
      if(Number(accepted)+Number(rejected)>remaining+0.000001) inputError("RECEIPT_EXCEEDS_ORDER","La recepción supera la cantidad pendiente de la línea.",409);
      const acceptedCost=Number(poLine.rows[0].unit_price_minor);
      const factor=poLine.rows[0].factor;
      const receiptLineId=randomUUID();
      await client.query(
        "INSERT INTO nodaltra_goods_receipt_lines(tenant_id,location_id,receipt_id,receipt_line_id,purchase_order_id,purchase_order_line_id,accepted_quantity,rejected_quantity,rejection_reason,unit_cost_minor) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [auth.tenantId,auth.locationId,receiptId,receiptLineId,purchaseOrderId,poLineId,accepted,rejected,optionalString(line.rejectionReason,500),acceptedCost]
      );
      if(Number(accepted)>0 && poLine.rows[0].inventory_ingredient_id) {
        const ingredientId=poLine.rows[0].inventory_ingredient_id;
        const item=await client.query(
          "SELECT ingredient_id FROM nodaltra_inventory_items WHERE tenant_id=$1 AND location_id=$2 AND ingredient_id=$3 AND status='active'",
          [auth.tenantId,auth.locationId,ingredientId]
        );
        if(!item.rowCount) inputError("INVENTORY_ITEM_NOT_FOUND","El artículo de compra está vinculado a un insumo que no existe en esta sucursal.",409);
        await client.query(
          "INSERT INTO nodaltra_inventory_balances(tenant_id,location_id,ingredient_id,quantity,average_unit_cost_minor) VALUES($1,$2,$3,0,0) ON CONFLICT(tenant_id,location_id,ingredient_id) DO NOTHING",
          [auth.tenantId,auth.locationId,ingredientId]
        );
        await client.query(
          "UPDATE nodaltra_inventory_balances b SET average_unit_cost_minor=CASE WHEN b.quantity+$4::numeric*$5::numeric=0 THEN 0 ELSE ((b.quantity*b.average_unit_cost_minor)+($4::numeric*$5::numeric*($6::numeric/$5::numeric)))/(b.quantity+$4::numeric*$5::numeric) END,quantity=b.quantity+$4::numeric*$5::numeric,updated_at=now() WHERE b.tenant_id=$1 AND b.location_id=$2 AND b.ingredient_id=$3",
          [auth.tenantId,auth.locationId,ingredientId,accepted,factor,acceptedCost]
        );
        const inventoryQuantity=Number(accepted)*Number(factor);
        const movementId=randomUUID();
        const hash=createHash("sha256").update([receiptId,poLineId,accepted,factor].join("|")).digest("hex");
        await client.query(
          "INSERT INTO nodaltra_inventory_movements(tenant_id,location_id,movement_id,ingredient_id,movement_type,quantity_delta,unit_cost_minor,idempotency_key,request_hash,reference_type,reference_id,actor_id,note) VALUES($1,$2,$3,$4,'receipt',$5,$6,$7,$8,'goods_receipt',$9,$10,$11)",
          [auth.tenantId,auth.locationId,movementId,ingredientId,inventoryQuantity,Number(acceptedCost)/Number(factor),"goods-receipt:"+receiptId+":"+poLineId,hash,receiptId,user.userId,"Recepción de compra"]
        );
      }
      await client.query(
        "UPDATE nodaltra_purchase_order_lines SET quantity_received=quantity_received+$5 WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3 AND line_id=$4",
        [auth.tenantId,auth.locationId,purchaseOrderId,poLineId,accepted]
      );
    }
    const totals=await client.query(
      "SELECT bool_and(l.quantity_received>=l.quantity_ordered) AS complete FROM nodaltra_purchase_order_lines l WHERE l.tenant_id=$1 AND l.location_id=$2 AND l.purchase_order_id=$3",
      [auth.tenantId,auth.locationId,purchaseOrderId]
    );
    const newStatus=totals.rows[0].complete?"received":"partially_received";
    await client.query(
      "UPDATE nodaltra_purchase_orders SET status=$4,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3",
      [auth.tenantId,auth.locationId,purchaseOrderId,newStatus]
    );
    return { receiptId,purchaseOrderId,status:"posted",purchaseOrderStatus:newStatus,replayed:false };
  });
  return context.json({ ok:true,receipt },receipt.replayed?200:201);
});

api.get("/carriers", async context => {
  const carriers=await authorized(context,"logistics.read","carrier_network",async(client,auth)=>{
    const result=await client.query(
      "SELECT carrier_id AS \"carrierId\",name,carrier_type AS \"carrierType\",contact_name AS \"contactName\",phone,email,service_regions AS \"serviceRegions\",status,created_at AS \"createdAt\" FROM nodaltra_carriers WHERE tenant_id=$1 AND location_id=$2 ORDER BY name",
      [auth.tenantId,auth.locationId]
    );return result.rows;
  });
  return context.json({carriers});
});

api.post("/carriers", async context => {
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,8*1024));
  const carrier=await authorized(context,"logistics.manage","carrier_network",async(client,auth)=>{
    const regions=body.serviceRegions??[];
    if(!Array.isArray(regions)||regions.length>100||regions.some(x=>typeof x!=="string"||!x.trim()||x.length>120))inputError("INVALID_SERVICE_REGIONS","Las regiones de servicio no son válidas.");
    const result=await client.query(
      "INSERT INTO nodaltra_carriers(tenant_id,location_id,carrier_id,name,carrier_type,contact_name,phone,email,service_regions,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,'active') RETURNING carrier_id AS \"carrierId\",name,carrier_type AS \"carrierType\",status",
      [auth.tenantId,auth.locationId,randomUUID(),requiredString(body.name,"name"),body.carrierType==="own_fleet"?"own_fleet":"third_party",optionalString(body.contactName,120),optionalString(body.phone,40),optionalString(body.email,254),JSON.stringify(regions)]
    );return result.rows[0];
  });
  return context.json({ok:true,carrier},201);
});

api.get("/routes",async context=>{
  const routes=await authorized(context,"logistics.read","logistics_dispatch",async(client,auth)=>{
    const result=await client.query(
      "SELECT r.route_id AS \"routeId\",r.route_code AS \"routeCode\",r.status,r.carrier_id AS \"carrierId\",c.name AS \"carrierName\",r.planned_start AS \"plannedStart\",r.actual_start AS \"actualStart\",r.actual_end AS \"actualEnd\",r.driver_name AS \"driverName\",r.vehicle_reference AS \"vehicleReference\",count(s.stop_id)::int AS \"stopCount\" FROM nodaltra_logistics_routes r LEFT JOIN nodaltra_carriers c ON c.tenant_id=r.tenant_id AND c.location_id=r.location_id AND c.carrier_id=r.carrier_id LEFT JOIN nodaltra_route_stops s ON s.tenant_id=r.tenant_id AND s.location_id=r.location_id AND s.route_id=r.route_id WHERE r.tenant_id=$1 AND r.location_id=$2 GROUP BY r.route_id,c.name ORDER BY r.created_at DESC LIMIT 200",
      [auth.tenantId,auth.locationId]
    );return result.rows;
  });return context.json({routes});
});

api.post("/routes",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,8*1024));
  const route=await authorized(context,"logistics.manage","logistics_dispatch",async(client,auth,user)=>{
    const result=await client.query(
      "INSERT INTO nodaltra_logistics_routes(tenant_id,location_id,route_id,carrier_id,route_code,status,planned_start,driver_name,vehicle_reference,distance_meters,notes,created_by) VALUES($1,$2,$3,$4,$5,'planned',$6,$7,$8,$9,$10,$11) RETURNING route_id AS \"routeId\",route_code AS \"routeCode\",status",
      [auth.tenantId,auth.locationId,randomUUID(),body.carrierId?validUuid(body.carrierId,"carrier"):null,requiredString(body.routeCode,"routeCode",64),dateValue(body.plannedStart,"plannedStart"),optionalString(body.driverName,120),optionalString(body.vehicleReference,80),Number.isSafeInteger(body.distanceMeters)&&body.distanceMeters>=0?body.distanceMeters:null,optionalString(body.notes,1000),user.userId]
    );return result.rows[0];
  });return context.json({ok:true,route},201);
});


api.get("/routes/:routeId/stops", async context => {
  const stops = await authorized(context, "logistics.read", "logistics_dispatch", async (client, auth) => {
    const result = await client.query(
      "SELECT stop_id AS \"stopId\",sequence,shipment_id AS \"shipmentId\",stop_type AS \"stopType\",address_snapshot AS address,contact_name AS \"contactName\",contact_phone AS \"contactPhone\",planned_arrival AS \"plannedArrival\",actual_arrival AS \"actualArrival\",completed_at AS \"completedAt\",status,notes FROM nodaltra_route_stops WHERE tenant_id=$1 AND location_id=$2 AND route_id=$3 ORDER BY sequence",
      [auth.tenantId, auth.locationId, validUuid(context.req.param("routeId"), "route")]
    );
    return result.rows;
  });
  return context.json({ stops });
});

api.post("/routes/:routeId/stops",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,8*1024));
  const stop=await authorized(context,"logistics.manage","logistics_dispatch",async(client,auth)=>{
    const routeId=validUuid(context.req.param("routeId"),"route");
    const sequence=Number(body.sequence);
    if(!Number.isSafeInteger(sequence)||sequence<1)inputError("INVALID_STOP_SEQUENCE","La secuencia debe ser un entero positivo.");
    const type=["pickup","dropoff","waypoint"].includes(body.stopType)?body.stopType:"waypoint";
    const address=record(body.address,"La dirección");
    if(!requiredString(address.address,"address",300)||!requiredString(address.city,"city",120))inputError("INVALID_ADDRESS","La dirección requiere calle y ciudad.");
    const result=await client.query(
      "INSERT INTO nodaltra_route_stops(tenant_id,location_id,route_id,stop_id,sequence,shipment_id,stop_type,address_snapshot,contact_name,contact_phone,planned_arrival,notes) " +
      "SELECT $1,$2,r.route_id,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12 FROM nodaltra_logistics_routes r WHERE r.tenant_id=$1 AND r.location_id=$2 AND r.route_id=$3 AND r.status IN ('draft','planned') " +
      "RETURNING stop_id AS \"stopId\",route_id AS \"routeId\",sequence,status",
      [auth.tenantId,auth.locationId,routeId,randomUUID(),sequence,body.shipmentId?validUuid(body.shipmentId,"shipment"):null,type,JSON.stringify(address),optionalString(body.contactName,180),optionalString(body.contactPhone,40),dateValue(body.plannedArrival,"plannedArrival"),optionalString(body.notes,500)]
    );
    if(!result.rowCount)inputError("ROUTE_NOT_FOUND_OR_LOCKED","La ruta no existe o ya fue despachada.",409);
    return result.rows[0];
  });return context.json({ok:true,stop},201);
});


api.post("/routes/:routeId/stops/:stopId/status", async context => {
  requireOrigin(context, context.env || {});
  const body = record(await readJson(context, 4 * 1024));
  const stop = await authorized(context, "logistics.manage", "logistics_dispatch", async (client, auth, user) => {
    const routeId = validUuid(context.req.param("routeId"), "route");
    const stopId = validUuid(context.req.param("stopId"), "stop");
    const current = await client.query(
      "SELECT s.status,s.shipment_id,s.stop_type FROM nodaltra_route_stops s JOIN nodaltra_logistics_routes r ON r.tenant_id=s.tenant_id AND r.location_id=s.location_id AND r.route_id=s.route_id WHERE s.tenant_id=$1 AND s.location_id=$2 AND s.route_id=$3 AND s.stop_id=$4 AND r.status IN ('dispatched','in_progress') FOR UPDATE OF s,r",
      [auth.tenantId, auth.locationId, routeId, stopId]
    );
    if (!current.rowCount) inputError("ROUTE_STOP_NOT_ACTIVE", "La parada no existe o la ruta no está despachada.", 404);
    const next = body.status;
    statusTransition(current.rows[0].status, next, { pending: ["arrived","failed","skipped"], arrived: ["completed","failed"] });
    const updated = await client.query(
      "UPDATE nodaltra_route_stops SET status=$5,actual_arrival=CASE WHEN $5='arrived' THEN now() ELSE actual_arrival END,completed_at=CASE WHEN $5='completed' THEN now() ELSE completed_at END WHERE tenant_id=$1 AND location_id=$2 AND route_id=$3 AND stop_id=$4 RETURNING stop_id AS \"stopId\",status",
      [auth.tenantId, auth.locationId, routeId, stopId, next]
    );
    const shipmentId = current.rows[0].shipment_id;
    if (next === "completed" && shipmentId && current.rows[0].stop_type === "dropoff") {
      const delivered = await client.query(
        "UPDATE nodaltra_shipments SET status='delivered',delivered_at=now(),updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND shipment_id=$3 AND status IN ('dispatched','in_transit') RETURNING shipment_id",
        [auth.tenantId, auth.locationId, shipmentId]
      );
      if (delivered.rowCount) await client.query(
        "INSERT INTO nodaltra_shipment_events(tenant_id,location_id,event_id,shipment_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,'delivered',$5,$6::jsonb)",
        [auth.tenantId, auth.locationId, randomUUID(), shipmentId, user.userId, JSON.stringify({ routeId, stopId })]
      );
    }
    const remaining = await client.query(
      "SELECT count(*)::int AS count FROM nodaltra_route_stops WHERE tenant_id=$1 AND location_id=$2 AND route_id=$3 AND status NOT IN ('completed','skipped')",
      [auth.tenantId, auth.locationId, routeId]
    );
    if (remaining.rows[0].count === 0) {
      await client.query("UPDATE nodaltra_logistics_routes SET status='completed',actual_end=now(),updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND route_id=$3", [auth.tenantId, auth.locationId, routeId]);
    } else {
      await client.query("UPDATE nodaltra_logistics_routes SET status='in_progress',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND route_id=$3 AND status='dispatched'", [auth.tenantId, auth.locationId, routeId]);
    }
    return updated.rows[0];
  });
  return context.json({ ok: true, stop });
});

api.get("/shipments",async context=>{
  const shipments=await authorized(context,"logistics.read","logistics_dispatch",async(client,auth)=>{
    const result=await client.query(
      "SELECT s.shipment_id AS \"shipmentId\",s.source_type AS \"sourceType\",s.source_id AS \"sourceId\",s.direction,s.status,s.carrier_id AS \"carrierId\",c.name AS \"carrierName\",s.tracking_number AS \"trackingNumber\",s.recipient_name AS \"recipientName\",s.address_snapshot AS address,s.expected_delivery_at AS \"expectedDeliveryAt\",s.created_at AS \"createdAt\" FROM nodaltra_shipments s LEFT JOIN nodaltra_carriers c ON c.tenant_id=s.tenant_id AND c.location_id=s.location_id AND c.carrier_id=s.carrier_id WHERE s.tenant_id=$1 AND s.location_id=$2 ORDER BY s.created_at DESC LIMIT 200",
      [auth.tenantId,auth.locationId]
    );return result.rows;
  });return context.json({shipments});
});

api.post("/shipments",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,12*1024));
  const shipment=await authorized(context,"logistics.manage","logistics_dispatch",async(client,auth,user)=>{
    const sourceType=["purchase_order","b2b_order","manual"].includes(body.sourceType)?body.sourceType:"manual";
    const sourceId=body.sourceId?validUuid(body.sourceId,"source"):null;
    if(sourceType==="purchase_order"&&sourceId){
      const exists=await client.query("SELECT 1 FROM nodaltra_purchase_orders WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3",[auth.tenantId,auth.locationId,sourceId]);
      if(!exists.rowCount)inputError("SHIPMENT_SOURCE_NOT_FOUND","La orden de compra de origen no existe.",404);
    }
    if(sourceType==="b2b_order"&&sourceId){
      const exists=await client.query("SELECT 1 FROM nodaltra_b2b_orders WHERE order_id=$1 AND ((buyer_tenant_id=$2 AND buyer_location_id=$3) OR (seller_tenant_id=$2 AND seller_location_id=$3))",[sourceId,auth.tenantId,auth.locationId]);
      if(!exists.rowCount)inputError("SHIPMENT_SOURCE_NOT_FOUND","La orden B2B no pertenece a esta organización.",404);
    }
    const address=record(body.address,"La dirección");
    requiredString(address.address,"address",300);requiredString(address.city,"city",120);
    const result=await client.query(
      "INSERT INTO nodaltra_shipments(tenant_id,location_id,shipment_id,carrier_id,source_type,source_id,direction,status,tracking_number,recipient_name,recipient_phone,address_snapshot,expected_delivery_at,idempotency_key,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,'ready',$8,$9,$10,$11::jsonb,$12,$13,$14) RETURNING shipment_id AS \"shipmentId\",status,direction",
      [auth.tenantId,auth.locationId,randomUUID(),body.carrierId?validUuid(body.carrierId,"carrier"):null,sourceType,sourceId,body.direction==="inbound"?"inbound":"outbound",optionalString(body.trackingNumber,120),requiredString(body.recipientName,"recipientName"),optionalString(body.recipientPhone,40),JSON.stringify(address),dateValue(body.expectedDeliveryAt,"expectedDeliveryAt"),idempotency(body.idempotencyKey),user.userId]
    );
    await client.query("INSERT INTO nodaltra_shipment_events(tenant_id,location_id,event_id,shipment_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,'created',$5,'{}'::jsonb)",[auth.tenantId,auth.locationId,randomUUID(),result.rows[0].shipmentId,user.userId]);
    return result.rows[0];
  });return context.json({ok:true,shipment},201);
});

api.post("/routes/:routeId/dispatch",async context=>{
  requireOrigin(context,context.env||{});
  const result=await authorized(context,"logistics.manage","logistics_dispatch",async(client,auth,user)=>{
    const routeId=validUuid(context.req.param("routeId"),"route");
    const route=await client.query(
      "UPDATE nodaltra_logistics_routes SET status='dispatched',actual_start=COALESCE(actual_start,now()),updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND route_id=$3 AND status IN ('planned','in_progress') AND EXISTS (SELECT 1 FROM nodaltra_route_stops st WHERE st.tenant_id=$1 AND st.location_id=$2 AND st.route_id=$3) RETURNING route_id",
      [auth.tenantId,auth.locationId,routeId]
    );
    if(!route.rowCount)inputError("ROUTE_NOT_DISPATCHABLE","La ruta no existe o no está planificada.",409);
    await client.query(
      "WITH changed AS (UPDATE nodaltra_shipments s SET status='dispatched',carrier_id=COALESCE(s.carrier_id,r.carrier_id),dispatched_at=COALESCE(s.dispatched_at,now()),updated_at=now() FROM nodaltra_route_stops st JOIN nodaltra_logistics_routes r ON r.tenant_id=st.tenant_id AND r.location_id=st.location_id AND r.route_id=st.route_id WHERE st.tenant_id=$1 AND st.location_id=$2 AND st.route_id=$3 AND st.shipment_id=s.shipment_id AND s.tenant_id=st.tenant_id AND s.location_id=st.location_id AND s.status='ready' RETURNING s.shipment_id) INSERT INTO nodaltra_shipment_events(tenant_id,location_id,event_id,shipment_id,event_type,actor_id,details) SELECT $1,$2,gen_random_uuid(),changed.shipment_id,'dispatched',$4,jsonb_build_object('routeId',$3::text) FROM changed",
      [auth.tenantId,auth.locationId,routeId,user.userId]
    );
    return {routeId,status:"dispatched"};
  });return context.json({ok:true,...result});
});

api.post("/shipments/:shipmentId/status",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,4*1024));
  const updated=await authorized(context,"logistics.manage","logistics_dispatch",async(client,auth,user)=>{
    const shipmentId=validUuid(context.req.param("shipmentId"),"shipment");
    const next=body.status;
    const transitions={ready:["dispatched","cancelled"],dispatched:["in_transit","failed","returned"],in_transit:["delivered","failed","returned"],failed:["returned","cancelled"]};
    const currentResult=await client.query("SELECT status FROM nodaltra_shipments WHERE tenant_id=$1 AND location_id=$2 AND shipment_id=$3 FOR UPDATE",[auth.tenantId,auth.locationId,shipmentId]);
    if(!currentResult.rowCount)inputError("SHIPMENT_NOT_FOUND","El envío no existe.",404);
    statusTransition(currentResult.rows[0].status,next,transitions);
    const result=await client.query(
      "UPDATE nodaltra_shipments SET status=$4,dispatched_at=CASE WHEN $4='dispatched' THEN now() ELSE dispatched_at END,delivered_at=CASE WHEN $4='delivered' THEN now() ELSE delivered_at END,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND shipment_id=$3 RETURNING shipment_id AS \"shipmentId\",status",
      [auth.tenantId,auth.locationId,shipmentId,next]
    );
    await client.query("INSERT INTO nodaltra_shipment_events(tenant_id,location_id,event_id,shipment_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)",[auth.tenantId,auth.locationId,randomUUID(),shipmentId,next,user.userId,JSON.stringify({note:optionalString(body.note,500)})]);
    return result.rows[0];
  });return context.json({ok:true,shipment:updated});
});

api.get("/payments",async context=>{
  const payments=await authorized(context,"finance.read","finance_cash_payments",async(client,auth)=>{
    const result=await client.query(
      "SELECT payment_id AS \"paymentId\",direction,source_type AS \"sourceType\",source_id AS \"sourceId\",counterparty_tenant_id AS \"counterpartyTenantId\",amount_minor AS \"amountMinor\",currency,method,status,external_reference AS \"externalReference\",settled_at AS \"settledAt\",created_at AS \"createdAt\" FROM nodaltra_payment_records WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 500",
      [auth.tenantId,auth.locationId]
    );return result.rows;
  });return context.json({payments});
});

api.post("/payments",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,8*1024));
  const payment=await authorized(context,"finance.manage","finance_cash_payments",async(client,auth,user)=>{
    const key=idempotency(body.idempotencyKey);
    const prior=await client.query("SELECT payment_id AS \"paymentId\",status FROM nodaltra_payment_records WHERE tenant_id=$1 AND location_id=$2 AND idempotency_key=$3",[auth.tenantId,auth.locationId,key]);
    if(prior.rowCount)return {...prior.rows[0],replayed:true};
    const direction=["payable","receivable"].includes(body.direction)?body.direction:null;
    if(!direction)inputError("INVALID_PAYMENT_DIRECTION","Indica si el movimiento es por pagar o por cobrar.");
    const sourceType=["purchase_order","b2b_order","manual"].includes(body.sourceType)?body.sourceType:"manual";
    const sourceId=body.sourceId?validUuid(body.sourceId,"source"):null;
    if(sourceType==="purchase_order"&&sourceId){
      const exists=await client.query("SELECT 1 FROM nodaltra_purchase_orders WHERE tenant_id=$1 AND location_id=$2 AND purchase_order_id=$3",[auth.tenantId,auth.locationId,sourceId]);
      if(!exists.rowCount)inputError("PAYMENT_SOURCE_NOT_FOUND","La orden de compra no existe en esta sucursal.",404);
      if(direction!=="payable")inputError("PAYMENT_DIRECTION_MISMATCH","Una orden de compra genera un saldo por pagar.");
    }
    if(sourceType==="b2b_order"&&sourceId){
      const order=await client.query("SELECT buyer_tenant_id,seller_tenant_id FROM nodaltra_b2b_orders WHERE order_id=$1 AND ((buyer_tenant_id=$2 AND buyer_location_id=$3) OR (seller_tenant_id=$2 AND seller_location_id=$3))",[sourceId,auth.tenantId,auth.locationId]);
      if(!order.rowCount)inputError("PAYMENT_SOURCE_NOT_FOUND","La orden B2B no pertenece a esta organización.",404);
      const expected=order.rows[0].buyer_tenant_id===auth.tenantId?"payable":"receivable";
      if(direction!==expected)inputError("PAYMENT_DIRECTION_MISMATCH","La dirección del pago no coincide con el rol de la organización en la orden.");
    }
    const method=["cash","bank_transfer","card_terminal","external_processor","other"].includes(body.method)?body.method:"other";
    const currencyCode=currency(body.currency);
    const result=await client.query(
      "INSERT INTO nodaltra_payment_records(tenant_id,location_id,payment_id,direction,source_type,source_id,counterparty_tenant_id,amount_minor,currency,method,status,external_reference,idempotency_key,notes,recorded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',$11,$12,$13,$14) RETURNING payment_id AS \"paymentId\",direction,amount_minor AS \"amountMinor\",currency,method,status,created_at AS \"createdAt\"",
      [auth.tenantId,auth.locationId,randomUUID(),direction,sourceType,sourceId,body.counterpartyTenantId?requiredString(body.counterpartyTenantId,"counterpartyTenantId",128):null,integerMoney(body.amountMinor,"amountMinor",{positive:true}),currencyCode,method,optionalString(body.externalReference,180),key,optionalString(body.notes,1000),user.userId]
    );
    await client.query("INSERT INTO nodaltra_payment_events(tenant_id,location_id,event_id,payment_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,'created',$5,$6::jsonb)",[auth.tenantId,auth.locationId,randomUUID(),result.rows[0].paymentId,user.userId,JSON.stringify({amountMinor:body.amountMinor,currency:currencyCode})]);
    return {...result.rows[0],replayed:false};
  });return context.json({ok:true,payment},payment.replayed?200:201);
});

api.post("/payments/:paymentId/status",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,4*1024));
  const payment=await authorized(context,"finance.manage","finance_cash_payments",async(client,auth,user)=>{
    const paymentId=validUuid(context.req.param("paymentId"),"payment");
    const current=await client.query("SELECT status FROM nodaltra_payment_records WHERE tenant_id=$1 AND location_id=$2 AND payment_id=$3 FOR UPDATE",[auth.tenantId,auth.locationId,paymentId]);
    if(!current.rowCount)inputError("PAYMENT_NOT_FOUND","El pago no existe.",404);
    const next=body.status;
    const transitions={pending:["settled","failed","voided"],failed:["pending","voided"],settled:["reversed"],voided:[],reversed:[]};
    statusTransition(current.rows[0].status,next,transitions);
    const result=await client.query(
      "UPDATE nodaltra_payment_records SET status=$4,settled_at=CASE WHEN $4='settled' THEN now() WHEN $4='reversed' THEN settled_at ELSE NULL END,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND payment_id=$3 RETURNING payment_id AS \"paymentId\",status,settled_at AS \"settledAt\"",
      [auth.tenantId,auth.locationId,paymentId,next]
    );
    await client.query("INSERT INTO nodaltra_payment_events(tenant_id,location_id,event_id,payment_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)",[auth.tenantId,auth.locationId,randomUUID(),paymentId,next,user.userId,JSON.stringify({note:optionalString(body.note,500)})]);
    return result.rows[0];
  });return context.json({ok:true,payment});
});


api.get("/reconciliations", async context => {
  const reconciliations = await authorized(context, "finance.read", "finance_cash_payments", async (client, auth) => {
    const result = await client.query(
      "SELECT batch_id AS \"batchId\",source,statement_reference AS \"statementReference\",currency,status,total_statement_minor AS \"totalStatementMinor\",total_matched_minor AS \"totalMatchedMinor\",created_at AS \"createdAt\",reconciled_at AS \"reconciledAt\" FROM nodaltra_reconciliation_batches WHERE tenant_id=$1 AND location_id=$2 ORDER BY created_at DESC LIMIT 200",
      [auth.tenantId, auth.locationId]
    );
    return result.rows;
  });
  return context.json({ reconciliations });
});

api.post("/reconciliations",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,32*1024));
  const batch=await authorized(context,"finance.manage","finance_cash_payments",async(client,auth,user)=>{
    const currencyCode=currency(body.currency);
    const lines=requireArray(body.lines,"reconciliation lines",1,250);
    const batchId=randomUUID();
    await client.query(
      "INSERT INTO nodaltra_reconciliation_batches(tenant_id,location_id,batch_id,source,statement_reference,currency,created_by) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [auth.tenantId,auth.locationId,batchId,["bank_statement","cash_closure","processor_report","manual"].includes(body.source)?body.source:"manual",optionalString(body.statementReference,180),currencyCode,user.userId]
    );
    let statementTotal=0,matchedTotal=0,matched=0,differences=0,unmatched=0;
    for(const input of lines){
      const line=record(input,"Cada línea de conciliación");
      const statementAmount=integerMoney(line.statementAmountMinor,"statementAmountMinor");
      statementTotal+=statementAmount;
      if(!Number.isSafeInteger(statementTotal))inputError("AMOUNT_TOO_LARGE","El total de conciliación supera el límite seguro.");
      let payment=null,matchStatus="unmatched",paymentAmount=null;
      if(line.paymentId){
        const found=await client.query(
          "SELECT payment_id,amount_minor,currency,external_reference,status FROM nodaltra_payment_records WHERE tenant_id=$1 AND location_id=$2 AND payment_id=$3",
          [auth.tenantId,auth.locationId,validUuid(line.paymentId,"payment")]
        );
        if(!found.rowCount)inputError("PAYMENT_NOT_FOUND","Un pago de la conciliación no existe en esta sucursal.",404);
        payment=found.rows[0];paymentAmount=Number(payment.amount_minor);
        if(payment.currency.trim()!==currencyCode || payment.status!=="settled")matchStatus="difference";
        else if(paymentAmount===statementAmount)matchStatus="matched";
        else matchStatus="difference";
      }
      if(matchStatus==="matched"){matched++;matchedTotal+=statementAmount;}else if(matchStatus==="difference")differences++;else unmatched++;
      await client.query(
        "INSERT INTO nodaltra_reconciliation_lines(tenant_id,location_id,batch_id,line_id,payment_id,external_reference,statement_amount_minor,payment_amount_minor,currency,match_status,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
        [auth.tenantId,auth.locationId,batchId,randomUUID(),payment?.payment_id||null,optionalString(line.externalReference,180),statementAmount,paymentAmount,currencyCode,matchStatus,optionalString(line.notes,500)]
      );
      if(matchStatus==="matched"&&payment){
        await client.query("INSERT INTO nodaltra_payment_events(tenant_id,location_id,event_id,payment_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,'reconciled',$5,$6::jsonb)",[auth.tenantId,auth.locationId,randomUUID(),payment.payment_id,user.userId,JSON.stringify({batchId})]);
      }
    }
    const status=matched===lines.length?"reconciled":"partial";
    await client.query(
      "UPDATE nodaltra_reconciliation_batches SET total_statement_minor=$4,total_matched_minor=$5,status=$6,reconciled_at=CASE WHEN $6='reconciled' THEN now() ELSE NULL END WHERE tenant_id=$1 AND location_id=$2 AND batch_id=$3",
      [auth.tenantId,auth.locationId,batchId,statementTotal,matchedTotal,status]
    );
    return {batchId,status,statementTotalMinor:statementTotal,matchedTotalMinor:matchedTotal,matched,differences,unmatched};
  });return context.json({ok:true,reconciliation:batch},201);
});

api.get("/marketplace/listings",async context=>{
  const env=context.env||{};
  const pool=poolFor(env);
  const filters=[];
  const params=[];
  if(context.req.query("category")){params.push(context.req.query("category").slice(0,100));filters.push("category=$"+params.length);}
  if(context.req.query("region")){params.push("%"+context.req.query("region").slice(0,120)+"%");filters.push("region ILIKE $"+params.length);}
  if(context.req.query("q")){params.push("%"+context.req.query("q").slice(0,100)+"%");filters.push("(title ILIKE $"+params.length+" OR description ILIKE $"+params.length+")");}
  const result=await withTransaction(pool,client=>client.query(
    "SELECT tenant_id AS \"sellerTenantId\",location_id AS \"sellerLocationId\",listing_id AS \"listingId\",title,description,category,unit,price_minor AS \"priceMinor\",currency,minimum_quantity::text AS \"minimumQuantity\",available_quantity::text AS \"availableQuantity\",region,information_status AS \"informationStatus\",updated_at AS \"updatedAt\" FROM nodaltra_b2b_listings WHERE published=true AND status='active' "+(filters.length?"AND "+filters.join(" AND "):"")+" ORDER BY updated_at DESC LIMIT 100",
    params
  ));
  return context.json({listings:result.rows});
});

api.post("/marketplace/listings",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,12*1024));
  const listing=await authorized(context,"b2b.manage","b2b_network",async(client,auth,user)=>{
    const result=await client.query(
      "INSERT INTO nodaltra_b2b_listings(tenant_id,location_id,listing_id,catalog_item_id,title,description,category,unit,price_minor,currency,minimum_quantity,available_quantity,region,information_status,status,published,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'pending',$14,$15,$16) RETURNING listing_id AS \"listingId\",title,status,published,created_at AS \"createdAt\"",
      [auth.tenantId,auth.locationId,randomUUID(),body.catalogItemId?requiredString(body.catalogItemId,"catalogItemId",128):null,requiredString(body.title,"title"),optionalString(body.description,2000)||"",requiredString(body.category,"category",100),requiredString(body.unit,"unit",40),integerMoney(body.priceMinor,"priceMinor"),currency(body.currency),decimal(body.minimumQuantity??"1","minimumQuantity"),body.availableQuantity==null?null:decimal(body.availableQuantity,"availableQuantity",{positive:false}),optionalString(body.region,120),body.publish===true?"active":"draft",body.publish===true,user.userId]
    );return result.rows[0];
  });return context.json({ok:true,listing},201);
});

api.post("/marketplace/listings/:listingId/publish",async context=>{
  requireOrigin(context,context.env||{});
  const result=await authorized(context,"b2b.manage","b2b_network",async(client,auth)=>{
    const listingId=validUuid(context.req.param("listingId"),"listing");
    const updated=await client.query(
      "UPDATE nodaltra_b2b_listings SET published=true,status='active',updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND listing_id=$3 AND status IN ('draft','paused','active') RETURNING listing_id AS \"listingId\",published,status",
      [auth.tenantId,auth.locationId,listingId]
    );
    if(!updated.rowCount)inputError("LISTING_NOT_FOUND","El anuncio no existe en esta sucursal.",404);
    return updated.rows[0];
  });return context.json({ok:true,listing:result});
});

api.post("/marketplace/orders",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,12*1024));
  const order=await authorized(context,"b2b.manage","b2b_network",async(client,auth,user)=>{
    const listingId=validUuid(body.listingId,"listing");
    const key=idempotency(body.idempotencyKey);
    const prior=await client.query("SELECT order_id AS \"orderId\",status,total_minor AS \"totalMinor\" FROM nodaltra_b2b_orders WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND idempotency_key=$3",[auth.tenantId,auth.locationId,key]);
    if(prior.rowCount)return {...prior.rows[0],replayed:true};
    const listing=await client.query(
      "SELECT tenant_id,location_id,listing_id,title,unit,price_minor,currency,minimum_quantity,available_quantity FROM nodaltra_b2b_listings WHERE listing_id=$1 AND published=true AND status='active' AND (available_quantity IS NULL OR available_quantity>0) FOR UPDATE",
      [listingId]
    );
    if(!listing.rowCount)inputError("MARKETPLACE_LISTING_NOT_FOUND","El anuncio ya no está disponible.",404);
    const item=listing.rows[0];
    if(item.tenant_id===auth.tenantId)inputError("SELF_TRADE_NOT_ALLOWED","Una organización no puede comprarse a sí misma.",409);
    const quantity=decimal(body.quantity,"quantity");
    if(Number(quantity)<Number(item.minimum_quantity))inputError("BELOW_MINIMUM_QUANTITY","La cantidad está por debajo del mínimo de compra.");
    if(item.available_quantity!=null && Number(quantity)>Number(item.available_quantity))inputError("INSUFFICIENT_LISTING_QUANTITY","La cantidad supera la disponibilidad publicada.",409);
    const total=minorForQuantity(quantity,Number(item.price_minor));
    const orderId=randomUUID();
    const created=await client.query(
      "INSERT INTO nodaltra_b2b_orders(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,listing_id,status,item_snapshot,quantity,unit_price_minor,total_minor,currency,idempotency_key,buyer_note,created_by) VALUES($1,$2,$3,$4,$5,$6,'submitted',$7::jsonb,$8,$9,$10,$11,$12,$13,$14) RETURNING order_id AS \"orderId\",status,total_minor AS \"totalMinor\",currency,created_at AS \"createdAt\"",
      [auth.tenantId,auth.locationId,item.tenant_id,item.location_id,orderId,listingId,JSON.stringify({title:item.title,unit:item.unit}),quantity,item.price_minor,total,item.currency.trim(),key,optionalString(body.note,1000),user.userId]
    );
    await client.query(
      "INSERT INTO nodaltra_b2b_order_lines(buyer_tenant_id,buyer_location_id,seller_tenant_id,seller_location_id,order_id,line_id,listing_id,title_snapshot,quantity,unit,unit_price_minor,line_total_minor,currency) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
      [auth.tenantId,auth.locationId,item.tenant_id,item.location_id,orderId,randomUUID(),listingId,item.title,quantity,item.unit,item.price_minor,total,item.currency.trim()]
    );
    await client.query(
      "INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$1,$2,'submitted',$5,'{}'::jsonb)",
      [auth.tenantId,auth.locationId,randomUUID(),orderId,user.userId]
    );
    await client.query("SELECT public.nodaltra_agro_reserve_order($1,$2,$3,$4,$5,NULL,NULL)",[auth.tenantId,auth.locationId,orderId,listingId,quantity]);
    return {...created.rows[0],replayed:false};
  });return context.json({ok:true,order},order.replayed?200:201);
});

api.get("/marketplace/orders",async context=>{
  const orders=await authorized(context,"b2b.read","b2b_network",async(client,auth)=>{
    const result=await client.query(
      "SELECT order_id AS \"orderId\",buyer_tenant_id AS \"buyerTenantId\",buyer_location_id AS \"buyerLocationId\",seller_tenant_id AS \"sellerTenantId\",seller_location_id AS \"sellerLocationId\",listing_id AS \"listingId\",status,item_snapshot AS item,quantity::text,unit_price_minor AS \"unitPriceMinor\",total_minor AS \"totalMinor\",currency,buyer_note AS \"buyerNote\",seller_note AS \"sellerNote\",created_at AS \"createdAt\",updated_at AS \"updatedAt\" FROM nodaltra_b2b_orders WHERE buyer_tenant_id=$1 OR seller_tenant_id=$1 ORDER BY created_at DESC LIMIT 250",
      [auth.tenantId]
    );return result.rows;
  });return context.json({orders});
});

api.post("/marketplace/orders/:orderId/decision",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,4*1024));
  const result=await authorized(context,"b2b.manage","b2b_network",async(client,auth,user)=>{
    const orderId=validUuid(context.req.param("orderId"),"order");
    const current=await client.query("SELECT buyer_tenant_id,buyer_location_id,seller_tenant_id,status FROM nodaltra_b2b_orders WHERE order_id=$1 AND (buyer_tenant_id=$2 OR seller_tenant_id=$2) FOR UPDATE",[orderId,auth.tenantId]);
    if(!current.rowCount)inputError("B2B_ORDER_NOT_FOUND","La orden B2B no existe para esta organización.",404);
    const row=current.rows[0];
    const decision=body.decision;
    let next;
    if(auth.tenantId===row.seller_tenant_id && row.status==="submitted" && ["accept","reject"].includes(decision))next=decision==="accept"?"accepted":"rejected";
    else if(auth.tenantId===row.buyer_tenant_id && ["submitted","accepted"].includes(row.status) && decision==="cancel")next="cancelled";
    else inputError("B2B_DECISION_NOT_ALLOWED","La decisión no corresponde al participante o estado actual.",409);
    const updated=await client.query(
      "UPDATE nodaltra_b2b_orders SET status=$2,decided_by=$3,decided_at=now(),seller_note=CASE WHEN $2 IN ('accepted','rejected') THEN $4 ELSE seller_note END,buyer_note=CASE WHEN $2='cancelled' AND $4 IS NOT NULL THEN $4 ELSE buyer_note END,updated_at=now() WHERE buyer_tenant_id=$5 AND buyer_location_id=$6 AND order_id=$1 RETURNING order_id AS \"orderId\",status",
      [orderId,next,user.userId,optionalString(body.note,1000),row.buyer_tenant_id,row.buyer_location_id]
    );
    await client.query(
      "INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)",
      [auth.tenantId,auth.locationId,randomUUID(),orderId,row.buyer_tenant_id,row.buyer_location_id,next,user.userId,JSON.stringify({note:optionalString(body.note,1000)})]
    );
    await client.query("SELECT public.nodaltra_agro_apply_order_transition($1,$2,$3)",[row.buyer_tenant_id,row.buyer_location_id,orderId]);
    return updated.rows[0];
  });return context.json({ok:true,order:result});
});

api.post("/marketplace/orders/:orderId/status",async context=>{
  requireOrigin(context,context.env||{});
  const body=record(await readJson(context,4*1024));
  const result=await authorized(context,"b2b.manage","b2b_network",async(client,auth,user)=>{
    const orderId=validUuid(context.req.param("orderId"),"order");
    const current=await client.query("SELECT buyer_tenant_id,buyer_location_id,seller_tenant_id,status FROM nodaltra_b2b_orders WHERE order_id=$1 AND (buyer_tenant_id=$2 OR seller_tenant_id=$2) FOR UPDATE",[orderId,auth.tenantId]);
    if(!current.rowCount)inputError("B2B_ORDER_NOT_FOUND","La orden B2B no existe para esta organización.",404);
    const row=current.rows[0],next=body.status;
    const sellerFlow={accepted:["processing"],processing:["ready"],ready:["dispatched"],dispatched:["delivered"]};
    const buyerFlow={delivered:["completed"]};
    const allowed=auth.tenantId===row.seller_tenant_id?sellerFlow:auth.tenantId===row.buyer_tenant_id?buyerFlow:{};
    statusTransition(row.status,next,allowed);
    const updated=await client.query(
      "UPDATE nodaltra_b2b_orders SET status=$4,updated_at=now() WHERE buyer_tenant_id=$1 AND buyer_location_id=$2 AND order_id=$3 RETURNING order_id AS \"orderId\",status",
      [row.buyer_tenant_id,row.buyer_location_id,orderId,next]
    );
    await client.query(
      "INSERT INTO nodaltra_b2b_order_events(actor_tenant_id,actor_location_id,event_id,order_id,buyer_tenant_id,buyer_location_id,event_type,actor_id,details) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)",
      [auth.tenantId,auth.locationId,randomUUID(),orderId,row.buyer_tenant_id,row.buyer_location_id,next,user.userId,JSON.stringify({note:optionalString(body.note,500)})]
    );
    await client.query("SELECT public.nodaltra_agro_apply_order_transition($1,$2,$3)",[row.buyer_tenant_id,row.buyer_location_id,orderId]);
    return updated.rows[0];
  });return context.json({ok:true,order:result});
});

export default api;

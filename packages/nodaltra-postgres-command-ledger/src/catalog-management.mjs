const ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,79}$/;
const CURRENCIES = new Set(['MXN','USD']);
const STATIONS = new Set(['bar','kitchen','none']);
export class CatalogManagementError extends Error {
 constructor(code,message,status=400){super(message);this.name='CatalogManagementError';this.code=code;this.status=status;}
}
function validate(input,{allowStatus=true}={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new CatalogManagementError('INVALID_CATALOG_ITEM','El producto debe ser un objeto.');
 const name=typeof input.name==='string'?input.name.trim():'';
 if(!name||name.length>180)throw new CatalogManagementError('INVALID_PRODUCT_NAME','El nombre debe tener entre 1 y 180 caracteres.');
 if(!Number.isSafeInteger(input.priceMinor)||input.priceMinor<0||input.priceMinor>9000000000000)throw new CatalogManagementError('INVALID_PRODUCT_PRICE','El precio debe ser un entero no negativo en unidades menores.');
 const currency=input.currency||'MXN';
 if(!CURRENCIES.has(currency))throw new CatalogManagementError('INVALID_CURRENCY','La moneda debe ser MXN o USD.');
 const status=input.status||'active';
 if(allowStatus&&!['draft','active','inactive'].includes(status))throw new CatalogManagementError('INVALID_PRODUCT_STATUS','El estado no es válido.');
 const category=typeof input.category==='string'&&input.category.trim()?input.category.trim():'Otros';
 const description=typeof input.description==='string'?input.description.trim():'';
 const station=input.station||'bar';
 if(category.length>80)throw new CatalogManagementError('INVALID_PRODUCT_CATEGORY','La categoría no puede superar 80 caracteres.');
 if(description.length>1200)throw new CatalogManagementError('INVALID_PRODUCT_DESCRIPTION','La descripción no puede superar 1200 caracteres.');
 if(!STATIONS.has(station))throw new CatalogManagementError('INVALID_PRODUCT_STATION','La estación debe ser barra, cocina o ninguna.');
 return {name,priceMinor:input.priceMinor,currency,status,category,description,station};
}
async function requireManual(client,tenantId,locationId){
 const result=await client.query('SELECT source_mode,revision FROM nodaltra_catalog_control WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE',[tenantId,locationId]);
 if(!result.rowCount||result.rows[0].source_mode!=='manual')throw new CatalogManagementError('CATALOG_SOURCE_EXTERNAL','Este catálogo pertenece a una integración externa. Cambia explícitamente el origen a administración interna antes de editar.',409);
 return Number(result.rows[0].revision);
}
export async function readManagedCatalog(client,{tenantId,locationId}){
 const control=await client.query('SELECT source_mode,revision,updated_at AS "updatedAt" FROM nodaltra_catalog_control WHERE tenant_id=$1 AND location_id=$2',[tenantId,locationId]);
 const items=await client.query('SELECT item_id AS "productId",name,category,description,station,price_minor AS "priceMinor",currency,status,catalog_version AS "catalogVersion",updated_at AS "updatedAt" FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 ORDER BY category,name LIMIT 1000',[tenantId,locationId]);
 return {sourceMode:control.rows[0]?.source_mode||'external',revision:Number(control.rows[0]?.revision||0),items:items.rows};
}
export async function setCatalogSourceMode(client,{tenantId,locationId,sourceMode}){
 if(!['manual','external'].includes(sourceMode))throw new CatalogManagementError('INVALID_CATALOG_SOURCE','El origen debe ser manual o external.');
 const current=await client.query('SELECT source_mode,revision FROM nodaltra_catalog_control WHERE tenant_id=$1 AND location_id=$2 FOR UPDATE',[tenantId,locationId]);
 if(current.rowCount&&current.rows[0].source_mode===sourceMode)return {sourceMode,revision:Number(current.rows[0].revision)};
 const next=Number(current.rows[0]?.revision||0)+1;
 await client.query(`INSERT INTO nodaltra_catalog_control(tenant_id,location_id,source_mode,revision,updated_at) VALUES($1,$2,$3,$4,now()) ON CONFLICT(tenant_id,location_id) DO UPDATE SET source_mode=EXCLUDED.source_mode,revision=EXCLUDED.revision,updated_at=now()`,[tenantId,locationId,sourceMode,next]);
 return {sourceMode,revision:next};
}
export async function createCatalogItem(client,{tenantId,locationId,itemId,input}){
 if(!ID.test(itemId||''))throw new CatalogManagementError('INVALID_PRODUCT_ID','El identificador del producto no es válido.');
 const revision=await requireManual(client,tenantId,locationId),item=validate(input);
 await client.query('INSERT INTO nodaltra_catalog_items(tenant_id,location_id,item_id,name,category,description,station,price_minor,currency,status,catalog_version,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())',[tenantId,locationId,itemId,item.name,item.category,item.description,item.station,item.priceMinor,item.currency,item.status,'manual-'+String(revision+1).padStart(12,'0')]);
 await client.query('UPDATE nodaltra_catalog_control SET revision=revision+1,updated_at=now() WHERE tenant_id=$1 AND location_id=$2',[tenantId,locationId]);
 return {productId:itemId,...item,catalogVersion:'manual-'+String(revision+1).padStart(12,'0')};
}
export async function updateCatalogItem(client,{tenantId,locationId,itemId,input}){
 if(!ID.test(itemId||''))throw new CatalogManagementError('INVALID_PRODUCT_ID','El identificador del producto no es válido.');
 const revision=await requireManual(client,tenantId,locationId),item=validate(input);
 const prior=await client.query('SELECT catalog_version FROM nodaltra_catalog_items WHERE tenant_id=$1 AND location_id=$2 AND item_id=$3 FOR UPDATE',[tenantId,locationId,itemId]);
 if(!prior.rowCount)throw new CatalogManagementError('PRODUCT_NOT_FOUND','El producto no existe en esta sucursal.',404);
 if(typeof input.expectedCatalogVersion!=='string'||input.expectedCatalogVersion!==prior.rows[0].catalog_version)
  throw new CatalogManagementError('CATALOG_VERSION_CONFLICT','El producto cambió desde que abriste el editor. Actualiza la vista antes de guardar.',409);
 const version='manual-'+String(revision+1).padStart(12,'0');
 const result=await client.query('UPDATE nodaltra_catalog_items SET name=$4,category=$5,description=$6,station=$7,price_minor=$8,currency=$9,status=$10,catalog_version=$11,updated_at=now() WHERE tenant_id=$1 AND location_id=$2 AND item_id=$3 RETURNING item_id AS "productId",name,category,description,station,price_minor AS "priceMinor",currency,status,catalog_version AS "catalogVersion"',[tenantId,locationId,itemId,item.name,item.category,item.description,item.station,item.priceMinor,item.currency,item.status,version]);
 await client.query('UPDATE nodaltra_catalog_control SET revision=revision+1,updated_at=now() WHERE tenant_id=$1 AND location_id=$2',[tenantId,locationId]);
 return result.rows[0];
}

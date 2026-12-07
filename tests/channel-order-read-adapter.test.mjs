import test from "node:test";
import assert from "node:assert/strict";
import {
  createFloCafeChannelReadAdapter,
  compareWooToFloCafePriceParity
} from "../integrations/flocafe/channel-orders/channel-read-adapter.mjs";

function ok(payload) {
  return {ok:true,status:200,text:async()=>JSON.stringify(payload)};
}
function bad(status,payload) {
  return {ok:false,status,text:async()=>JSON.stringify(payload)};
}
const base="http://127.0.0.1:3001";

test("channel read adapter is token-callback based and advertises no write abilities",()=>{
  assert.throws(()=>createFloCafeChannelReadAdapter({baseUrl:base}),
    error=>error.code==="TOKEN_PROVIDER_REQUIRED");
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,getAccessToken:async()=>"temporary-integration-key",
    fetchImpl:async()=>ok({data:[]})
  });
  assert.equal(adapter.capabilities.readMappings,true);
  assert.equal(adapter.capabilities.readProducts,true);
  assert.equal(adapter.capabilities.readAddonGroups,true);
  assert.equal(adapter.capabilities.readTables,true);
  assert.equal(adapter.capabilities.writeOrders,false);
  assert.equal(adapter.capabilities.writePayments,false);
  assert.equal(adapter.capabilities.writeInventory,false);
  assert.equal(adapter.capabilities.writeMenu,false);
  assert.equal("submitChannelOrder" in adapter,false);
  assert.equal("post" in adapter,false);
});

test("mapping response uses the exact FloCafe data envelope and the token is never in the URL",async()=>{
  const calls=[];
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,
    getAccessToken:async()=>"secret-api-key",
    fetchImpl:async(url,options)=>{
      calls.push({url,options});
      return ok({data:[{
        entity_type:"product",entity_id:"pos-product-1",
        external_id:"woo-product:1001",in_sync:true,updated_at:"2026-12-07T18:00:00Z"
      }]});
    }
  });
  const result=await adapter.getMappings();
  assert.equal(result.data.length,1);
  assert.equal(result.data[0].external_id,"woo-product:1001");
  assert.equal(new URL(calls[0].url).pathname,"/api/integrations/v1/mappings");
  assert.equal(new URL(calls[0].url).search,"");
  assert.equal(calls[0].options.headers.Authorization,"Bearer secret-api-key");
  assert.equal(calls[0].options.method,"GET");
  assert.equal(calls[0].options.cache,"no-store");
  assert.equal(calls[0].options.redirect,"error");
});

test("products are paginated using limit and cursor, with one stable currency snapshot",async()=>{
  const urls=[];
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,
    getAccessToken:async()=>"key",
    fetchImpl:async(url)=>{
      const parsed=new URL(url);
      urls.push(parsed);
      if(!parsed.searchParams.get("cursor")) return ok({
        data:[{
          id:"pos-product-1",name:"Cappuccino",price:55.5,available:true,
          variants:[{id:"pos-variant-1",name:"Oat milk",price:61,online_price:61,available:true}]
        }],
        next_cursor:"Y3Vyc29yLTE=",
        currency:"MXN",
        fraction_digits:2
      });
      return ok({
        data:[{id:"pos-product-2",name:"Americano",price:42,available:true,variants:[]}],
        next_cursor:null,
        currency:"MXN",
        fraction_digits:2
      });
    }
  });
  const result=await adapter.listProducts();
  assert.equal(result.data.length,2);
  assert.equal(result.data[0].variants[0].online_price,61);
  assert.equal(result.currency,"MXN");
  assert.equal(result.fractionDigits,2);
  assert.equal(result.pageCount,2);
  assert.equal(urls[0].searchParams.get("limit"),"100");
  assert.equal(urls[1].searchParams.get("cursor"),"Y3Vyc29yLTE=");
});

test("add-on groups and dining tables preserve POS availability and identifiers",async()=>{
  const paths=[];
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,
    getAccessToken:async()=>"key",
    fetchImpl:async(url)=>{
      const path=new URL(url).pathname;
      paths.push(path);
      if(path.endsWith("/tables")) return ok({
        data:[{id:"pos-table-7",number:"7",capacity:4,floor:"Main",section:"Window",status:"available",available:true}],
        next_cursor:null
      });
      return ok({
        data:[{
          id:"addon-group-milk",name:"Milk",required:true,min_selection:0,max_selection:1,
          allow_multiple_quantities:false,available:true,
          addons:[{id:"addon-oat",name:"Oat milk",price:8,available:true}]
        }],
        next_cursor:null,
        currency:"MXN",fraction_digits:2
      });
    }
  });
  const [tables,groups]=await Promise.all([adapter.listTables(),adapter.listAddonGroups()]);
  assert.equal(tables.data[0].id,"pos-table-7");
  assert.equal(tables.data[0].available,true);
  assert.equal(groups.data[0].addons[0].id,"addon-oat");
  assert.ok(paths.some(path=>path.endsWith("/tables")));
  assert.ok(paths.some(path=>path.endsWith("/addon-groups")));
});

test("snapshot aggregates mappings, products, add-ons and optional tables",async()=>{
  const paths=[];
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,
    getAccessToken:async()=>"key",
    fetchImpl:async(url)=>{
      const path=new URL(url).pathname;
      paths.push(path);
      if(path.endsWith("/mappings")) return ok({data:[]});
      if(path.endsWith("/products")) return ok({data:[],next_cursor:null,currency:"MXN",fraction_digits:2});
      if(path.endsWith("/addon-groups")) return ok({data:[],next_cursor:null,currency:"MXN",fraction_digits:2});
      if(path.endsWith("/tables")) return ok({data:[],next_cursor:null});
      return bad(404,{error:{code:"not_found",message:"not found"}});
    }
  });
  const snapshot=await adapter.captureSnapshot({includeTables:true});
  assert.equal(snapshot.environment,"STAGING_READ_ONLY");
  assert.equal(snapshot.currency,"MXN");
  assert.ok(Array.isArray(snapshot.mappings));
  assert.ok(Array.isArray(snapshot.products));
  assert.ok(Array.isArray(snapshot.tables));
  assert.ok(Array.isArray(snapshot.addonGroups));
  assert.equal(snapshot.writesEnabled,false);
  assert.ok(paths.length>=4);
});

test("built-in Demo and missing API-key scopes are surfaced and never bypassed",async()=>{
  const demo=createFloCafeChannelReadAdapter({
    baseUrl:base,getAccessToken:async()=>"demo-key",
    fetchImpl:async()=>bad(403,{error:{code:"demo_mode",message:"API disabled in Demo"}})
  });
  await assert.rejects(()=>demo.getMappings(),error=>error.code==="DEMO_MODE_GUARD");

  const scope=createFloCafeChannelReadAdapter({
    baseUrl:base,getAccessToken:async()=>"limited-key",
    fetchImpl:async()=>bad(403,{error:{code:"missing_scope",message:"menu:read required",details:{scope:"menu:read"}}})
  });
  await assert.rejects(()=>scope.listProducts(),error=>error.code==="MISSING_SCOPE");
});

test("malformed mappings, products, tables and add-ons fail schema validation",async()=>{
  const make=(payload)=>createFloCafeChannelReadAdapter({
    baseUrl:base,getAccessToken:async()=>"key",fetchImpl:async()=>ok(payload)
  });
  await assert.rejects(()=>make({data:[{entity_type:"product"}]}).getMappings(),
    error=>error.code==="INVALID_MAPPING");
  await assert.rejects(()=>make({data:[{id:"p",price:"55",available:true,variants:[]}],next_cursor:null,currency:"MXN",fraction_digits:2}).listProducts(),
    error=>error.code==="INVALID_PRODUCT");
  await assert.rejects(()=>make({data:[{id:"t",number:null,status:"available",available:true}],next_cursor:null}).listTables(),
    error=>error.code==="INVALID_TABLE");
  await assert.rejects(()=>make({data:[{id:"g",name:"Milk",addons:[{id:"a",name:"Oat",price:"8",available:true}]}],next_cursor:null,currency:"MXN",fraction_digits:2}).listAddonGroups(),
    error=>error.code==="INVALID_ADDON");
});

test("currency or fraction-digit drift during pagination is blocked",async()=>{
  let page=0;
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,getAccessToken:async()=>"key",
    fetchImpl:async()=>{
      page++;
      return ok({
        data:[],
        next_cursor:page===1?"cursor-next":null,
        currency:page===1?"MXN":"USD",
        fraction_digits:page===1?2:2
      });
    }
  });
  await assert.rejects(()=>adapter.listProducts(),error=>error.code==="CURRENCY_CHANGED_DURING_SNAPSHOT");
});


test("Woo Store API minor-unit and FloCafe POS decimal prices compare exactly",()=>{
  const match=compareWooToFloCafePriceParity({
    wooPriceMinor:"5500",
    wooCurrency:"MXN",
    wooFractionDigits:2,
    wooTaxBasis:"EXCLUSIVE",
    floCafePrice:55,
    floCafeCurrency:"MXN",
    floCafeFractionDigits:2,
    floCafeTaxBasis:"EXCLUSIVE"
  });
  assert.equal(match.status,"MATCH");
  assert.equal(match.wooPriceMinor,5500);
  assert.equal(match.floCafePriceMinor,5500);
  assert.equal(match.deltaMinor,0);
});

test("price parity blocks different prices, currency, precision and tax display basis",()=>{
  const base={
    wooPriceMinor:"5500",wooCurrency:"MXN",wooFractionDigits:2,wooTaxBasis:"EXCLUSIVE",
    floCafePrice:55.01,floCafeCurrency:"MXN",floCafeFractionDigits:2,floCafeTaxBasis:"EXCLUSIVE"
  };
  const priceMismatch=compareWooToFloCafePriceParity(base);
  assert.equal(priceMismatch.status,"MISMATCH");
  assert.equal(priceMismatch.reason,"PRICE_MISMATCH");
  assert.equal(priceMismatch.deltaMinor,1);

  const currencyMismatch=compareWooToFloCafePriceParity({...base,floCafeCurrency:"USD"});
  assert.equal(currencyMismatch.reason,"CURRENCY_MISMATCH");

  const precisionMismatch=compareWooToFloCafePriceParity({...base,floCafeFractionDigits:0});
  assert.equal(precisionMismatch.reason,"CURRENCY_PRECISION_MISMATCH");

  const taxMismatch=compareWooToFloCafePriceParity({...base,floCafeTaxBasis:"INCLUSIVE"});
  assert.equal(taxMismatch.reason,"TAX_DISPLAY_BASIS_MISMATCH");

  const unknownBasis=compareWooToFloCafePriceParity({...base,wooTaxBasis:null});
  assert.equal(unknownBasis.status,"UNVERIFIED");
  assert.equal(unknownBasis.reason,"TAX_DISPLAY_BASIS_UNKNOWN");
});

test("price parity rejects unrepresentable precision and invalid Woo Store API minor amounts",()=>{
  const base={
    wooPriceMinor:"5500",wooCurrency:"MXN",wooFractionDigits:2,wooTaxBasis:"INCLUSIVE",
    floCafePrice:55.001,floCafeCurrency:"MXN",floCafeFractionDigits:2,floCafeTaxBasis:"INCLUSIVE"
  };
  const precision=compareWooToFloCafePriceParity(base);
  assert.equal(precision.status,"UNVERIFIED");
  assert.equal(precision.reason,"POS_PRICE_PRECISION_LOSS");
  const missing=compareWooToFloCafePriceParity({...base,wooPriceMinor:""});
  assert.equal(missing.status,"UNVERIFIED");
  assert.equal(missing.reason,"WOO_PRICE_MINOR_UNAVAILABLE");
});


test("snapshot rejects add-on money metadata that differs from POS product money metadata",async()=>{
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,getAccessToken:async()=>"key",
    fetchImpl:async(url)=>{
      const path=new URL(url).pathname;
      if(path.endsWith("/mappings")) return ok({data:[]});
      if(path.endsWith("/products")) return ok({data:[],next_cursor:null,currency:"MXN",fraction_digits:2});
      if(path.endsWith("/addon-groups")) return ok({data:[],next_cursor:null,currency:"USD",fraction_digits:2});
      return bad(404,{error:{code:"not_found",message:"not found"}});
    }
  });
  await assert.rejects(()=>adapter.captureSnapshot(),error=>error.code==="CURRENCY_CHANGED_DURING_SNAPSHOT");
});

test("numeric FloCafe table numbers are accepted while table IDs remain strings",async()=>{
  const adapter=createFloCafeChannelReadAdapter({
    baseUrl:base,getAccessToken:async()=>"key",
    fetchImpl:async()=>ok({
      data:[{id:"table-8",number:8,capacity:4,floor:"Main",section:"Patio",status:"available",available:true}],
      next_cursor:null
    })
  });
  const result=await adapter.listTables();
  assert.equal(result.data[0].id,"table-8");
  assert.equal(result.data[0].number,8);
});

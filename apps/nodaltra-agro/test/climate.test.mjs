import test from "node:test";
import assert from "node:assert/strict";
import {summarizePowerMonthly,CLIMATE_PARAMETERS,hasExplicitExternalProviderConsent} from "../src/climate.mjs";
function fixture(){
 const t2m={},precip={};
 for(let year=1991;year<=2020;year++){t2m[year+"01"]=10;t2m[year+"02"]=20;precip[year+"01"]=2;precip[year+"02"]=4;}
 t2m["202101"]=15;t2m["202102"]=25;t2m["202103"]=-999;t2m["202104"]=null;t2m["202105"]="";precip["202101"]=5;precip["202102"]=3;
 return {geometry:{coordinates:[-100.4,20.6,1800]},parameters:{T2M:{units:"C",longname:"Temperature at 2 Meters"},PRECTOTCORR:{units:"mm/day",longname:"Precipitation Corrected"}},
  properties:{parameter:{T2M:t2m,PRECTOTCORR:precip}}};
}
test("computes same-month anomalies against the 1991-2020 baseline",()=>{
 const result=summarizePowerMonthly(fixture()),t=result.parameters.find(x=>x.code==="T2M");
 assert.equal(result.baseline.startYear,1991);assert.equal(result.baseline.endYear,2020);
 assert.equal(t.latest.month,"2021-02");assert.equal(t.latest.normal,20);assert.equal(t.latest.anomaly,5);assert.equal(t.recent.some(x=>x.month==="2021-04"||x.month==="2021-05"),false);
 assert.equal(t.latest.normalYears,30);assert.equal(t.units,"C");
});
test("preserves provider units and excludes NASA's -999 missing-value sentinel",()=>{
 const result=summarizePowerMonthly(fixture()),p=result.parameters.find(x=>x.code==="PRECTOTCORR");
 assert.equal(p.units,"mm/day");assert.equal(p.latest.month,"2021-02");assert.equal(p.latest.value,3);
 assert.equal(p.latest.normal,4);assert.equal(p.latest.anomaly,-1);
 assert.equal(p.recent.some(x=>x.month==="2021-03"),false);
});
test("rejects malformed payloads and returns only supported parameter definitions",()=>{
 assert.throws(()=>summarizePowerMonthly({}));
 const result=summarizePowerMonthly(fixture());
 assert.deepEqual(result.parameters.map(x=>x.code),["T2M","PRECTOTCORR"]);
 assert.equal(CLIMATE_PARAMETERS.length,7);
});

test("requires explicit boolean consent before transferring production coordinates",()=>{
 assert.equal(hasExplicitExternalProviderConsent({externalProviderConsent:true}),true);
 assert.equal(hasExplicitExternalProviderConsent({externalProviderConsent:false}),false);
 assert.equal(hasExplicitExternalProviderConsent({externalProviderConsent:"true"}),false);
 assert.equal(hasExplicitExternalProviderConsent({}),false);
 assert.equal(hasExplicitExternalProviderConsent(null),false);
 assert.equal(hasExplicitExternalProviderConsent([]),false);
});

import test from "node:test";
import assert from "node:assert/strict";
import {evaluateMonthlyForecast as forecast,isForecastableMarketSeries} from "../src/forecast.mjs";
const series=Array.from({length:48},(_,i)=>({month:(2020+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0"),value:100+i%12}));
const series60=Array.from({length:60},(_,i)=>({month:(2020+Math.floor(i/12))+"-"+String(i%12+1).padStart(2,"0"),value:100+i%12}));
test("seasonal baseline with expanding-window multistep MAE and untouched 12-month holdout",()=>{
 const r=forecast(series,3);assert.equal(r.status,"experimental");assert.equal(r.method,"seasonal");
 assert.equal(r.selection.folds,10);assert.equal(r.selection.scores[0].evaluationPoints,30);
 assert.equal(r.holdout.months,12);assert.equal(r.holdout.forecastOriginFolds,10);assert.equal(r.holdout.evaluationPoints,30);
 assert.equal(r.holdout.mae,0);assert.ok(r.holdout.naiveMae>0);
 assert.equal(r.forecast.length,3);assert.equal(r.forecast[0].month,"2024-01");assert.equal(r.forecast[0].value,100);
});
test("rejects invalid values, horizon and duplicate month",()=>{
 assert.throws(()=>forecast([{month:"2020-01",value:NaN}]));assert.throws(()=>forecast(series,0));
 assert.throws(()=>forecast([series[0],series[0]]));
});
test("requires at least 24 training months, six selection origins and 12 holdout months",()=>{
 const r=forecast(series.slice(0,43),3);assert.equal(r.status,"insufficient_data");assert.equal(r.required,44);
 assert.equal(r.minimumTrainingMonths,24);assert.equal(r.minimumSelectionFolds,6);
});
test("detects missing periods without interpolation",()=>{
 const r=forecast(series.filter(x=>x.month!=="2021-04"),3);assert.equal(r.status,"data_gap");assert.ok(r.missingMonths.includes("2021-04"));
});
test("12-month horizon is evaluated at every month, with enough independent model-selection origins",()=>{
 const r=forecast(series60,12);assert.equal(r.status,"experimental");assert.equal(r.forecast.length,12);
 assert.equal(r.selection.folds,13);assert.equal(r.selection.scores[0].evaluationPoints,156);
 assert.equal(r.holdout.forecastOriginFolds,1);assert.equal(r.holdout.evaluationPoints,12);
 assert.equal(r.holdout.horizon,12);assert.equal(r.holdout.mae,0);
});
test("selection excludes the reserved holdout",()=>{
 const changed=series.map((x,i)=>i>=36?{...x,value:x.value*4}:x);
 assert.equal(forecast(series,3).method,forecast(changed,3).method);
 assert.deepEqual(forecast(series,3).selection,forecast(changed,3).selection);
 assert.notEqual(forecast(series,3).holdout.mae,forecast(changed,3).holdout.mae);
});
test("only admits the currently validated SNIIM Querétaro horticulture price domain",()=>{
 const qro={sourceCode:"SNIIM_QRO",productCategory:"frutas_hortalizas",currency:"MXN",unit:"MXN/kg"};
 assert.equal(isForecastableMarketSeries(qro),true);
 assert.equal(isForecastableMarketSeries({...qro,sourceCode:"SNIIM_PECUARIO"}),false);
 assert.equal(isForecastableMarketSeries({...qro,productCategory:"pecuario"}),false);
 assert.equal(isForecastableMarketSeries({...qro,unit:"MXN/litro"}),false);
 assert.equal(isForecastableMarketSeries({...qro,currency:"USD"}),false);
 assert.equal(isForecastableMarketSeries(null),false);
});

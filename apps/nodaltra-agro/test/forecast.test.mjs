import test from "node:test";
import assert from "node:assert/strict";
import {evaluateMonthlyForecast as forecast} from "../src/forecast.mjs";
const series=Array.from({length:40},(_,i)=>({month:Math.floor(i/12)+2020+"-"+String(i%12+1).padStart(2,"0"),value:100+i%12}));
test("seasonal baseline wins on repeating series",()=>{const r=forecast(series);assert.equal(r.method,"seasonal");assert.equal(r.estimate,100+40%12);assert.equal(r.scores[0].mae,0);assert.equal(r.status,"experimental")});
test("reject gaps and invalid values",()=>{assert.throws(()=>forecast([series[0],series[2]]));assert.throws(()=>forecast([{month:"2020-01",value:NaN}]));assert.throws(()=>forecast(series,0))});
test("insufficient history is explicit",()=>assert.equal(forecast(series.slice(0,12)).status,"insufficient_data"));
test("multi-step evaluation uses past only",()=>{const r=forecast(series,3);assert.equal(r.method,"seasonal");assert.equal(r.estimate,100+42%12);assert.equal(r.scores[0].folds,14)});

import test from "node:test";
import assert from "node:assert/strict";
import {parseLocaleNumber,parseSiapLivestockCsv,mapSiapLivestockRow} from "../scripts/import-siap-livestock-csv.mjs";

const header="ANIO,ID_ENTIDAD,DESC_ENTIDAD,ID_DDR,DESC_DDR,ID_MUNICIPIO,DESC_MUNICIPIO,ID_ESPECIE,DESC_ESPECIE,ID_PRODUCTO,DESC_PRODUCTO,PRODUCCION,PESO,PRECIO,VALOR,EPGPESO,ASACRIFICADO,UNIDAD_MEDIDA";
const csv=[
 header,
 "2025,22,Querétaro,01,Querétaro,14,Querétaro,1,Bovino,1,Bovino en pie,123.45,450.5,50.2,6199.59,0,200,Toneladas",
 "2025,22,Querétaro,01,Querétaro,14,Querétaro,1,Bovino,2,Carne bovina en canal,80,250,102.5,8200,0,150,Toneladas",
 "2025,22,Querétaro,01,Querétaro,14,Querétaro,2,Caprino,3,Leche de caprino,1200,,9.1,10920,,,Miles de litros"
].join("\n");

test("maps SIAP municipal records, preserving units, geography and source provenance",()=>{
 const result=parseSiapLivestockCsv(csv,{sourceSha256:"a".repeat(64),valueScale:1000});
 assert.equal(result.rowsSeen,3);assert.equal(result.rows.length,3);assert.equal(result.rejected.length,0);
 assert.equal(result.rows[0].geography_code,"MX-QRO");assert.equal(result.rows[0].municipality_code,"22-014");
 assert.equal(result.rows[0].production_stage,"live_weight");assert.equal(result.rows[0].average_live_weight_kg,450.5);
 assert.equal(result.rows[0].production_value_mxn,6199590);assert.equal(result.rows[1].production_stage,"carcass");
 assert.equal(result.rows[1].average_carcass_weight_kg,250);assert.equal(result.rows[2].production_stage,"milk");
 assert.equal(result.rows[2].price_unit,"MXN/litro");assert.equal(result.rows[0].metadata.source_file_sha256,"a".repeat(64));
});
test("parses decimal comma and thousands separators safely",()=>{
 assert.equal(parseLocaleNumber("1.234,56"),1234.56);assert.equal(parseLocaleNumber("1,234.56"),1234.56);
 assert.equal(parseLocaleNumber("12,5"),12.5);assert.equal(parseLocaleNumber("1,234"),1234);
});
test("rejects unknown stages rather than inventing a classification",()=>{
 const result=parseSiapLivestockCsv([header,"2025,22,Querétaro,01,Querétaro,14,Querétaro,1,Bovino,8,Producto sin etapa,1,1,1,1,1,1,Toneladas"].join("\n"));
 assert.equal(result.rows.length,0);assert.equal(result.rejected.length,1);assert.match(result.rejected[0].reason,/etapa pecuaria/);
});
test("rejects files that do not match the municipal SIAP dictionary",()=>{
 assert.throws(()=>parseSiapLivestockCsv("Año,Entidad,Producto,Nota\n2025,Querétaro,Bovino,archivo de prueba con encabezado deliberadamente incompatible"),/diccionario SIAP esperado/);
});
test("uses a state-qualified municipality key",()=>{
 const mapped=mapSiapLivestockRow({ANIO:"2024",ID_ENTIDAD:"22",DESC_ENTIDAD:"Querétaro",ID_MUNICIPIO:"014",DESC_MUNICIPIO:"Querétaro",ID_ESPECIE:"1",DESC_ESPECIE:"Bovino",ID_PRODUCTO:"1",DESC_PRODUCTO:"Bovino en pie",PRODUCCION:"2",PESO:"400",PRECIO:"50",VALOR:"100",ASACRIFICADO:"1"},{valueScale:1000});
 assert.equal(mapped.municipality_code,"22-014");assert.equal(mapped.period_start,"2024-01-01");assert.equal(mapped.period_end,"2024-12-31");
});

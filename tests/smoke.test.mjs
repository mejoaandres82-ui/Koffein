import assert from 'node:assert/strict';
import { products, categories, segments } from '../src/menu-data.js';

assert.equal(products.length,62,'Debe haber 62 productos en el registro');
assert.deepEqual(
  Object.fromEntries(segments.map(segment=>[segment.id,products.filter(item=>item.segment===segment.id).length])),
  {'Bebidas':37,'Alimentos':14,'Café en grano':6,'Extras':5}
);
assert.equal(new Set(products.map(item=>item.id)).size,62,'Los IDs deben ser únicos');
assert.equal(categories.Bebidas.length,10,'Bebidas debe tener 10 subcategorías');
assert.equal(categories.Alimentos.length,3,'Alimentos debe tener 3 subcategorías');
assert.ok(products.find(item=>item.id==='bagel-serrano').price===null,'No debe elegirse uno de los precios conflictivos');
assert.ok(products.find(item=>item.id==='smoothie-pendiente').status==='pending','El sabor ilegible debe permanecer por confirmar');
assert.ok(products.find(item=>item.id==='bourbune-ambar').url.startsWith('https://koffein.mx/'),'El café de origen debe enlazar a la tienda oficial');
assert.ok(products.filter(item=>item.segment==='Café en grano'&&item.category==='Orígenes').every(item=>Boolean(item.story)),'Los tres cafés de origen deben tener contexto verificado.');
console.log('PASS — 62 productos, 4 segmentos, IDs únicos y ambigüedades preservadas.');

import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { products } from '../../src/menu-data.js';

const output = resolve(process.argv[2] || 'tools/3d/catalog.generated.json');
const clean = products.map((product) => ({
  id: product.id,
  name: product.name,
  segment: product.segment,
  category: product.category,
  description: product.description || '',
  status: product.status || 'pending',
  price: product.price ?? null,
  ingredients: Array.isArray(product.ingredients) ? product.ingredients : []
}));

await writeFile(output, JSON.stringify(clean, null, 2) + '\n', 'utf8');
console.log('Exported ' + clean.length + ' Koffein products to ' + output);

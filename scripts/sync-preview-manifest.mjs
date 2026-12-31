import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('.vitepress/theme/data/catalogue-route-manifest.json', root), 'utf8'));
if (!Array.isArray(manifest.routes) || manifest.routes.some(route => typeof route.path !== 'string' || !/^\/(?!\/)/.test(route.path))) throw new Error('Invalid visible-route manifest');
await writeFile(new URL('public/manus-routes.json', root), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Synced ${manifest.routes.length} current KakoBuy preview routes.`);

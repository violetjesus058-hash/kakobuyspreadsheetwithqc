import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ref, computed } from 'vue';
import { categories, budgets, guides, faq, discord, communityRel, qcChecks } from '../.vitepress/theme/site-data.js';
import { detailUrl, qcImages } from '../.vitepress/theme/catalogue-logic.mjs';
const snapshot = JSON.parse(readFileSync(new URL('../.vitepress/theme/data/catalogue-snapshot.json',import.meta.url),'utf8'));
function setupScript(file, bindings, expose) {
  const source = readFileSync(new URL(file,import.meta.url),'utf8');
  const match = source.match(/<script setup>([\s\S]*?)<\/script>/);
  assert.ok(match,`script setup missing: ${file}`);
  const code = match[1].replace(/^import .*;\s*$/gm,'');
  const context = vm.createContext({ref,computed,URL,URLSearchParams,defineProps:()=>({}),...bindings});
  vm.runInContext(`${code}\nglobalThis.result = { ${expose} };`,context);
  return context.result;
}
const finder = setupScript('../.vitepress/theme/HomePage.vue',{categories,budgets,guides,faq,discord,communityRel,snapshot,detailUrl,qcImages,listingImage:value=>value},'category, budget, query, discoveryUrl');
let combinations = 0;
for (const category of ['',...categories.map(item=>item.id)]) {
  for (const budget of ['',...budgets.map(item=>item.value)]) {
    finder.category.value=category;finder.budget.value=budget;finder.query.value='';
    const url = new URL(finder.discoveryUrl.value,'https://kakobuyspreadsheetwithqc.com');
    assert.equal(url.origin,'https://kakobuyspreadsheetwithqc.com');
    assert.equal(url.pathname,'/catalogue');
    assert.equal(url.searchParams.get('category')||'',category);
    assert.equal(url.searchParams.get('budget')||'',budget);
    assert.equal(url.searchParams.has('platform'),false);
    assert.equal(url.searchParams.has('utm_source'),false);
    combinations++;
  }
}
finder.query.value='  hoodie & bag  ';
assert.equal(new URL(finder.discoveryUrl.value,'https://kakobuyspreadsheetwithqc.com').searchParams.get('q'),'hoodie & bag');
const checklist = setupScript('../.vitepress/theme/QCChecklist.vue',{qcChecks},'checked, progress');
assert.equal(checklist.progress.value,0);checklist.checked.value=[0,1,2];assert.equal(checklist.progress.value,3);checklist.checked.value=[];assert.equal(checklist.progress.value,0);
const independent = setupScript('../.vitepress/theme/QCChecklist.vue',{qcChecks},'checked, progress');checklist.checked.value=[0];assert.equal(independent.progress.value,0);
const layout=readFileSync(new URL('../.vitepress/theme/Layout.vue',import.meta.url),'utf8');
assert.ok(layout.includes('<QCChecklist :key="page.relativePath" compact />'),'Article checklist resets on route changes');
console.log(`PASS: ${combinations} internal category/budget combinations, encoded search, QC progress/reset and independent state. No GitHub execution.`);

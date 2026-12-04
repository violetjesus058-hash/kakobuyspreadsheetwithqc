import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ref, computed } from "vue";
import { categories, budgets, guides, faq, productUrl, productRel, discord, communityRel, qcChecks } from "../.vitepress/theme/site-data.js";

function setupScript(file, bindings, expose) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const match = source.match(/<script setup>([\s\S]*?)<\/script>/);
  assert.ok(match, `script setup missing: ${file}`);
  const code = match[1].replace(/^import .*;\s*$/gm, "");
  const context = vm.createContext({ ref, computed, defineProps: () => ({}), ...bindings });
  vm.runInContext(`${code}\nglobalThis.result = { ${expose} };`, context);
  return context.result;
}

const finder = setupScript("../.vitepress/theme/HomePage.vue", {
  categories, budgets, guides, faq, productUrl, productRel, discord, communityRel,
}, "category, budget, discoveryUrl");
let combinations = 0;
for (const category of ["", ...categories.map((item) => item.filter)]) {
  for (const price of ["", ...budgets.map((item) => item.value)]) {
    finder.category.value = category;
    finder.budget.value = price;
    const url = new URL(finder.discoveryUrl.value);
    assert.equal(url.origin, "https://productsite-8wf.pages.dev");
    assert.equal(url.searchParams.get("view"), "styles");
    assert.equal(url.searchParams.get("platform"), "kakobuy");
    assert.equal(url.searchParams.get("category") || "", category);
    assert.equal(url.searchParams.get("price") || "", price);
    assert.equal(url.searchParams.get("utm_source"), "kakobuy_withqc");
    assert.equal(url.searchParams.get("utm_medium"), "referral");
    assert.equal(url.searchParams.get("utm_campaign"), "hero_finder");
    assert.equal(url.searchParams.has("qc"), false);
    assert.equal(url.searchParams.has("q"), false);
    combinations += 1;
  }
}

const checklist = setupScript("../.vitepress/theme/QCChecklist.vue", { qcChecks }, "checked, progress");
assert.equal(checklist.progress.value, 0);
checklist.checked.value = [0, 1, 2];
assert.equal(checklist.progress.value, 3);
checklist.checked.value = [];
assert.equal(checklist.progress.value, 0);
const independent = setupScript("../.vitepress/theme/QCChecklist.vue", { qcChecks }, "checked, progress");
checklist.checked.value = [0];
assert.equal(independent.progress.value, 0);
const layout = readFileSync(new URL("../.vitepress/theme/Layout.vue", import.meta.url), "utf8");
assert.ok(layout.includes('<QCChecklist :key="page.relativePath" compact />'), "article checklist must reset when the route changes");
console.log(`PASS: ${combinations} category/budget combinations, QC progress, reset and independent component state.`);

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import snapshot from './data/catalogue-snapshot.json';
import { detailUrl, safeReturn, productFor, qcSummary } from './catalogue-logic.mjs';
import { listingImage } from './listing-images.js';
const props = defineProps({ contextOnly: { type: Boolean, default: false } });
const contextParent = ref(null);
const contextStyle = ref('');
const contextReturn = ref('/catalogue');
const guidePath = ref('');
const failedImages = reactive({});
const guidePaths = [
  { path: '/spreadsheet-guide', label: 'Spreadsheet guide' },
  { path: '/qc-photo-guide', label: 'Read QC photos' },
  { path: '/arrival-checks', label: 'Size & defect checks' },
  { path: '/guide', label: 'First-order guide' },
];
const idFor = (card) => card?.cardId || card?.stablecardId || card?.id || '';
const styleLabel = (card) => /^\d+$/.test(String(card?.styleName || '')) ? `Style ${card.styleName}` : card?.styleName || 'Source listing style';
function cardsFor(product) { return (snapshot.cards || []).filter((card) => card.productId === product?.productId || card.productId === product?.id); }
function firstCard(product) { return cardsFor(product)[0]; }
function groupFor(product) { return product.category?.l2groupId || product.category?.l2 || ''; }
const selected = computed(() => cardsFor(contextParent.value).find((card) => idFor(card) === contextStyle.value) || firstCard(contextParent.value));
const returnDetail = computed(() => contextParent.value ? detailUrl(contextParent.value, idFor(selected.value), contextReturn.value) : '/catalogue');
const recommendations = computed(() => {
  const seen = new Set();
  const available = (snapshot.products || []).filter((product) => {
    const id = product.productId || product.id;
    if (seen.has(id) || id === (contextParent.value?.productId || contextParent.value?.id) || !firstCard(product)) return false;
    seen.add(id); return true;
  });
  if (contextParent.value) {
    const currentGroup = groupFor(contextParent.value);
    return [...available.filter((product) => groupFor(product) === currentGroup), ...available.filter((product) => groupFor(product) !== currentGroup)].slice(0, 3);
  }
  const groups = new Set();
  const diverse = available.filter((product) => { const group = groupFor(product); if (groups.has(group)) return false; groups.add(group); return true; });
  return [...diverse, ...available.filter((product) => !diverse.includes(product))].slice(0, 3);
});
const nextGuide = computed(() => {
  const index = guidePaths.findIndex((guide) => guide.path === guidePath.value);
  return guidePaths[(index + 1) % guidePaths.length];
});
function guideLink(path) {
  if (!contextParent.value) return path;
  const query = new URLSearchParams({ item: String(contextParent.value.weidianId), style: idFor(selected.value), from: safeReturn(contextReturn.value) });
  return `${path}?${query}`;
}
function recommendationLink(product) { return detailUrl(product, idFor(firstCard(product)), contextParent.value ? contextReturn.value : (guidePath.value || '/catalogue')); }
function restoreContext() {
  contextParent.value = null;
  contextStyle.value = '';
  contextReturn.value = '/catalogue';
  guidePath.value = guidePaths.some((guide) => guide.path === window.location.pathname) ? window.location.pathname : '';
  const query = new URLSearchParams(window.location.search);
  const item = query.get('item');
  const product = item ? productFor(snapshot, item) : null;
  if (!product || !cardsFor(product).length) return;
  contextParent.value = product;
  const style = query.get('style');
  contextStyle.value = cardsFor(product).some((card) => idFor(card) === style) ? style : idFor(firstCard(product));
  contextReturn.value = safeReturn(query.get('from') || '/catalogue');
}
onMounted(() => { restoreContext(); window.addEventListener('kakobuy:routechange', restoreContext); window.addEventListener('popstate', restoreContext); });
onBeforeUnmount(() => { window.removeEventListener('kakobuy:routechange', restoreContext); window.removeEventListener('popstate', restoreContext); });
</script>

<template>
  <section v-if="contextOnly && contextParent" class="guide-context-banner" aria-label="Your product reading context"><div><p class="recommendation-eyebrow">Reading with a product in mind</p><h2>{{ contextParent.name }}</h2><p>{{ styleLabel(selected) }} · Parent-level QC, not selected-batch verification.</p></div><a :href="returnDetail">Back to this style <span aria-hidden="true">←</span></a></section>
  <section v-else-if="!contextOnly" class="guide-recommendations" aria-labelledby="recommendations-heading">
    <header><p class="recommendation-eyebrow">Guide → product / Keep looking closer</p><h2 id="recommendations-heading">Put the guide beside a real item.</h2><p>These are available parent products, not quality recommendations. Open a source style and keep listing photos separate from parent QC.</p></header>
    <div v-if="contextParent" class="context-return"><div><strong>Your reading context: {{ contextParent.name }}</strong><p>{{ styleLabel(selected) }}</p></div><a :href="returnDetail">Return to the same style <span aria-hidden="true">←</span></a><a :href="`${returnDetail}#item-qc`">Review parent QC <span aria-hidden="true">→</span></a></div>
    <div class="recommendation-grid"><article v-for="product in recommendations" :key="product.productId || product.id"><a class="recommendation-image" :href="recommendationLink(product)" :aria-label="`Open ${product.name} product file`"><img v-if="firstCard(product)?.image && !failedImages[firstCard(product).image]" :src="listingImage(firstCard(product).image)" :alt="`${product.name} — ${styleLabel(firstCard(product))}; listing image, not warehouse QC`" width="400" height="400" loading="lazy" @error="failedImages[firstCard(product).image] = true" /><span v-else>Source listing image unavailable</span></a><div class="recommendation-copy"><p class="recommendation-label">{{ snapshot.release?.mode === 'preview' ? 'Prepared for preview' : 'Available product file' }}</p><h3><a :href="recommendationLink(product)">{{ product.name }}</a></h3><p class="recommendation-style">{{ styleLabel(firstCard(product)) }} · {{ product.styleCount }} styles</p><p class="recommendation-qc">{{ qcSummary(product.qc) }}</p><a :href="recommendationLink(product)" class="recommendation-action">Open product & QC <span aria-hidden="true">→</span></a></div></article></div>
    <div class="guide-next"><div><p class="recommendation-eyebrow">Another useful step</p><a :href="guideLink(nextGuide.path)">{{ nextGuide.label }} <span aria-hidden="true">→</span></a><p v-if="contextParent">Your product, selected style and catalogue context travel with this guide link.</p></div><a :href="contextParent ? contextReturn : '/catalogue'" class="catalogue-return">{{ contextParent ? 'Return to your catalogue' : 'Search the product catalogue' }} <span aria-hidden="true">→</span></a></div>
  </section>
</template>

<style scoped>
.guide-context-banner,.guide-recommendations{font-family:'Work Sans',Arial,sans-serif;min-width:0;color:var(--ink,#253b30)}.guide-context-banner{background:var(--sand,#e8dfcc);border-left:3px solid var(--forest,#1b4332);padding:19px 21px;margin-bottom:30px;display:flex;justify-content:space-between;gap:22px;align-items:center}.recommendation-eyebrow{font-size:9px!important;letter-spacing:.1em!important;text-transform:uppercase;color:var(--rust,#94623d)!important;line-height:1.7!important;margin:0!important;font-weight:600!important}.guide-context-banner h2{font-size:20px!important;line-height:1.25!important;margin:9px 0!important;overflow-wrap:anywhere}.guide-context-banner p:not(.recommendation-eyebrow){font-size:11px!important;line-height:1.8!important;color:var(--muted,#626c62)!important;margin:0!important}.guide-context-banner>a{display:inline-flex;align-items:center;gap:20px;min-height:44px;font-size:12px!important;font-weight:600;color:var(--forest,#1b4332)!important;white-space:nowrap;text-decoration:underline;text-underline-offset:4px}.guide-recommendations{border-top:2px solid var(--forest,#1b4332);margin-top:40px;padding-top:27px}.guide-recommendations header h2{font-size:31px!important;line-height:1.1!important;margin:13px 0 18px!important}.guide-recommendations header>p:last-child{font-size:12px!important;line-height:1.8!important;color:var(--muted,#626c62)!important;margin:0 0 24px!important;max-width:660px}.context-return{background:#e9ecdf;padding:19px;display:flex;align-items:center;gap:15px;flex-wrap:wrap;margin-bottom:23px}.context-return>div{flex:1 1 100%;min-width:0}.context-return strong{font-size:13px!important;overflow-wrap:anywhere}.context-return p{font-size:11px!important;margin:5px 0 0!important;line-height:1.7!important;color:var(--muted,#626c62)!important}.context-return>a{font-size:12px!important;min-height:44px;display:inline-flex;align-items:center;gap:15px;font-weight:600;color:var(--forest,#1b4332)!important;text-decoration:underline;text-underline-offset:4px}.recommendation-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px}.recommendation-grid>article{min-width:0;border:1px solid var(--line,#d4d8ce);background:#fcfbf7;border-radius:3px;overflow:hidden;display:flex;flex-direction:column}.recommendation-image{aspect-ratio:1/1;background:white;margin:10px 10px 0;display:flex;align-items:center;justify-content:center;padding:12px;border-radius:3px}.recommendation-image img{width:100%;height:100%;object-fit:contain}.recommendation-image>span{font-size:10px;text-align:center;color:var(--muted,#626c62)}.recommendation-copy{padding:16px;display:flex;flex-direction:column;flex:1}.recommendation-label{font-size:8px!important;letter-spacing:.03em;color:var(--rust,#94623d)!important;margin:0 0 11px!important;line-height:1.7!important}.recommendation-copy h3{font-size:18px!important;line-height:1.25!important;margin:0!important;overflow-wrap:anywhere}.recommendation-copy h3 a{text-decoration:none!important;color:var(--ink,#253b30)!important}.recommendation-style{font-size:10px!important;line-height:1.8!important;margin:11px 0!important;color:var(--muted,#626c62)!important;overflow-wrap:anywhere}.recommendation-qc{font-size:10px!important;line-height:1.8!important;margin:0 0 13px!important;color:var(--muted,#626c62)!important;border-top:1px solid var(--line,#d4d8ce);padding-top:11px}.recommendation-action{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;font-size:11px!important;font-weight:600;color:var(--forest,#1b4332)!important;text-decoration:none!important;border-top:1px solid var(--line,#d4d8ce);margin-top:auto;padding-top:7px}.recommendation-action>span{font-size:20px;color:var(--rust,#94623d)}.guide-next{display:flex;align-items:center;justify-content:space-between;gap:22px;flex-wrap:wrap;border-top:1px solid var(--line,#d4d8ce);margin-top:24px;padding-top:22px}.guide-next>div>a,.catalogue-return{display:inline-flex;align-items:center;gap:20px;font-size:12px!important;min-height:44px;font-weight:600;color:var(--forest,#1b4332)!important;text-decoration:underline;text-underline-offset:4px}.guide-next>div>p:last-child:not(.recommendation-eyebrow){font-size:10px!important;color:var(--muted,#626c62)!important;line-height:1.7!important;margin:5px 0!important;max-width:400px}a:focus-visible{outline:3px solid #bd8f5e;outline-offset:3px}
@media(max-width:1000px){.recommendation-grid{gap:12px}.recommendation-copy{padding:13px}.recommendation-copy h3{font-size:17px!important}}
@media(max-width:600px){.guide-context-banner{display:block;padding:18px}.guide-context-banner>a{white-space:normal;margin-top:8px}.recommendation-grid{grid-template-columns:minmax(0,1fr);gap:18px}.recommendation-grid>article{display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1fr)}.recommendation-image{aspect-ratio:auto;margin:10px;min-height:145px}.recommendation-copy{padding:17px 17px 17px 0}.recommendation-copy h3{font-size:20px!important}.guide-recommendations header h2{font-size:28px!important}.guide-next{display:block}.catalogue-return{margin-top:10px}}
@media(max-width:380px){.recommendation-grid>article{display:flex}.recommendation-image{aspect-ratio:1.3/1;margin:10px 10px 0}.recommendation-copy{padding:18px}.guide-context-banner h2{font-size:19px!important}}
</style>

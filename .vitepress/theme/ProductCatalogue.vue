<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import snapshot from './data/catalogue-snapshot.json';
import { CATEGORY_DEFINITIONS, filterCards, detailUrl, safeReturn, productFor, qcSummary } from './catalogue-logic.mjs';
import { listingImage } from './listing-images.js';

const props = defineProps({ compact: { type: Boolean, default: false } });
const defaults = { q: '', category: '', budget: '', brand: '', sort: 'source' };
const draft = reactive({ ...defaults });
const active = reactive({ ...defaults });
const page = ref(1);
const filtersOpen = ref(false);
const failedImages = reactive({});
const pageSize = 24;
const products = snapshot.products || [];
const cards = snapshot.cards || [];
const categoryId = (value) => value?.category?.l2groupId || value?.category?.l2 || '';
const availableCategories = computed(() => CATEGORY_DEFINITIONS.filter((category) => cards.some((card) => categoryId(card) === category.id)));
const availableBrands = computed(() => [...new Set(cards.map((card) => card.brand || parentFor(card)?.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b)));
const filtered = computed(() => filterCards(snapshot, active));
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)));
const compactCards = computed(() => {
  const parents = new Set();
  const groups = new Set();
  const diverse = cards.filter((card) => {
    if (parents.has(card.productId) || groups.has(categoryId(card))) return false;
    parents.add(card.productId); groups.add(categoryId(card)); return true;
  });
  const distinct = cards.filter((card) => {
    if (parents.has(card.productId)) return false;
    parents.add(card.productId); return true;
  });
  return [...diverse, ...distinct].slice(0, 6);
});
const visibleCards = computed(() => props.compact ? compactCards.value : filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize));
const matchedParents = computed(() => new Set(filtered.value.map((card) => card.productId)).size);
const isPreview = computed(() => snapshot.release?.mode === 'preview');
const confirmedEvents = computed(() => (snapshot.release?.events || []).filter(event => event.deployedAt === event.publishedAt && /^https:\/\/[a-f0-9]{8}\.kakobuyspreadsheetwithqc\.pages\.dev\/?$/.test(event.deploymentUrl || '') && Number.isFinite(Date.parse(event.publishedAt))));
const latestPublishedAt = computed(() => confirmedEvents.value.at(-1)?.publishedAt || '');
function publicationFor(card) {
  const parent = parentFor(card);
  const value = parent?.firstPublishedAt;
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && confirmedEvents.value.some(event => event.publishedAt === value && event.productIds?.includes(parent.productId)) ? value : '';
}
function dateText(value) { return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(new Date(value)); }
const cataloguePath = computed(() => {
  const query = new URLSearchParams();
  for (const key of Object.keys(defaults)) if (active[key] && active[key] !== defaults[key]) query.set(key, active[key]);
  if (page.value > 1) query.set('page', String(page.value));
  return `/catalogue${query.size ? `?${query}` : ''}`;
});
const returnContext = computed(() => safeReturn(props.compact ? '/catalogue' : cataloguePath.value) || '/catalogue');
const idFor = (card) => card.cardId || card.stablecardId || card.id;
const styleLabel = (card) => /^\d+$/.test(String(card?.styleName || '')) ? `Style ${card.styleName}` : card?.styleName || 'Source style';
function parentFor(card) { return productFor(snapshot, card.productId) || products.find((product) => product.id === card.productId); }
function cardLink(card) { return detailUrl(parentFor(card) || card.productId, idFor(card), returnContext.value); }
function price(card) {
  const value = card.price?.usdApprox?.from;
  return value != null && Number.isFinite(Number(value)) ? `≈ $${Number(value).toFixed(2)}` : 'Price not supplied';
}
function sizeText(card) {
  const sizes = card.sizes;
  if (Array.isArray(sizes)) return sizes.join(' · ');
  return typeof sizes === 'string' ? sizes : '';
}
function normalizeQuery() {
  const query = new URLSearchParams(window.location.search);
  const incoming = { ...defaults };
  incoming.q = (query.get('q') || '').slice(0, 120);
  incoming.category = availableCategories.value.some((entry) => entry.id === query.get('category')) ? query.get('category') : '';
  incoming.brand = availableBrands.value.includes(query.get('brand')) ? query.get('brand') : '';
  incoming.budget = ['under-10', 'under-20', '20-30', '30-50'].includes(query.get('budget')) ? query.get('budget') : '';
  incoming.sort = ['source', 'price-asc', 'price-desc'].includes(query.get('sort')) ? query.get('sort') : 'source';
  Object.assign(draft, incoming);
  Object.assign(active, incoming);
  const requested = Number(query.get('page'));
  page.value = Number.isInteger(requested) && requested > 0 ? Math.min(requested, totalPages.value) : 1;
}
function updateUrl() { window.history.replaceState(window.history.state, '', cataloguePath.value); }
function applyFilters() {
  Object.assign(active, draft);
  page.value = 1;
  updateUrl();
  filtersOpen.value = false;
}
function resetFilters() { Object.assign(draft, defaults); applyFilters(); }
function changePage(value) {
  page.value = Math.max(1, Math.min(value, totalPages.value));
  updateUrl();
  document.getElementById('catalogue-results')?.scrollIntoView({ block: 'start', behavior: 'auto' });
}
function syncRouteQuery() { if (window.location.pathname === '/catalogue') normalizeQuery(); }
onMounted(() => {
  if (!props.compact) { normalizeQuery(); window.addEventListener('popstate', normalizeQuery); window.addEventListener('kakobuy:routechange', syncRouteQuery); }
});
onBeforeUnmount(() => { if (!props.compact) { window.removeEventListener('popstate', normalizeQuery); window.removeEventListener('kakobuy:routechange', syncRouteQuery); } });
</script>

<template>
  <section class="product-catalogue" :class="{ 'is-compact': compact }" aria-labelledby="catalogue-heading">
    <header class="catalogue-heading">
      <div><p class="file-eyebrow">The product files / {{ isPreview ? 'Preview collection' : 'Available collection' }}</p><component :is="compact ? 'h2' : 'h1'" id="catalogue-heading">{{ compact ? 'A few finds. A closer look.' : 'Find your next product file.' }}</component></div>
      <p>Real listing styles, source prices and parent-level QC references. Open a file before deciding what to buy.</p>
    </header>
    <div class="collection-counts"><span><strong>{{ products.length }}</strong> parents</span><span><strong>{{ cards.length.toLocaleString() }}</strong> listing styles</span><span v-if="isPreview" class="preview-stamp">Prepared for preview</span><span v-else-if="latestPublishedAt">Latest publication <time :datetime="latestPublishedAt">{{ dateText(latestPublishedAt) }}</time> · Asia/Shanghai</span><span v-else>Awaiting publication confirmation</span><a v-if="compact" href="/catalogue" class="text-action">{{ isPreview ? 'Browse the full preview' : 'Browse the full catalogue' }} <span aria-hidden="true">→</span></a></div>
    <template v-if="!compact">
      <button type="button" class="filter-toggle" :aria-expanded="filtersOpen" aria-controls="catalogue-filters" @click="filtersOpen = !filtersOpen">{{ filtersOpen ? 'Close refinements' : 'Search & refine' }} <span aria-hidden="true">{{ filtersOpen ? '−' : '+' }}</span></button>
      <form id="catalogue-filters" class="catalogue-filters" :class="{ 'is-open': filtersOpen }" action="/catalogue" method="get" @submit.prevent="applyFilters">
        <label class="search-field"><span>Search products & styles</span><input v-model="draft.q" name="q" type="search" placeholder="Name, style or Weidian ID" maxlength="120" /></label>
        <label><span>Category</span><select v-model="draft.category" name="category"><option value="">All available groups</option><option v-for="category in availableCategories" :key="category.id" :value="category.id">{{ category.label }}</option></select></label>
        <label><span>Brand</span><select v-model="draft.brand" name="brand"><option value="">All available brands</option><option v-for="brand in availableBrands" :key="brand" :value="brand">{{ brand }}</option></select></label>
        <label><span>Item budget · approx. USD</span><select v-model="draft.budget" name="budget"><option value="">Any budget</option><option value="under-10">Under $10</option><option value="under-20">Under $20</option><option value="20-30">$20–$30</option><option value="30-50">$30–$50</option></select></label>
        <label><span>Sort styles</span><select v-model="draft.sort" name="sort"><option value="source">Source order</option><option value="price-asc">Item price: low to high</option><option value="price-desc">Item price: high to low</option></select></label>
        <div class="filter-actions"><button class="solid-action" type="submit">Apply refinements <span aria-hidden="true">→</span></button><button class="reset-action" type="button" @click="resetFilters">Reset</button></div>
      </form>
      <div id="catalogue-results" class="results-summary" aria-live="polite"><p><strong>{{ matchedParents }}</strong> matching parents · <strong>{{ filtered.length.toLocaleString() }}</strong> styles</p><p v-if="filtered.length">Page {{ page }} of {{ totalPages }}</p></div>
    </template>
    <div v-if="visibleCards.length" class="product-grid">
      <article v-for="(card, index) in visibleCards" :key="idFor(card)" class="product-file">
        <a class="listing-well" :href="cardLink(card)" :aria-label="`Open ${card.name || parentFor(card)?.name}, ${styleLabel(card)}`">
          <span class="file-number" aria-hidden="true">FILE / {{ String((compact ? 0 : (page - 1) * pageSize) + index + 1).padStart(3, '0') }}</span>
          <img v-if="card.image && !failedImages[card.image]" :src="listingImage(card.image)" :alt="`${card.name || parentFor(card)?.name} — ${styleLabel(card)}; listing photo, not warehouse QC`" width="600" height="600" loading="lazy" @error="failedImages[card.image] = true" />
          <div v-else class="image-unavailable"><span aria-hidden="true">—</span><p>{{ card.image ? 'Listing image could not load' : 'No listing image supplied' }}</p><span>Open the file for source details</span></div>
        </a>
        <div class="file-copy"><div class="file-topline"><span>{{ parentFor(card)?.brand || card.brand || 'Source listing' }}</span><span v-if="isPreview">Preview</span></div><h3><a :href="cardLink(card)">{{ card.name || parentFor(card)?.name }}</a></h3><p class="style-name">{{ styleLabel(card) }}</p><p v-if="!isPreview && publicationFor(card)" class="style-name">First published <time :datetime="publicationFor(card)">{{ dateText(publicationFor(card)) }}</time></p><p v-else-if="!isPreview" class="style-name">Awaiting publication confirmation</p><p class="file-price">{{ price(card) }} <span>item only</span></p><p v-if="sizeText(card)" class="file-sizes">Source sizes: {{ sizeText(card) }}</p><p class="qc-line">{{ qcSummary(parentFor(card)?.qc) }}</p><a :href="cardLink(card)" class="file-action">Open product & QC <span aria-hidden="true">→</span></a></div>
      </article>
    </div>
    <div v-else class="empty-state"><h2>No styles match these refinements.</h2><p>Try a broader keyword, category or item budget. {{ isPreview ? 'Only available preview records are searchable.' : 'Only currently available records are searchable.' }}</p><button type="button" class="solid-action" @click="resetFilters">Clear refinements</button></div>
    <nav v-if="!compact && totalPages > 1" class="pagination" aria-label="Catalogue pages"><button type="button" :disabled="page === 1" @click="changePage(page - 1)">← Previous</button><span aria-live="polite">{{ page }} / {{ totalPages }}</span><button type="button" :disabled="page === totalPages" @click="changePage(page + 1)">Next →</button></nav>
    <p class="catalogue-note">Approximate source item prices are not live quotes. Domestic delivery, agent services, international shipping and taxes may be extra. Listing photos are separate from past-order, parent-level QC; neither guarantees a future style or batch.</p>
    <a v-if="!compact" href="/new-arrivals" class="text-action">{{ isPreview ? 'See the prepared preview records' : 'See the latest product files' }} <span aria-hidden="true">→</span></a>
  </section>
</template>

<style scoped>
.product-catalogue{color:var(--ink,#253b30);background:var(--paper,#f5f3ee);padding:64px max(6%,calc((100% - 1240px)/2));min-width:0;font-family:'Work Sans',Arial,sans-serif}.catalogue-heading{display:flex;justify-content:space-between;align-items:flex-end;gap:40px;margin-bottom:26px}.file-eyebrow{font-size:10px;letter-spacing:.13em;text-transform:uppercase;color:var(--rust,#94623d);font-weight:600}.catalogue-heading h1,.catalogue-heading h2{font-size:clamp(32px,3.5vw,49px);line-height:1.1;margin-top:13px;max-width:700px}.catalogue-heading>p{font-size:13px;color:var(--muted,#626c62);max-width:340px}.collection-counts{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:center;padding:17px 0;border-top:1px solid var(--forest,#1b4332);border-bottom:1px solid var(--line,#d4d8ce);font-size:12px;margin-bottom:26px}.collection-counts strong{font-weight:650}.preview-stamp{color:var(--forest,#1b4332);background:var(--sand,#e8dfcc);padding:4px 9px;font-size:10px}.text-action{display:inline-flex;align-items:center;gap:20px;min-height:44px;font-size:12px;font-weight:600;color:var(--forest,#1b4332);text-decoration:underline;text-underline-offset:4px}.collection-counts .text-action{margin-left:auto}.catalogue-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;padding:25px;background:#e9ecdf;border:1px solid var(--line,#d4d8ce);margin-bottom:25px}.catalogue-filters label{min-width:0}.catalogue-filters label>span{display:block;font-size:11px;font-weight:550;margin-bottom:7px}.catalogue-filters input,.catalogue-filters select{min-height:46px;width:100%;min-width:0;font-size:16px;color:var(--ink,#253b30);border:1px solid #bdc8b5;background:#fffefa;border-radius:3px;padding:10px}.search-field{grid-column:span 2}.filter-actions{grid-column:span 2;display:flex;gap:15px;align-items:flex-end;flex-wrap:wrap}.solid-action{display:inline-flex;align-items:center;justify-content:space-between;gap:22px;min-height:46px;padding:11px 17px;background:var(--forest,#1b4332);color:var(--paper,#f5f3ee);border:1px solid var(--forest,#1b4332);border-radius:3px;font-size:12px;font-weight:600}.solid-action:hover{background:var(--deep,#143426)}.reset-action{background:none;border:0;text-decoration:underline;min-height:44px;padding:10px;font-size:12px;color:var(--forest,#1b4332)}.filter-toggle{display:none}.results-summary{display:flex;gap:15px;flex-wrap:wrap;justify-content:space-between;font-size:12px;color:var(--muted,#626c62);margin:22px 0}.product-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}.product-file{min-width:0;background:#fcfbf7;border:1px solid var(--line,#d4d8ce);display:flex;flex-direction:column;border-radius:4px;overflow:hidden}.listing-well{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:1/1;background:#fff;margin:12px 12px 0;border-radius:3px;overflow:hidden}.listing-well img{width:100%;height:100%;object-fit:contain;padding:26px 12px 12px}.file-number{position:absolute;z-index:1;top:9px;left:10px;font-size:8px;letter-spacing:.12em;color:var(--muted,#626c62);background:rgba(255,255,255,.9);padding:3px 5px}.image-unavailable{padding:25px;text-align:center;color:var(--muted,#626c62);font-size:12px}.image-unavailable>span:first-child{font-size:38px;color:#aab6a0}.image-unavailable>span:last-child{font-size:10px}.file-copy{padding:20px;display:flex;flex-direction:column;flex:1;min-width:0}.file-topline{display:flex;justify-content:space-between;gap:15px;font-size:9px;text-transform:uppercase;letter-spacing:.07em;color:var(--muted,#626c62);margin-bottom:11px}.file-topline>span:last-child:not(:first-child){color:var(--rust,#94623d)}.file-copy h3{font-size:20px;line-height:1.25;letter-spacing:-.025em;overflow-wrap:anywhere}.file-copy h3 a:hover{color:var(--rust,#94623d)}.style-name{font-size:12px;color:var(--muted,#626c62);margin-top:8px;overflow-wrap:anywhere}.file-price{font-size:22px;font-weight:550;letter-spacing:-.04em;margin:15px 0 7px}.file-price span{font-size:9px;color:var(--muted,#626c62);font-weight:400;letter-spacing:0}.file-sizes{font-size:10px;color:var(--muted,#626c62);max-height:44px;overflow:auto;overflow-wrap:anywhere}.qc-line{font-size:11px;color:var(--forest,#1b4332);border-top:1px solid var(--line,#d4d8ce);padding-top:13px;margin:15px 0 12px}.file-action{display:flex;justify-content:space-between;align-items:center;gap:15px;min-height:44px;font-size:12px;font-weight:600;margin-top:auto;border-top:1px solid var(--line,#d4d8ce);padding-top:10px}.file-action span{font-size:21px;color:var(--rust,#94623d)}.file-action:hover{color:var(--rust,#94623d)}.pagination{display:flex;justify-content:center;align-items:center;gap:20px;margin-top:30px;font-size:12px}.pagination button{background:transparent;border:1px solid var(--line,#d4d8ce);padding:10px 16px;min-height:44px;color:var(--forest,#1b4332);border-radius:3px}.pagination button:disabled{cursor:default;opacity:.45}.catalogue-note{font-size:11px;color:var(--muted,#626c62);border-top:1px solid var(--line,#d4d8ce);padding-top:20px;margin-top:28px;max-width:1000px}.empty-state{padding:35px 20px;background:#e9ecdf;border:1px solid var(--line,#d4d8ce)}.empty-state h2{font-size:26px}.empty-state p{font-size:13px;margin:15px 0 20px}.is-compact{padding-top:60px;padding-bottom:55px}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #bd8f5e;outline-offset:3px}
@media(max-width:1000px){.catalogue-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.product-grid{gap:18px}.file-copy{padding:17px}.file-copy h3{font-size:18px}.catalogue-heading{gap:25px}.catalogue-heading>p{max-width:260px}}
@media(max-width:760px){.product-catalogue{padding:42px 6%}.catalogue-heading{display:block}.catalogue-heading>p{max-width:100%;margin-top:18px}.product-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.filter-toggle{display:flex;justify-content:space-between;align-items:center;width:100%;min-height:46px;background:var(--sand,#e8dfcc);border:1px solid #c6cdbd;color:var(--forest,#1b4332);padding:10px 14px;font-size:14px;margin-bottom:18px}.catalogue-filters{display:none;padding:19px}.catalogue-filters.is-open{display:grid}.collection-counts{gap:10px 18px}.collection-counts .text-action{margin-left:0;width:100%}.file-copy h3{font-size:18px}}
@media(max-width:480px){.product-grid{grid-template-columns:minmax(0,1fr);gap:22px}.catalogue-filters{grid-template-columns:minmax(0,1fr)}.search-field,.filter-actions{grid-column:auto}.filter-actions{gap:10px}.catalogue-heading h1,.catalogue-heading h2{font-size:34px}.listing-well{aspect-ratio:1.1/1}.file-copy{padding:20px}.file-copy h3{font-size:21px}.pagination{gap:11px}.pagination button{padding:10px 12px}.results-summary{font-size:11px}}
</style>

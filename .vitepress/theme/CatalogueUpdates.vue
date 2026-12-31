<script setup>
import { computed, reactive } from 'vue';
import snapshot from './data/catalogue-snapshot.json';
import { detailUrl, qcSummary } from './catalogue-logic.mjs';
import { listingImage } from './listing-images.js';
const props = defineProps({ compact: { type: Boolean, default: false } });
const failedImages = reactive({});
const isPreview = computed(() => snapshot.release?.mode === 'preview');
const stampFor = (product) => {
  const first = typeof product.firstPublishedAt === 'string' ? Date.parse(product.firstPublishedAt) : NaN;
  const updated = typeof product.updatedAt === 'string' ? Date.parse(product.updatedAt) : NaN;
  const confirmed = (snapshot.release?.events || []).some(event => event.publishedAt === product.firstPublishedAt && event.deployedAt === event.publishedAt && /^https:\/\/[a-f0-9]{8}\.kakobuyspreadsheetwithqc\.pages\.dev\/?$/.test(event.deploymentUrl || '') && event.productIds?.includes(product.productId));
  if (!Number.isFinite(first) || !confirmed) return null;
  return Number.isFinite(updated) && updated > first ? { value: product.updatedAt, label: 'Updated' } : { value: product.firstPublishedAt, label: 'First published' };
};
const records = computed(() => {
  const seen = new Set();
  const available = (snapshot.products || []).filter((product) => {
    const id = product.productId || product.id;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (!isPreview.value) available.sort((a, b) => (Date.parse(stampFor(b)?.value) || 0) - (Date.parse(stampFor(a)?.value) || 0));
  return props.compact ? available.slice(0, 3) : available;
});
function firstCard(product) { return (snapshot.cards || []).find((card) => card.productId === product.productId || card.productId === product.id); }
const styleLabel = (card) => /^\d+$/.test(String(card?.styleName || '')) ? `Style ${card.styleName}` : card?.styleName || 'First listing style';
function linkFor(product) {
  const card = firstCard(product);
  return detailUrl(product, card?.cardId || card?.stablecardId || card?.id, props.compact ? '/#latest-files' : '/new-arrivals');
}
function dateText(product) {
  const value = stampFor(product)?.value;
  return value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(new Date(value)) : '';
}
function priceFor(product) {
  const amount = firstCard(product)?.price?.usdApprox?.from;
  return amount != null && Number.isFinite(Number(amount)) ? `First listed style ≈ $${Number(amount).toFixed(2)}` : 'Source price not supplied';
}
</script>

<template>
  <section class="catalogue-updates" :class="{ 'is-compact': compact }" aria-labelledby="updates-heading">
    <header class="updates-header"><div><p class="updates-eyebrow">Product archive / {{ isPreview ? 'Preview preparation' : 'Recent records' }}</p><component :is="compact ? 'h2' : 'h1'" id="updates-heading">{{ isPreview ? 'Prepared for a closer look.' : 'New arrivals & updated files.' }}</component></div><p>{{ isPreview ? 'These product files are prepared for an unpublished preview. Preparation order is not a publication date or a sales ranking.' : 'One entry per available parent, with the latest confirmed publication or record update first. Dates use Asia/Shanghai. An empty scheduled run is not a new arrival.' }}</p></header>
    <div class="updates-strip"><span>{{ snapshot.products?.length || 0 }} available parents · {{ (snapshot.cards?.length || 0).toLocaleString() }} styles</span><span v-if="isPreview" class="prepared-label">Prepared for preview</span><a v-if="compact" href="/new-arrivals">{{ isPreview ? 'All preview records' : 'All recent product files' }} <span aria-hidden="true">→</span></a><a v-else href="/catalogue">Search all listing styles <span aria-hidden="true">→</span></a></div>
    <div class="updates-grid">
      <article v-for="(product, index) in records" :key="product.productId || product.id" class="update-record">
        <a :href="linkFor(product)" class="update-image" :aria-label="`Open product file for ${product.name}`"><span class="archive-number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }} / PRODUCT FILE</span><img v-if="firstCard(product)?.image && !failedImages[firstCard(product).image]" :src="listingImage(firstCard(product).image)" :alt="`${product.name} — ${styleLabel(firstCard(product))}; listing photo, not warehouse QC`" width="600" height="600" loading="lazy" @error="failedImages[firstCard(product).image] = true" /><p v-else>Listing image {{ firstCard(product)?.image ? 'could not load' : 'not supplied' }}. No substitute photo added.</p></a>
        <div class="update-copy"><p class="record-status"><span v-if="isPreview">Prepared for preview</span><template v-else-if="stampFor(product)">{{ stampFor(product).label }} <time :datetime="stampFor(product).value">{{ dateText(product) }}</time></template><span v-else>Awaiting publication confirmation</span></p><h3><a :href="linkFor(product)">{{ product.name }}</a></h3><p class="record-details">{{ product.brand || 'Source listing' }} · {{ product.styleCount || 0 }} styles</p><p class="source-price">{{ priceFor(product) }}</p><p class="qc-summary">{{ qcSummary(product.qc) }}</p><a :href="linkFor(product)" class="record-action">Open product & QC <span aria-hidden="true">→</span></a></div>
      </article>
    </div>
    <p v-if="!records.length" class="updates-note">No parent records are available in this snapshot.</p>
    <p class="updates-note">Each entry is a parent product, shown once even when it contains several styles. Approximate source item prices exclude shipping, services and taxes. Parent QC references do not establish a selected style, production batch or future-order quality.</p>
    <a v-if="!compact" href="/catalogue" class="archive-return">Return to the product catalogue <span aria-hidden="true">→</span></a>
  </section>
</template>

<style scoped>
.catalogue-updates{min-width:0;padding:60px max(6%,calc((100% - 1240px)/2));background:#e8ecdf;color:var(--ink,#253b30);font-family:'Work Sans',Arial,sans-serif}.updates-header{display:flex;justify-content:space-between;align-items:flex-end;gap:40px;margin-bottom:27px}.updates-eyebrow{font-size:9px;letter-spacing:.13em;font-weight:600;text-transform:uppercase;color:var(--rust,#94623d)}.updates-header h1,.updates-header h2{font-size:clamp(33px,3.3vw,47px);margin-top:14px;line-height:1.1;max-width:650px}.updates-header>p{font-size:12px;max-width:340px;color:var(--muted,#626c62)}.updates-strip{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:15px 25px;border-top:1px solid var(--forest,#1b4332);border-bottom:1px solid #c5ceba;padding:13px 0;margin-bottom:28px;font-size:11px}.updates-strip>a{min-height:44px;display:inline-flex;align-items:center;gap:22px;color:var(--forest,#1b4332);font-weight:600;text-decoration:underline;text-underline-offset:4px}.prepared-label{background:var(--sand,#e8dfcc);padding:5px 9px;color:var(--forest,#1b4332);font-size:9px}.updates-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:23px}.update-record{min-width:0;background:var(--paper,#f5f3ee);border:1px solid #cbd2c1;border-radius:4px;overflow:hidden;display:flex;flex-direction:column}.update-image{aspect-ratio:1.15/1;position:relative;background:white;margin:12px 12px 0;border-radius:3px;display:flex;align-items:center;justify-content:center;padding:28px 15px 12px}.update-image img{height:100%;width:100%;object-fit:contain}.archive-number{position:absolute;top:9px;left:10px;font-size:8px;letter-spacing:.1em;background:rgba(255,255,255,.9);padding:3px 5px;color:var(--muted,#626c62)}.update-image>p{font-size:11px;text-align:center;max-width:220px;color:var(--muted,#626c62)}.update-copy{padding:22px;display:flex;flex-direction:column;flex:1}.record-status{font-size:9px;color:var(--rust,#94623d);margin-bottom:12px;letter-spacing:.02em}.update-copy h3{font-size:23px;line-height:1.2;overflow-wrap:anywhere}.update-copy h3 a:hover{color:var(--rust,#94623d)}.record-details{font-size:11px;color:var(--muted,#626c62);margin:12px 0 8px}.source-price{font-size:12px;color:var(--forest,#1b4332)}.qc-summary{font-size:11px;color:var(--muted,#626c62);padding-top:14px;margin:16px 0;border-top:1px solid var(--line,#d4d8ce)}.record-action{display:flex;align-items:center;justify-content:space-between;min-height:44px;gap:20px;font-size:12px;font-weight:600;color:var(--forest,#1b4332);margin-top:auto;border-top:1px solid var(--line,#d4d8ce);padding-top:10px}.record-action>span{font-size:23px;color:var(--rust,#94623d)}.updates-note{font-size:11px;color:var(--muted,#626c62);margin-top:25px;padding-top:18px;border-top:1px solid #c5ceba;max-width:1050px}.archive-return{display:inline-flex;align-items:center;gap:25px;min-height:44px;font-size:12px;font-weight:600;text-decoration:underline;text-underline-offset:4px;margin-top:15px;color:var(--forest,#1b4332)}a:focus-visible{outline:3px solid #bd8f5e;outline-offset:3px}
@media(max-width:1000px){.updates-grid{gap:17px}.update-copy{padding:18px}.update-copy h3{font-size:20px}.updates-header{gap:25px}.updates-header>p{max-width:280px}}
@media(max-width:760px){.catalogue-updates{padding:42px 6%}.updates-header{display:block}.updates-header>p{max-width:100%;margin-top:18px}.updates-grid{grid-template-columns:minmax(0,1fr)}.update-record{display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1fr)}.update-image{aspect-ratio:auto;margin:12px;min-height:180px}.update-copy{padding:20px 20px 20px 0}.update-copy h3{font-size:21px}}
@media(max-width:480px){.update-record{display:flex}.update-image{aspect-ratio:1.2/1;margin:12px 12px 0}.update-copy{padding:22px}.update-copy h3{font-size:24px}.updates-header h1,.updates-header h2{font-size:34px}.updates-strip{gap:9px 20px}.updates-strip>a{width:100%}}
</style>

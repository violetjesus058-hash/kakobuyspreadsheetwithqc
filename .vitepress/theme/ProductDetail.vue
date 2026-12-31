<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import snapshot from './data/catalogue-snapshot.json';
import { detailUrl, safeReturn, productFor, qcImages, qcSummary } from './catalogue-logic.mjs';
import { listingImage } from './listing-images.js';

const props = defineProps({ item: { type: [String, Number], required: true } });
const parent = computed(() => productFor(snapshot, String(props.item)));
const cardId = (card) => card?.cardId || card?.stablecardId || card?.id || '';
const styleLabel = (card) => /^\d+$/.test(String(card?.styleName || '')) ? `Style ${card.styleName}` : card?.styleName || 'Source style';
const siblings = computed(() => parent.value ? (snapshot.cards || []).filter((card) => card.productId === parent.value.productId || card.productId === parent.value.id) : []);
const selectedId = ref('');
const selected = computed(() => siblings.value.find((card) => cardId(card) === selectedId.value) || siblings.value[0]);
const returnTo = ref('/catalogue');
const activeImage = ref(null);
const imageFailures = reactive({});
const retryCount = reactive({});
const viewer = ref(null);
let browserReady = false;
const isPreview = computed(() => snapshot.release?.mode === 'preview');
const publicationAt = computed(() => {
  const value = parent.value?.firstPublishedAt;
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) && (snapshot.release?.events || []).some(event => event.publishedAt === value && event.deployedAt === value && /^https:\/\/[a-f0-9]{8}\.kakobuyspreadsheetwithqc\.pages\.dev\/?$/.test(event.deploymentUrl || '') && event.productIds?.includes(parent.value.productId)) ? value : '';
});
const updatedAt = computed(() => typeof parent.value?.updatedAt === 'string' && Date.parse(parent.value.updatedAt) > Date.parse(publicationAt.value) ? parent.value.updatedAt : '');
function dateText(value) { return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(new Date(value)); }
const sourceImage = (image) => typeof image === 'string' ? image : image?.url || image?.src || image?.image || '';
const listingImages = computed(() => {
  const card = selected.value;
  if (!card) return [];
  const gallery = Array.isArray(card.gallery) ? card.gallery : [];
  return [...new Set([sourceImage(card.image), ...gallery.map(sourceImage)].filter(Boolean))].map((src, index) => ({ src: listingImage(src), originalSrc: src, kind: 'listing', label: `Listing photo ${index + 1}` }));
});
const parentImages = computed(() => parent.value?.qc?.status === 'supplied' ? qcImages(parent.value.qc).map(sourceImage).filter(Boolean).map((src, index) => ({ src, kind: 'qc', label: `Parent QC reference ${index + 1}` })) : []);
const currentImage = computed(() => activeImage.value || listingImages.value[0] || parentImages.value[0] || null);
const currentAlt = computed(() => `${parent.value?.name || 'Product'} — ${currentImage.value?.label || 'source image'}${currentImage.value?.kind === 'qc' ? '; past-order reference for the parent, not the selected style or your order' : `; ${styleLabel(selected.value)}, not warehouse QC`}`);
const usdPrice = computed(() => {
  const amount = selected.value?.price?.usdApprox?.from;
  return amount != null && Number.isFinite(Number(amount)) ? `≈ $${Number(amount).toFixed(2)}` : 'Price not supplied';
});
const cnyPrice = computed(() => {
  const amount = selected.value?.price?.cny?.from;
  return amount != null && Number.isFinite(Number(amount)) ? `¥${Number(amount).toFixed(2)}` : '';
});
const sourceSizes = computed(() => {
  const sizes = selected.value?.sizes;
  return Array.isArray(sizes) ? sizes.join(' · ') : typeof sizes === 'string' ? sizes : '';
});
const sourceSizeNotes = computed(() => selected.value?.sizeNotes || selected.value?.sourceSizeNotes || parent.value?.sizeNotes || '');
const destination = computed(() => {
  const exact = parent.value?.primaryUrl || parent.value?.primaryUrlKako;
  if (!exact || typeof exact !== 'string') return '';
  try { const parsed = new URL(exact); return parsed.protocol === 'https:' && (parsed.hostname === 'kakobuy.com' || parsed.hostname.endsWith('.kakobuy.com')) ? exact : ''; } catch { return ''; }
});
const identity = computed(() => parent.value?.weidianId || String(props.item));
const auditText = computed(() => {
  const audit = parent.value?.qc?.sourceAudit;
  return typeof audit === 'string' ? audit : audit?.status || audit?.result || '';
});
const currentDetailUrl = computed(() => parent.value ? detailUrl(parent.value, cardId(selected.value), returnTo.value) : '/catalogue');
const guides = [
  { path: '/spreadsheet-guide', label: 'Use the spreadsheet', note: 'Keep source, style and item price together.' },
  { path: '/qc-photo-guide', label: 'Read the QC photos', note: 'Separate a reference from your own order.' },
  { path: '/arrival-checks', label: 'Size & defect checks', note: 'Ask for a clear measurement or close-up.' },
  { path: '/guide', label: 'Your first agent order', note: 'Understand payment and forwarding costs.' },
];
function group(product) { return product?.category?.l2groupId || product?.category?.l2 || ''; }
const related = computed(() => {
  if (!parent.value) return [];
  const other = (snapshot.products || []).filter((product) => product.id !== parent.value.id && product.productId !== parent.value.productId && (snapshot.cards || []).some((card) => card.productId === product.id || card.productId === product.productId));
  return [...other.filter((product) => group(product) === group(parent.value)), ...other.filter((product) => group(product) !== group(parent.value))].slice(0, 3);
});
function firstCard(product) { return (snapshot.cards || []).find((card) => card.productId === product.productId || card.productId === product.id); }
function relatedLink(product) { return detailUrl(product, cardId(firstCard(product)), returnTo.value); }
function guideLink(path) {
  const query = new URLSearchParams({ item: String(identity.value), style: cardId(selected.value), from: safeReturn(returnTo.value) || '/catalogue' });
  return `${path}?${query}`;
}
function chooseImage(image) { activeImage.value = image; }
function chooseStyle(value) {
  if (!siblings.value.some((card) => cardId(card) === value)) return;
  selectedId.value = value;
  activeImage.value = null;
  persistReadingContext();
}
function retryImage(src) { delete imageFailures[src]; retryCount[src] = (retryCount[src] || 0) + 1; }
function enlargeImage() { if (currentImage.value && !imageFailures[currentImage.value.src]) viewer.value?.showModal(); }
function showQC() {
  if (parentImages.value.length) activeImage.value = parentImages.value[0];
  document.getElementById('item-qc')?.scrollIntoView({ block: 'start', behavior: 'auto' });
}
function storageKey() { return `kakobuy:parent-reading-context:${identity.value}`; }
function persistReadingContext() {
  if (!browserReady || !parent.value || !selected.value) return;
  try { window.sessionStorage.setItem(storageKey(), JSON.stringify({ style: cardId(selected.value), from: safeReturn(returnTo.value) })); } catch { /* Optional reading context; blocked storage must not break the page. */ }
}
function restoreArrival() {
  if (!browserReady) return;
  const query = new URLSearchParams(window.location.search);
  let stored = null;
  try { stored = JSON.parse(window.sessionStorage.getItem(storageKey()) || 'null'); } catch { /* Ignore unavailable or invalid session storage. */ }
  const requestedStyle = query.has('style') ? query.get('style') : stored?.style;
  const requestedReturn = query.has('from') ? query.get('from') : stored?.from;
  const requestedHash = window.location.hash;
  selectedId.value = requestedStyle && siblings.value.some((card) => cardId(card) === requestedStyle) ? requestedStyle : cardId(siblings.value[0]);
  returnTo.value = safeReturn(requestedReturn || '') || '/catalogue';
  activeImage.value = null;
  persistReadingContext();
  // Read both style and safe return before shortening the address; keep context in component state.
  if (window.location.search || requestedHash) window.history.replaceState(window.history.state, '', window.location.pathname);
  if (requestedHash === '#item-qc') nextTick(showQC);
}
onMounted(() => { browserReady = true; restoreArrival(); });
watch(() => props.item, () => { selectedId.value = ''; activeImage.value = null; returnTo.value = '/catalogue'; restoreArrival(); });
</script>

<template>
  <div v-if="parent" class="product-detail">
    <nav class="detail-breadcrumbs" aria-label="Product navigation"><a href="/">Product hub</a><span aria-hidden="true">/</span><a :href="returnTo">Back to your catalogue</a><span aria-hidden="true">/</span><span>Weidian {{ identity }}</span></nav>
    <header class="dossier-header"><p class="detail-eyebrow">The product file / {{ isPreview ? 'Prepared for preview' : 'Available record' }}</p><div><h1>{{ parent.name }}</h1><span class="record-id">WD / {{ identity }}</span></div></header>
    <div class="early-qc-action"><button type="button" @click="showQC">Browse parent QC <span aria-hidden="true">↓</span></button><p>{{ parentImages.length ? `${parentImages.length} supplied parent-level references` : 'No usable parent QC supplied' }} · not selected-batch verification</p></div>
    <div class="dossier-body">
      <section class="gallery-column" aria-label="Product listing and QC image viewer">
        <div class="main-image-well">
          <span class="image-kind">{{ currentImage?.kind === 'qc' ? 'PARENT QC REFERENCE' : 'LISTING PHOTO' }}</span>
          <button v-if="currentImage && !imageFailures[currentImage.src]" type="button" class="main-image-button" :aria-label="`Enlarge ${currentImage.label}`" @click="enlargeImage"><img :key="`${currentImage.src}-${retryCount[currentImage.src] || 0}`" :src="currentImage.src" :alt="currentAlt" width="900" height="900" fetchpriority="high" @error="imageFailures[currentImage.src] = true" /><span class="enlarge-hint">Enlarge image <span aria-hidden="true">↗</span></span></button>
          <div v-else class="missing-image" role="status"><span aria-hidden="true">—</span><h2>{{ currentImage ? 'This source image could not load.' : 'No usable source image is supplied.' }}</h2><p>No replacement photograph has been added. You can still review the original source details.</p><button v-if="currentImage" type="button" class="outline-action" @click="retryImage(currentImage.src)">Retry this image</button></div>
        </div>
        <p class="gallery-caption">{{ currentImage?.label || 'Source image unavailable' }}. {{ currentImage?.kind === 'qc' ? 'Past-order reference matched to this parent product, not a confirmed photo of this style or batch.' : 'Seller listing imagery for the selected style. This is not warehouse QC.' }}</p>
        <div v-if="listingImages.length" class="thumbnail-group"><h2>Listing views <span>{{ listingImages.length }}</span></h2><div class="thumbnail-row"><button v-for="image in listingImages" :key="image.src" type="button" class="thumbnail" :class="{ selected: currentImage?.src === image.src && currentImage?.kind === image.kind }" :aria-pressed="currentImage?.src === image.src && currentImage?.kind === image.kind" :aria-label="`Show ${image.label}; listing photo`" @click="chooseImage(image)"><img v-if="!imageFailures[image.src]" :key="`${image.src}-${retryCount[image.src] || 0}`" :src="image.src" :alt="`${parent.name}, ${styleLabel(selected)} — ${image.label}`" width="100" height="100" loading="lazy" @error="imageFailures[image.src] = true" /><span v-else class="thumb-error">Image unavailable</span><span class="thumb-label">Listing</span></button></div></div>
        <section id="item-qc" class="qc-reference" aria-labelledby="item-qc-heading"><div class="qc-section-top"><p class="detail-eyebrow">Separate evidence / Same viewer</p><h2 id="item-qc-heading">Parent QC references</h2><p class="qc-status">{{ qcSummary(parent.qc) }}</p></div>
          <div v-if="parentImages.length" class="thumbnail-row qc-thumbnails"><button v-for="image in parentImages" :key="image.src" type="button" class="thumbnail" :class="{ selected: currentImage?.src === image.src && currentImage?.kind === 'qc' }" :aria-pressed="currentImage?.src === image.src && currentImage?.kind === 'qc'" :aria-label="`Show ${image.label}; past-order parent reference, not selected-style QC`" @click="chooseImage(image)"><img v-if="!imageFailures[image.src]" :key="`${image.src}-${retryCount[image.src] || 0}`" :src="image.src" :alt="`${parent.name} — ${image.label}; parent-level past-order QC`" width="100" height="100" loading="lazy" @error="imageFailures[image.src] = true" /><span v-else class="thumb-error">Image unavailable</span><span class="thumb-label">Parent QC</span></button></div>
          <p v-else class="qc-warning" role="status">{{ parent.qc?.status === 'withheld-mismatch' ? 'The QC source is flagged as a wrong or mismatched product. All QC images are withheld; do not use another product’s photos as evidence.' : parent.qc?.status === 'withheld-dead' ? 'The QC source is flagged as dead or unavailable. All QC images are withheld; check the current source before relying on it.' : 'No matched QC row with usable images is supplied for this parent. Listing images are not a substitute for QC.' }}</p>
          <p class="qc-disclaimer">These are parent-level past-order references, not confirmed images of your selected style, size, batch or future order. Switching a QC thumbnail does not change your style, item price or buying destination.</p>
          <p v-if="auditText || parent.qc?.sourceRow != null" class="provenance">Source audit: {{ auditText || 'Matched source record' }}<template v-if="parent.qc?.sourceRow != null"> · workbook row {{ parent.qc.sourceRow }}</template>. Scope: parent product.</p>
          <p class="provenance">Source audit supplied with attachment; not an independent inspection by this site.</p>
          <a :href="guideLink('/qc-photo-guide')" class="text-action">How to read these references <span aria-hidden="true">→</span></a>
        </section>
      </section>
      <aside class="product-notes" aria-label="Selected style and source details">
        <div class="note-topline"><span>{{ parent.brand || 'Source product' }}</span><span>{{ isPreview ? 'Preview file' : 'Product file' }}</span></div>
        <h2>Choose the listing style.</h2><p class="style-explainer">{{ siblings.length }} available listing styles in this parent. The QC record stays with the parent.</p>
        <label class="style-selector"><span>Selected style</span><select :value="cardId(selected)" @change="chooseStyle($event.target.value)"><option v-for="card in siblings" :key="cardId(card)" :value="cardId(card)">{{ styleLabel(card) }}</option></select></label>
        <div class="style-rail" aria-label="Quick style selection"><button v-for="card in siblings" :key="cardId(card)" type="button" :class="{ selected: cardId(selected) === cardId(card) }" :aria-pressed="cardId(selected) === cardId(card)" @click="chooseStyle(cardId(card))">{{ styleLabel(card) }}</button></div>
        <p class="detail-price">{{ usdPrice }} <span v-if="cnyPrice">Source {{ cnyPrice }}</span></p><p class="price-note">Approximate source item price, not a live quote. Shipping, services and taxes are extra; confirm the current price on KakoBuy.</p>
        <div class="primary-actions"><button type="button" class="solid-action" @click="showQC">View parent QC <span aria-hidden="true">↓</span></button><a v-if="destination" :href="destination" target="_blank" rel="nofollow sponsored noopener noreferrer" class="outline-action">Buy Now on KakoBuy <span aria-hidden="true">↗</span></a></div>
        <p v-if="!destination" class="qc-warning">No validated KakoBuy destination is available. Buying is disabled; no substitute link has been created.</p>
        <dl class="source-details"><div><dt>Source sizes / this style</dt><dd>{{ sourceSizes || 'No size information supplied.' }}</dd></div><div v-if="sourceSizeNotes"><dt>Original size notes</dt><dd>{{ sourceSizeNotes }}</dd></div><div><dt>Source identity</dt><dd>Weidian {{ identity }}</dd></div><div><dt>QC scope</dt><dd>Parent product · {{ qcSummary(parent.qc) }}</dd></div></dl>
        <dl v-if="!isPreview" class="source-details"><div><dt>First publication · Asia/Shanghai</dt><dd v-if="publicationAt"><time :datetime="publicationAt">{{ dateText(publicationAt) }}</time></dd><dd v-else>Awaiting publication confirmation.</dd></div><div v-if="updatedAt"><dt>Record updated · Asia/Shanghai</dt><dd><time :datetime="updatedAt">{{ dateText(updatedAt) }}</time></dd></div></dl>
        <p class="size-note">Size labels are source information, not a fit recommendation. No measurement or conversion has been invented. Check the listing and ask for relevant measurements of your own order.</p>
        <div class="before-buy"><h3>Before you go further</h3><ol><li>Match the source ID and selected style on the destination.</li><li>Keep listing views separate from parent QC references.</li><li>Confirm the current price, size, return terms and full order costs.</li></ol></div>
      </aside>
    </div>
    <section class="detail-guides" aria-labelledby="detail-guides-heading"><div class="section-intro"><p class="detail-eyebrow">Keep the product in context</p><h2 id="detail-guides-heading">Useful before the next step.</h2><p>Each guide keeps this style and your safe catalogue return, so you can come back to the same file.</p></div><div class="guide-grid"><a v-for="guide in guides" :key="guide.path" :href="guideLink(guide.path)"><span class="detail-eyebrow">Product → guide → product</span><h3>{{ guide.label }}</h3><p>{{ guide.note }}</p><span class="guide-arrow" aria-hidden="true">→</span></a></div></section>
    <section v-if="related.length" class="related-section" aria-labelledby="related-heading"><p class="detail-eyebrow">Other available parents</p><h2 id="related-heading">Keep comparing the source.</h2><div class="related-grid"><a v-for="product in related" :key="product.id" :href="relatedLink(product)"><div class="related-image"><img v-if="firstCard(product)?.image && !imageFailures[firstCard(product).image]" :src="listingImage(firstCard(product).image)" :alt="`${product.name} — listing photo for another parent product`" width="300" height="300" loading="lazy" @error="imageFailures[firstCard(product).image] = true" /><span v-else>Listing image unavailable</span></div><div><h3>{{ product.name }}</h3><p>{{ qcSummary(product.qc) }}</p><span class="text-action">Open its product file →</span></div></a></div></section>
    <section class="final-area"><div><p class="detail-eyebrow">One source / One buying destination</p><h2>Check the details. Then decide.</h2><p>We do not sell, inspect or approve this item. Existing photos cannot guarantee authenticity, performance or your future order.</p></div><div class="final-actions"><a :href="returnTo" class="outline-action">Return to your catalogue <span aria-hidden="true">←</span></a><a v-if="destination" :href="destination" target="_blank" rel="nofollow sponsored noopener noreferrer" class="solid-action">Open the same KakoBuy listing <span aria-hidden="true">↗</span></a></div></section>
    <div class="phone-action"><button type="button" @click="showQC">Parent QC ↓</button><a v-if="destination" :href="destination" target="_blank" rel="nofollow sponsored noopener noreferrer">KakoBuy ↗</a><a v-else :href="currentDetailUrl">Product file</a></div>
    <dialog ref="viewer" class="image-dialog" aria-labelledby="image-dialog-heading" @click="($event.target === viewer) && viewer.close()"><div class="dialog-inner"><div class="dialog-top"><h2 id="image-dialog-heading">{{ currentImage?.label }}</h2><button type="button" autofocus aria-label="Close enlarged image" @click="viewer.close()">Close ×</button></div><img v-if="currentImage && !imageFailures[currentImage.src]" :key="`${currentImage.src}-${retryCount[currentImage.src] || 0}`" :src="currentImage.src" :alt="currentAlt" @error="imageFailures[currentImage.src] = true" /><div v-else-if="currentImage" class="dialog-error"><p>The source image could not load.</p><button type="button" class="outline-action" @click="retryImage(currentImage.src)">Retry image</button></div><p>{{ currentImage?.kind === 'qc' ? 'Parent-level past-order QC reference. Not selected-style or own-order verification.' : 'Source listing photo. Not warehouse QC.' }} Press Escape or Close to return.</p></div></dialog>
  </div>
  <section v-else class="unavailable-product"><p class="detail-eyebrow">Product file unavailable</p><h1>This item is not in the available snapshot.</h1><p>Only available parents have product files. No future or substitute item has been displayed.</p><a href="/catalogue" class="solid-action">Browse the available catalogue →</a></section>
</template>

<style scoped>
.early-qc-action{display:flex;align-items:center;gap:15px;flex-wrap:wrap;max-width:1240px;margin:0 auto;padding:12px 28px;background:var(--sand,#e8dfcc);border-left:1px solid var(--forest,#1b4332);border-right:1px solid var(--forest,#1b4332)}.early-qc-action button{display:inline-flex;align-items:center;justify-content:space-between;gap:22px;min-height:44px;border:1px solid var(--forest,#1b4332);border-radius:3px;background:var(--forest,#1b4332);color:var(--paper,#f5f3ee);padding:10px 14px;font-size:12px;font-weight:600}.early-qc-action p{font-size:10px;color:var(--muted,#626c62);max-width:550px}@media(max-width:760px){.early-qc-action{padding:10px 18px;gap:8px}.early-qc-action p{font-size:9px}}
.product-detail{font-family:'Work Sans',Arial,sans-serif;color:var(--ink,#253b30);background:var(--paper,#f5f3ee);padding:25px 6% 60px;min-width:0}.detail-breadcrumbs{display:flex;flex-wrap:wrap;gap:10px;font-size:11px;color:var(--muted,#626c62);margin:0 auto 28px;max-width:1240px}.detail-breadcrumbs a{color:var(--rust,#94623d);min-height:44px;display:inline-flex;align-items:center}.detail-breadcrumbs>span{align-self:center}.dossier-header{background:var(--forest,#1b4332);color:var(--paper,#f5f3ee);padding:30px 35px;max-width:1240px;margin:auto;border-radius:4px 4px 0 0}.detail-eyebrow{font-size:9px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;color:var(--rust,#94623d)}.dossier-header .detail-eyebrow{color:#cbd6bf}.dossier-header>div{display:flex;justify-content:space-between;gap:25px;align-items:flex-end;margin-top:16px}.dossier-header h1{font-size:clamp(29px,3vw,44px);line-height:1.12;max-width:900px;overflow-wrap:anywhere}.record-id{font-size:9px;white-space:nowrap;letter-spacing:.08em;color:#cbd6bf}.dossier-body{display:grid;grid-template-columns:minmax(0,1.18fr) minmax(0,.82fr);gap:40px;padding:28px;background:#fcfbf7;border:1px solid var(--forest,#1b4332);max-width:1240px;margin:0 auto;border-radius:0 0 4px 4px;align-items:start}.gallery-column,.product-notes{min-width:0}.main-image-well{position:relative;background:white;border:1px solid var(--line,#d4d8ce);border-radius:4px;overflow:hidden;aspect-ratio:1/1}.image-kind{position:absolute;top:14px;left:14px;font-size:9px;letter-spacing:.09em;z-index:1;background:var(--paper,#f5f3ee);color:var(--forest,#1b4332);padding:7px 10px}.main-image-button{border:0;background:white;display:block;width:100%;height:100%;padding:34px 14px 30px;cursor:zoom-in}.main-image-button img{width:100%;height:100%;object-fit:contain}.enlarge-hint{position:absolute;bottom:12px;right:14px;background:var(--sand,#e8dfcc);padding:7px 10px;font-size:10px;display:flex;gap:18px;align-items:center;color:var(--forest,#1b4332);min-height:36px}.gallery-caption{font-size:11px;color:var(--muted,#626c62);margin:13px 0 24px;line-height:1.8}.thumbnail-group h2{font-size:14px;letter-spacing:-.02em;margin-bottom:12px}.thumbnail-group h2>span{color:var(--muted,#626c62);font-weight:400;font-size:11px;margin-left:10px}.thumbnail-row{display:flex;gap:10px;flex-wrap:wrap;max-width:100%}.thumbnail{width:76px;height:95px;flex-shrink:0;background:white;border:1px solid var(--line,#d4d8ce);border-radius:3px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:5px;color:var(--ink,#253b30)}.thumbnail.selected{border:2px solid var(--forest,#1b4332);background:#e9ecdf}.thumbnail img{width:64px;height:64px;object-fit:contain}.thumb-label{font-size:8px;line-height:1.5;padding-top:3px}.thumb-error{font-size:9px;align-self:center;margin:auto;line-height:1.4}.qc-reference{margin-top:26px;padding-top:24px;border-top:2px solid var(--forest,#1b4332);scroll-margin-top:24px}.qc-section-top h2{font-size:25px;margin:10px 0}.qc-status{font-size:12px;color:var(--forest,#1b4332);margin-bottom:16px}.qc-disclaimer{font-size:11px;line-height:1.8;color:var(--muted,#626c62);margin-top:15px}.provenance{font-size:10px;color:var(--muted,#626c62);margin-top:10px;overflow-wrap:anywhere}.qc-warning{font-size:12px;padding:15px;background:#efe6d8;border-left:3px solid var(--rust,#94623d);color:#6e482c;line-height:1.8}.note-topline{display:flex;justify-content:space-between;gap:12px;font-size:9px;letter-spacing:.09em;text-transform:uppercase;color:var(--muted,#626c62);padding-bottom:18px;border-bottom:1px solid var(--line,#d4d8ce);margin-bottom:21px}.product-notes h2{font-size:28px;line-height:1.15}.style-explainer{font-size:12px;color:var(--muted,#626c62);margin:13px 0 21px}.style-selector{display:block;min-width:0}.style-selector>span{display:block;font-size:11px;font-weight:600;margin-bottom:8px}.style-selector select{width:100%;min-width:0;font-size:16px;min-height:48px;border:1px solid #bdc8b5;border-radius:3px;color:var(--ink,#253b30);background:white;padding:10px}.style-rail{display:flex;gap:7px;flex-wrap:wrap;max-height:150px;overflow-y:auto;overscroll-behavior:contain;margin-top:12px;padding:2px 3px 4px}.style-rail button{background:transparent;border:1px solid var(--line,#d4d8ce);font-size:11px;min-height:44px;max-width:100%;padding:9px 11px;line-height:1.5;text-align:left;overflow-wrap:anywhere;color:var(--ink,#253b30);border-radius:3px}.style-rail button.selected{background:var(--sand,#e8dfcc);border-color:var(--forest,#1b4332)}.detail-price{font-size:35px;letter-spacing:-.045em;font-weight:550;margin:24px 0 8px;line-height:1.25}.detail-price>span{display:block;font-size:11px;color:var(--muted,#626c62);font-weight:400;letter-spacing:0;margin-top:7px}.price-note{font-size:11px;color:var(--muted,#626c62);line-height:1.8}.primary-actions{display:grid;gap:10px;margin:23px 0}.solid-action,.outline-action{display:inline-flex;justify-content:space-between;align-items:center;gap:18px;min-height:46px;border-radius:3px;padding:11px 15px;font-size:12px;font-weight:600;line-height:1.6;text-align:left}.solid-action{background:var(--forest,#1b4332);color:var(--paper,#f5f3ee);border:1px solid var(--forest,#1b4332)}.solid-action:hover{background:var(--deep,#143426)}.outline-action{background:transparent;border:1px solid var(--forest,#1b4332);color:var(--forest,#1b4332)}.outline-action:hover{background:#e9ecdf}.source-details{margin:26px 0 16px}.source-details>div{border-top:1px solid var(--line,#d4d8ce);padding:14px 0}.source-details dt{font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#626c62);margin-bottom:6px}.source-details dd{margin:0;font-size:12px;overflow-wrap:anywhere;line-height:1.8}.size-note{font-size:11px;color:var(--muted,#626c62);line-height:1.8}.before-buy{background:#e9ecdf;padding:19px;margin-top:23px}.before-buy h3{font-size:17px}.before-buy ol{padding-left:18px;margin:13px 0 0;font-size:11px;color:var(--muted,#626c62);line-height:1.8}.before-buy li{padding-bottom:7px}.missing-image{height:100%;padding:55px 25px 25px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px}.missing-image>span{font-size:35px;color:#aab6a0}.missing-image h2{font-size:23px}.missing-image p{font-size:12px;color:var(--muted,#626c62)}.text-action{min-height:44px;display:inline-flex;align-items:center;gap:20px;font-size:12px;font-weight:600;color:var(--forest,#1b4332);text-decoration:underline;text-underline-offset:4px;margin-top:7px}.detail-guides,.related-section{max-width:1240px;margin:55px auto}.section-intro h2,.related-section>h2{font-size:35px;margin:13px 0 17px}.section-intro>p:last-child{font-size:12px;color:var(--muted,#626c62);max-width:650px;margin-bottom:25px}.guide-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.guide-grid>a{display:flex;flex-direction:column;padding:23px 20px;border:1px solid var(--line,#d4d8ce);min-width:0;border-radius:3px}.guide-grid>a:hover{background:#e9ecdf}.guide-grid h3{font-size:23px;line-height:1.15;margin:19px 0 14px}.guide-grid p:not(.detail-eyebrow){font-size:11px;color:var(--muted,#626c62);margin-bottom:20px}.guide-arrow{margin-top:auto;align-self:flex-end;font-size:24px;color:var(--rust,#94623d)}.related-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;margin-top:23px}.related-grid>a{background:#fcfbf7;border:1px solid var(--line,#d4d8ce);border-radius:3px;min-width:0;overflow:hidden}.related-image{aspect-ratio:1.5/1;background:white;padding:15px;display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--muted,#626c62)}.related-image img{width:100%;height:100%;object-fit:contain}.related-grid>a>div:last-child{padding:20px}.related-grid h3{font-size:20px;line-height:1.25}.related-grid p{font-size:11px;color:var(--muted,#626c62);margin:12px 0}.final-area{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.8fr);gap:40px;max-width:1240px;margin:50px auto 0;background:var(--sand,#e8dfcc);padding:30px;border-radius:3px}.final-area h2{font-size:30px;margin:13px 0}.final-area p:not(.detail-eyebrow){font-size:11px;color:var(--muted,#626c62);max-width:550px}.final-actions{display:grid;align-content:center;gap:10px}.phone-action{display:none}.image-dialog{padding:0;border:1px solid var(--forest,#1b4332);border-radius:5px;width:min(1100px,94vw);max-height:94vh;color:var(--ink,#253b30);background:var(--paper,#f5f3ee)}.image-dialog::backdrop{background:rgba(9,28,18,.82)}.dialog-inner{padding:18px}.dialog-top{display:flex;gap:18px;justify-content:space-between;align-items:center;margin-bottom:14px}.dialog-top h2{font-size:17px}.dialog-top button{min-height:44px;padding:10px 15px;border:1px solid var(--forest,#1b4332);background:var(--sand,#e8dfcc);color:var(--forest,#1b4332);font-size:12px;white-space:nowrap}.dialog-inner>img{object-fit:contain;width:100%;max-height:calc(90vh - 150px);background:white}.dialog-inner>p{font-size:11px;color:var(--muted,#626c62);margin-top:12px}.dialog-error{padding:30px;display:grid;gap:20px}.unavailable-product{padding:60px 6%;max-width:1000px;margin:auto}.unavailable-product h1{font-size:40px;margin:20px 0}.unavailable-product>p:not(.detail-eyebrow){margin-bottom:25px}a:focus-visible,button:focus-visible,select:focus-visible{outline:3px solid #bd8f5e;outline-offset:3px}
@media(max-width:1000px){.dossier-body{gap:26px;padding:22px}.dossier-header{padding:27px}.product-notes h2{font-size:25px}.guide-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.related-grid{gap:14px}.related-grid>a>div:last-child{padding:16px}.detail-price{font-size:31px}}
@media(max-width:760px){.product-detail{padding:15px 6% 45px}.detail-breadcrumbs{margin-bottom:16px;font-size:10px}.dossier-header{padding:23px}.dossier-header>div{display:block}.record-id{display:block;margin-top:17px}.dossier-body{grid-template-columns:minmax(0,1fr);gap:32px;padding:18px}.main-image-well{aspect-ratio:1.05/1}.product-notes{border-top:1px solid var(--line,#d4d8ce);padding-top:24px}.style-rail{max-height:120px}.gallery-caption{margin-bottom:20px}.qc-reference{margin-top:22px}.product-notes h2{font-size:29px}.guide-grid{gap:13px}.guide-grid>a{padding:20px 17px}.guide-grid h3{font-size:23px}.related-grid{grid-template-columns:minmax(0,1fr)}.related-grid>a{display:grid;grid-template-columns:minmax(0,.7fr) minmax(0,1fr)}.related-image{aspect-ratio:auto;min-height:160px}.related-grid>a>div:last-child{padding:18px}.related-grid h3{font-size:20px}.final-area{grid-template-columns:minmax(0,1fr);gap:23px;padding:24px}.section-intro h2,.related-section>h2{font-size:31px}.detail-guides,.related-section{margin:40px auto}.thumbnail{width:70px;height:89px}.thumbnail img{width:58px;height:58px}.dialog-top h2{font-size:14px}}
@media(max-width:420px){.dossier-header{padding:21px 18px}.dossier-header h1{font-size:29px}.dossier-body{padding:13px}.main-image-button{padding:38px 8px 35px}.image-kind{top:9px;left:9px;font-size:8px}.enlarge-hint{font-size:9px;bottom:8px;right:8px}.guide-grid{grid-template-columns:minmax(0,1fr)}.guide-grid h3{font-size:25px}.related-grid>a{grid-template-columns:minmax(0,1fr)}.related-image{aspect-ratio:1.5/1}.missing-image{padding:45px 18px 15px;gap:10px}.missing-image h2{font-size:19px}.missing-image p{font-size:11px}.qc-section-top h2{font-size:24px}.thumbnail-row{gap:8px}}
@media(max-width:700px) and (min-height:650px){.product-detail{padding-bottom:95px}.phone-action{display:flex;position:fixed;z-index:15;bottom:0;left:0;right:0;gap:10px;padding:10px max(6%,env(safe-area-inset-left));padding-bottom:max(10px,env(safe-area-inset-bottom));background:var(--paper,#f5f3ee);border-top:1px solid var(--line,#d4d8ce)}.phone-action button,.phone-action a{flex:1;min-width:0;display:flex;justify-content:center;align-items:center;min-height:44px;padding:10px;background:var(--forest,#1b4332);border:1px solid var(--forest,#1b4332);color:var(--paper,#f5f3ee);font-size:12px;border-radius:3px}.phone-action a{color:var(--forest,#1b4332);background:var(--sand,#e8dfcc)}}
</style>

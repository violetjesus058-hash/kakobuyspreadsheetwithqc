<script setup>
import { computed, ref } from "vue";
import QCChecklist from "./QCChecklist.vue";
import LineIcon from "./LineIcon.vue";
import ProductCatalogue from "./ProductCatalogue.vue";
import CatalogueUpdates from "./CatalogueUpdates.vue";
import snapshot from "./data/catalogue-snapshot.json";
import { detailUrl, qcImages } from "./catalogue-logic.mjs";
import { listingImage } from "./listing-images.js";
import { categories, budgets, guides, faq, discord, communityRel } from "./site-data.js";
const category = ref("");
const budget = ref("");
const query = ref("");
const heroView = ref("qc");
const imageFailed = ref(false);
const isPreview = computed(() => snapshot.release?.mode === 'preview');
const latestPublishedAt = computed(() => (snapshot.release?.events || []).filter(event => event.deployedAt === event.publishedAt && /^https:\/\/[a-f0-9]{8}\.kakobuyspreadsheetwithqc\.pages\.dev\/?$/.test(event.deploymentUrl || '') && Number.isFinite(Date.parse(event.publishedAt))).at(-1)?.publishedAt || '');
const latestPublicationDate = computed(() => latestPublishedAt.value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(new Date(latestPublishedAt.value)) : '');
const visibleCategories = computed(() => categories.filter(item => snapshot.products.some(product => product.category.l2 === item.id)));
const discoveryUrl = computed(() => {
  const params = new URLSearchParams();
  if (query.value.trim()) params.set("q", query.value.trim());
  if (category.value) params.set("category", category.value);
  if (budget.value) params.set("budget", budget.value);
  return "/catalogue" + (params.size ? "?" + params.toString() : "");
});
const featureProduct = computed(() => snapshot.products.find(product => product.category.l2 === "jackets" && qcImages(product.qc).length) || snapshot.products.find(product => qcImages(product.qc).length) || snapshot.products[0]);
const featureCard = computed(() => snapshot.cards.find(card => card.productId === featureProduct.value?.productId));
const references = computed(() => qcImages(featureProduct.value?.qc).slice(0, 3));
const featureUrl = computed(() => detailUrl(featureProduct.value, featureCard.value?.cardId, "/"));
const heroImage = computed(() => heroView.value.startsWith("qc") && references.value.length ? references.value[Number(heroView.value.slice(2)) || 0] : listingImage(featureCard.value?.image));
function chooseView(view) { heroView.value = view; imageFailed.value = false; }
</script>

<template>
  <div class="catalog-home">
    <section class="hero" aria-labelledby="home-title">
      <div class="hero-copy">
        <p class="eyebrow">The independent product & photo index</p>
        <h1 id="home-title">Kakobuy Spreadsheet<br /><span>With QC.</span></h1>
        <p class="hero-strap">Find the item.<br />Then look closer.</p>
        <p class="hero-intro">Explore real styles, open the full product file and inspect its supplied QC references—all here, before you leave for KakoBuy.</p>
        <div class="hero-actions">
          <a href="/catalogue" class="button sand">Browse finds & QC <span aria-hidden="true">→</span></a>
          <a href="/qc-photo-guide" class="hero-link">How to read QC photos <span aria-hidden="true">→</span></a>
        </div>
        <p class="hero-count"><strong>{{ snapshot.release.parentCount }}</strong> product files · <strong>{{ snapshot.release.styleCount }}</strong> styles · {{ isPreview ? 'preview selection' : 'available collection' }}</p>
      </div>
      <div v-if="featureProduct && featureCard" class="hero-archive" aria-label="A real product file with listing and supplied QC images">
        <div class="archive-top"><span class="eyebrow">The product file</span><LineIcon name="search" /><span>01 / LOOK CLOSER</span></div>
        <figure class="feature-product">
          <img v-if="heroImage && !imageFailed" :src="heroImage" :alt="`${featureProduct.name} — ${heroView.startsWith('qc') && references.length ? 'supplied parent-level QC reference' : 'listing photo'}`" width="900" height="900" fetchpriority="high" @error="imageFailed = true" />
          <div v-else class="hero-image-error">Image unavailable.<button type="button" @click="imageFailed = false">Retry image</button></div>
          <figcaption><div><span class="eyebrow">{{ heroView.startsWith('qc') && references.length ? 'Supplied QC reference · parent item' : 'Listing image · selected style' }}</span><strong>{{ featureProduct.name }}</strong></div><a :href="featureUrl" :aria-label="`Open ${featureProduct.name} and its QC photos`">→</a></figcaption>
        </figure>
        <div class="hero-photo-tabs" aria-label="Choose a listing or QC photo">
          <button type="button" :aria-pressed="heroView === 'listing'" @click="chooseView('listing')"><img :src="listingImage(featureCard.image)" :alt="`${featureProduct.name} listing thumbnail`" /><span>Listing</span></button>
          <button v-for="(image, index) in references" :key="image" type="button" :aria-pressed="heroView === `qc${index}` || (heroView === 'qc' && index === 0)" @click="chooseView(`qc${index}`)"><img :src="image" :alt="`${featureProduct.name} QC reference ${index + 1}`" /><span>QC {{ index + 1 }}</span></button>
          <a :href="featureUrl + '#item-qc'">Full QC file →</a>
        </div>
        <p class="archive-caption">QC matched to the original item link. These are supplied references, not our inspection or photos of your future order. The batch and style may differ.</p>
      </div>
      <form class="discovery-bar" aria-label="Find a product inside this site" :action="'/catalogue'" method="get">
        <div class="discovery-label"><LineIcon name="grid" /><div><span class="eyebrow">A quicker way in</span><strong>Find your next product file.</strong></div></div>
        <label class="finder-search"><span>Search styles or brands</span><input v-model="query" name="q" type="search" placeholder="Try a hoodie, bag or sneakers" /></label>
        <label><span>Category</span><select v-model="category" name="category"><option value="">All categories</option><option v-for="item in visibleCategories" :key="item.id" :value="item.id">{{ item.label }}</option></select></label>
        <label><span>Item budget · USD</span><select v-model="budget" name="budget"><option value="">Any budget</option><option v-for="item in budgets" :key="item.value" :value="item.value">{{ item.label }}</option></select></label>
        <a :href="discoveryUrl" class="button">See matching styles <span aria-hidden="true">→</span></a>
        <p class="discovery-note">Stay in this site to compare styles and QC. Approximate source item prices only; shipping, fees and taxes are extra.</p>
      </form>
    </section>

    <nav class="route-strip" aria-label="Homepage sections"><span class="route-label">FIND IT. CHECK IT. DECIDE.</span><a href="#product-finds">Product files</a><span aria-hidden="true">/</span><a href="#latest-files">Latest additions</a><span aria-hidden="true">/</span><a href="#categories">Categories</a><span aria-hidden="true">/</span><a href="#qc-checklist">QC checklist</a></nav>

    <section id="product-finds" class="section-wrap home-finds" aria-labelledby="finds-heading">
      <div class="section-heading"><div><p class="eyebrow">A few files to start with</p><h2 id="finds-heading">A style catches your eye.<br />The details stay together.</h2></div><p>Each card is one style. Its product file keeps all sibling styles, source prices and available QC references in one place.</p></div>
      <ProductCatalogue compact />
      <a href="/catalogue" class="inline-link home-all-finds">{{ isPreview ? 'Browse the full preview catalogue' : 'Browse the full catalogue' }} <span aria-hidden="true">→</span></a>
    </section>

    <section id="latest-files" class="home-latest" aria-labelledby="latest-heading">
      <div class="section-heading"><div><p class="eyebrow">The update shelf</p><h2 id="latest-heading">New files.<br />More to look through.</h2></div><div><p v-if="isPreview">Prepared for this preview. Dates will appear only after a confirmed production release—not as a simulated daily history.</p><p v-else-if="latestPublishedAt">Latest confirmed publication: <time :datetime="latestPublishedAt">{{ latestPublicationDate }}</time> (Asia/Shanghai). Browse the latest parent files below; a scheduled run does not always add products.</p><p v-else>The available product files are awaiting publication confirmation. Confirmed dates will appear here; no daily release history has been invented.</p><a href="/new-arrivals" class="inline-link">View the update shelf <span aria-hidden="true">→</span></a></div></div>
      <CatalogueUpdates compact />
    </section>

    <section id="categories" class="section-wrap category-section" aria-labelledby="category-heading">
      <div class="section-heading"><div><p class="eyebrow">Start with the product</p><h2 id="category-heading">Your next find,<br />filed by category.</h2></div><p>Pick a category, compare the real styles and keep browsing here. {{ isPreview ? 'Every visible group has products in this preview.' : 'Every visible group has products in the available collection.' }}</p></div>
      <div class="category-list"><a v-for="(item, index) in visibleCategories" :key="item.id" :href="`/catalogue?category=${item.id}`" class="category-entry"><span class="category-index" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span><LineIcon :name="item.icon" /><div><h3>{{ item.label }}</h3><p>{{ item.note }}</p></div><span class="entry-arrow" aria-hidden="true">→</span></a></div>
      <p class="section-note">More supplied groups, including sets and knitwear, are available in the full catalogue. Inclusion is not a quality or authenticity endorsement.</p>
    </section>

    <section id="budget" class="budget-section" aria-labelledby="budget-heading"><div class="budget-intro"><p class="eyebrow">Keep the item price in view</p><h2 id="budget-heading">A budget is<br />a starting point.</h2><p>Choose an item-price range, then compare the product details and full order costs. A low price is not a quality check.</p></div><div class="budget-links"><a v-for="item in budgets" :key="item.value" :href="`/catalogue?budget=${item.value}`"><div><span>{{ item.label }}</span><p>{{ item.note }}</p></div><span aria-hidden="true">→</span></a><p class="budget-note">Approximate source USD item prices only. Domestic delivery, agent services, international shipping and taxes may be additional. Confirm current prices on KakoBuy before paying.</p></div></section>

    <section id="qc-workflow" class="section-wrap qc-workflow" aria-labelledby="workflow-heading">
      <div class="section-heading"><div><p class="eyebrow">The part after discovery</p><h2 id="workflow-heading">A listing catches your eye.<br />QC deserves a closer look.</h2></div><p>Product photos and warehouse references answer different questions. Keep the source, variant and order context together.</p></div>
      <div class="photo-review-layout"><figure class="photo-file"><div class="photo-file-top"><LineIcon name="photo" /><span class="eyebrow">Listing photo · not QC</span></div><img src="/images/catalog-sneaker.webp" alt="Pink and grey sneaker listing photo, shown from the side" width="799" height="800" loading="lazy" /><figcaption>A listing photo shows the design. Open a real product file to compare its supplied QC references separately.</figcaption></figure><div class="workflow-copy"><ol class="workflow-steps"><li><span class="step-label">01 / FIND THE MATCH</span><h3>Open the exact product file.</h3><p>Use a style card to open the parent item here. Check its original marketplace link, selected style and source size notes. Similar names and photos are not enough.</p></li><li><span class="step-label">02 / REVIEW THE REFERENCES</span><h3>Choose a QC thumbnail.</h3><p>Switch between listing images and supplied QC without leaving the file. Our attachment is matched to the parent source link, not a proven match to your chosen colour, size or batch. Missing or conflicting evidence is labelled honestly.</p></li><li><span class="step-label">03 / CHECK YOUR OWN ORDER</span><h3>Make the final check at the warehouse.</h3><p>Previous photos are not your item. Inspect your own order’s QC, ask for clear measurements or close-ups and raise concerns within current official return terms before forwarding.</p></li></ol><a href="/qc-photo-guide" class="inline-link">Read the practical QC photo guide <span aria-hidden="true">→</span></a></div></div>
      <div class="evidence-note"><LineIcon name="search" /><p><strong>What a photo cannot promise.</strong> QC can reveal visible details. It cannot establish authenticity, material performance or a future batch’s condition. Lighting and camera angle can also change what you see.</p></div>
    </section>

    <section id="qc-checklist" class="section-wrap checks-section" aria-labelledby="checks-heading"><div class="checks-intro"><p class="eyebrow">Before you buy. Again before you ship.</p><h2 id="checks-heading">Keep the small<br />details in check.</h2><p>Use this checklist while looking at a matching reference or your own warehouse photos. If a detail is unclear, ask for a better view rather than guessing.</p><a href="/arrival-checks" class="inline-link">Size, close-ups & defect checks <span aria-hidden="true">→</span></a><p class="checks-warning">A reviewed checklist is not approval of an order. Submit return or photo requests through your agent’s official channel.</p></div><QCChecklist /></section>

    <section id="buying-guides" class="section-wrap guide-section" aria-labelledby="guides-heading"><div class="section-heading"><div><p class="eyebrow">Useful answers, not just more links</p><h2 id="guides-heading">A little context.<br />A more informed order.</h2></div><p>Read what you need now. Each guide links back to your product file or other available finds, so the browsing path stays here.</p></div><div class="guide-cards"><a v-for="guide in guides" :key="guide.path" :href="guide.path" class="guide-card"><span class="guide-tag">{{ guide.tag }}</span><h3>{{ guide.title }}</h3><p>{{ guide.description }}</p><span class="guide-arrow" aria-hidden="true">→</span></a></div></section>

    <section class="community-section" aria-labelledby="community-heading"><div><p class="eyebrow">Need a second perspective?</p><h2 id="community-heading">Find products.<br />Talk through concerns.</h2></div><div><p>Ask the Discord community about finding a style, comparing details or explaining an after-sales issue. Keep private account and order information out of public messages.</p><a :href="discord" target="_blank" :rel="communityRel" class="button sand">Join the Discord community <span aria-hidden="true">↗</span></a><p class="community-note">Community discussion is not official support. Only the platform, seller or carrier can decide returns, refunds and claims.</p></div></section>

    <section class="section-wrap faq-section" aria-labelledby="faq-heading"><div><p class="eyebrow">Before the next click</p><h2 id="faq-heading">Clear answers.<br />Fewer assumptions.</h2><p>Understand what the catalogue and QC references can—and cannot—tell you.</p></div><div class="faq-list"><details v-for="item in faq" :key="item.question"><summary>{{ item.question }}<span aria-hidden="true" class="faq-toggle">+</span></summary><p>{{ item.answer }}</p></details></div></section>
  </div>
</template>

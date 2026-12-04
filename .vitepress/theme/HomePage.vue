<script setup>
import { computed, ref } from "vue";
import QCChecklist from "./QCChecklist.vue";
import LineIcon from "./LineIcon.vue";
import { categories, budgets, guides, faq, productUrl, productRel, discord, communityRel } from "./site-data.js";
const category = ref("");
const budget = ref("");
const discoveryUrl = computed(() => productUrl({ category: category.value, price: budget.value }, "hero_finder"));
</script>

<template>
  <div class="catalog-home">
    <section class="hero" aria-labelledby="home-title">
      <div class="hero-copy">
        <p class="eyebrow">Product finds. Photo references. Better decisions. / 2027</p>
        <h1 id="home-title">Kakobuy Spreadsheet<br /><span>With QC.</span></h1>
        <p class="hero-strap">Find the item.<br />Then look closer.</p>
        <p class="hero-intro">Browse by category and budget. Open the matching product, check its corresponding QC references and know what to review before you buy or ship.</p>
        <div class="hero-actions">
          <a :href="productUrl({}, 'hero')" target="_blank" :rel="productRel" class="button sand">Browse all finds <span aria-hidden="true">↗</span></a>
          <a href="/qc-photo-guide" class="hero-link">How to read QC photos <span aria-hidden="true">→</span></a>
        </div>
      </div>
      <div class="hero-archive" aria-label="Product catalog preview and QC review prompts">
        <div class="archive-top"><span class="eyebrow">The product file</span><LineIcon name="search" /><span>01 / DISCOVER</span></div>
        <figure class="feature-product">
          <img src="/images/catalog-jacket.webp" alt="Ivory zip-front jacket with dark sleeve stripes, photographed for the linked product catalog" width="900" height="900" fetchpriority="high" />
          <figcaption><div><span class="eyebrow">Catalog preview</span><strong>A closer look starts here.</strong></div><a :href="productUrl({ category: 'jackets' }, 'hero_preview')" target="_blank" :rel="productRel" aria-label="Browse jackets in the Kakobuy catalog">↗</a></figcaption>
        </figure>
        <div class="review-ticket"><LineIcon name="ruler" /><div><span class="eyebrow">Next: match the details</span><p>Same source link. Same style. Your size.</p></div></div>
        <p class="archive-caption">Real catalog image, not a warehouse QC report. Check the matching QC references separately.</p>
      </div>
      <div class="discovery-bar" aria-label="Choose a product category and item budget">
        <div class="discovery-label"><LineIcon name="grid" /><div><span class="eyebrow">A quicker way in</span><strong>What are you looking for?</strong></div></div>
        <label><span>Category</span><select v-model="category"><option value="">All categories</option><option v-for="item in categories" :key="item.id" :value="item.filter">{{ item.label }}</option></select></label>
        <label><span>Item budget · USD</span><select v-model="budget"><option value="">Any budget</option><option v-for="item in budgets" :key="item.value" :value="item.value">{{ item.label }}</option></select></label>
        <a :href="discoveryUrl" target="_blank" :rel="productRel" class="button">Open matching finds <span aria-hidden="true">↗</span></a>
        <p class="discovery-note">Opens the product catalog in a new tab. Item price only; shipping, fees and taxes are extra.</p>
      </div>
    </section>

    <nav class="route-strip" aria-label="Homepage sections"><span class="route-label">FIND IT. CHECK IT. DECIDE.</span><a href="#categories">Browse categories</a><span aria-hidden="true">/</span><a href="#budget">Choose a budget</a><span aria-hidden="true">/</span><a href="#qc-workflow">Read the photos</a><span aria-hidden="true">/</span><a href="#qc-checklist">Check the details</a></nav>

    <section id="categories" class="section-wrap category-section" aria-labelledby="category-heading">
      <div class="section-heading"><div><p class="eyebrow">Start with the product</p><h2 id="category-heading">Your next find,<br />filed by category.</h2></div><p>No long detour before browsing. Pick a category, explore the linked collection and open the item that catches your eye.</p></div>
      <div class="category-list">
        <a v-for="(item, index) in categories" :key="item.id" :href="productUrl({ category: item.filter }, 'category')" target="_blank" :rel="productRel" class="category-entry"><span class="category-index" aria-hidden="true">0{{ index + 1 }}</span><LineIcon :name="item.icon" /><div><h3>{{ item.label }}</h3><p>{{ item.note }}</p></div><span class="entry-arrow" aria-hidden="true">↗</span></a>
      </div>
      <p class="section-note">These links open catalog categories, not certified or guaranteed products. Kakobuy selection sets the buying links; it does not create a different product collection.</p>
    </section>

    <section id="budget" class="budget-section" aria-labelledby="budget-heading">
      <div class="budget-intro"><p class="eyebrow">Keep the item price in view</p><h2 id="budget-heading">A budget is<br />a starting point.</h2><p>Choose an item-price range, then compare the product details and full order costs. A low price is not a quality check.</p></div>
      <div class="budget-links"><a v-for="item in budgets" :key="item.value" :href="productUrl({ price: item.value }, 'budget')" target="_blank" :rel="productRel"><div><span>{{ item.label }}</span><p>{{ item.note }}</p></div><span aria-hidden="true">↗</span></a><p class="budget-note">USD item prices only. Domestic delivery, agent services, international shipping and taxes may be additional. Check the current price on the destination.</p></div>
    </section>

    <section id="qc-workflow" class="section-wrap qc-workflow" aria-labelledby="workflow-heading">
      <div class="section-heading"><div><p class="eyebrow">The part after discovery</p><h2 id="workflow-heading">A listing catches your eye.<br />QC deserves a closer look.</h2></div><p>Product photos and warehouse references answer different questions. Keep the source, variant and order context together.</p></div>
      <div class="photo-review-layout">
        <figure class="photo-file"><div class="photo-file-top"><LineIcon name="photo" /><span class="eyebrow">From the linked product catalog</span></div><img src="/images/catalog-sneaker.webp" alt="Pink and grey sneaker photographed from the side in the linked product catalog" width="799" height="800" loading="lazy" /><figcaption>Catalog photo reference. A close view is useful, but its appearance alone does not prove it is warehouse QC.</figcaption></figure>
        <div class="workflow-copy"><ol class="workflow-steps"><li><span class="step-label">01 / FIND THE MATCH</span><h3>Open the exact product.</h3><p>Use the category or spreadsheet entry to find the item. Check the original marketplace URL, selected colour and style. A similar name or photo is not enough—especially if a link has been replaced.</p></li><li><span class="step-label">02 / REVIEW THE REFERENCES</span><h3>Compare the corresponding QC.</h3><p>Check available warehouse references for that product, including the size and date where shown. If the catalog only shows listing images, continue through its linked buying page to check the agent’s available QC references. Compare more than one batch when possible.</p></li><li><span class="step-label">03 / CHECK YOUR OWN ORDER</span><h3>Make the final check at the warehouse.</h3><p>Previous photos are not your item. Once your order arrives, inspect your own QC, ask for clear measurements or close-ups and raise concerns within the current official return terms before forwarding.</p></li></ol><a href="/qc-photo-guide" class="inline-link">Read the practical QC photo guide <span aria-hidden="true">→</span></a></div>
      </div>
      <div class="evidence-note"><LineIcon name="search" /><p><strong>What a photo cannot promise.</strong> QC can reveal visible details. It cannot establish authenticity, material performance or the condition of a future batch. Lighting and camera angle can also change what you see.</p></div>
    </section>

    <section id="buying-guides" class="section-wrap guide-section" aria-labelledby="guides-heading"><div class="section-heading"><div><p class="eyebrow">Useful answers, not just more links</p><h2 id="guides-heading">A little context.<br />A more informed order.</h2></div><p>Read what you need now. Keep product discovery close, and return to the details when a question comes up.</p></div><div class="guide-cards"><a v-for="guide in guides" :key="guide.path" :href="guide.path" class="guide-card"><span class="guide-tag">{{ guide.tag }}</span><h3>{{ guide.title }}</h3><p>{{ guide.description }}</p><span class="guide-arrow" aria-hidden="true">→</span></a></div></section>

    <section id="qc-checklist" class="section-wrap checks-section" aria-labelledby="checks-heading"><div class="checks-intro"><p class="eyebrow">Before you buy. Again before you ship.</p><h2 id="checks-heading">Keep the small<br />details in check.</h2><p>Use this checklist while looking at a matching reference or your own warehouse photos. If a detail is unclear, ask for a better view rather than guessing.</p><a href="/arrival-checks" class="inline-link">Size, close-ups & defect checks <span aria-hidden="true">→</span></a><p class="checks-warning">A reviewed checklist is not approval of an order. Submit return or photo requests through your agent’s official channel.</p></div><QCChecklist /></section>

    <section class="community-section" aria-labelledby="community-heading"><div><p class="eyebrow">Need a second perspective?</p><h2 id="community-heading">Find products.<br />Talk through concerns.</h2></div><div><p>Ask the Discord community about finding a style, comparing details or explaining an after-sales issue. Keep private account and order information out of public messages.</p><a :href="discord" target="_blank" :rel="communityRel" class="button sand">Join the Discord community <span aria-hidden="true">↗</span></a><p class="community-note">Community discussion is not official support. Only the platform, seller or carrier can decide returns, refunds and claims.</p></div></section>

    <section class="section-wrap faq-section" aria-labelledby="faq-heading"><div><p class="eyebrow">Before the next click</p><h2 id="faq-heading">Clear answers.<br />Fewer assumptions.</h2><p>Understand what the catalog and QC references can—and cannot—tell you.</p></div><div class="faq-list"><details v-for="item in faq" :key="item.question"><summary>{{ item.question }}<span aria-hidden="true" class="faq-toggle">+</span></summary><p>{{ item.answer }}</p></details></div></section>
  </div>
</template>

<script setup>
import { ref, watch } from "vue";
import { useData } from "vitepress";
import QCChecklist from "./QCChecklist.vue";
import GuideRecommendations from "./GuideRecommendations.vue";
import { siteName, discord, communityRel, guides } from "./site-data.js";
const { frontmatter, page } = useData();
const menuOpen = ref(false);
watch(() => page.value.relativePath, () => { menuOpen.value = false; });
</script>

<template>
  <div class="catalog-site">
    <a class="skip-link" href="#main-content">Skip to content</a>
    <div class="top-note">Independent product files & QC references. Not a store or official KakoBuy support.</div>
    <header class="site-header">
      <a class="wordmark" href="/" :aria-label="`${siteName} home`"><img src="/qc-mark.png" :alt="`${siteName} product and QC catalog logo`" width="42" height="42" /><span>KAKOBUY<span class="wordmark-sub">SPREADSHEET WITH QC</span></span></a>
      <button class="menu-toggle" type="button" aria-controls="primary-nav" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">{{ menuOpen ? "Close" : "Menu" }} <span aria-hidden="true">{{ menuOpen ? "−" : "+" }}</span></button>
      <nav id="primary-nav" class="primary-nav" :class="{ 'is-open': menuOpen }" aria-label="Main navigation">
        <a href="/#categories" @click="menuOpen = false">Categories</a>
        <a href="/#budget" @click="menuOpen = false">Shop by budget</a>
        <a href="/new-arrivals" :aria-current="page.relativePath === 'new-arrivals.md' ? 'page' : undefined">New files</a>
        <a href="/qc-photo-guide" :aria-current="page.relativePath === 'qc-photo-guide.md' ? 'page' : undefined">QC guide</a>
        <a class="nav-catalog" href="/catalogue" :aria-current="page.relativePath === 'catalogue.md' ? 'page' : undefined">Browse the catalogue <span aria-hidden="true">→</span></a>
      </nav>
    </header>

    <main v-if="['home', 'catalogue', 'product'].includes(frontmatter.layout)" id="main-content"><Content /></main>
    <main v-else id="main-content" class="article-main">
      <template v-if="page.isNotFound"><div class="not-found"><p class="eyebrow">Page not found</p><h1>This page is not here.</h1><p>Return to the product hub to find a category or a useful guide.</p><a href="/catalogue" class="button">Back to product files <span aria-hidden="true">→</span></a></div></template>
      <template v-else>
        <div class="breadcrumbs"><a href="/">Product hub</a><span aria-hidden="true">/</span><span>{{ frontmatter.section || "Information" }}</span></div>
        <div class="article-layout">
          <article class="article-content">
            <div class="article-label"><span class="eyebrow">{{ frontmatter.section || "PRODUCT NOTES" }}</span><span>Independent guidance</span></div>
            <GuideRecommendations v-if="frontmatter.qcChecklist" :key="page.relativePath + '-context'" context-only />
            <Content />
            <div v-if="frontmatter.qcChecklist" class="article-qc"><h2>Keep the QC details in view.</h2><p>Use these prompts alongside the matching product reference or your own warehouse order. A checked box is a reading note, not a quality guarantee.</p><QCChecklist :key="page.relativePath" compact /><a class="button" href="/catalogue">Return to product files <span aria-hidden="true">→</span></a></div>
            <GuideRecommendations v-if="frontmatter.qcChecklist" :key="page.relativePath + '-recommendations'" />
          </article>
          <aside class="reading-aside" aria-label="More product and QC guides"><p class="eyebrow">Find it. Check it. Decide.</p><a v-for="guide in guides" :key="guide.path" :href="guide.path">{{ guide.label }} <span aria-hidden="true">→</span></a><div class="aside-note"><strong>Ready to find a product?</strong><p>Compare styles, source prices and supplied QC in the on-site product files.</p><a href="/catalogue">Browse the catalogue →</a></div><div class="aside-note"><strong>A question about your order?</strong><p>Our community can discuss product finding and after-sales concerns. Your agent handles official order requests.</p><a :href="discord" target="_blank" :rel="communityRel">Ask on Discord ↗</a></div></aside>
        </div>
      </template>
    </main>

    <footer class="site-footer">
      <div class="footer-top">
        <div class="footer-brand"><a href="/">KAKOBUY<br /><span>FINDS. PHOTOS. DETAILS.</span></a><p>A clearer route from product discovery to a more informed QC review. Find the item. Look closer.</p><a href="/catalogue" class="footer-cta">Open the product index →</a></div>
        <nav class="footer-links" aria-label="Product and QC guides"><p class="eyebrow">Useful before you buy</p><a v-for="guide in guides" :key="guide.path" :href="guide.path">{{ guide.label }}</a></nav>
        <nav class="footer-links" aria-label="Site and community links"><p class="eyebrow">Browse & keep in touch</p><a href="/catalogue">Browse KakoBuy finds →</a><a href="/new-arrivals">Latest product files →</a><a :href="discord" target="_blank" :rel="communityRel">Product & after-sales discussion ↗</a><a href="/about">About this site</a><a href="/privacy-policy">Privacy policy</a></nav>
      </div>
      <div class="footer-bottom"><div><p>{{ siteName }} is an independent navigation site. We do not sell or inspect merchandise or manage agent orders. Supplied QC references are not photos of your future order.</p><p>KakoBuy exits may contain referral links. Prices and seller terms can change. Discord is community discussion, not official order support.</p></div><span>Find it. Look closer.</span></div>
    </footer>
  </div>
</template>

<script setup>
import { ref, watch } from "vue";
import { useData } from "vitepress";
import {
  siteName,
  discord,
  communityRel,
  productRel,
  productUrl,
  guides,
} from "./site-data.js";
const { frontmatter, page } = useData();
const menuOpen = ref(false);
watch(
  () => page.value.relativePath,
  () => {
    menuOpen.value = false;
  },
);
</script>

<template>
  <div class="field-site">
    <a class="skip-link" href="#main-content">Skip to content</a>
    <div class="top-note">
      An independent field guide. Not a store. Not official Kakobuy support.
    </div>
    <header class="site-header">
      <a class="wordmark" href="/" :aria-label="`${siteName} home`">
        <img
          src="/field-mark.png"
          :alt="`${siteName} outdoor field guide logo`"
          width="42"
          height="42"
        />
        <span
          >KAKOBUY<span class="wordmark-sub">SPREADSHEET WITH QC</span></span
        >
      </a>
      <button
        class="menu-toggle"
        type="button"
        aria-controls="primary-nav"
        :aria-expanded="menuOpen"
        @click="menuOpen = !menuOpen"
      >
        {{ menuOpen ? "Close" : "Menu" }}
        <span aria-hidden="true">{{ menuOpen ? "−" : "+" }}</span>
      </button>
      <nav
        id="primary-nav"
        class="primary-nav"
        :class="{ 'is-open': menuOpen }"
        aria-label="Main navigation"
      >
        <a href="/#field-guides" @click="menuOpen = false">Field guides</a>
        <a
          href="/arrival-checks"
          :aria-current="
            page.relativePath === 'arrival-checks.md' ? 'page' : undefined
          "
          >Arrival checks</a
        >
        <a
          href="/guide"
          :aria-current="page.relativePath === 'guide.md' ? 'page' : undefined"
          >First order</a
        >
        <a
          class="nav-community"
          :href="discord"
          target="_blank"
          :rel="communityRel"
          >Join the community <span aria-hidden="true">↗</span></a
        >
      </nav>
    </header>

    <main v-if="frontmatter.layout === 'home'" id="main-content">
      <Content />
    </main>
    <main v-else id="main-content" class="article-main">
      <template v-if="page.isNotFound">
        <div class="not-found">
          <p class="eyebrow">Off the route</p>
          <h1>This page is not here.</h1>
          <p>Return to the field guide to choose your next step.</p>
          <a href="/" class="button"
            >Back to the guide <span aria-hidden="true">→</span></a
          >
        </div>
      </template>
      <template v-else>
        <div class="breadcrumbs">
          <a href="/">Field guide</a><span aria-hidden="true">/</span
          ><span>{{ frontmatter.section || "Notes" }}</span>
        </div>
        <div class="article-layout">
          <article class="article-content">
            <div class="article-label">
              <span class="eyebrow">{{
                frontmatter.section || "FIELD NOTES"
              }}</span
              ><span>Independent guidance</span>
            </div>
            <Content />
          </article>
          <aside class="reading-aside" aria-label="More field guides">
            <p class="eyebrow">Continue your route</p>
            <a v-for="guide in guides" :key="guide.path" :href="guide.path"
              >{{ guide.label }} <span aria-hidden="true">→</span></a
            >
            <div class="aside-note">
              <strong>Questions before you order?</strong>
              <p>
                Find products and talk through concerns with the community.
                Official order decisions remain with your agent.
              </p>
              <a :href="discord" target="_blank" :rel="communityRel"
                >Open Discord ↗</a
              >
            </div>
          </aside>
        </div>
      </template>
    </main>

    <footer class="site-footer">
      <div class="footer-top">
        <div class="footer-brand">
          <a href="/">KAKOBUY<br /><span>FIELD GUIDE.</span></a>
          <p>
            Thoughtful choices for everyday outdoors and travel. Read first.
            Browse with a plan.
          </p>
        </div>
        <nav class="footer-links" aria-label="Guide links">
          <p class="eyebrow">Read the guide</p>
          <a v-for="guide in guides" :key="guide.path" :href="guide.path">{{
            guide.label
          }}</a>
        </nav>
        <nav class="footer-links" aria-label="Site and community links">
          <p class="eyebrow">Stay connected</p>
          <a :href="productUrl({}, 'footer')" target="_blank" :rel="productRel"
            >Browse Kakobuy links ↗</a
          ><a :href="discord" target="_blank" :rel="communityRel"
            >Product & after-sales discussion ↗</a
          ><a href="/about">About this site</a
          ><a href="/privacy-policy">Privacy policy</a>
        </nav>
      </div>
      <div class="footer-bottom">
        <p>
          {{ siteName }} is an independent navigation site. We do not sell
          products, inspect merchandise or manage agent orders. Prices, service
          terms and linked listings may change. Photos on this site are
          illustrative, not seller or warehouse evidence.
        </p>
        <span>Plan well. Travel thoughtfully.</span>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { ref, computed } from "vue";
import {
  discord,
  productRel,
  communityRel,
  productUrl,
  guides,
  scenarios,
  faq,
} from "./site-data.js";
const activeScenario = ref("day-walk");
function navigateScenario(event, index) {
  let nextIndex;
  if (event.key === "ArrowRight") nextIndex = (index + 1) % scenarios.length;
  else if (event.key === "ArrowLeft")
    nextIndex = (index - 1 + scenarios.length) % scenarios.length;
  else if (event.key === "Home") nextIndex = 0;
  else if (event.key === "End") nextIndex = scenarios.length - 1;
  else return;
  event.preventDefault();
  activeScenario.value = scenarios[nextIndex].id;
  event.currentTarget.parentElement
    .querySelectorAll('[role="tab"]')
    [nextIndex].focus();
}
const checks = [
  "Match the item, colour and size to the order.",
  "Ask for garment or bag measurements you can compare.",
  "Look closely at zippers, stitching and attachment points.",
  "Record concerns and check the official return deadline.",
  "Confirm packing and the full forwarding quote.",
];
const checked = ref([]);
const progress = computed(() => checked.value.length);
</script>

<template>
  <div class="field-home">
    <section class="hero" aria-labelledby="home-title">
      <img
        class="hero-photo"
        src="/images/forest-trail.webp"
        alt="A walker with a tan daypack on a quiet forest path beneath misty mountains"
        width="1920"
        height="823"
        fetchpriority="high"
      />
      <div class="hero-shade"></div>
      <div class="hero-copy">
        <p class="eyebrow">The outdoor & travel field guide · 2027</p>
        <h1 id="home-title">Kakobuy Spreadsheet<br />With QC.</h1>
        <p class="hero-strap">Good gear starts with a better plan.</p>
        <p class="hero-intro">
          Understand layers, pack with purpose and know what to check at the
          warehouse before you browse. A practical starting point for everyday
          adventures.
        </p>
        <div class="hero-actions">
          <a href="#trip-plans" class="button sand"
            >Find your starting point <span aria-hidden="true">↓</span></a
          ><a
            :href="productUrl({ category: 'jackets', use: 'outdoor' }, 'hero')"
            target="_blank"
            :rel="productRel"
            class="hero-link"
            >Explore jacket styles ↗</a
          >
        </div>
      </div>
      <div class="hero-caption">
        <span>FIELD NOTE / 01</span
        ><span>Illustrative scene. No product performance is implied.</span>
      </div>
    </section>

    <nav class="route-strip" aria-label="Homepage reading route">
      <span class="route-label">YOUR READING ROUTE</span
      ><a href="#trip-plans">Choose the day</a><span aria-hidden="true">→</span
      ><a href="#layer-system">Build your layers</a
      ><span aria-hidden="true">→</span
      ><a href="#pack-light">Pack thoughtfully</a
      ><span aria-hidden="true">→</span
      ><a href="#warehouse-checks">Check on arrival</a>
    </nav>

    <section
      id="trip-plans"
      class="section-wrap trip-section"
      aria-labelledby="trip-heading"
    >
      <div class="section-heading">
        <div>
          <p class="eyebrow">Begin with the journey</p>
          <h2 id="trip-heading">What does your day look like?</h2>
        </div>
        <p>
          Choose a situation, then read the details that matter. A useful kit is
          a response to your plans—not a long list of things to buy.
        </p>
      </div>
      <div class="scenario-tabs" role="tablist" aria-label="Trip scenarios">
        <button
          v-for="(scenario, index) in scenarios"
          :id="`tab-${scenario.id}`"
          :key="scenario.id"
          type="button"
          role="tab"
          :aria-selected="activeScenario === scenario.id"
          :aria-controls="`panel-${scenario.id}`"
          :tabindex="activeScenario === scenario.id ? 0 : -1"
          @click="activeScenario = scenario.id"
          @keydown="navigateScenario($event, index)"
        >
          {{ scenario.label }} <span aria-hidden="true">↗</span>
        </button>
      </div>
      <article
        v-for="scenario in scenarios"
        v-show="activeScenario === scenario.id"
        :id="`panel-${scenario.id}`"
        :key="scenario.id"
        role="tabpanel"
        :aria-labelledby="`tab-${scenario.id}`"
        class="scenario-panel"
      >
        <div class="scenario-copy">
          <p class="eyebrow">{{ scenario.kicker }}</p>
          <h3>{{ scenario.title }}</h3>
          <p>{{ scenario.text }}</p>
          <a :href="scenario.link" class="inline-link"
            >{{ scenario.linkLabel }} <span aria-hidden="true">→</span></a
          >
        </div>
        <div class="scenario-notes">
          <p class="eyebrow">Before browsing</p>
          <ul>
            <li v-for="check in scenario.checks" :key="check">{{ check }}</li>
          </ul>
          <a
            :href="productUrl(scenario.options, 'scenario')"
            target="_blank"
            :rel="productRel"
            class="text-link"
            >{{ scenario.productLabel }} ↗</a
          >
        </div>
      </article>
      <p class="section-note">
        Collection tags are browsing aids, sometimes inferred from categories.
        They are not verified fabric, weather or safety specifications. Kakobuy
        selection changes the buying links, not the underlying collection.
      </p>
    </section>

    <section
      id="layer-system"
      class="layer-section"
      aria-labelledby="layer-heading"
    >
      <div class="layer-intro">
        <p class="eyebrow">One system. Different jobs.</p>
        <h2 id="layer-heading">Think in layers.<br />Not just jackets.</h2>
        <p>
          Moving, resting and changing weather call for different things. Start
          with each layer’s purpose, then compare the actual garment details.
        </p>
        <a href="/layering-guide" class="button sand"
          >Understand the layer system <span aria-hidden="true">→</span></a
        >
      </div>
      <div class="layer-stack">
        <article>
          <span class="layer-index" aria-hidden="true">01</span>
          <div>
            <p class="eyebrow">Next to skin</p>
            <h3>Manage moisture</h3>
            <p>
              A base layer helps move sweat away from the skin. Consider fabric
              information, comfort and drying—not just a photograph.
            </p>
          </div>
        </article>
        <article>
          <span class="layer-index" aria-hidden="true">02</span>
          <div>
            <p class="eyebrow">In the middle</p>
            <h3>Adjust warmth</h3>
            <p>
              An insulating layer helps retain heat. Leave room to move and to
              add or remove it as activity changes.
            </p>
          </div>
        </article>
        <article>
          <span class="layer-index" aria-hidden="true">03</span>
          <div>
            <p class="eyebrow">On the outside</p>
            <h3>Match the conditions</h3>
            <p>
              A shell handles wind and rain according to its construction.
              Water-resistant is not the same as waterproof; check reliable
              specifications.
            </p>
          </div>
        </article>
      </div>
    </section>

    <section
      id="pack-light"
      class="section-wrap packing-section"
      aria-labelledby="packing-heading"
    >
      <figure class="packing-photo">
        <img
          src="/images/packing-kit.webp"
          alt="A compact unbranded travel kit with an olive jacket, tan daypack and neutral clothing"
          width="1500"
          height="1000"
          loading="lazy"
        />
        <figcaption>
          A planning illustration, not a product recommendation or QC photo.
        </figcaption>
      </figure>
      <div class="packing-copy">
        <p class="eyebrow">Carry less duplication</p>
        <h2 id="packing-heading">Leave a little<br />room for the day.</h2>
        <p>
          Choose pieces that work together rather than a different outfit for
          every activity. Put the layer you may need first where you can reach
          it without unpacking everything.
        </p>
        <p>
          For the bag, check real dimensions, opening style and strap
          adjustments. A stated capacity does not guarantee airline acceptance
          or a comfortable fit.
        </p>
        <div class="packing-note">
          <strong>Two different packing questions</strong>
          <p>
            Your travel bag is one thing. The warehouse parcel is another. Ask
            how protective packing changes parcel size and the shipping quote
            before authorising forwarding.
          </p>
        </div>
        <a href="/packing-guide" class="inline-link"
          >Read the packing & carrying guide
          <span aria-hidden="true">→</span></a
        >
      </div>
    </section>

    <section
      id="warehouse-checks"
      class="section-wrap checks-section"
      aria-labelledby="checks-heading"
    >
      <div class="checks-intro">
        <p class="eyebrow">Before the next leg</p>
        <h2 id="checks-heading">Pause at<br />the warehouse.</h2>
        <p>
          QC is a chance to ask useful questions when inspection photos are
          available. Use this reading checklist to plan your review—not to
          certify an item.
        </p>
        <a href="/arrival-checks" class="inline-link"
          >Read the arrival checks <span aria-hidden="true">→</span></a
        >
        <p class="checks-warning">
          A photo can show a seam. It cannot prove waterproofing, warmth, load
          capacity or authenticity.
        </p>
      </div>
      <div class="checklist">
        <div class="checklist-heading">
          <p class="eyebrow">Your review notes</p>
          <output aria-live="polite"
            >{{ progress }} of {{ checks.length }} considered</output
          >
        </div>
        <label v-for="(check, index) in checks" :key="check"
          ><input v-model="checked" type="checkbox" :value="index" /><span>{{
            check
          }}</span></label
        >
        <div class="checklist-bottom">
          <p>Temporary checklist only. It does not save or approve an order.</p>
          <button type="button" @click="checked = []">Reset notes</button>
        </div>
      </div>
    </section>

    <section
      id="field-guides"
      class="section-wrap guide-section"
      aria-labelledby="guides-heading"
    >
      <div class="section-heading">
        <div>
          <p class="eyebrow">Keep the useful details close</p>
          <h2 id="guides-heading">Notes for a better first order.</h2>
        </div>
        <p>
          Four practical reads, from choosing a layer to understanding the
          parcel journey.
        </p>
      </div>
      <div class="guide-cards">
        <a
          v-for="guide in guides"
          :key="guide.path"
          :href="guide.path"
          class="guide-card"
          ><span class="guide-tag">{{ guide.tag }}</span>
          <h3>{{ guide.title }}</h3>
          <p>{{ guide.description }}</p>
          <span class="guide-arrow" aria-hidden="true">→</span></a
        >
      </div>
    </section>

    <section
      class="section-wrap journey-section"
      aria-labelledby="journey-heading"
    >
      <div class="journey-title">
        <p class="eyebrow">New to a shopping agent?</p>
        <h2 id="journey-heading">Your order has<br />more than one stop.</h2>
        <a href="/guide" class="inline-link">Understand the full process →</a>
      </div>
      <ol class="journey-steps">
        <li>
          <span class="step-label" aria-hidden="true">SELLER</span>
          <h3>Place the item order</h3>
          <p>
            Check the listing, size, seller terms and item-stage costs before
            paying through the agent.
          </p>
        </li>
        <li>
          <span class="step-label" aria-hidden="true">WAREHOUSE</span>
          <h3>Review what arrived</h3>
          <p>
            Ask about available photos and measurements. Raise concerns before
            forwarding and before return deadlines.
          </p>
        </li>
        <li>
          <span class="step-label" aria-hidden="true">DESTINATION</span>
          <h3>Confirm the parcel</h3>
          <p>
            Choose a permitted route, suitable protection and an accurate
            declaration. Review international shipping and possible taxes.
          </p>
        </li>
      </ol>
    </section>

    <section class="community-section" aria-labelledby="community-heading">
      <div>
        <p class="eyebrow">You do not have to guess alone</p>
        <h2 id="community-heading">A place to ask<br />the next question.</h2>
      </div>
      <div>
        <p>
          Looking for a style, comparing a bag or unsure how to describe a
          warehouse concern? Join the Discord community for product-finding and
          after-sales discussion.
        </p>
        <a
          :href="discord"
          target="_blank"
          :rel="communityRel"
          class="button sand"
          >Join the conversation <span aria-hidden="true">↗</span></a
        >
        <p class="community-note">
          Community guidance is not official support. Keep private information
          out of public messages; use your agent’s order channel for returns,
          refunds and claims.
        </p>
      </div>
    </section>

    <section class="section-wrap faq-section" aria-labelledby="faq-heading">
      <div>
        <p class="eyebrow">A few things worth knowing</p>
        <h2 id="faq-heading">Before you browse.</h2>
        <p>Clear expectations make a better starting point.</p>
      </div>
      <div class="faq-list">
        <details v-for="item in faq" :key="item.question">
          <summary>
            {{ item.question
            }}<span aria-hidden="true" class="faq-toggle">+</span>
          </summary>
          <p>{{ item.answer }}</p>
        </details>
      </div>
    </section>
  </div>
</template>

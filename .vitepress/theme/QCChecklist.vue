<script setup>
import { computed, ref } from "vue";
import { qcChecks } from "./site-data.js";
defineProps({ compact: { type: Boolean, default: false } });
const checked = ref([]);
const progress = computed(() => checked.value.length);
</script>

<template>
  <section class="qc-checklist" :class="{ compact }" aria-label="QC detail review checklist">
    <div class="checklist-heading">
      <p class="eyebrow">Your QC review notes</p>
      <output aria-live="polite">{{ progress }} of {{ qcChecks.length }} reviewed</output>
    </div>
    <label v-for="(check, index) in qcChecks" :key="check">
      <input v-model="checked" type="checkbox" :value="index" />
      <span>{{ check }}</span>
    </label>
    <div class="checklist-bottom">
      <p>Temporary notes for this page only. Nothing is saved, submitted or approved.</p>
      <button type="button" @click="checked = []">Reset checklist</button>
    </div>
  </section>
</template>

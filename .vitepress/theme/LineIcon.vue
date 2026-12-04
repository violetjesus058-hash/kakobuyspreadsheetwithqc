<script setup>
defineProps({ name: { type: String, default: "search" } });
</script>

<template>
  <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <template v-if="name === 'shoe'">
      <path d="m5 11 5 2 4-5 5 8 8 4v5H4V14z" />
      <path d="M4 21h23M14 13l4-2m-2 5 4-2m-1 5 3-2M7 14v4" />
    </template>
    <template v-else-if="name === 'hoodie'">
      <path d="M11 9c0-9 10-9 10 0l6 4-3 7-3-2v10H11V18l-3 2-3-7z" />
      <path d="m11 9 5 4 5-4M14 13v5m4-5v5m-6 6 2-4h4l2 4z" />
    </template>
    <template v-else-if="name === 'shirt'">
      <path d="m11 6-7 5 4 7 4-2v12h8V16l4 2 4-7-7-5c-1 5-9 5-10 0z" />
    </template>
    <template v-else-if="name === 'jacket'">
      <path d="m11 5-5 6-3 15 6 1 3-12v13h8V15l3 12 6-1-3-15-5-6z" />
      <path d="m11 5 5 6 5-6M16 11v17m-4-8h2m4 0h2" />
    </template>
    <template v-else-if="name === 'ruler'">
      <path d="M5 10h22v12H5zM9 10v6m4-6v4m4-4v6m4-6v4m4-4v6" />
    </template>
    <template v-else-if="name === 'bag'">
      <path d="M7 10h18l2 18H5zM11 11V8a5 5 0 0 1 10 0v3" />
      <path d="M11 14v2m10-2v2" />
    </template>
    <template v-else-if="name === 'watch'">
      <circle cx="16" cy="16" r="8" /><path d="m12 9 1-6h6l1 6m-8 14 1 6h6l1-6M16 11v5l3 2m5-4h2v4h-2" />
    </template>
    <template v-else-if="name === 'grid'">
      <rect x="5" y="5" width="8" height="8" rx="1" /><rect x="19" y="5" width="8" height="8" rx="1" /><rect x="5" y="19" width="8" height="8" rx="1" /><rect x="19" y="19" width="8" height="8" rx="1" />
    </template>
    <template v-else-if="name === 'photo'">
      <rect x="4" y="5" width="24" height="22" rx="2" /><circle cx="12" cy="12" r="2" /><path d="m4 23 8-6 5 4 5-7 6 8" />
    </template>
    <template v-else>
      <circle cx="14" cy="14" r="9" /><path d="m21 21 7 7M10 14h8m-4-4v8" />
    </template>
  </svg>
</template>

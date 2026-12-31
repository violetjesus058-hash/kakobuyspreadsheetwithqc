---
layout: product
title: "{{ $params.title }}"
description: "{{ $params.description }}"
titleTemplate: false
section: Product & parent QC preview
---

<script setup>
import { useData } from 'vitepress';
import ProductDetail from '../.vitepress/theme/ProductDetail.vue';
const { params } = useData();
</script>

<ProductDetail :key="params.item" :item="params.item" />

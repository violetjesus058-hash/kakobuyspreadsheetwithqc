---
title: "About | Kakobuy Spreadsheet With QC"
description: "How our independent KakoBuy product index uses supplied styles, source prices and parent-level QC references, with honest limitations and useful buying guides."
titleTemplate: false
section: Site information
---

<script setup>
import { computed } from 'vue';
import snapshot from './.vitepress/theme/data/catalogue-snapshot.json';
const isPreview = computed(() => snapshot.release?.mode === 'preview');
const latestPublishedAt = computed(() => (snapshot.release?.events || []).filter(event => event.deployedAt === event.publishedAt && /^https:\/\/[a-f0-9]{8}\.kakobuyspreadsheetwithqc\.pages\.dev\/?$/.test(event.deploymentUrl || '') && Number.isFinite(Date.parse(event.publishedAt))).at(-1)?.publishedAt || '');
const publicationDate = computed(() => latestPublishedAt.value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'Asia/Shanghai' }).format(new Date(latestPublishedAt.value)) : '');
</script>

# Product navigation, with a closer look

Kakobuy Spreadsheet With QC helps you find a style, inspect its product file and compare supplied QC references before leaving for KakoBuy. We are an independent information site—not the official platform, a seller or an inspection service.

## Browse here before you leave

Start in the [on-site catalogue](/catalogue), choose a category or budget and open a style card. Each card represents one style. All styles from the same original Weidian item share one product file and the same original KakoBuy destination. Read a practical guide without losing your product context, or compare a different product from the related files.

The [spreadsheet guide](/spreadsheet-guide) explains this path. The [QC photo guide](/qc-photo-guide), [size and defect checks](/arrival-checks) and [first-order guide](/guide) address the next decisions. Their checklists are temporary reading notes, not inspection or order approvals.

## Where the records come from

The owner supplied a catalogue of 267 parent products and 6,798 style cards. Images, style names, sizes and prices retain the supplied source information. Source item prices and USD conversions are references, not live quotes. We do not invent stock, ratings, seller tests or size recommendations.

<p v-if="isPreview">This isolated preview shows a smaller first selection and does not publicly expose the future queue. Its prepared files have no production publication dates.</p>
<p v-else>The available catalogue contains {{ snapshot.release.parentCount }} parent products and {{ snapshot.release.styleCount.toLocaleString() }} listing styles. Only available records are searchable; the future queue is not public.</p>

<p v-if="isPreview">The <a href="/new-arrivals">update shelf</a> shows prepared preview records, not a daily release history. Production automation does not run in this isolated preview.</p>
<p v-else>The owner has authorized daily production releases. The first publication selects two parents from each of the twelve supplied groups. Later runs can add at most two new parents per Asia/Shanghai day, including every sibling style. The <a href="/new-arrivals">update shelf</a> shows the latest available parents and confirmed dates.</p>

<p v-if="!isPreview && latestPublishedAt">Latest confirmed publication: <time :datetime="latestPublishedAt">{{ publicationDate }}</time> (Asia/Shanghai). Publication timestamps reflect confirmed deployment completion, not preparation time.</p>
<p v-else-if="!isPreview">The available files are awaiting publication confirmation. No successful deployment or publication date is claimed before confirmation.</p>

<p v-if="!isPreview">The daily run is scheduled for about 08:17 Asia/Shanghai; GitHub scheduling and deployment can be delayed. Paused, exhausted or unsuccessful runs add no new publication. Missed days are not caught up, and the shelf does not count empty runs as arrivals.</p>

## Listing photos and supplied QC

Listing images show the design; they are not automatically warehouse evidence. The separate QC workbook is matched using the exact Weidian item ID, original source URL and original platform link before the buying destination is adapted to KakoBuy. A matching row establishes which parent product the attachment belongs to, not a proven match to a particular style, size, colour or batch.

The owner authorized publication and use of the supplied product and QC images. That authorization is not an independent verification of image rights or the source audit.

Where the source audit flags a mismatch or dead reference, the gallery is withheld and a warning is shown. Missing references remain missing. Source audit notes are not an independent inspection by this site. We do not replace missing evidence with unrelated photos or claim that a picture proves authenticity, performance or future-batch quality. Review your own order’s warehouse photos after purchase.

## External product links

Only the optional buying action leaves for the supplied KakoBuy item URL. It retains the original referral code, opens in a new tab and uses `nofollow sponsored noopener noreferrer`. It is not an official partnership, promised discount, brand authorization or stock guarantee. Confirm the current seller listing, variant, final price and agent terms before paying.

## Community is not official support

Our <a href="https://discord.gg/jtc399kUQV" target="_blank" rel="nofollow noopener noreferrer">Discord community</a> is for finding products, site feedback and after-sales discussion. We cannot access agent accounts, process refunds or extend return deadlines. Use the platform’s official order channel for account-specific action. Keep passwords, payment details, identity documents and private order records out of public messages.

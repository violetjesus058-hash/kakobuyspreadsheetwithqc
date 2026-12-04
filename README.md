# Kakobuy Spreadsheet With QC

An independent English product-navigation hub with forest-green and off-white styling. Category and item-budget entry points come first, followed by product images, QC reference guidance, practical articles and a reusable QC detail checklist. It is not a store, the official Kakobuy website or an inspection service.

## Build and run

Use Node.js 22 and pnpm 10.15.1.

```bash
pnpm install --frozen-lockfile
pnpm run dev --host 0.0.0.0 --port 3000
pnpm run build
python3 scripts/check_site.py
```

Cloudflare Pages build command: `pnpm run build`. Output directory: `.vitepress/dist`. The GitHub workflow installs pinned dependencies, builds and checks deployment artifacts, route metadata, product links, FAQ consistency and shared checklists. This source does not create a Cloudflare project or register a domain.

## Identity and navigation

The agreed deployment origin is `https://kakobuyspreadsheetwithqc.com`. If the final domain changes, update `.vitepress/theme/site-data.js`, `public/robots.txt` and the static checker origin before deployment. Per-page titles, canonical and Open Graph URLs and the sitemap use that configured origin. Non-home routes use no trailing slash.

Product links use `platform=kakobuy`, `utm_source=kakobuy_withqc`, `utm_medium=referral` and section campaigns. All open in a new tab with `nofollow sponsored noopener noreferrer`. Only supported category and budget parameters are generated. The selector creates a catalog URL, not a local full-text or QC image search. No undocumented query or QC-only filter is promised. Platform selection changes buying links, not the underlying collection.

## Content and assets

Seven static routes cover the homepage, spreadsheet guide, QC photo guide, size/defect checks, first-order guide, About and Privacy. Four guides share `QCChecklist.vue` with the homepage. Checklist selections are temporary component state, not saved or submitted and never an order approval. Native folding FAQs work without JavaScript; the category and budget links remain present in static HTML.

Product images are genuine copies from the user-supplied catalog and its image sources, preserved and resized only. Source references and catalog product IDs are recorded in `scripts/asset-sources.json`. The selected pictures are labeled catalog photos, not verified warehouse QC: their source records do not establish warehouse-order provenance. This does not mean the destination lacks corresponding QC references. Existing QC reference photos and a buyer's own-order warehouse QC have different purposes and are explained separately. Do not fabricate QC photos or use AI illustrations as inspection evidence.

Fonts, product images and the QC-themed logo are served locally. The font license is in `public/fonts/`. Sharing-image work remains postponed; social metadata currently uses the favicon. Discord points to the specified community for finding products and discussing after-sales concerns, not official refunds or order access.

Old `/layering-guide` and `/packing-guide` URLs redirect to the relevant new guides. Legacy `/qc-guide` and `/qc-checklist` URLs are also redirected. README, TODO and plan pages are excluded from website output.

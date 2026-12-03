# Kakobuy Spreadsheet With QC

An independent English outdoor and travel field guide. Its forest-green and sand layout covers clothing layers, compact packing, warehouse arrival checks and the shopping-agent order journey. It is not a store, an official agent support channel or a verified QC-photo gallery.

## Build and run

Use Node.js 22 and pnpm 10.15.1.

```bash
pnpm install --frozen-lockfile
pnpm run dev --host 0.0.0.0 --port 3000
pnpm run build
python3 scripts/check_site.py
```

For Cloudflare Pages, use `pnpm run build` as the build command and `.vitepress/dist` as the output directory. The GitHub workflow retains installation, build and deployment-artifact checks and adds route/link/metadata checks. This repository does not create a Cloudflare project or register a domain.

## Identity and URLs

The agreed deployment origin is `https://kakobuyspreadsheetwithqc.com`. Set up that domain with the hosting provider; if the final origin differs, update `.vitepress/theme/site-data.js`, `public/robots.txt` and the checker origin before deployment. Titles, canonical and Open Graph URLs, and the sitemap use the configured origin. Non-home routes use no trailing slash.

Product links use `platform=kakobuy`, `utm_source=kakobuy_withqc`, `utm_medium=referral` and section campaigns. They open in a new tab with `nofollow sponsored noopener noreferrer`. No `qc=available` or unsupported filter is generated. Platform selection changes buying links, not the underlying collection.

## Content and assets

The homepage, all four guides and the site information pages are statically generated. Scenario selection and the temporary review checklist run locally in the browser. Checklist state is not an order approval and is not stored or submitted. Native FAQ details work without JavaScript.

Fonts, editorial photos and icons are served locally. Font licensing is included in `public/fonts/`. Photos are illustrative AI-generated editorial images, not seller or warehouse evidence. Sharing-image work remains postponed; the current social card uses the favicon.

Legacy `/qc-guide` and `/qc-checklist` paths redirect to the new arrival-check guidance. README, TODO and the implementation plan are excluded from website output.

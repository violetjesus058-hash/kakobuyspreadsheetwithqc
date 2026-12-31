import { defineConfig } from "vitepress";
import { siteName, domain, faq } from "./theme/site-data.js";
import snapshot from "./theme/data/catalogue-snapshot.json" with { type: "json" };

const title = "Kakobuy Spreadsheet With QC 2027 — Finds & Photos";
const description = "Explore Kakobuy styles in our on-site catalogue, open product files with supplied QC references, and compare source prices, sizes and practical buying guides.";
const preview = snapshot.release.mode === "preview";
function pagePath(relativePath) {
  return relativePath === "index.md" ? "/" : "/" + relativePath.replace(/(?:\/index)?\.md$/, "").replace(/\/$/, "");
}
function productForPage(pageData) {
  const id = pageData.params?.item || pageData.relativePath.match(/^items\/(\d+)\.md$/)?.[1];
  return snapshot.products.find(item => String(item.weidianId) === String(id));
}
function previewRoute(path) { return path === "/catalogue" || path === "/new-arrivals" || path.startsWith("/items/"); }

export default defineConfig({
  title, titleTemplate: false, description, lang: "en-US", cleanUrls: true, lastUpdated: false,
  srcExclude: ["README.md", "TODO.md", "plan.md", "requirements.md", "architecture.md", "scripts/**", "**/audit/**"],
  head: [
    ["link", { rel: "icon", type: "image/png", href: "/favicon.png" }],
    ["link", { rel: "apple-touch-icon", href: "/favicon.png" }],
    ["link", { rel: "preload", href: "/fonts/work-sans.ttf", as: "font", type: "font/ttf", crossorigin: "" }],
    ["meta", { name: "theme-color", content: "#1B4332" }],
    ["meta", { property: "og:site_name", content: siteName }],
    ["meta", { property: "og:image", content: `${domain}/favicon.png` }],
    ["meta", { property: "og:image:alt", content: `${siteName} product and QC catalog symbol` }],
    ["meta", { name: "twitter:card", content: "summary" }],
    ["meta", { name: "twitter:image", content: `${domain}/favicon.png` }],
    ["script", { charset: "UTF-8", id: "LA_COLLECT", src: "//sdk.51.la/js-sdk-pro.min.js" }],
    ["script", {}, '(() => { const init = () => { if (typeof LA !== "undefined" && !window.__kakobuy51laInitialized) { LA.init({id:"3SJGIsrQ8XuZ7lNu",ck:"3SJGIsrQ8XuZ7lNu"}); window.__kakobuy51laInitialized = true; } }; if (typeof LA !== "undefined") init(); else document.getElementById("LA_COLLECT")?.addEventListener("load", init, { once: true }); })();'],
  ],
  transformPageData(pageData) {
    const product = productForPage(pageData);
    if (product) {
      const group = product.category.l2.replaceAll("-", " ");
      pageData.title = `KakoBuy ${group.charAt(0).toUpperCase() + group.slice(1)} — ${product.weidianId} | Product & QC`;
      pageData.description = `View ${product.name}, its source prices and sizes, all sibling styles and supplied parent-level QC references. Compare details before opening KakoBuy.`;
      pageData.frontmatter.title = pageData.title;
      pageData.frontmatter.description = pageData.description;
    }
  },
  transformHead({ pageData, title: pageTitle, description: pageDescription }) {
    if (pageData.isNotFound || pageData.relativePath === "404.md") return [["meta", { name: "robots", content: "noindex, follow" }]];
    const path = pagePath(pageData.relativePath);
    const url = domain + path;
    const desc = pageData.frontmatter.description || pageDescription || description;
    const article = ["spreadsheet-guide.md", "qc-photo-guide.md", "arrival-checks.md", "guide.md"].includes(pageData.relativePath);
    const head = [
      ["link", { rel: "canonical", href: url }],
      ["meta", { property: "og:type", content: article ? "article" : "website" }],
      ["meta", { property: "og:title", content: pageTitle }],
      ["meta", { property: "og:description", content: desc }],
      ["meta", { property: "og:url", content: url }],
      ["meta", { name: "twitter:title", content: pageTitle }],
      ["meta", { name: "twitter:description", content: desc }],
    ];
    if (preview && previewRoute(path)) head.push(["meta", { name: "robots", content: "noindex, nofollow" }]);
    const data = path === "/" ? {
      "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: faq.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
    } : {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: siteName, item: domain + "/" }, { "@type": "ListItem", position: 2, name: pageData.title, item: url }],
    };
    head.push(["script", { type: "application/ld+json" }, JSON.stringify(data).replace(/</g, "\\u003c")]);
    return head;
  },
  sitemap: {
    hostname: domain,
    transformItems(items) {
      const confirmed = snapshot.release.events.filter(event => event.deployedAt === event.publishedAt && /^https:\/\/[0-9a-f]{8}\.kakobuyspreadsheetwithqc\.pages\.dev\/?$/.test(event.deploymentUrl || ""));
      const published = new Map(confirmed.flatMap(event => event.productIds.map(id => [id, event.publishedAt])));
      return items.filter(item => !preview || !previewRoute("/" + item.url.replace(/\.html$/, "").replace(/^\//, ""))).map(item => {
        const path = pagePath(item.url.replace(/^\//, "").replace(/\.html$/, ".md"));
        const product = snapshot.products.find(product => path === `/items/${product.weidianId}`);
        const lastmod = product ? published.get(product.productId) : ["/", "/catalogue", "/new-arrivals"].includes(path) ? confirmed.at(-1)?.publishedAt : null;
        return lastmod ? { ...item, lastmod } : item;
      });
    },
  },
  vite: { server: { host: "0.0.0.0", port: 3000, strictPort: true, allowedHosts: true,
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/catalogue-source.json", "**/qc-source.json", "**/catalogue-release-state.json", "**/catalogue-route-manifest.json", "**/catalogue-pending-release.json", "**/catalogue-automation.json", "**/catalogue-finalization-recovery.json", "**/requirements.md", "**/architecture.md", "**/scripts/**"] },
  } },
  markdown: { anchor: { placement: "after" } },
});

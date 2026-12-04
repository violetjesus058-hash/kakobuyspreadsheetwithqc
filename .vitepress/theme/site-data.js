export const siteName = "Kakobuy Spreadsheet With QC";
export const domain = "https://kakobuyspreadsheetwithqc.com";
export const discord = "https://discord.gg/jtc399kUQV";
export const productRel = "nofollow sponsored noopener noreferrer";
export const communityRel = "nofollow noopener noreferrer";

export function productUrl(options = {}, campaign = "guide") {
  const data = { view: "styles", platform: "kakobuy", ...options, sort: options.sort || "popular" };
  const order = ["view", "platform", "category", "price", "season", "use", "brand", "sort", "page", "limit"];
  const query = order.filter((key) => data[key]).map((key) => `${key}=${encodeURIComponent(data[key]).replace(/%2C/g, ",")}`).join("&");
  return `https://productsite-8wf.pages.dev/?${query}&utm_source=kakobuy_withqc&utm_medium=referral&utm_campaign=${encodeURIComponent(campaign)}`;
}

export const categories = [
  { id: "sneakers", label: "Sneakers & shoes", icon: "shoe", filter: "shoe", note: "Check the pair, size tag and sole." },
  { id: "hoodies", label: "Hoodies & sweatshirts", icon: "hoodie", filter: "hoodies", note: "Compare chest, length and sleeve." },
  { id: "tees", label: "T-shirts & tops", icon: "shirt", filter: "tees,shirts", note: "Look at fabric, print and seams." },
  { id: "jackets", label: "Jackets & outerwear", icon: "jacket", filter: "jackets", note: "Review closures, lining and finish." },
  { id: "pants", label: "Pants & shorts", icon: "ruler", filter: "pants,shorts", note: "Match the waist, rise and inseam." },
  { id: "bags", label: "Bags", icon: "bag", filter: "bags", note: "Inspect straps, hardware and edges." },
  { id: "accessories", label: "Accessories", icon: "search", filter: "accessories", note: "Request a closer look at small details." },
  { id: "watches", label: "Watches", icon: "watch", filter: "watches", note: "Photos show finish, not timekeeping." },
];

export const budgets = [
  { value: "under-10", label: "Under $10", note: "Start small" },
  { value: "under-20", label: "Under $20", note: "Keep the item price focused" },
  { value: "20-30", label: "$20–$30", note: "Compare a little more" },
  { value: "30-50", label: "$30–$50", note: "Look closely at the details" },
];

export const guides = [
  { path: "/spreadsheet-guide", label: "Spreadsheet guide", tag: "Find products", title: "Make the spreadsheet work for you.", description: "Go from a category and budget to the right product, source link and variant." },
  { path: "/qc-photo-guide", label: "Read QC photos", tag: "Photo references", title: "Look beyond the listing photo.", description: "Match the item and compare warehouse views before making a decision." },
  { path: "/arrival-checks", label: "Size & defect checks", tag: "Check the details", title: "Know what to measure and flag.", description: "Turn a vague concern into a useful close-up, measurement or return request." },
  { path: "/guide", label: "First-order guide", tag: "Agent basics", title: "Understand the two payment stages.", description: "Follow the order from seller to warehouse, then confirm the full parcel cost." },
];

export const qcChecks = [
  "Match the source link, selected style, colour and size.",
  "Inspect stitching, labels, prints and hardware in close-up.",
  "Compare visible measurements with an item that fits you.",
  "Check photo dates, buyer sizes and differences between batches.",
  "Record flaws and confirm the current return deadline and fees.",
  "Review your own order’s warehouse QC before international shipping.",
];

export const faq = [
  { question: "Where do I see the QC photos for a product?", answer: "Open the linked catalog, choose the matching item and check the corresponding product images and available QC references. If a catalog entry only shows listing photos, follow its buying link to check the agent’s available QC references. Match the original marketplace link and selected style. Coverage varies by item; never substitute unrelated photos when a reference is missing." },
  { question: "Are existing QC photos the same as my own order’s photos?", answer: "No. Existing QC photos are references from previous warehouse orders. They can help you compare visible details before buying, but they do not show the item that will be sent to you. Review your own order’s warehouse photos and request any necessary close-ups or measurements before approving international shipping." },
  { question: "Do QC photos guarantee authenticity or consistent quality?", answer: "No. Photos can help you inspect visible stitching, labels, colour, measurements and damage. Lighting, camera angle and different batches can affect comparisons. Images do not establish authenticity, material performance, seller reliability or the quality of a future order." },
  { question: "Does the budget include international shipping?", answer: "No. Budget links filter the catalog’s displayed item prices in USD. Domestic delivery, agent services, payment fees, international shipping and taxes may be additional. Review the current listing and the final packed-parcel quote; prices and availability can change." },
  { question: "What should I do if warehouse QC shows a problem?", answer: "Describe the specific issue and ask for a clear close-up or measurement through the agent’s official order channel. Check the seller’s current return eligibility, deadline and fees promptly, before authorising forwarding. A Discord conversation does not submit a return request or extend the deadline." },
  { question: "Where can I get help finding products or discussing after-sales issues?", answer: "Join our Discord community for product-finding and after-sales discussion. Keep passwords, payment details, full addresses and private order records out of public messages. This independent site does not sell products or manage agent orders; official refunds, exchanges and claims must go through the relevant platform, seller or carrier." },
];

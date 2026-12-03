export const siteName = "Kakobuy Spreadsheet With QC";
export const domain = "https://kakobuyspreadsheetwithqc.com";
export const discord = "https://discord.gg/jtc399kUQV";
export const productRel = "nofollow sponsored noopener noreferrer";
export const communityRel = "nofollow noopener noreferrer";

export function productUrl(options = {}, campaign = "guide") {
  const data = {
    view: "styles",
    platform: "kakobuy",
    ...options,
    sort: options.sort || "popular",
  };
  const order = [
    "view",
    "platform",
    "category",
    "price",
    "season",
    "use",
    "brand",
    "sort",
    "page",
    "limit",
  ];
  const query = order
    .filter((key) => data[key])
    .map(
      (key) => `${key}=${encodeURIComponent(data[key]).replace(/%2C/g, ",")}`,
    )
    .join("&");
  return `https://productsite-8wf.pages.dev/?${query}&utm_source=kakobuy_withqc&utm_medium=referral&utm_campaign=${encodeURIComponent(campaign)}`;
}

export const guides = [
  {
    path: "/layering-guide",
    label: "Layers & weather",
    tag: "Clothing",
    title: "Build a useful layer system",
    description:
      "Understand base, middle and outer layers before choosing a jacket.",
  },
  {
    path: "/packing-guide",
    label: "Pack & carry",
    tag: "Travel",
    title: "Leave room for the journey",
    description:
      "Plan a compact wardrobe and check the bag, not just its capacity.",
  },
  {
    path: "/arrival-checks",
    label: "Arrival checks",
    tag: "Warehouse",
    title: "Look closely before forwarding",
    description:
      "Check visible details, request measurements and record concerns early.",
  },
  {
    path: "/guide",
    label: "Agent basics",
    tag: "First order",
    title: "Know the route your order takes",
    description: "From the seller to a warehouse, then on to your destination.",
  },
];

export const scenarios = [
  {
    id: "day-walk",
    label: "A day outdoors",
    kicker: "Short walks · changing conditions",
    title: "Start with the forecast, not the label.",
    text: "A local walk can involve warm climbs, breezy stops and a change of weather. Think about a comfortable next-to-skin layer, adjustable warmth and a suitable outer layer. Check the forecast and route before leaving; a jacket photograph is not a performance test.",
    checks: [
      "Allow room for a middle layer without restricting movement.",
      "Look for usable hood, cuff and hem adjustments.",
      "Do not treat an outdoor tag as a waterproof rating.",
    ],
    link: "/layering-guide",
    linkLabel: "Read the layering guide",
    options: { category: "jackets", use: "outdoor" },
    productLabel: "Explore jacket styles",
  },
  {
    id: "weekend",
    label: "A weekend away",
    kicker: "One bag · fewer duplicates",
    title: "Give every piece more than one job.",
    text: "Start with the activities you have planned, then choose clothes that work together. A light layer for the journey can also serve a cool evening. Keep one easy-to-reach place for the essentials and check the carrier’s current baggage rules against the packed bag.",
    checks: [
      "Use actual bag dimensions, including handles and bulges.",
      "Choose layers that combine with the clothes you already own.",
      "Leave room for an extra layer rather than filling every pocket.",
    ],
    link: "/packing-guide",
    linkLabel: "Read the packing guide",
    options: { category: "bags", use: "travel" },
    productLabel: "Explore travel bag styles",
  },
  {
    id: "cool-days",
    label: "Cool-weather travel",
    kicker: "Warmth · movement · pack space",
    title: "Balance warmth with how you will move.",
    text: "A sightseeing day alternates between walking, transport and standing still. Use removable layers to adapt instead of relying on one oversized coat. Seller descriptions, garment measurements and the intended conditions matter more than a winter category label.",
    checks: [
      "Compare garment measurements with a layer you already wear.",
      "Keep an outer layer accessible rather than buried in the bag.",
      "Check care and insulation claims with the seller.",
    ],
    link: "/layering-guide",
    linkLabel: "Plan your clothing layers",
    options: { category: "jackets,sweaters", season: "winter" },
    productLabel: "Explore cool-weather layers",
  },
];

export const faq = [
  {
    question: "Does ‘With QC’ mean every linked item has QC photos?",
    answer:
      "No. This site explains how to review warehouse photos when your shopping agent provides them. We do not host a verified QC gallery, and the linked collection currently has no usable QC-photo filter. Ask the agent what inspection photos are included before ordering.",
  },
  {
    question: "Can a warehouse photo prove a jacket is waterproof?",
    answer:
      "No. Photos can help you check visible seams, zippers, labels and measurements. They cannot establish waterproofing, breathability, insulation, durability or authenticity. Obtain reliable specifications and testing evidence from the seller or manufacturer, especially for demanding conditions.",
  },
  {
    question: "Why are the item and international shipping paid separately?",
    answer:
      "A shopping agent usually buys from the seller first, then receives the item at a warehouse. International forwarding is priced after the parcel and packing are known. Domestic delivery, service fees, payment charges, taxes and optional services may add further costs; review the current quote and terms.",
  },
  {
    question: "What if the jacket or bag looks wrong at the warehouse?",
    answer:
      "Record the exact concern and ask for a clear close-up or measurement before authorising forwarding. Contact the agent through the official order channel promptly. Return eligibility, deadlines and fees depend on the seller and platform; community discussion does not extend those deadlines.",
  },
  {
    question: "Can I combine clothes and a bag in one parcel?",
    answer:
      "Your agent may offer consolidation, subject to the destination and shipping line. Ask how the bag will be protected and how the final parcel dimensions affect the quote. Consolidation or compression is not guaranteed to reduce the total cost, and delicate items may need extra protection.",
  },
  {
    question: "Where can I ask about finding products or an order problem?",
    answer:
      "Our Discord community is an entry point for product-finding and after-sales discussion. Do not post payment details, full addresses, passwords or private order records. Only the shopping platform and relevant seller or carrier can access your order and decide official refunds or claims.",
  },
];

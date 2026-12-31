import snapshot from '../.vitepress/theme/data/catalogue-snapshot.json' with { type: 'json' };

export default {
  paths() {
    const seen = new Set();
    return (snapshot.products || []).flatMap((product) => {
      const item = String(product.weidianId || String(product.productId || product.id || '').replace(/^wd_/, ''));
      if (!/^[1-9][0-9]*$/.test(item) || seen.has(item)) return [];
      seen.add(item);
      return [{ params: {
        item,
        title: `${product.name} — Product & QC Preview | Kakobuy Spreadsheet With QC`,
        description: `Review ${product.name}, its available source styles, approximate item prices and supplied parent-level QC references. Listing photos and past-order QC are not verification of your future order.`,
      } }];
    });
  },
};

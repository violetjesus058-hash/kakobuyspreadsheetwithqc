import Layout from "./Layout.vue";
import HomePage from "./HomePage.vue";
import ProductCatalogue from "./ProductCatalogue.vue";
import ProductDetail from "./ProductDetail.vue";
import CatalogueUpdates from "./CatalogueUpdates.vue";
import "./custom.css";

export default {
  Layout,
  enhanceApp({ app, router }) {
    app.component("HomePage", HomePage);
    app.component("ProductCatalogue", ProductCatalogue);
    app.component("ProductDetail", ProductDetail);
    app.component("CatalogueUpdates", CatalogueUpdates);
    if (typeof window !== "undefined") {
      const previous = router.onAfterRouteChange;
      router.onAfterRouteChange = async (to) => {
        if (previous) await previous(to);
        window.dispatchEvent(new CustomEvent("kakobuy:routechange", { detail: to }));
      };
    }
  },
};

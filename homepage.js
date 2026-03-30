document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("featuredProducts");
  if (!container) return;
  const products = await JFApp.fetchProducts();
  JFApp.renderProducts(container, products.slice(0, 4), "Featured products will appear here soon.");
});

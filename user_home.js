document.addEventListener("DOMContentLoaded", async () => {
  const user = JFApp.requireAuth();
  if (!user) return;

  const mobileMenuToggle = document.getElementById("shopMobileMenuToggle");
  const mobileDrawer = document.getElementById("shopMobileDrawer");
  const mobileDrawerClose = document.getElementById("shopMobileDrawerClose");

  document.getElementById("logoutButton").addEventListener("click", () => {
    JFApp.clearUser();
    window.location.href = JFApp.pageUrl("login.html");
  });

  function toggleDrawer(forceOpen) {
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : mobileDrawer.classList.contains("hidden");
    mobileDrawer.classList.toggle("hidden", !shouldOpen);
    document.body.classList.toggle("drawer-open", shouldOpen);
  }

  mobileMenuToggle?.addEventListener("click", () => toggleDrawer(true));
  mobileDrawerClose?.addEventListener("click", () => toggleDrawer(false));
  mobileDrawer?.addEventListener("click", (event) => {
    if (event.target === mobileDrawer) toggleDrawer(false);
  });

  const container = document.getElementById("userFeaturedProducts");
  if (!container) return;

  try {
    const products = await JFApp.fetchProducts();
    JFApp.renderProducts(container, products.slice(0, 6), "Featured products will appear here soon.");
  } catch (error) {
    container.innerHTML = `<div class="empty-state"><h2>Could not load products</h2><p>${error.message || "Please refresh and try again."}</p></div>`;
  }
});

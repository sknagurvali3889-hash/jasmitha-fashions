document.addEventListener("DOMContentLoaded", async () => {
  const user = JFApp.requireAuth();
  if (!user) return;

  const mobileMenuToggle = document.getElementById("shopMobileMenuToggle");
  const mobileDrawer = document.getElementById("shopMobileDrawer");
  const mobileDrawerClose = document.getElementById("shopMobileDrawerClose");
  const featuredContainer = document.getElementById("userFeaturedProducts");
  const categoryContainer = document.getElementById("userCategoryCards");

  document.getElementById("logoutButton").addEventListener("click", () => {
    JFApp.clearUser();
    window.location.href = JFApp.pageUrl("login.html");
  });

  function toggleDrawer(forceOpen) {
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : mobileDrawer.classList.contains("hidden");
    mobileDrawer.classList.toggle("hidden", !shouldOpen);
    document.body.classList.toggle("drawer-open", shouldOpen);
  }

  function fillHero(settings) {
    document.getElementById("userHeroEyebrow").textContent = settings.heroEyebrow || "Welcome back";
    document.getElementById("userHeroTitle").textContent = settings.heroTitle || "Jasmitha Designers";
    document.getElementById("userHeroSubtitle").textContent = settings.heroSubtitle || "";

    const primaryAction = document.getElementById("userHeroPrimaryAction");
    primaryAction.textContent = settings.heroPrimaryLabel || "Open Products";
    primaryAction.href = JFApp.pageUrl(settings.heroPrimaryHref || "products.html");

    const secondaryAction = document.getElementById("userHeroSecondaryAction");
    secondaryAction.textContent = settings.heroSecondaryLabel || "My Account";
    secondaryAction.href = JFApp.pageUrl(settings.heroSecondaryHref || "account.html");

    const heroImages = Array.isArray(settings.heroImages) ? settings.heroImages : [];
    ["userHeroImage1", "userHeroImage2", "userHeroImage3"].forEach((id, index) => {
      const image = document.getElementById(id);
      if (heroImages[index]) {
        image.src = heroImages[index];
      }
    });
  }

  function renderCategoryCards(cards) {
    if (!categoryContainer) return;

    if (!Array.isArray(cards) || !cards.length) {
      categoryContainer.innerHTML = "";
      return;
    }

    categoryContainer.innerHTML = cards.map((card) => {
      const href = card.category
        ? JFApp.pageUrl(`products.html?category=${encodeURIComponent(card.category)}`)
        : JFApp.pageUrl("products.html");

      return `
        <a class="homepage-category-card" href="${href}">
          <img src="${card.image}" alt="" loading="lazy" onerror="this.style.display='none'; this.closest('.homepage-category-card').classList.add('homepage-category-card-fallback');">
          <h3>${card.title}</h3>
        </a>
      `;
    }).join("");
  }

  mobileMenuToggle?.addEventListener("click", () => toggleDrawer(true));
  mobileDrawerClose?.addEventListener("click", () => toggleDrawer(false));
  mobileDrawer?.addEventListener("click", (event) => {
    if (event.target === mobileDrawer) toggleDrawer(false);
  });

  if (!featuredContainer) return;

  try {
    const settings = await JFApp.request("/storefront-settings", { method: "GET" });
    fillHero(settings);
    renderCategoryCards(settings.categoryCards || []);
    document.getElementById("userFeaturedKicker").textContent = settings.featuredSectionKicker || "Featured";
    document.getElementById("userFeaturedTitle").textContent = settings.featuredSectionTitle || "Selected pieces from the catalog.";
    JFApp.renderProducts(
      featuredContainer,
      Array.isArray(settings.featuredProducts) ? settings.featuredProducts : [],
      "Featured products will appear here soon."
    );
  } catch (error) {
    featuredContainer.innerHTML = `<div class="empty-state"><h2>Could not load products</h2><p>${error.message || "Please refresh and try again."}</p></div>`;
  }
});

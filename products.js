document.addEventListener("DOMContentLoaded", async () => {
  const user = JFApp.requireAuth();
  if (!user) return;

  const mobileMenuToggle = document.getElementById("shopMobileMenuToggle");
  const mobileDrawer = document.getElementById("shopMobileDrawer");
  const mobileDrawerClose = document.getElementById("shopMobileDrawerClose");
  const searchButton = document.getElementById("shopSearchButton");
  const desktopSearchButton = document.getElementById("shopDesktopSearchButton");
  const filterToolbar = document.getElementById("shopFilterToolbar");
  const filterCloseButton = document.getElementById("shopFilterCloseButton");

  document.getElementById("logoutButton").addEventListener("click", () => {
    JFApp.clearUser();
    window.location.href = JFApp.pageUrl("login.html");
  });

  const inputs = {
    search: document.getElementById("searchInput"),
    category: document.getElementById("categoryFilter"),
    size: document.getElementById("sizeFilter"),
    maxPrice: document.getElementById("priceFilter"),
    sort: document.getElementById("sortFilter"),
    pageSize: document.getElementById("pageSizeFilter")
  };
  const resultCount = document.getElementById("resultCount");
  const activeFilters = document.getElementById("activeFilters");
  const productGrid = document.getElementById("productGrid");
  const paginationSummary = document.getElementById("paginationSummary");
  const pageInfo = document.getElementById("pageInfo");
  const loadMoreButton = document.getElementById("loadMoreButton");

  function toggleDrawer(forceOpen) {
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : mobileDrawer.classList.contains("hidden");
    mobileDrawer.classList.toggle("hidden", !shouldOpen);
    document.body.classList.toggle("drawer-open", shouldOpen);
  }

  function toggleFilters(forceOpen) {
    if (!filterToolbar) return;
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : !filterToolbar.classList.contains("is-open");
    filterToolbar.classList.toggle("is-open", shouldOpen);
    document.body.classList.toggle("filters-open", shouldOpen);
    if (shouldOpen) {
      window.setTimeout(() => inputs.search.focus(), 120);
    }
  }

  mobileMenuToggle?.addEventListener("click", () => toggleDrawer(true));
  mobileDrawerClose?.addEventListener("click", () => toggleDrawer(false));
  mobileDrawer?.addEventListener("click", (event) => {
    if (event.target === mobileDrawer) toggleDrawer(false);
  });

  const isCatalogPage = document.body.classList.contains("products-page");
  if (isCatalogPage) {
    searchButton?.addEventListener("click", (event) => {
      event.preventDefault();
      document.getElementById("shopFilterToolbar")?.scrollIntoView({ behavior: "smooth", block: "start" });
      window.setTimeout(() => inputs.search.focus(), 120);
    });
    desktopSearchButton?.addEventListener("click", (event) => {
      event.preventDefault();
      document.getElementById("shopFilterToolbar")?.scrollIntoView({ behavior: "smooth", block: "start" });
      window.setTimeout(() => inputs.search.focus(), 120);
    });
  } else {
    searchButton?.addEventListener("click", () => toggleFilters(true));
    desktopSearchButton?.addEventListener("click", () => toggleFilters(true));
  }
  filterCloseButton?.addEventListener("click", () => toggleFilters(false));

  document.addEventListener("click", (event) => {
    if (!filterToolbar?.classList.contains("is-open")) return;
    if (filterToolbar.contains(event.target) || searchButton?.contains(event.target) || desktopSearchButton?.contains(event.target)) return;
    toggleFilters(false);
  });

  let currentPage = 1;
  let lastPagination = null;
  let searchTimer = null;
  let renderedProducts = [];
  let isLoadingMore = false;

  function currentFilters() {
    return {
      search: inputs.search.value.trim(),
      category: inputs.category.value,
      size: inputs.size.value,
      maxPrice: inputs.maxPrice.value,
      sort: inputs.sort.value,
      limit: inputs.pageSize.value
    };
  }

  async function loadFilterOptions() {
    try {
      const options = await JFApp.fetchProductFilterOptions();
      const categoryOptions = Array.isArray(options.categories) ? options.categories : [];
      const sizeOptions = Array.isArray(options.sizes) ? options.sizes : [];

      inputs.category.innerHTML = `
        <option value="">All categories</option>
        ${categoryOptions.map((category) => `<option value="${category}">${category}</option>`).join("")}
      `;

      inputs.size.innerHTML = `
        <option value="">All sizes</option>
        ${sizeOptions.map((size) => `<option value="${size}">${size}</option>`).join("")}
      `;
    } catch (_error) {
      // Keep existing fallbacks if dynamic options fail.
    }
  }

  function applyDefaultShopView() {
    inputs.search.value = "";
    inputs.category.value = "";
    inputs.size.value = "";
    inputs.maxPrice.value = "";
    inputs.sort.value = "newest";
    inputs.pageSize.value = "24";
  }

  function applyInitialFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const search = params.get("search");
    const category = params.get("category");
    if (search) inputs.search.value = search;
    if (category) inputs.category.value = category;
  }

  function renderMeta(filters, pagination) {
    lastPagination = pagination;
    resultCount.textContent = `${pagination.totalItems} product${pagination.totalItems === 1 ? "" : "s"} found`;

    const chips = JFApp.activeFilterChips(filters);
    activeFilters.innerHTML = chips.length
      ? chips.map((chip) => `<span class="chip">${chip}</span>`).join("")
      : `<span class="chip chip-muted">All products</span>`;

    pageInfo.textContent = pagination.totalItems
      ? `Showing ${renderedProducts.length} of ${pagination.totalItems}`
      : "No products found";

    const start = pagination.totalItems ? 1 : 0;
    const end = renderedProducts.length;
    paginationSummary.textContent = pagination.totalItems
      ? `Loaded ${start}-${end} of ${pagination.totalItems}`
      : "Try a broader search or remove one of the filters";

    loadMoreButton.disabled = !pagination.hasNextPage || isLoadingMore;
    loadMoreButton.textContent = pagination.hasNextPage
      ? (isLoadingMore ? "Loading..." : "Load More")
      : "All Products Loaded";
  }

  function renderGrid(filters, pagination) {
    renderMeta(filters, pagination);
    JFApp.renderProducts(productGrid, renderedProducts, "Try a broader search or remove one of the filters.");
  }

  async function fetchPage({ reset = false } = {}) {
    const filters = currentFilters();
    if (reset) {
      currentPage = 1;
      renderedProducts = [];
    }

    if (!reset) {
      isLoadingMore = true;
      renderMeta(filters, lastPagination || { totalItems: renderedProducts.length, hasNextPage: true });
    } else {
      resultCount.textContent = "Loading products...";
      pageInfo.textContent = "";
      paginationSummary.textContent = "";
      loadMoreButton.disabled = true;
      loadMoreButton.textContent = "Loading...";
    }

    try {
      const data = await JFApp.fetchProductCatalog({
        ...filters,
        page: currentPage
      });

      const products = Array.isArray(data.items) ? data.items : [];
      const pagination = data.pagination || {
        page: 1,
        limit: Number(filters.limit || 12),
        totalPages: 1,
        totalItems: products.length,
        hasPreviousPage: false,
        hasNextPage: false
      };

      renderedProducts = reset ? products : [...renderedProducts, ...products];
      renderGrid(filters, pagination);
    } catch (error) {
      resultCount.textContent = "Could not load products";
      paginationSummary.textContent = "";
      pageInfo.textContent = "";
      activeFilters.innerHTML = `<span class="chip chip-muted">Catalog unavailable</span>`;
      if (reset) {
        productGrid.innerHTML = `<div class="empty-state"><h2>Could not load products</h2><p>${error.message || "Please refresh and try again."}</p></div>`;
      }
      loadMoreButton.disabled = false;
      loadMoreButton.textContent = "Load More";
    } finally {
      isLoadingMore = false;
      if (lastPagination) renderMeta(filters, lastPagination);
    }
  }

  function queueRender() {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => fetchPage({ reset: true }), 180);
  }

  inputs.search.addEventListener("input", queueRender);
  [inputs.category, inputs.size, inputs.maxPrice, inputs.sort, inputs.pageSize].forEach((input) => {
    input.addEventListener("change", queueRender);
  });

  document.getElementById("clearFiltersButton").addEventListener("click", () => {
    applyDefaultShopView();
    fetchPage({ reset: true });
    toggleFilters(false);
  });

  document.querySelectorAll("[data-category-quick]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      inputs.category.value = button.dataset.categoryQuick;
      fetchPage({ reset: true });
      if (window.innerWidth <= 640) toggleFilters(false);
    });
  });

  loadMoreButton.addEventListener("click", async () => {
    if (!lastPagination?.hasNextPage || isLoadingMore) return;
    currentPage += 1;
    await fetchPage();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 640) {
      document.body.classList.remove("filters-open");
    }
  });

  applyDefaultShopView();
  await loadFilterOptions();
  applyDefaultShopView();
  applyInitialFiltersFromUrl();
  await fetchPage({ reset: true });
});

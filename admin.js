document.addEventListener("DOMContentLoaded", async () => {
  const user = JFApp.requireAdmin();
  if (!user) return;

  const MAX_PRODUCT_IMAGES = 5;
  const form = document.getElementById("productForm");
  const status = document.getElementById("productStatus");
  const productList = document.getElementById("adminProducts");
  const adminProductSearch = document.getElementById("adminProductSearch");
  const adminCategoryFilter = document.getElementById("adminCategoryFilter");
  const adminAvailabilityFilter = document.getElementById("adminAvailabilityFilter");
  const adminProductSort = document.getElementById("adminProductSort");
  const adminPageSizeFilter = document.getElementById("adminPageSizeFilter");
  const adminProductCount = document.getElementById("adminProductCount");
  const adminProductFilters = document.getElementById("adminProductFilters");
  const adminPageInfo = document.getElementById("adminPageInfo");
  const adminPaginationSummary = document.getElementById("adminPaginationSummary");
  const adminPreviousPageButton = document.getElementById("adminPreviousPageButton");
  const adminNextPageButton = document.getElementById("adminNextPageButton");
  const exportProductsButton = document.getElementById("exportProductsButton");
  const exportProductsStatus = document.getElementById("exportProductsStatus");
  const orderList = document.getElementById("adminOrders");
  const adminOrderSearch = document.getElementById("adminOrderSearch");
  const adminOrderStatusFilter = document.getElementById("adminOrderStatusFilter");
  const adminPaymentStatusFilter = document.getElementById("adminPaymentStatusFilter");
  const adminOrderPageSizeFilter = document.getElementById("adminOrderPageSizeFilter");
  const adminOrderCount = document.getElementById("adminOrderCount");
  const adminOrderFilters = document.getElementById("adminOrderFilters");
  const adminOrderPageInfo = document.getElementById("adminOrderPageInfo");
  const adminOrderPaginationSummary = document.getElementById("adminOrderPaginationSummary");
  const adminOrderPreviousPageButton = document.getElementById("adminOrderPreviousPageButton");
  const adminOrderNextPageButton = document.getElementById("adminOrderNextPageButton");
  const exportOrdersButton = document.getElementById("exportOrdersButton");
  const exportOrdersStatus = document.getElementById("exportOrdersStatus");
  const couponList = document.getElementById("adminCoupons");
  const analyticsGrid = document.getElementById("adminAnalytics");
  const topProductsList = document.getElementById("adminTopProducts");
  const adminTabButtons = Array.from(document.querySelectorAll("[data-admin-tab]"));
  const adminPanels = Array.from(document.querySelectorAll("[data-admin-panel]"));
  const storefrontForm = document.getElementById("storefrontForm");
  const storefrontStatus = document.getElementById("storefrontStatus");
  const storefrontFeaturedProducts = document.getElementById("storefrontFeaturedProducts");
  const formTitle = document.getElementById("adminFormTitle");
  const submitButton = document.getElementById("productSubmitButton");
  const cancelEditButton = document.getElementById("cancelEditButton");
  const stockInput = document.getElementById("productStockQty");
  const availableCheckbox = document.getElementById("productAvailable");
  const imageUrlsInput = document.getElementById("productImageUrls");
  const imageFileInput = document.getElementById("productImageFile");
  const imagePreview = document.getElementById("productImagePreview");
  const couponForm = document.getElementById("couponForm");
  const couponStatus = document.getElementById("couponStatus");
  const couponFormTitle = document.getElementById("couponFormTitle");
  const couponSubmitButton = document.getElementById("couponSubmitButton");
  const cancelCouponEditButton = document.getElementById("cancelCouponEditButton");

  let editingId = null;
  let editingCouponId = null;
  let retainedImages = [];
  let previewUrls = [];
  let adminPage = 1;
  let adminPagination = null;
  let adminSearchTimer = null;
  let adminOrderPage = 1;
  let adminOrderPagination = null;
  let adminOrderSearchTimer = null;
  let activeAdminPanel = "insights";
  let storefrontProductOptions = [];
  let storefrontHeroImages = ["", "", ""];
  let storefrontCategoryImages = Array.from({ length: 6 }, () => "");
  let storefrontPreviewUrls = [];

  document.getElementById("adminLogoutButton").addEventListener("click", () => {
    JFApp.clearUser();
    window.location.href = JFApp.pageUrl("login.html");
  });

  function setActiveAdminPanel(panelName) {
    activeAdminPanel = panelName;
    adminPanels.forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.adminPanel !== panelName);
    });
    adminTabButtons.forEach((button) => {
      const isActive = button.dataset.adminTab === panelName;
      button.classList.toggle("btn-primary", isActive);
      button.classList.toggle("btn-secondary", !isActive);
    });
    if (window.location.hash !== `#${panelName}`) {
      window.location.hash = panelName;
    }
  }

  function revokeStorefrontPreviewUrls() {
    storefrontPreviewUrls.forEach((url) => URL.revokeObjectURL(url));
    storefrontPreviewUrls = [];
  }

  function storefrontSelectedFile(inputId) {
    return document.getElementById(inputId)?.files?.[0] || null;
  }

  function renderStorefrontImagePreview(containerId, currentUrl, file) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (!currentUrl && !file) {
      container.innerHTML = `<div class="empty-state"><p>No image selected yet.</p></div>`;
      return;
    }

    const previewSrc = file ? URL.createObjectURL(file) : currentUrl;
    if (file) storefrontPreviewUrls.push(previewSrc);
    const label = file ? file.name : "Current image";

    container.innerHTML = `
      <article class="image-preview-card">
        <img src="${previewSrc}" alt="${label}">
        <span class="preview-label">${label}</span>
      </article>
    `;
  }

  function renderStorefrontImagePreviews() {
    revokeStorefrontPreviewUrls();
    for (let index = 0; index < 3; index += 1) {
      renderStorefrontImagePreview(`storefrontHeroImage${index + 1}Preview`, storefrontHeroImages[index], storefrontSelectedFile(`storefrontHeroImage${index + 1}File`));
    }
    for (let index = 0; index < 6; index += 1) {
      renderStorefrontImagePreview(`categoryCardImage${index + 1}Preview`, storefrontCategoryImages[index], storefrontSelectedFile(`categoryCardImage${index + 1}File`));
    }
  }

  function storefrontCategoryCard(index) {
    return {
      title: document.getElementById(`categoryCardTitle${index}`).value.trim(),
      category: document.getElementById(`categoryCardCategory${index}`).value.trim(),
      image: storefrontCategoryImages[index - 1] || ""
    };
  }

  function storefrontFormData() {
    const payload = {
      heroEyebrow: document.getElementById("storefrontHeroEyebrow").value.trim(),
      heroTitle: document.getElementById("storefrontHeroTitle").value.trim(),
      heroSubtitle: document.getElementById("storefrontHeroSubtitle").value.trim(),
      heroPrimaryLabel: document.getElementById("storefrontHeroPrimaryLabel").value.trim(),
      heroPrimaryHref: document.getElementById("storefrontHeroPrimaryHref").value.trim(),
      heroSecondaryLabel: document.getElementById("storefrontHeroSecondaryLabel").value.trim(),
      heroSecondaryHref: document.getElementById("storefrontHeroSecondaryHref").value.trim(),
      heroImages: storefrontHeroImages.filter(Boolean),
      featuredSectionKicker: document.getElementById("storefrontFeaturedSectionKicker").value.trim(),
      featuredSectionTitle: document.getElementById("storefrontFeaturedSectionTitle").value.trim(),
      categoryCards: Array.from({ length: 6 }, (_item, index) => storefrontCategoryCard(index + 1)).filter((card) => card.title && card.image),
      featuredProductIds: Array.from(storefrontFeaturedProducts.querySelectorAll("input[type='checkbox']:checked")).map((input) => input.value)
    };

    const formData = new FormData();
    formData.append("storefrontData", JSON.stringify(payload));
    for (let index = 0; index < 3; index += 1) {
      const heroFile = storefrontSelectedFile(`storefrontHeroImage${index + 1}File`);
      if (heroFile) formData.append(`heroImageFile${index + 1}`, heroFile);
    }
    for (let index = 0; index < 6; index += 1) {
      const categoryFile = storefrontSelectedFile(`categoryCardImage${index + 1}File`);
      if (categoryFile) formData.append(`categoryCardImageFile${index + 1}`, categoryFile);
    }
    return formData;
  }

  function fillStorefrontForm(settings) {
    document.getElementById("storefrontHeroEyebrow").value = settings.heroEyebrow || "";
    document.getElementById("storefrontHeroTitle").value = settings.heroTitle || "";
    document.getElementById("storefrontHeroSubtitle").value = settings.heroSubtitle || "";
    document.getElementById("storefrontHeroPrimaryLabel").value = settings.heroPrimaryLabel || "";
    document.getElementById("storefrontHeroPrimaryHref").value = settings.heroPrimaryHref || "";
    document.getElementById("storefrontHeroSecondaryLabel").value = settings.heroSecondaryLabel || "";
    document.getElementById("storefrontHeroSecondaryHref").value = settings.heroSecondaryHref || "";
    storefrontHeroImages = [
      settings.heroImages?.[0] || "",
      settings.heroImages?.[1] || "",
      settings.heroImages?.[2] || ""
    ];
    for (let index = 1; index <= 3; index += 1) {
      document.getElementById(`storefrontHeroImage${index}File`).value = "";
    }
    document.getElementById("storefrontFeaturedSectionKicker").value = settings.featuredSectionKicker || "";
    document.getElementById("storefrontFeaturedSectionTitle").value = settings.featuredSectionTitle || "";

    for (let index = 1; index <= 6; index += 1) {
      const card = settings.categoryCards?.[index - 1] || {};
      document.getElementById(`categoryCardTitle${index}`).value = card.title || "";
      document.getElementById(`categoryCardCategory${index}`).value = card.category || "";
      storefrontCategoryImages[index - 1] = card.image || "";
      document.getElementById(`categoryCardImage${index}File`).value = "";
    }

    renderStorefrontImagePreviews();
    renderStorefrontFeaturedProducts(settings.featuredProductIds || []);
  }

  function renderStorefrontFeaturedProducts(selectedIds = []) {
    const selected = new Set(selectedIds.map((id) => String(id)));
    if (!storefrontProductOptions.length) {
      storefrontFeaturedProducts.innerHTML = `<div class="empty-state"><h2>No products yet</h2><p>Add products first, then choose which ones appear on the customer home page.</p></div>`;
      return;
    }

    storefrontFeaturedProducts.innerHTML = storefrontProductOptions.map((product) => `
      <label class="storefront-featured-item">
        <img src="${product.image}" alt="${product.name}">
        <div>
          <strong>${product.name}</strong>
          <span>${product.category || "Collection"}${product.featured ? " · Featured in catalog" : ""}</span>
        </div>
        <input type="checkbox" value="${product._id}" ${selected.has(String(product._id)) ? "checked" : ""}>
      </label>
    `).join("");
  }

  function parseImageUrls(value) {
    return String(value || "")
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function dedupeImages(images) {
    return [...new Set(images.map((item) => String(item || "").trim()).filter(Boolean))];
  }

  function currentSelectedFiles() {
    return Array.from(imageFileInput.files || []);
  }

  function setSelectedFiles(files) {
    const dataTransfer = new DataTransfer();
    files.forEach((file) => dataTransfer.items.add(file));
    imageFileInput.files = dataTransfer.files;
  }

  function revokePreviewUrls() {
    previewUrls.forEach((url) => URL.revokeObjectURL(url));
    previewUrls = [];
  }

  function currentImageCount() {
    return dedupeImages([...retainedImages, ...parseImageUrls(imageUrlsInput.value)]).length + currentSelectedFiles().length;
  }

  function renderImagePreview() {
    revokePreviewUrls();

    const existingCards = retainedImages.map((url, index) => `
      <article class="image-preview-card">
        <img src="${url}" alt="Existing product image ${index + 1}">
        <button class="btn btn-ghost" type="button" data-remove-existing="${index}">Remove</button>
      </article>
    `);

    const typedUrls = dedupeImages(parseImageUrls(imageUrlsInput.value)).map((url, index) => `
      <article class="image-preview-card">
        <img src="${url}" alt="Linked product image ${index + 1}" onerror="this.closest('article').classList.add('image-preview-error')">
        <span class="preview-label">URL image</span>
      </article>
    `);

    const localCards = currentSelectedFiles().map((file, index) => {
      const objectUrl = URL.createObjectURL(file);
      previewUrls.push(objectUrl);
      return `
        <article class="image-preview-card">
          <img src="${objectUrl}" alt="${file.name}">
          <span class="preview-label">${file.name}</span>
          <button class="btn btn-ghost" type="button" data-remove-upload="${index}">Remove</button>
        </article>
      `;
    });

    if (!existingCards.length && !typedUrls.length && !localCards.length) {
      imagePreview.innerHTML = `<div class="empty-state"><h2>No images yet</h2><p>Add up to ${MAX_PRODUCT_IMAGES} product images.</p></div>`;
      return;
    }

    imagePreview.innerHTML = `
      <div class="product-meta" style="grid-column:1 / -1;">${currentImageCount()} / ${MAX_PRODUCT_IMAGES} images selected</div>
      ${existingCards.join("")}
      ${typedUrls.join("")}
      ${localCards.join("")}
    `;

    imagePreview.querySelectorAll("[data-remove-existing]").forEach((button) => {
      button.addEventListener("click", () => {
        retainedImages = retainedImages.filter((_item, index) => index !== Number(button.dataset.removeExisting));
        renderImagePreview();
      });
    });

    imagePreview.querySelectorAll("[data-remove-upload]").forEach((button) => {
      button.addEventListener("click", () => {
        const files = currentSelectedFiles().filter((_file, index) => index !== Number(button.dataset.removeUpload));
        setSelectedFiles(files);
        renderImagePreview();
      });
    });
  }

  function resetForm() {
    editingId = null;
    retainedImages = [];
    revokePreviewUrls();
    form.reset();
    document.getElementById("productSize").value = "Free Size";
    document.getElementById("productAvailable").checked = true;
    document.getElementById("productFeatured").checked = false;
    document.getElementById("productStockQty").value = "10";
    imageUrlsInput.value = "";
    imageFileInput.value = "";
    formTitle.textContent = "Add product";
    submitButton.textContent = "Save Product";
    cancelEditButton.classList.add("hidden");
    renderImagePreview();
  }

  function fillForm(product) {
    editingId = product._id;
    retainedImages = dedupeImages(Array.isArray(product.images) && product.images.length ? product.images : [product.image]);
    document.getElementById("productName").value = product.name || "";
    document.getElementById("productPrice").value = product.price || "";
    document.getElementById("productOriginalPrice").value = product.originalPrice || "";
    document.getElementById("productCategory").value = product.category || "";
    document.getElementById("productSize").value = product.size || "Free Size";
    document.getElementById("productStockQty").value = product.stockQty ?? 0;
    imageUrlsInput.value = "";
    imageFileInput.value = "";
    document.getElementById("productDescription").value = product.description || "";
    document.getElementById("productAvailable").checked = Boolean(product.available);
    document.getElementById("productFeatured").checked = Boolean(product.featured);
    formTitle.textContent = "Edit product";
    submitButton.textContent = "Update Product";
    cancelEditButton.classList.remove("hidden");
    renderImagePreview();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function buildFormData() {
    const imageUrls = dedupeImages(parseImageUrls(imageUrlsInput.value));
    const files = currentSelectedFiles();
    const totalImages = dedupeImages([...retainedImages, ...imageUrls]).length + files.length;

    if (!totalImages) {
      throw new Error("Add at least one product image");
    }
    if (totalImages > MAX_PRODUCT_IMAGES) {
      throw new Error(`Each product can have a maximum of ${MAX_PRODUCT_IMAGES} images`);
    }

    const formData = new FormData();
    formData.append("name", document.getElementById("productName").value.trim());
    formData.append("price", Number(document.getElementById("productPrice").value));

    const originalPriceValue = document.getElementById("productOriginalPrice").value;
    if (originalPriceValue) {
      const originalPrice = Number(originalPriceValue);
      const currentPrice = Number(document.getElementById("productPrice").value);
      if (originalPrice > currentPrice) {
        formData.append("originalPrice", originalPrice);
      }
    }

    formData.append("category", document.getElementById("productCategory").value.trim());
    formData.append("size", document.getElementById("productSize").value.trim() || "Free Size");
    formData.append("stockQty", document.getElementById("productStockQty").value);
    formData.append("description", document.getElementById("productDescription").value.trim());
    formData.append("available", document.getElementById("productAvailable").checked);
    formData.append("featured", document.getElementById("productFeatured").checked);
    formData.append("existingImages", JSON.stringify(retainedImages));
    formData.append("imageUrls", JSON.stringify(imageUrls));
    files.forEach((file) => formData.append("imageFiles", file));

    return formData;
  }

  function resetCouponForm() {
    editingCouponId = null;
    couponForm.reset();
    document.getElementById("couponType").value = "percent";
    document.getElementById("couponMinOrderAmount").value = "0";
    document.getElementById("couponActive").checked = true;
    couponFormTitle.textContent = "Add coupon";
    couponSubmitButton.textContent = "Save Coupon";
    cancelCouponEditButton.classList.add("hidden");
  }

  function fillCouponForm(coupon) {
    editingCouponId = coupon._id;
    document.getElementById("couponCode").value = coupon.code || "";
    document.getElementById("couponLabel").value = coupon.label || "";
    document.getElementById("couponType").value = coupon.type || "percent";
    document.getElementById("couponValue").value = coupon.value || "";
    document.getElementById("couponMinOrderAmount").value = coupon.minOrderAmount || 0;
    document.getElementById("couponMaxDiscount").value = coupon.maxDiscount || "";
    document.getElementById("couponActive").checked = Boolean(coupon.active);
    couponFormTitle.textContent = "Edit coupon";
    couponSubmitButton.textContent = "Update Coupon";
    cancelCouponEditButton.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function couponPayload() {
    return {
      code: document.getElementById("couponCode").value.trim(),
      label: document.getElementById("couponLabel").value.trim(),
      type: document.getElementById("couponType").value,
      value: Number(document.getElementById("couponValue").value),
      minOrderAmount: Number(document.getElementById("couponMinOrderAmount").value || 0),
      maxDiscount: document.getElementById("couponMaxDiscount").value ? Number(document.getElementById("couponMaxDiscount").value) : "",
      active: document.getElementById("couponActive").checked
    };
  }

  function currentAdminFilters() {
    return {
      search: adminProductSearch.value.trim(),
      category: adminCategoryFilter.value,
      sort: adminProductSort.value,
      availability: adminAvailabilityFilter.value,
      limit: adminPageSizeFilter.value
    };
  }

  function currentOrderFilters() {
    return {
      search: adminOrderSearch.value.trim(),
      status: adminOrderStatusFilter.value,
      paymentStatus: adminPaymentStatusFilter.value,
      limit: adminOrderPageSizeFilter.value
    };
  }

  async function downloadCsv(path, filters, fallbackName) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") return;
      params.set(key, value);
    });
    const query = params.toString() ? `?${params.toString()}` : "";
    const response = await fetch(`${window.location.protocol === "file:" ? "http://localhost:5000" : ""}${path}${query}`, {
      headers: JFApp.authHeaders()
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || "Export failed");
    }

    const blob = await response.blob();
    if (!blob.size) {
      throw new Error("The export file came back empty");
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const disposition = response.headers.get("content-disposition") || "";
    const match = disposition.match(/filename="([^"]+)"/i);
    link.download = match?.[1] || fallbackName;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      link.remove();
    }, 1000);
  }

  function renderAdminSummary(filters, pagination) {
    adminPagination = pagination;
    adminProductCount.textContent = `${pagination.totalItems} product${pagination.totalItems === 1 ? "" : "s"} found`;
    const chips = [
      ...(filters.search ? [`Search: ${filters.search}`] : []),
      ...(filters.category ? [`Category: ${filters.category}`] : []),
      ...(filters.availability === "available" ? ["Available only"] : []),
      ...(filters.availability === "unavailable" ? ["Unavailable only"] : [])
    ];
    adminProductFilters.innerHTML = chips.length
      ? chips.map((chip) => `<span class="chip">${chip}</span>`).join("")
      : `<span class="chip chip-muted">All products</span>`;
    adminPageInfo.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
    const start = pagination.totalItems ? ((pagination.page - 1) * pagination.limit) + 1 : 0;
    const end = pagination.totalItems ? Math.min(pagination.page * pagination.limit, pagination.totalItems) : 0;
    adminPaginationSummary.textContent = pagination.totalItems
      ? `Showing ${start}-${end} of ${pagination.totalItems}`
      : "No matching products";
    adminPreviousPageButton.disabled = !pagination.hasPreviousPage;
    adminNextPageButton.disabled = !pagination.hasNextPage;
  }

  async function loadAdminFilterOptions() {
    try {
      const options = await JFApp.fetchProductFilterOptions(true);
      const categories = Array.isArray(options.categories) ? options.categories : [];
      adminCategoryFilter.innerHTML = `
        <option value="">All categories</option>
        ${categories.map((category) => `<option value="${category}">${category}</option>`).join("")}
      `;
    } catch (_error) {
      // Leave the existing default option alone if loading fails.
    }
  }

  async function loadStorefrontProductOptions() {
    try {
      storefrontProductOptions = await JFApp.request("/admin/products/options", { method: "GET" });
    } catch (_error) {
      storefrontProductOptions = [];
    }
  }

  async function loadStorefrontSettings() {
    try {
      const settings = await JFApp.request("/admin/storefront-settings", { method: "GET" });
      fillStorefrontForm(settings);
      storefrontStatus.textContent = "";
      storefrontStatus.className = "status";
    } catch (error) {
      storefrontStatus.textContent = error.message || "Could not load storefront settings.";
      storefrontStatus.className = "status error";
    }
  }

  async function loadProducts() {
    const filters = currentAdminFilters();
    const data = await JFApp.fetchAdminProducts({
      ...filters,
      page: adminPage
    });
    let products = Array.isArray(data.items) ? data.items : [];
    const pagination = data.pagination || {
      page: 1,
      limit: Number(adminPageSizeFilter.value || 10),
      totalItems: products.length,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false
    };

    renderAdminSummary(filters, pagination);

    if (!products.length) {
      productList.innerHTML = `<div class="empty-state"><h2>No products yet</h2><p>Try a different filter or add your first product from the form.</p></div>`;
      return;
    }

    productList.innerHTML = products.map((product) => {
      const gallery = Array.isArray(product.images) && product.images.length ? product.images : [product.image];
      return `
        <article class="admin-product ${JFApp.isOnSale(product) ? "sale-card" : ""}">
          <img src="${product.image}" alt="${product.name}">
          <div>
            <h3>${product.name}</h3>
            <div class="admin-meta">
              <span>${product.category || "Collection"}</span>
              <span>${product.size || "Free Size"}</span>
              <span>Stock: ${product.stockQty ?? 0}</span>
              <span>${product.available ? "Available" : "Unavailable"}</span>
              <span>${gallery.length} image${gallery.length === 1 ? "" : "s"}</span>
              ${JFApp.isOnSale(product) ? "<span>Sale highlighted</span>" : ""}
            </div>
            <div class="mini-gallery">
              ${gallery.map((imageUrl, index) => `<img src="${imageUrl}" alt="${product.name} view ${index + 1}">`).join("")}
            </div>
            <p class="product-meta">${product.description || ""}</p>
            <div class="price-block" style="justify-items:start;">
              <span class="price">${JFApp.formatCurrency(product.price)}</span>
              ${product.originalPrice ? `<span class="price-old">${JFApp.formatCurrency(product.originalPrice)}</span>` : ""}
            </div>
            <div class="admin-actions">
              <button class="btn btn-primary" type="button" data-edit-id="${product._id}">Edit</button>
              <button class="btn btn-secondary" type="button" data-toggle-id="${product._id}" data-available="${product.available}">
                ${product.available ? "Make Unavailable" : "Make Available"}
              </button>
              <button class="btn btn-ghost" type="button" data-delete-id="${product._id}">Delete</button>
            </div>
          </div>
        </article>
      `;
    }).join("");

    productList.querySelectorAll("[data-edit-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const product = products.find((item) => item._id === button.dataset.editId);
        fillForm(product);
      });
    });

    productList.querySelectorAll("[data-toggle-id]").forEach((button) => {
      button.addEventListener("click", async () => {
        await JFApp.request(`/admin/products/${button.dataset.toggleId}/availability`, {
          method: "PATCH",
          body: JSON.stringify({ available: button.dataset.available !== "true" })
        });
        await loadStorefrontProductOptions();
        await loadStorefrontSettings();
        await loadProducts();
      });
    });

    productList.querySelectorAll("[data-delete-id]").forEach((button) => {
      button.addEventListener("click", async () => {
        await JFApp.request(`/admin/products/${button.dataset.deleteId}`, { method: "DELETE" });
        if (editingId === button.dataset.deleteId) resetForm();
        await loadStorefrontProductOptions();
        await loadStorefrontSettings();
        await loadProducts();
      });
    });
  }

  async function loadAnalytics() {
    try {
      const analytics = await JFApp.request("/admin/analytics", { method: "GET" });
      const totals = analytics.totals || {};
      analyticsGrid.innerHTML = `
        <article class="account-stat">
          <strong class="stat-value">${totals.products || 0}</strong>
          <span class="stat-label">Products</span>
        </article>
        <article class="account-stat">
          <strong class="stat-value">${totals.availableProducts || 0}</strong>
          <span class="stat-label">Available</span>
        </article>
        <article class="account-stat">
          <strong class="stat-value">${totals.customers || 0}</strong>
          <span class="stat-label">Customers</span>
        </article>
        <article class="account-stat">
          <strong class="stat-value">${totals.orders || 0}</strong>
          <span class="stat-label">Orders</span>
        </article>
        <article class="account-stat">
          <strong class="stat-value">${totals.activeOrders || 0}</strong>
          <span class="stat-label">Active Orders</span>
        </article>
        <article class="account-stat">
          <strong class="stat-value">${totals.deliveredOrders || 0}</strong>
          <span class="stat-label">Delivered</span>
        </article>
        <article class="account-stat">
          <strong class="stat-value">${JFApp.formatCurrency(totals.totalRevenue || 0)}</strong>
          <span class="stat-label">Total Revenue</span>
        </article>
        <article class="account-stat">
          <strong class="stat-value">${JFApp.formatCurrency(totals.recentRevenue || 0)}</strong>
          <span class="stat-label">Last 30 Days</span>
        </article>
      `;

      const topProducts = Array.isArray(analytics.topProducts) ? analytics.topProducts : [];
      topProductsList.innerHTML = topProducts.length
        ? topProducts.map((item, index) => `
            <article class="order-card">
              <div class="order-head">
                <div>
                  <h3 style="margin:0;">#${index + 1} ${item.productName}</h3>
                  <p class="product-meta">${item.unitsSold} unit${item.unitsSold === 1 ? "" : "s"} sold</p>
                </div>
                <div style="text-align:right;">
                  <p class="price" style="margin:0;">${JFApp.formatCurrency(item.revenue || 0)}</p>
                  <p class="product-meta">Revenue</p>
                </div>
              </div>
            </article>
          `).join("")
        : `<div class="empty-state"><h2>No top products yet</h2><p>Top-selling products will appear here after orders are placed.</p></div>`;
    } catch (_error) {
      analyticsGrid.innerHTML = `<div class="empty-state"><h2>Could not load analytics</h2><p>Please refresh the dashboard.</p></div>`;
      topProductsList.innerHTML = "";
    }
  }

  async function loadOrders() {
    const filters = {
      ...currentOrderFilters(),
      page: adminOrderPage
    };

    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") return;
        params.set(key, value);
      });
      const data = await JFApp.request(`/admin/orders?${params.toString()}`, { method: "GET" });
      const orders = Array.isArray(data.items) ? data.items : [];
      const pagination = data.pagination || {
        page: 1,
        limit: Number(adminOrderPageSizeFilter.value || 10),
        totalItems: orders.length,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false
      };
      adminOrderPagination = pagination;
      adminOrderCount.textContent = `${pagination.totalItems} order${pagination.totalItems === 1 ? "" : "s"} found`;
      const chips = [
        ...(filters.search ? [`Search: ${filters.search}`] : []),
        ...(filters.status ? [`Order: ${filters.status}`] : []),
        ...(filters.paymentStatus ? [`Payment: ${filters.paymentStatus}`] : [])
      ];
      adminOrderFilters.innerHTML = chips.length
        ? chips.map((chip) => `<span class="chip">${chip}</span>`).join("")
        : `<span class="chip chip-muted">All orders</span>`;
      adminOrderPageInfo.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
      const start = pagination.totalItems ? ((pagination.page - 1) * pagination.limit) + 1 : 0;
      const end = pagination.totalItems ? Math.min(pagination.page * pagination.limit, pagination.totalItems) : 0;
      adminOrderPaginationSummary.textContent = pagination.totalItems
        ? `Showing ${start}-${end} of ${pagination.totalItems}`
        : "No matching orders";
      adminOrderPreviousPageButton.disabled = !pagination.hasPreviousPage;
      adminOrderNextPageButton.disabled = !pagination.hasNextPage;

      if (!orders.length) {
        orderList.innerHTML = `<div class="empty-state"><h2>No orders yet</h2><p>Try a different filter or wait for new customer orders.</p></div>`;
        return;
      }

      orderList.innerHTML = orders.map((order) => `
        <article class="order-card">
          <div class="order-head">
            <div>
              <h3 style="margin:0;">Order ${String(order._id).slice(-6).toUpperCase()}</h3>
              <p class="product-meta">${order.userId?.name || "Customer"} - ${order.userId?.mobile || ""}</p>
              <p class="product-meta">${JFApp.formatDate(order.createdAt)}</p>
            </div>
            <div style="text-align:right;">
              <span class="status-badge ${JFApp.statusClass(order.status)}">${order.status}</span>
              <p class="product-meta" style="margin-top:10px;">
                Payment:
                <span class="status-badge ${JFApp.paymentStatusClass(order.paymentStatus)}">${order.paymentStatus || "Pending"}</span>
              </p>
              <p class="price" style="margin-top:10px;">${JFApp.formatCurrency(order.total)}</p>
            </div>
          </div>
          ${order.items.map((item) => `
            <div class="order-item-line">
              <span>${item.name} x ${item.qty}</span>
              <strong>${JFApp.formatCurrency(item.price * item.qty)}</strong>
            </div>
          `).join("")}
          ${order.discount ? `
            <div class="order-item-line">
              <span>Coupon ${order.couponCode || ""}</span>
              <strong>- ${JFApp.formatCurrency(order.discount)}</strong>
            </div>
          ` : ""}
          <div class="admin-actions">
            <select class="select" data-order-status="${order._id}">
              ${["Pending", "Confirmed", "Packed", "Shipped", "Delivered", "Cancelled"].map((statusOption) => `
                <option value="${statusOption}" ${order.status === statusOption ? "selected" : ""}>${statusOption}</option>
              `).join("")}
            </select>
          </div>
        </article>
      `).join("");

      orderList.querySelectorAll("[data-order-status]").forEach((select) => {
        select.addEventListener("change", async () => {
          await JFApp.request(`/admin/orders/${select.dataset.orderStatus}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: select.value })
          });
          await loadAnalytics();
          await loadOrders();
        });
      });
    } catch (_error) {
      adminOrderCount.textContent = "Could not load orders";
      adminOrderFilters.innerHTML = `<span class="chip chip-muted">Order list unavailable</span>`;
      adminOrderPageInfo.textContent = "";
      adminOrderPaginationSummary.textContent = "";
      orderList.innerHTML = `<div class="empty-state"><h2>Could not load orders</h2><p>Please refresh the dashboard.</p></div>`;
    }
  }

  async function loadCoupons() {
    try {
      const coupons = await JFApp.request("/admin/coupons", { method: "GET" });
      if (!coupons.length) {
        couponList.innerHTML = `<div class="empty-state"><h2>No coupons yet</h2><p>Create your first offer code from the form.</p></div>`;
        return;
      }

      couponList.innerHTML = coupons.map((coupon) => `
        <article class="order-card">
          <div class="order-head">
            <div>
              <h3 style="margin:0;">${coupon.code}</h3>
              <p class="product-meta">${coupon.label || "Store offer"}</p>
              <p class="product-meta">
                ${coupon.type === "percent" ? `${coupon.value}% off` : `${JFApp.formatCurrency(coupon.value)} off`}
                &bull; Min order ${JFApp.formatCurrency(coupon.minOrderAmount || 0)}
                ${coupon.maxDiscount ? ` &bull; Max ${JFApp.formatCurrency(coupon.maxDiscount)}` : ""}
              </p>
            </div>
            <div style="text-align:right;">
              <span class="status-badge ${coupon.active ? "" : "status-cancelled"}">${coupon.active ? "Active" : "Inactive"}</span>
            </div>
          </div>
          <div class="admin-actions">
            <button class="btn btn-primary" type="button" data-edit-coupon="${coupon._id}">Edit</button>
            <button class="btn btn-ghost" type="button" data-delete-coupon="${coupon._id}">Delete</button>
          </div>
        </article>
      `).join("");

      couponList.querySelectorAll("[data-edit-coupon]").forEach((button) => {
        button.addEventListener("click", () => {
          const coupon = coupons.find((item) => item._id === button.dataset.editCoupon);
          if (coupon) fillCouponForm(coupon);
        });
      });

      couponList.querySelectorAll("[data-delete-coupon]").forEach((button) => {
        button.addEventListener("click", async () => {
          await JFApp.request(`/admin/coupons/${button.dataset.deleteCoupon}`, { method: "DELETE" });
          if (editingCouponId === button.dataset.deleteCoupon) resetCouponForm();
          await loadCoupons();
        });
      });
    } catch (_error) {
      couponList.innerHTML = `<div class="empty-state"><h2>Could not load coupons</h2><p>Please refresh the dashboard.</p></div>`;
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = editingId ? "Updating product..." : "Saving product...";
    status.className = "status";

    try {
      const formData = buildFormData();
      await JFApp.request(editingId ? `/admin/products/${editingId}` : "/admin/products", {
        method: editingId ? "PUT" : "POST",
        body: formData,
        headers: {}
      });

      status.textContent = editingId ? "Product updated." : "Product added.";
      status.className = "status success";
      resetForm();
      adminPage = 1;
      await loadAnalytics();
      await loadStorefrontProductOptions();
      await loadProducts();
      await loadStorefrontSettings();
      await loadOrders();
      await loadCoupons();
    } catch (error) {
      status.textContent = error.message || "Could not save product.";
      status.className = "status error";
    }
  });

  cancelEditButton.addEventListener("click", resetForm);

  storefrontForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    storefrontStatus.textContent = "Saving storefront...";
    storefrontStatus.className = "status";

    try {
      const response = await JFApp.request("/admin/storefront-settings", {
        method: "PUT",
        body: storefrontFormData(),
        headers: {}
      });
      storefrontStatus.textContent = response.message || "Storefront updated.";
      storefrontStatus.className = "status success";
      fillStorefrontForm(response.settings || {});
    } catch (error) {
      storefrontStatus.textContent = error.message || "Could not save storefront settings.";
      storefrontStatus.className = "status error";
    }
  });

  couponForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    couponStatus.textContent = editingCouponId ? "Updating coupon..." : "Saving coupon...";
    couponStatus.className = "status";

    try {
      await JFApp.request(editingCouponId ? `/admin/coupons/${editingCouponId}` : "/admin/coupons", {
        method: editingCouponId ? "PUT" : "POST",
        body: JSON.stringify(couponPayload())
      });
      couponStatus.textContent = editingCouponId ? "Coupon updated." : "Coupon created.";
      couponStatus.className = "status success";
      resetCouponForm();
      await loadCoupons();
    } catch (error) {
      couponStatus.textContent = error.message || "Could not save coupon.";
      couponStatus.className = "status error";
    }
  });

  cancelCouponEditButton.addEventListener("click", resetCouponForm);

  stockInput.addEventListener("input", () => {
    const stockQty = Number(stockInput.value || 0);
    availableCheckbox.checked = stockQty > 0;
  });

  function queueAdminProducts(resetPage = false) {
    if (resetPage) adminPage = 1;
    window.clearTimeout(adminSearchTimer);
    adminSearchTimer = window.setTimeout(loadProducts, 180);
  }

  function queueAdminOrders(resetPage = false) {
    if (resetPage) adminOrderPage = 1;
    window.clearTimeout(adminOrderSearchTimer);
    adminOrderSearchTimer = window.setTimeout(loadOrders, 180);
  }

  adminProductSearch.addEventListener("input", () => queueAdminProducts(true));
  adminCategoryFilter.addEventListener("change", () => queueAdminProducts(true));
  adminAvailabilityFilter.addEventListener("change", () => queueAdminProducts(true));
  adminProductSort.addEventListener("change", () => queueAdminProducts(true));
  adminPageSizeFilter.addEventListener("change", () => queueAdminProducts(true));
  adminOrderSearch.addEventListener("input", () => queueAdminOrders(true));
  adminOrderStatusFilter.addEventListener("change", () => queueAdminOrders(true));
  adminPaymentStatusFilter.addEventListener("change", () => queueAdminOrders(true));
  adminOrderPageSizeFilter.addEventListener("change", () => queueAdminOrders(true));

  exportProductsButton.addEventListener("click", async () => {
    try {
      exportProductsStatus.textContent = "Preparing products CSV...";
      exportProductsStatus.className = "status";
      exportProductsButton.disabled = true;
      exportProductsButton.textContent = "Exporting...";
      await downloadCsv("/admin/export/products.csv", currentAdminFilters(), "products-export.csv");
      exportProductsStatus.textContent = "Products CSV downloaded.";
      exportProductsStatus.className = "status success";
    } catch (error) {
      exportProductsStatus.textContent = error.message || "Could not export products.";
      exportProductsStatus.className = "status error";
    } finally {
      exportProductsButton.disabled = false;
      exportProductsButton.textContent = "Export Products CSV";
    }
  });

  exportOrdersButton.addEventListener("click", async () => {
    try {
      exportOrdersStatus.textContent = "Preparing orders CSV...";
      exportOrdersStatus.className = "status";
      exportOrdersButton.disabled = true;
      exportOrdersButton.textContent = "Exporting...";
      await downloadCsv("/admin/export/orders.csv", currentOrderFilters(), "orders-export.csv");
      exportOrdersStatus.textContent = "Orders CSV downloaded.";
      exportOrdersStatus.className = "status success";
    } catch (error) {
      exportOrdersStatus.textContent = error.message || "Could not export orders.";
      exportOrdersStatus.className = "status error";
    } finally {
      exportOrdersButton.disabled = false;
      exportOrdersButton.textContent = "Export Orders CSV";
    }
  });

  adminTabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setActiveAdminPanel(button.dataset.adminTab);
    });
  });

  adminPreviousPageButton.addEventListener("click", async () => {
    if (!adminPagination?.hasPreviousPage) return;
    adminPage -= 1;
    await loadProducts();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  adminNextPageButton.addEventListener("click", async () => {
    if (!adminPagination?.hasNextPage) return;
    adminPage += 1;
    await loadProducts();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  adminOrderPreviousPageButton.addEventListener("click", async () => {
    if (!adminOrderPagination?.hasPreviousPage) return;
    adminOrderPage -= 1;
    await loadOrders();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  adminOrderNextPageButton.addEventListener("click", async () => {
    if (!adminOrderPagination?.hasNextPage) return;
    adminOrderPage += 1;
    await loadOrders();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  imageUrlsInput.addEventListener("input", renderImagePreview);
  imageFileInput.addEventListener("change", () => {
    if (currentImageCount() > MAX_PRODUCT_IMAGES) {
      status.textContent = `Each product can have a maximum of ${MAX_PRODUCT_IMAGES} images.`;
      status.className = "status error";
    } else {
      status.textContent = "";
      status.className = "status";
    }
    renderImagePreview();
  });

  for (let index = 1; index <= 3; index += 1) {
    document.getElementById(`storefrontHeroImage${index}File`)?.addEventListener("change", renderStorefrontImagePreviews);
  }

  for (let index = 1; index <= 6; index += 1) {
    document.getElementById(`categoryCardImage${index}File`)?.addEventListener("change", renderStorefrontImagePreviews);
  }

  resetForm();
  resetCouponForm();
  const requestedPanel = window.location.hash.replace("#", "");
  if (["insights", "storefront", "products", "orders", "coupons"].includes(requestedPanel)) {
    setActiveAdminPanel(requestedPanel);
  } else {
    setActiveAdminPanel(activeAdminPanel);
  }
  await loadAnalytics();
  await loadStorefrontProductOptions();
  await loadStorefrontSettings();
  await loadAdminFilterOptions();
  await loadProducts();
  await loadOrders();
  await loadCoupons();
});

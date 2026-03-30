const JFApp = (() => {
  const API_BASE = window.location.protocol === "file:" ? "http://localhost:5000" : "";

  function formatCurrency(value) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function pageUrl(page) {
    return window.location.protocol === "file:" ? `http://localhost:5000/${page}` : page;
  }

  function validatePassword(value) {
    const password = String(value || "");
    if (password.length < 6) {
      return "Password must be at least 6 characters.";
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return "Password must include at least one letter and one number.";
    }
    return "";
  }

  function validateEmail(value) {
    const email = String(value || "").trim();
    if (!email) return "Email is required.";
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    return valid ? "" : "Enter a valid email address.";
  }

  function validateOtp(value) {
    const otp = String(value || "").trim();
    if (!/^\d{6}$/.test(otp)) {
      return "Enter the 6-digit OTP.";
    }
    return "";
  }

  function createOtpCountdown(button, totalSeconds, idleLabel) {
    let remaining = 0;
    let timerId = null;

    function render() {
      if (remaining > 0) {
        button.disabled = true;
        button.textContent = `Resend OTP in ${remaining}s`;
      } else {
        button.disabled = false;
        button.textContent = idleLabel;
      }
    }

    function stop() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      remaining = 0;
      render();
    }

    function start() {
      stop();
      remaining = totalSeconds;
      render();
      timerId = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          stop();
          return;
        }
        render();
      }, 1000);
    }

    render();
    return { start, stop };
  }

  function absoluteUrl(url) {
    if (/^https?:\/\//i.test(url)) return url;
    const origin = window.location.protocol === "file:" ? "http://localhost:5000" : window.location.origin;
    return new URL(url, origin).toString();
  }

  function readJSON(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  const AUTH_KEYS = ["token", "userId", "userName", "userEmail", "userMobile", "userRole"];

  function readAuthValue(key) {
    return sessionStorage.getItem(key) || "";
  }

  function getUser() {
    const token = readAuthValue("token");
    const id = readAuthValue("userId");
    if (!token || !id) return null;
    return {
      token,
      id,
      name: readAuthValue("userName"),
      email: readAuthValue("userEmail"),
      mobile: readAuthValue("userMobile"),
      role: readAuthValue("userRole") || "customer"
    };
  }

  function setUser({ token, user }) {
    sessionStorage.setItem("token", token);
    sessionStorage.setItem("userId", user._id);
    sessionStorage.setItem("userName", user.name || "");
    sessionStorage.setItem("userEmail", user.email || "");
    sessionStorage.setItem("userMobile", user.mobile || "");
    sessionStorage.setItem("userRole", user.role || "customer");
  }

  function clearUser() {
    AUTH_KEYS.forEach((key) => {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    });
  }

  function isAdmin() {
    return getUser()?.role === "admin";
  }

  function homePageForCurrentUser() {
    const user = getUser();
    if (!user) return "index.html";
    return user.role === "admin" ? "admin.html" : "user_home.html";
  }

  function storefrontPageKey() {
    const path = window.location.pathname.split("/").pop() || "index.html";
    if (path === "" || path === "index.html") return "home";
    if (path === "user_home.html") return "shop";
    if (path === "cart.html") return "cart";
    if (path === "account.html") return "account";
    if (path === "product.html") return "shop";
    return "";
  }

  function shouldRenderStorefrontChrome() {
    return ["home", "shop", "cart", "account"].includes(storefrontPageKey());
  }

  function ensureBoutiqueFooter() {
    if (!shouldRenderStorefrontChrome() || document.querySelector("[data-boutique-footer]")) return;

    const main = document.querySelector("main");
    if (!main) return;

    const footer = document.createElement("footer");
    footer.className = "boutique-footer";
    footer.setAttribute("data-boutique-footer", "true");
    footer.innerHTML = `
      <div class="container">
        <div class="boutique-footer-card">
          <div class="boutique-footer-brand">
            <div class="boutique-footer-brandline">
              <div class="boutique-brand-seal">JF</div>
              <div>
                <div class="brand-mark">Jasmitha</div>
                <div class="brand-tag">Fashions Boutique</div>
              </div>
            </div>
            <p>Welcome to Jasmitha Fashions, where festive style meets graceful everyday elegance and every piece is chosen with a boutique touch.</p>
          </div>
          <div class="boutique-footer-sections">
            <details class="boutique-footer-section">
              <summary>Quick link</summary>
              <div class="boutique-footer-links">
                <a href="${pageUrl(homePageForCurrentUser())}">Home</a>
                <a href="${pageUrl("user_home.html")}">Shop</a>
                <a href="${pageUrl("cart.html")}">Cart</a>
                <a href="${pageUrl("account.html")}">Account</a>
              </div>
            </details>
            <details class="boutique-footer-section">
              <summary>Help</summary>
              <div class="boutique-footer-links">
                <a href="${pageUrl("account.html")}">My orders</a>
                <a href="${pageUrl("account.html")}">Saved addresses</a>
                <a href="${pageUrl("login.html")}">Login help</a>
              </div>
            </details>
            <details class="boutique-footer-section">
              <summary>Discover</summary>
              <div class="boutique-footer-links">
                <a href="${pageUrl("user_home.html")}">New arrivals</a>
                <a href="${pageUrl("user_home.html")}">Festive wear</a>
                <a href="${pageUrl("user_home.html")}">Jewellery</a>
              </div>
            </details>
          </div>
          <div class="boutique-footer-meta">
            <span>Copyright © Jasmitha Fashions | 2026</span>
            <span>Designed for a graceful boutique shopping experience.</span>
          </div>
        </div>
      </div>
    `;
    main.insertAdjacentElement("afterend", footer);
  }

  function ensureMobileBottomNav() {
    if (!shouldRenderStorefrontChrome() || document.querySelector("[data-mobile-bottom-nav]")) return;

    const active = storefrontPageKey();
    const hash = window.location.hash || "";
    const homeActive = active === "home" || (active === "shop" && hash !== "#productGrid");
    const productsActive = active === "shop" && hash === "#productGrid";
    const nav = document.createElement("nav");
    nav.className = "mobile-bottom-nav";
    nav.setAttribute("data-mobile-bottom-nav", "true");
    nav.innerHTML = `
      <a class="mobile-bottom-link ${homeActive ? "active" : ""}" href="${pageUrl(homePageForCurrentUser())}">
        <span class="mobile-bottom-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5v8a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
        </span>
        <span>Home</span>
      </a>
      <a class="mobile-bottom-link ${productsActive ? "active" : ""}" href="${pageUrl("user_home.html")}#productGrid">
        <span class="mobile-bottom-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1.2 10.2a1 1 0 0 1-1 .8H8.2a1 1 0 0 1-1-.8L6 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8a3 3 0 1 1 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        </span>
        <span>Products</span>
      </a>
      <a class="mobile-bottom-link ${active === "cart" ? "active" : ""}" href="${pageUrl("cart.html")}">
        <span class="mobile-bottom-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.5h14l-1.4 11a1 1 0 0 1-1 .9H7.4a1 1 0 0 1-1-.9L5 7.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 7.5a3 3 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        </span>
        <span>Cart</span>
      </a>
      <a class="mobile-bottom-link ${active === "account" ? "active" : ""}" href="${pageUrl("account.html")}">
        <span class="mobile-bottom-icon">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 19a6.7 6.7 0 0 1 13 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        </span>
        <span>Account</span>
      </a>
    `;
    document.body.appendChild(nav);
  }

  function setupMobileBottomNavScroll() {
    if (!shouldRenderStorefrontChrome()) return;

    const nav = document.querySelector("[data-mobile-bottom-nav]");
    if (!nav || nav.dataset.scrollBound === "true") return;

    let lastY = window.scrollY;

    const updateVisibility = () => {
      if (window.innerWidth > 640) {
        nav.classList.remove("is-hidden");
        return;
      }

      const currentY = window.scrollY;
      const delta = currentY - lastY;
      const nearTop = currentY < 32;
      const nearBottom = window.innerHeight + currentY >= document.documentElement.scrollHeight - 24;

      if (nearTop) {
        nav.classList.add("is-hidden");
      } else if (nearBottom) {
        nav.classList.remove("is-hidden");
      } else if (delta > 6) {
        nav.classList.remove("is-hidden");
      } else if (delta < -6) {
        nav.classList.add("is-hidden");
      }

      lastY = currentY;
    };

    nav.dataset.scrollBound = "true";
    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility);
  }

  function authHeaders() {
    const token = getUser()?.token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  function productPrimaryImage(product) {
    if (Array.isArray(product?.images) && product.images.length) {
      return product.images[0];
    }
    return product?.image || "";
  }

  function getCart() {
    return readJSON("cart", []);
  }

  function wishlistKey() {
    const user = getUser();
    return user ? `wishlist:${user.id}` : "wishlist:guest";
  }

  function getWishlist() {
    return readJSON(wishlistKey(), []);
  }

  function saveWishlist(wishlist) {
    writeJSON(wishlistKey(), wishlist);
    updateWishlistCount();
  }

  function getWishlistCount() {
    return getWishlist().length;
  }

  function isWishlisted(productId) {
    return getWishlist().some((item) => item.id === productId);
  }

  function toggleWishlist(product) {
    const wishlist = getWishlist();
    const exists = wishlist.some((item) => item.id === product._id);
    if (exists) {
      saveWishlist(wishlist.filter((item) => item.id !== product._id));
      window.dispatchEvent(new CustomEvent("jf:wishlist-changed", { detail: { productId: product._id, saved: false } }));
      return false;
    }

      wishlist.unshift({
        id: product._id,
        name: product.name,
        price: Number(product.price) || 0,
        originalPrice: Number(product.originalPrice) || 0,
        image: productPrimaryImage(product),
        images: Array.isArray(product.images) ? product.images : [productPrimaryImage(product)].filter(Boolean),
        category: product.category || "Collection",
        size: product.size || "Free Size",
        description: product.description || "",
        available: Boolean(product.available),
      stockQty: product.stockQty
    });
    saveWishlist(wishlist);
    window.dispatchEvent(new CustomEvent("jf:wishlist-changed", { detail: { productId: product._id, saved: true } }));
    return true;
  }

  async function fetchWishlistProducts() {
    const wishlist = getWishlist();
    if (!wishlist.length) return [];
    const products = await fetchProducts(true);
    const byId = new Map(products.map((product) => [String(product._id), product]));
      return wishlist.map((item) => byId.get(String(item.id)) || {
        _id: item.id,
        name: item.name,
        price: item.price,
        originalPrice: item.originalPrice || null,
        image: item.image,
        images: item.images || [item.image].filter(Boolean),
        category: item.category,
        size: item.size,
        description: item.description,
        available: item.available,
      stockQty: item.stockQty
    });
  }

  function saveCart(cart) {
    writeJSON("cart", cart);
    updateCartCount();
  }

  function getCartCount() {
    return getCart().reduce((count, item) => count + (item.qty || 1), 0);
  }

  function getCartSubtotal() {
    return getCart().reduce((sum, item) => sum + (Number(item.price) || 0) * (item.qty || 1), 0);
  }

  function addToCart(product) {
    if (!product.available) return false;
    const cart = getCart();
    const existing = cart.find((item) => item.id === product._id);
    if (existing) {
      existing.qty += 1;
    } else {
      cart.push({
        id: product._id,
        name: product.name,
        price: Number(product.price) || 0,
        qty: 1,
        image: productPrimaryImage(product),
        category: product.category || "Collection"
      });
    }
    saveCart(cart);
    return true;
  }

  function updateQuantity(id, delta) {
    const cart = getCart()
      .map((item) => item.id === id ? { ...item, qty: item.qty + delta } : item)
      .filter((item) => item.qty > 0);
    saveCart(cart);
  }

  function removeFromCart(id) {
    saveCart(getCart().filter((item) => item.id !== id));
  }

  function updateCartCount() {
    const count = getCartCount();
    document.querySelectorAll("[data-cart-count]").forEach((node) => {
      node.textContent = count;
    });
    const statNode = document.getElementById("orderCartCount");
    if (statNode) {
      statNode.textContent = count;
    }
  }

  function updateWishlistCount() {
    const count = getWishlistCount();
    document.querySelectorAll("[data-wishlist-count]").forEach((node) => {
      node.textContent = count;
    });
    const statNode = document.getElementById("wishlistCountValue");
    if (statNode) {
      statNode.textContent = count;
    }
  }

  function syncHeader() {
    const user = getUser();
    document.querySelectorAll("[data-auth-only]").forEach((node) => node.classList.toggle("hidden", !user));
    document.querySelectorAll("[data-guest-only]").forEach((node) => node.classList.toggle("hidden", Boolean(user)));
    document.querySelectorAll("[data-admin-only]").forEach((node) => node.classList.toggle("hidden", !isAdmin()));
    document.querySelectorAll("[data-session-link]").forEach((node) => {
      const target = node.getAttribute("data-session-link");
      node.setAttribute("href", pageUrl(user ? target : "login.html"));
    });
    document.querySelectorAll("[data-home-link]").forEach((node) => {
      node.setAttribute("href", pageUrl(homePageForCurrentUser()));
    });
    document.querySelectorAll("[data-user-name]").forEach((node) => {
      node.textContent = user?.name ? user.name.split(" ")[0] : "Guest";
    });
    updateCartCount();
    updateWishlistCount();
    ensureBoutiqueFooter();
    ensureMobileBottomNav();
    setupMobileBottomNavScroll();
  }

  function requireAuth(redirect = "login.html") {
    const user = getUser();
    if (!user) {
      window.location.href = pageUrl(redirect);
      return null;
    }
    return user;
  }

  function requireAdmin(redirect = "login.html") {
    const user = requireAuth(redirect);
    if (!user) return null;
    if (user.role !== "admin") {
      window.location.href = pageUrl("user_home.html");
      return null;
    }
    return user;
  }

  async function request(path, options = {}) {
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    const headers = {
      ...authHeaders(),
      ...(options.headers || {})
    };

    if (!isFormData && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers
      });
    } catch (error) {
      throw new Error("Cannot reach the server. Make sure the backend is running and open the site from http://localhost:5000");
    }

    const text = await response.text();
    let data = text;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error("Authentication required. Please login again.");
      }
      if (response.status === 403) {
        throw new Error("You do not have permission to perform this action.");
      }
      throw new Error(typeof data === "string" ? data : data?.message || "Request failed");
    }

    return data;
  }

  async function fetchProducts(includeUnavailable = false) {
    const suffix = includeUnavailable ? "?includeUnavailable=true" : "";
    const data = await request(`/products${suffix}`, { method: "GET" });
    return Array.isArray(data) ? data : [];
  }

  async function fetchProductCatalog(options = {}) {
    const params = new URLSearchParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") return;
      params.set(key, value);
    });
    const suffix = params.toString() ? `?${params.toString()}` : "";
    const data = await request(`/products${suffix}`, { method: "GET" });
    if (Array.isArray(data)) {
      const page = Number(options.page || 1);
      const limit = Number(options.limit || data.length || 12);
      return {
        items: data,
        pagination: {
          page,
          limit,
          totalItems: data.length,
          totalPages: 1,
          hasPreviousPage: false,
          hasNextPage: false
        }
      };
    }
    return data;
  }

  async function fetchProductFilterOptions(includeUnavailable = false) {
    const suffix = includeUnavailable ? "?includeUnavailable=true" : "";
    return request(`/products/filter-options${suffix}`, { method: "GET" });
  }

  async function fetchAdminProducts(options = {}) {
    const params = new URLSearchParams();
    Object.entries(options).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") return;
      params.set(key, value);
    });
    const suffix = params.toString() ? `?${params.toString()}` : "";
    const data = await request(`/admin/products${suffix}`, { method: "GET" });
    if (Array.isArray(data)) {
      const page = Number(options.page || 1);
      const limit = Number(options.limit || data.length || 10);
      return {
        items: data,
        pagination: {
          page,
          limit,
          totalItems: data.length,
          totalPages: 1,
          hasPreviousPage: false,
          hasNextPage: false
        }
      };
    }
    return data;
  }

  async function fetchProductById(productId) {
    const products = await fetchProducts(true);
    return products.find((product) => String(product._id) === String(productId)) || null;
  }

  function isOnSale(product) {
    return Number(product.originalPrice) > Number(product.price);
  }

  function formatDate(value) {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(new Date(value));
  }

  function statusClass(status) {
    const normalized = String(status || "").toLowerCase();
    if (normalized === "delivered") return "status-delivered";
    if (normalized === "cancelled") return "status-cancelled";
    return "";
  }

  function paymentStatusClass(status) {
    const normalized = String(status || "").toLowerCase();
    if (normalized === "paid") return "status-delivered";
    if (normalized === "failed") return "status-cancelled";
    return "";
  }

  async function loadScript(url) {
    const source = absoluteUrl(url);
    const existing = document.querySelector(`script[data-dynamic-script="${source}"]`);
    if (existing) return;

    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = source;
      script.async = true;
      script.dataset.dynamicScript = source;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Could not load required payment script."));
      document.head.appendChild(script);
    });
  }

  function filterProducts(products, filters) {
    const search = (filters.search || "").trim().toLowerCase();
    const category = (filters.category || "").trim().toLowerCase();
    const size = (filters.size || "").trim().toLowerCase();
    const maxPrice = Number(filters.maxPrice) || Infinity;

    return products.filter((product) => {
      const haystack = [product.name, product.description, product.category].join(" ").toLowerCase();
      return (!search || haystack.includes(search))
        && (!category || (product.category || "").toLowerCase() === category)
        && (!size || (product.size || "").toLowerCase() === size)
        && Number(product.price) <= maxPrice;
    });
  }

  function sortProducts(products, sortBy = "featured") {
    const list = [...products];

    if (sortBy === "price-asc") {
      return list.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    }
    if (sortBy === "price-desc") {
      return list.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    }
    if (sortBy === "newest") {
      return list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    if (sortBy === "rating") {
      return list.sort((a, b) => {
        const ratingDiff = Number(b.averageRating || 0) - Number(a.averageRating || 0);
        if (ratingDiff !== 0) return ratingDiff;
        return Number(b.reviewCount || 0) - Number(a.reviewCount || 0);
      });
    }
    if (sortBy === "name") {
      return list.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    }

    return list.sort((a, b) => {
      const featuredDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
      if (featuredDiff !== 0) return featuredDiff;
      const saleDiff = Number(Boolean(isOnSale(b))) - Number(Boolean(isOnSale(a)));
      if (saleDiff !== 0) return saleDiff;
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }

  function activeFilterChips(filters) {
    const chips = [];
    if (filters.search) chips.push(`Search: ${filters.search}`);
    if (filters.category) chips.push(`Category: ${filters.category}`);
    if (filters.size) chips.push(`Size: ${filters.size}`);
    if (filters.maxPrice) chips.push(`Up to: ${formatCurrency(filters.maxPrice)}`);
    if (filters.sort && filters.sort !== "featured") {
      const labels = {
        "price-asc": "Price: Low to High",
        "price-desc": "Price: High to Low",
        newest: "Newest",
        rating: "Top Rated",
        name: "Name A-Z"
      };
      chips.push(`Sort: ${labels[filters.sort] || filters.sort}`);
    }
    return chips;
  }

  function renderPrice(product) {
    if (isOnSale(product)) {
      return `
        <div class="price-block">
          <span class="price price-sale">${formatCurrency(product.price)}</span>
          <span class="price-old">${formatCurrency(product.originalPrice)}</span>
        </div>
      `;
    }

    return `<span class="price">${formatCurrency(product.price)}</span>`;
  }

  function stockLabel(product) {
    if (product.stockQty === undefined || product.stockQty === null) {
      return product.available ? '<span class="chip">In stock</span>' : '<span class="chip chip-muted">Unavailable</span>';
    }
    const qty = Number(product.stockQty ?? 0);
    if (qty <= 0) return '<span class="chip chip-muted">Sold Out</span>';
    if (qty <= 3) return `<span class="chip chip-stock-low">Only ${qty} left</span>`;
    return `<span class="chip">${qty} in stock</span>`;
  }

  function renderRatingSummary(product) {
    const average = Number(product.averageRating || 0);
    const count = Number(product.reviewCount || 0);
    if (!count) {
      return `<span class="rating-summary">No reviews yet</span>`;
    }
    return `<span class="rating-summary">${average.toFixed(1)} / 5 rating &bull; ${count} review${count === 1 ? "" : "s"}</span>`;
  }

  function renderProducts(container, products, emptyMessage = "No products match this selection yet.") {
    if (!container) return;
    if (!products.length) {
      container.innerHTML = `<div class="empty-state"><h2>Nothing matched</h2><p>${emptyMessage}</p></div>`;
      return;
    }

    container.innerHTML = products.map((product) => `
      <article class="product-card ${isOnSale(product) ? "sale-card" : ""}" data-open-product="${product._id}">
        <img src="${productPrimaryImage(product)}" alt="${product.name}">
        <div class="product-body">
          <div class="product-topline">
            <div>
              <h3 class="product-title">${product.name}</h3>
              <p class="product-meta">${product.category || "Signature collection"}</p>
            </div>
            ${renderPrice(product)}
          </div>
          <div class="chip-row">
            ${isOnSale(product) ? '<span class="chip chip-sale">Sale</span>' : '<span class="chip">Curated</span>'}
            <span class="chip">${product.size || "Free Size"}</span>
            ${stockLabel(product)}
            ${product.available ? "" : '<span class="chip chip-muted">Unavailable</span>'}
          </div>
          <div class="rating-row">${renderRatingSummary(product)}</div>
          <p class="product-meta">${product.description || "Designed for festive dressing and special days."}</p>
          <div class="product-actions">
            <a class="btn btn-secondary" href="${pageUrl(`product.html?id=${product._id}`)}">View Details</a>
            <button class="btn btn-ghost" data-wishlist-product="${product._id}" type="button">
              ${isWishlisted(product._id) ? "Saved" : "Save"}
            </button>
            <button class="btn ${product.available && (product.stockQty === undefined || product.stockQty === null || Number(product.stockQty) > 0) ? "btn-primary" : "btn-secondary"}" data-add-product="${product._id}" ${product.available && (product.stockQty === undefined || product.stockQty === null || Number(product.stockQty) > 0) ? "" : "disabled"}>
              ${product.available && (product.stockQty === undefined || product.stockQty === null || Number(product.stockQty) > 0) ? "Add to Cart" : "Sold Out"}
            </button>
          </div>
        </div>
      </article>
    `).join("");

    container.querySelectorAll("[data-add-product]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!getUser()) {
          window.location.href = pageUrl("login.html");
          return;
        }
        const product = products.find((item) => item._id === button.dataset.addProduct);
        if (!addToCart(product)) return;
        button.textContent = "Added";
        setTimeout(() => {
          button.textContent = "Add to Cart";
        }, 1000);
      });
    });

    container.querySelectorAll("[data-wishlist-product]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!getUser()) {
          window.location.href = pageUrl("login.html");
          return;
        }
        const product = products.find((item) => item._id === button.dataset.wishlistProduct);
        const saved = toggleWishlist(product);
        button.textContent = saved ? "Saved" : "Save";
      });
    });

    container.querySelectorAll("[data-open-product]").forEach((card) => {
      card.addEventListener("click", (event) => {
        if (event.target.closest("button, a")) return;
        window.location.href = pageUrl(`product.html?id=${card.dataset.openProduct}`);
      });
    });
  }

  document.addEventListener("DOMContentLoaded", syncHeader);

  return {
    formatCurrency,
    getUser,
    setUser,
    clearUser,
    isAdmin,
    homePageForCurrentUser,
    validatePassword,
    validateEmail,
    validateOtp,
    createOtpCountdown,
    getCart,
    saveCart,
    getCartCount,
    getCartSubtotal,
    getWishlist,
    saveWishlist,
    getWishlistCount,
    isWishlisted,
    toggleWishlist,
    fetchWishlistProducts,
    addToCart,
    updateQuantity,
    removeFromCart,
    updateCartCount,
    updateWishlistCount,
    syncHeader,
    requireAuth,
    requireAdmin,
    request,
    fetchProducts,
    fetchProductCatalog,
    fetchProductFilterOptions,
    fetchAdminProducts,
    fetchProductById,
    filterProducts,
    sortProducts,
    activeFilterChips,
    renderProducts,
    isOnSale,
    renderRatingSummary,
    authHeaders,
    pageUrl,
    formatDate,
    statusClass,
    paymentStatusClass,
    loadScript,
    productPrimaryImage
  };
})();

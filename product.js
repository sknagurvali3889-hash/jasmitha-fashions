document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("productDetail");
  const reviewsContainer = document.getElementById("productReviews");
  const relatedProductsContainer = document.getElementById("relatedProducts");
  const mobileMenuToggle = document.getElementById("mobileMenuToggle");
  const mobileDrawer = document.getElementById("mobileDrawer");
  const mobileDrawerClose = document.getElementById("mobileDrawerClose");
  const whatsappLink = document.getElementById("productWhatsappLink");
  const mobileStickyAction = document.getElementById("mobileStickyAction");
  const mobileStickyName = document.getElementById("mobileStickyName");
  const mobileStickyAddToCart = document.getElementById("mobileStickyAddToCart");
  const params = new URLSearchParams(window.location.search);
  const productId = params.get("id");

  if (!productId) {
    container.innerHTML = `<div class="empty-state"><h2>Product not found</h2><p>This product link is missing an item id.</p></div>`;
    return;
  }

  const product = await JFApp.fetchProductById(productId);
  if (!product) {
    container.innerHTML = `<div class="empty-state"><h2>Product not found</h2><p>This product may have been removed or is no longer available.</p></div>`;
    return;
  }

  const gallery = Array.isArray(product.images) && product.images.length
    ? product.images
    : [JFApp.productPrimaryImage(product)].filter(Boolean);
  const inStock = product.available && (product.stockQty === undefined || product.stockQty === null || Number(product.stockQty) > 0);

  mobileStickyName.textContent = product.name;
  if (whatsappLink) {
    const shareText = encodeURIComponent(`Check this out on Jasmitha Fashions: ${product.name} - ${window.location.href}`);
    whatsappLink.href = `https://wa.me/?text=${shareText}`;
  }

  function toggleDrawer(forceOpen) {
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : mobileDrawer.classList.contains("hidden");
    mobileDrawer.classList.toggle("hidden", !shouldOpen);
    document.body.classList.toggle("drawer-open", shouldOpen);
  }

  mobileMenuToggle?.addEventListener("click", () => toggleDrawer(true));
  mobileDrawerClose?.addEventListener("click", () => toggleDrawer(false));
  mobileDrawer?.addEventListener("click", (event) => {
    if (event.target === mobileDrawer) {
      toggleDrawer(false);
    }
  });

  function renderStars(rating) {
    const rounded = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return "&#9733;".repeat(rounded) + "&#9734;".repeat(5 - rounded);
  }

  async function reviewAccess() {
    const currentUser = JFApp.getUser();
    if (!currentUser) {
      return {
        canReview: false,
        message: "Login after purchase to write a review."
      };
    }

    if (currentUser.role === "admin") {
      return {
        canReview: false,
        message: "Admin accounts cannot post customer reviews."
      };
    }

    try {
      const orders = await JFApp.request("/orders/my", { method: "GET" });
      const hasPurchased = Array.isArray(orders) && orders.some((order) =>
        order.status !== "Cancelled"
        && Array.isArray(order.items)
        && order.items.some((item) => String(item.productId) === String(product._id))
      );

      return hasPurchased
        ? { canReview: true, message: "" }
        : {
            canReview: false,
            message: "Only customers who bought this product can write a review."
          };
    } catch (_error) {
      return {
        canReview: false,
        message: "We could not confirm your purchase history right now."
      };
    }
  }

  async function loadReviews() {
    try {
      const access = await reviewAccess();
      const data = await JFApp.request(`/products/${product._id}/reviews`, { method: "GET" });
      reviewsContainer.innerHTML = `
        <article class="account-card review-summary-card">
          <div class="section-head">
            <div>
              <span class="section-kicker">Customer reviews</span>
              <h2>Ratings and reviews</h2>
            </div>
            <div style="text-align:right;">
              <div class="review-score">${data.reviewCount ? data.averageRating.toFixed(1) : "New"}</div>
              <div class="rating-summary">${data.reviewCount ? `${renderStars(data.averageRating)} &bull; ${data.reviewCount} review${data.reviewCount === 1 ? "" : "s"}` : "Be the first to review this piece"}</div>
            </div>
          </div>
          <form id="reviewForm" class="form-grid">
            <select class="select" id="reviewRating">
              <option value="5">5 - Loved it</option>
              <option value="4">4 - Very good</option>
              <option value="3">3 - Good</option>
              <option value="2">2 - Okay</option>
              <option value="1">1 - Needs work</option>
            </select>
            <input class="input" id="reviewTitle" type="text" maxlength="80" placeholder="Review title (optional)">
            <textarea class="textarea" id="reviewComment" placeholder="Share fit, quality, styling, or delivery experience." required></textarea>
            <button class="btn btn-primary" type="submit">Save Review</button>
            <div id="reviewStatus" class="status"></div>
          </form>
          <div class="review-list">
            ${data.reviews.length ? data.reviews.map((review) => `
              <article class="review-card">
                <div class="review-head">
                  <div>
                    <h3>${review.title || "Customer review"}</h3>
                    <p class="product-meta">${review.userName} &bull; ${JFApp.formatDate(review.createdAt)}</p>
                  </div>
                  <div class="review-rating">${renderStars(review.rating)} <span>${Number(review.rating).toFixed(1)}</span></div>
                </div>
                <p class="review-copy">${review.comment}</p>
              </article>
            `).join("") : `<div class="empty-state"><h2>No reviews yet</h2><p>The first customer review for this product will appear here.</p></div>`}
          </div>
        </article>
      `;

      const reviewForm = document.getElementById("reviewForm");
      const reviewStatus = document.getElementById("reviewStatus");
      if (!access.canReview) {
        reviewForm.classList.add("hidden");
        reviewStatus.textContent = access.message;
        reviewStatus.className = "status";
      } else {
        reviewForm.addEventListener("submit", async (event) => {
          event.preventDefault();
          reviewStatus.textContent = "Saving your review...";
          reviewStatus.className = "status";

          try {
            await JFApp.request(`/products/${product._id}/reviews`, {
              method: "POST",
              body: JSON.stringify({
                rating: document.getElementById("reviewRating").value,
                title: document.getElementById("reviewTitle").value.trim(),
                comment: document.getElementById("reviewComment").value.trim()
              })
            });
            reviewStatus.textContent = "Review saved.";
            reviewStatus.className = "status success";
            await loadReviews();
          } catch (error) {
            reviewStatus.textContent = error.message || "Could not save your review.";
            reviewStatus.className = "status error";
          }
        });
      }
    } catch (_error) {
      reviewsContainer.innerHTML = `<article class="account-card"><div class="empty-state"><h2>Could not load reviews</h2><p>Please refresh this page in a moment.</p></div></article>`;
    }
  }

  async function loadRelatedProducts() {
    try {
      const products = await JFApp.fetchProducts(true);
      const related = products
        .filter((item) => String(item._id) !== String(product._id))
        .filter((item) => !product.category || item.category === product.category)
        .slice(0, 4);

      if (!related.length) {
        relatedProductsContainer.innerHTML = "";
        return;
      }

      relatedProductsContainer.innerHTML = `
        <div class="section-head">
          <div>
            <span class="section-kicker">Related products</span>
            <h2 class="section-heading">You may also like</h2>
          </div>
        </div>
        <div class="product-grid"></div>
      `;
      const grid = relatedProductsContainer.querySelector(".product-grid");
      JFApp.renderProducts(grid, related, "No related products yet.");
    } catch (_error) {
      relatedProductsContainer.innerHTML = "";
    }
  }

  container.innerHTML = `
    <article class="product-detail-media">
      <img id="productMainImage" src="${gallery[0]}" alt="${product.name}">
      ${gallery.length > 1 ? `
        <div class="product-thumb-grid">
          ${gallery.map((imageUrl, index) => `
            <button class="product-thumb ${index === 0 ? "is-active" : ""}" type="button" data-product-thumb="${index}">
              <img src="${imageUrl}" alt="${product.name} view ${index + 1}">
            </button>
          `).join("")}
        </div>
      ` : ""}
    </article>
    <article class="product-detail-info">
      <span class="section-kicker">${product.category || "Collection"}</span>
      <h2 class="section-heading" style="margin-top:14px;">${product.name}</h2>
      <div class="chip-row">
        <span class="chip">${product.size || "Free Size"}</span>
        ${JFApp.isOnSale(product) ? '<span class="chip chip-sale">Sale</span>' : '<span class="chip">Curated</span>'}
        ${product.stockQty !== undefined && product.stockQty !== null ? (Number(product.stockQty) > 0 ? `<span class="chip">${product.stockQty} in stock</span>` : '<span class="chip chip-muted">Sold Out</span>') : ""}
        <span class="chip">${gallery.length} image${gallery.length === 1 ? "" : "s"}</span>
      </div>
      <p class="rating-summary" style="margin:0 0 16px;">${JFApp.renderRatingSummary(product)}</p>
      <div class="detail-price">
        <span class="price">${JFApp.formatCurrency(product.price)}</span>
        ${JFApp.isOnSale(product) ? `<span class="price-old">${JFApp.formatCurrency(product.originalPrice)}</span>` : ""}
      </div>
      <p class="detail-description">${product.description || "Designed for festive dressing, gifting, and special moments."}</p>
      <div class="product-actions" style="margin-top:24px;">
        <button id="detailWishlistButton" class="btn btn-ghost" type="button">
          ${JFApp.isWishlisted(product._id) ? "Saved to Wishlist" : "Save to Wishlist"}
        </button>
        <button id="detailAddToCart" class="btn ${inStock ? "btn-primary" : "btn-secondary"}" type="button" ${inStock ? "" : "disabled"}>
          ${inStock ? "Add to Cart" : "Sold Out"}
        </button>
        <a class="btn btn-secondary" href="${JFApp.pageUrl("products.html")}">Back to Products</a>
      </div>
      <div class="product-service-strip">
        <article class="service-chip-card"><strong>Free Shipping</strong><span>On selected festive edits</span></article>
        <article class="service-chip-card"><strong>Customer Support</strong><span>Quick help for every order</span></article>
        <article class="service-chip-card"><strong>Easy Returns</strong><span>Simple support if something feels off</span></article>
      </div>
      <div class="promo-strip">
        <strong>Style more, save more.</strong>
        <span>Use your wishlist and offers to plan festive shopping beautifully.</span>
      </div>
      <div class="detail-accordion-list">
        <details class="detail-accordion" open>
          <summary>Description</summary>
          <div class="detail-accordion-body">${product.description || "Designed for festive dressing, gifting, and special moments."}</div>
        </details>
        <details class="detail-accordion">
          <summary>Return & Exchange</summary>
          <div class="detail-accordion-body">Contact support within 7 days if you receive a damaged or incorrect item and we will help with the next step.</div>
        </details>
        <details class="detail-accordion">
          <summary>Shipping & Delivery</summary>
          <div class="detail-accordion-body">Orders are prepared carefully and shared with delivery updates after confirmation. Delivery timing can vary by location.</div>
        </details>
      </div>
      <div id="detailStatus" class="status"></div>
    </article>
  `;

  const addButton = document.getElementById("detailAddToCart");
  const wishlistButton = document.getElementById("detailWishlistButton");
  const status = document.getElementById("detailStatus");
  const mainImage = document.getElementById("productMainImage");

  function addCurrentProductToCart() {
    if (!JFApp.getUser()) {
      window.location.href = JFApp.pageUrl("login.html");
      return;
    }

    if (JFApp.addToCart(product)) {
      status.textContent = "Added to cart.";
      status.className = "status success";
    } else {
      status.textContent = "This product is unavailable.";
      status.className = "status error";
    }
  }

  container.querySelectorAll("[data-product-thumb]").forEach((button) => {
    button.addEventListener("click", () => {
      const imageUrl = gallery[Number(button.dataset.productThumb)];
      if (!imageUrl) return;
      mainImage.src = imageUrl;
      container.querySelectorAll("[data-product-thumb]").forEach((node) => node.classList.remove("is-active"));
      button.classList.add("is-active");
    });
  });

  wishlistButton?.addEventListener("click", () => {
    if (!JFApp.getUser()) {
      window.location.href = JFApp.pageUrl("login.html");
      return;
    }

    const saved = JFApp.toggleWishlist(product);
    wishlistButton.textContent = saved ? "Saved to Wishlist" : "Save to Wishlist";
    status.textContent = saved ? "Added to wishlist." : "Removed from wishlist.";
    status.className = "status success";
  });

  addButton?.addEventListener("click", addCurrentProductToCart);
  mobileStickyAddToCart?.addEventListener("click", addCurrentProductToCart);

  function syncStickyBar() {
    if (!mobileStickyAction) return;
    const shouldShow = window.innerWidth <= 640;
    mobileStickyAction.classList.toggle("hidden", !shouldShow);
  }

  syncStickyBar();
  window.addEventListener("resize", syncStickyBar);

  await loadReviews();
  await loadRelatedProducts();
});

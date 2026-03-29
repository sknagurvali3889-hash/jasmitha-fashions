document.addEventListener("DOMContentLoaded", () => {
  const user = JFApp.requireAuth();
  if (!user) return;

  const cartList = document.getElementById("cartList");
  const subtotalValue = document.getElementById("subtotalValue");
  const discountValue = document.getElementById("discountValue");
  const totalValue = document.getElementById("totalValue");
  const checkoutForm = document.getElementById("checkoutForm");
  const checkoutStatus = document.getElementById("checkoutStatus");
  const paymentMethodInput = document.getElementById("checkoutPaymentMethod");
  const paymentMethodHint = document.getElementById("paymentMethodHint");
  const checkoutButton = document.getElementById("checkoutButton");
  const savedAddressList = document.getElementById("savedAddressList");
  const savedAddressHint = document.getElementById("savedAddressHint");
  const couponCodeInput = document.getElementById("couponCodeInput");
  const applyCouponButton = document.getElementById("applyCouponButton");
  const removeCouponButton = document.getElementById("removeCouponButton");
  const couponStatus = document.getElementById("couponStatus");
  let appliedCoupon = null;

  document.getElementById("checkoutName").value = user.name || "";
  document.getElementById("checkoutMobile").value = user.mobile || "";

  function applyAddress(address) {
    document.getElementById("checkoutName").value = address.fullName || "";
    document.getElementById("checkoutMobile").value = address.mobile || "";
    document.getElementById("checkoutLine1").value = address.line1 || "";
    document.getElementById("checkoutCity").value = address.city || "";
    document.getElementById("checkoutState").value = address.state || "";
    document.getElementById("checkoutPostalCode").value = address.postalCode || "";
  }

  function currentShippingAddress() {
    return {
      fullName: document.getElementById("checkoutName").value.trim(),
      mobile: document.getElementById("checkoutMobile").value.trim(),
      line1: document.getElementById("checkoutLine1").value.trim(),
      city: document.getElementById("checkoutCity").value.trim(),
      state: document.getElementById("checkoutState").value.trim(),
      postalCode: document.getElementById("checkoutPostalCode").value.trim()
    };
  }

  function updateCheckoutButtonLabel() {
    checkoutButton.textContent = paymentMethodInput.value === "Online Payment" ? "Coming Soon" : "Place Order";
    paymentMethodHint.textContent = paymentMethodInput.value === "Online Payment"
      ? "Online payment will be connected later. Please select Cash on Delivery for checkout right now."
      : "Cash on Delivery is live now. Online payment will be connected in the next step.";
  }

  function renderTotals() {
    const subtotal = JFApp.getCartSubtotal();
    const discount = Number(appliedCoupon?.discount || 0);
    subtotalValue.textContent = JFApp.formatCurrency(subtotal);
    discountValue.textContent = `- ${JFApp.formatCurrency(discount)}`;
    totalValue.textContent = JFApp.formatCurrency(Math.max(0, subtotal - discount));
    removeCouponButton.classList.toggle("hidden", !appliedCoupon);
  }

  function renderCart() {
    const cart = JFApp.getCart();
    renderTotals();

    if (!cart.length) {
      cartList.innerHTML = `<div class="empty-state"><h2>Your cart is empty</h2><p>Add a few boutique pieces and they will appear here.</p><div class="split-actions"><a class="btn btn-primary" href="user_home.html">Browse Products</a></div></div>`;
      return;
    }

    cartList.innerHTML = cart.map((item) => `
      <article class="cart-item">
        <img src="${item.image}" alt="${item.name}">
        <div>
          <h3>${item.name}</h3>
          <p class="product-meta">${item.category || "Collection piece"}</p>
          <p class="price">${JFApp.formatCurrency(item.price)}</p>
          <div class="cart-actions">
            <div class="cart-qty">
              <button class="qty-button" data-qty-action="decrease" data-id="${item.id}" type="button">-</button>
              <span>${item.qty}</span>
              <button class="qty-button" data-qty-action="increase" data-id="${item.id}" type="button">+</button>
            </div>
            <button class="btn btn-ghost" data-remove-id="${item.id}" type="button">Remove</button>
          </div>
        </div>
        <strong class="price">${JFApp.formatCurrency(item.price * item.qty)}</strong>
      </article>
    `).join("");

    cartList.querySelectorAll("[data-qty-action]").forEach((button) => {
      button.addEventListener("click", () => {
        JFApp.updateQuantity(button.dataset.id, button.dataset.qtyAction === "increase" ? 1 : -1);
        if (appliedCoupon) {
          appliedCoupon = null;
          couponStatus.textContent = "Coupon removed because cart items changed. Apply it again if you still want to use it.";
          couponStatus.className = "status";
        }
        renderCart();
      });
    });

    cartList.querySelectorAll("[data-remove-id]").forEach((button) => {
      button.addEventListener("click", () => {
        JFApp.removeFromCart(button.dataset.removeId);
        if (appliedCoupon) {
          appliedCoupon = null;
          couponStatus.textContent = "Coupon removed because cart items changed. Apply it again if you still want to use it.";
          couponStatus.className = "status";
        }
        renderCart();
      });
    });
  }

  async function loadSavedAddresses() {
    try {
      const data = await JFApp.request(`/users/${user.id}/addresses`, { method: "GET" });
      const addresses = Array.isArray(data.addresses) ? data.addresses : [];

      if (!addresses.length) {
        savedAddressHint.textContent = "You do not have any saved addresses yet. Add one in your account page to reuse it here.";
        savedAddressList.innerHTML = `<a class="btn btn-secondary" href="${JFApp.pageUrl("account.html")}">Open Address Book</a>`;
        return;
      }

      const defaultAddress = addresses.find((address) => address.isDefault) || addresses[0];
      if (!document.getElementById("checkoutLine1").value.trim()) {
        applyAddress(defaultAddress);
      }

      savedAddressHint.textContent = "Pick a saved address to fill the checkout form instantly.";
      savedAddressList.innerHTML = addresses.map((address) => `
        <button class="btn ${address.isDefault ? "btn-primary" : "btn-secondary"}" type="button" data-address-id="${address._id}">
          ${address.label || "Address"}${address.isDefault ? " (Default)" : ""}
        </button>
      `).join("");

      savedAddressList.querySelectorAll("[data-address-id]").forEach((button) => {
        button.addEventListener("click", () => {
          const address = addresses.find((item) => item._id === button.dataset.addressId);
          if (!address) return;
          applyAddress(address);
          checkoutStatus.textContent = `${address.label || "Saved address"} applied to checkout.`;
          checkoutStatus.className = "status success";
        });
      });
    } catch (_error) {
      savedAddressHint.textContent = "Could not load saved addresses right now.";
      savedAddressList.innerHTML = "";
    }
  }

  async function placeCashOnDeliveryOrder() {
    await JFApp.request("/orders", {
      method: "POST",
      body: JSON.stringify({
        items: JFApp.getCart(),
        paymentMethod: paymentMethodInput.value,
        shippingAddress: currentShippingAddress(),
        couponCode: appliedCoupon?.coupon?.code || ""
      })
    });
  }

  checkoutForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const selectedPaymentMethod = paymentMethodInput.value;
    if (!JFApp.getCart().length) {
      checkoutStatus.textContent = "Your cart is empty.";
      checkoutStatus.className = "status error";
      return;
    }

    if (selectedPaymentMethod === "Online Payment") {
      checkoutStatus.textContent = "Online payment is listed for now, but it is not connected yet. Please choose Cash on Delivery.";
      checkoutStatus.className = "status error";
      return;
    }

    checkoutStatus.textContent = "Placing your order...";
    checkoutStatus.className = "status";
    checkoutButton.disabled = true;

    try {
      await placeCashOnDeliveryOrder();

      JFApp.saveCart([]);
      renderCart();
      checkoutForm.reset();
      document.getElementById("checkoutName").value = user.name || "";
      document.getElementById("checkoutMobile").value = user.mobile || "";
      paymentMethodInput.value = "Cash on Delivery";
      updateCheckoutButtonLabel();
      checkoutStatus.textContent = "Order placed successfully. You can track it from your account page.";
      checkoutStatus.className = "status success";
      appliedCoupon = null;
      couponCodeInput.value = "";
      couponStatus.textContent = "";
      renderTotals();
    } catch (error) {
      checkoutStatus.textContent = error.message || "Could not place order.";
      checkoutStatus.className = "status error";
    } finally {
      checkoutButton.disabled = false;
    }
  });

  document.getElementById("clearCartButton").addEventListener("click", () => {
    JFApp.saveCart([]);
    appliedCoupon = null;
    couponCodeInput.value = "";
    couponStatus.textContent = "";
    renderCart();
  });

  applyCouponButton.addEventListener("click", async () => {
    if (!JFApp.getCart().length) {
      couponStatus.textContent = "Add products to cart before applying a coupon.";
      couponStatus.className = "status error";
      return;
    }

    couponStatus.textContent = "Checking coupon...";
    couponStatus.className = "status";

    try {
      const data = await JFApp.request("/coupons/validate", {
        method: "POST",
        body: JSON.stringify({
          couponCode: couponCodeInput.value.trim(),
          items: JFApp.getCart()
        })
      });
      appliedCoupon = data;
      couponCodeInput.value = data.coupon.code;
      couponStatus.textContent = `${data.coupon.code} applied. You saved ${JFApp.formatCurrency(data.discount)}.`;
      couponStatus.className = "status success";
      renderTotals();
    } catch (error) {
      appliedCoupon = null;
      renderTotals();
      couponStatus.textContent = error.message || "Could not apply coupon.";
      couponStatus.className = "status error";
    }
  });

  removeCouponButton.addEventListener("click", () => {
    appliedCoupon = null;
    couponCodeInput.value = "";
    couponStatus.textContent = "Coupon removed.";
    couponStatus.className = "status";
    renderTotals();
  });

  paymentMethodInput.addEventListener("change", updateCheckoutButtonLabel);

  (() => {
    paymentMethodInput.value = "Cash on Delivery";
    updateCheckoutButtonLabel();
    renderCart();
    loadSavedAddresses();
  })();
});

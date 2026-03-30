document.addEventListener("DOMContentLoaded", () => {
  const user = JFApp.requireAuth();
  if (!user) return;
  let pendingVerificationId = null;
  let editingAddressId = null;
  const orderHistory = document.getElementById("orderHistory");
  const wishlistGrid = document.getElementById("wishlistGrid");
  const addressList = document.getElementById("addressList");

  document.getElementById("accountName").value = user.name || "";
  document.getElementById("accountEmail").value = user.email || "";
  document.getElementById("accountMobile").value = user.mobile || "";
  document.getElementById("orderCartCount").textContent = JFApp.getCartCount();
  document.getElementById("wishlistCountValue").textContent = JFApp.getWishlistCount();

  document.getElementById("logoutButton").addEventListener("click", () => {
    JFApp.clearUser();
    window.location.href = JFApp.pageUrl("login.html");
  });

  document.getElementById("accountMobileLogoutButton").addEventListener("click", () => {
    JFApp.clearUser();
    window.location.href = JFApp.pageUrl("login.html");
  });

  const accountForm = document.getElementById("accountForm");
  const otpForm = document.getElementById("accountOtpForm");
  const otpHint = document.getElementById("accountOtpHint");
  const status = document.getElementById("accountStatus");
  const resendAccountOtpButton = document.getElementById("resendAccountOtp");
  const addressForm = document.getElementById("addressForm");
  const addressStatus = document.getElementById("addressStatus");
  const addressSubmitButton = document.getElementById("addressSubmitButton");
  const cancelAddressEditButton = document.getElementById("cancelAddressEdit");
  const accountOtpTimer = JFApp.createOtpCountdown(resendAccountOtpButton, 30, "Resend OTP");

  function profilePayload() {
    return {
      name: document.getElementById("accountName").value.trim(),
      email: document.getElementById("accountEmail").value.trim(),
      mobile: document.getElementById("accountMobile").value.trim()
    };
  }

  async function requestProfileOtp() {
    const payload = profilePayload();
    if (!payload.name) {
      throw new Error("Full name is required.");
    }
    const emailError = JFApp.validateEmail(payload.email);
    if (emailError) {
      throw new Error(emailError);
    }
    if (!payload.mobile || payload.mobile.replace(/\D/g, "").length < 10) {
      throw new Error("Enter a valid mobile number.");
    }

    return JFApp.request("/auth/request-profile-otp", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function resetAddressForm() {
    editingAddressId = null;
    addressForm.reset();
    document.getElementById("addressLabel").value = "Home";
    document.getElementById("addressFullName").value = user.name || "";
    document.getElementById("addressMobile").value = user.mobile || "";
    document.getElementById("addressDefault").checked = false;
    addressSubmitButton.textContent = "Save Address";
    cancelAddressEditButton.classList.add("hidden");
  }

  function addressPayload() {
    return {
      label: document.getElementById("addressLabel").value.trim(),
      fullName: document.getElementById("addressFullName").value.trim(),
      mobile: document.getElementById("addressMobile").value.trim(),
      line1: document.getElementById("addressLine1").value.trim(),
      city: document.getElementById("addressCity").value.trim(),
      state: document.getElementById("addressState").value.trim(),
      postalCode: document.getElementById("addressPostalCode").value.trim(),
      isDefault: document.getElementById("addressDefault").checked
    };
  }

  function fillAddressForm(address) {
    editingAddressId = address._id;
    document.getElementById("addressLabel").value = address.label || "Home";
    document.getElementById("addressFullName").value = address.fullName || "";
    document.getElementById("addressMobile").value = address.mobile || "";
    document.getElementById("addressLine1").value = address.line1 || "";
    document.getElementById("addressCity").value = address.city || "";
    document.getElementById("addressState").value = address.state || "";
    document.getElementById("addressPostalCode").value = address.postalCode || "";
    document.getElementById("addressDefault").checked = Boolean(address.isDefault);
    addressSubmitButton.textContent = "Update Address";
    cancelAddressEditButton.classList.remove("hidden");
  }

  async function loadAddresses() {
    try {
      const data = await JFApp.request(`/users/${user.id}/addresses`, { method: "GET" });
      const addresses = Array.isArray(data.addresses) ? data.addresses : [];

      if (!addresses.length) {
        addressList.innerHTML = `<div class="empty-state"><h2>No saved addresses yet</h2><p>Save your first delivery address to speed up checkout.</p></div>`;
        return;
      }

      addressList.innerHTML = addresses.map((address) => `
        <article class="order-card">
          <div class="order-head">
            <div>
              <h3 style="margin:0;">${address.label || "Address"} ${address.isDefault ? '<span class="status-badge">Default</span>' : ""}</h3>
              <p class="product-meta">${address.fullName} • ${address.mobile}</p>
              <p class="product-meta">${address.line1}, ${address.city}, ${address.state} - ${address.postalCode}</p>
            </div>
          </div>
          <div class="admin-actions">
            <button class="btn btn-primary" type="button" data-edit-address="${address._id}">Edit</button>
            <button class="btn btn-ghost" type="button" data-delete-address="${address._id}">Delete</button>
          </div>
        </article>
      `).join("");
      addressList.querySelectorAll("[data-edit-address]").forEach((button) => {
        button.addEventListener("click", () => {
          const address = addresses.find((item) => item._id === button.dataset.editAddress);
          if (address) {
            fillAddressForm(address);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        });
      });

      addressList.querySelectorAll("[data-delete-address]").forEach((button) => {
        button.addEventListener("click", async () => {
          try {
            await JFApp.request(`/users/${user.id}/addresses/${button.dataset.deleteAddress}`, {
              method: "DELETE"
            });
            if (editingAddressId === button.dataset.deleteAddress) {
              resetAddressForm();
            }
            addressStatus.textContent = "Address removed.";
            addressStatus.className = "status success";
            await loadAddresses();
          } catch (error) {
            addressStatus.textContent = error.message || "Could not remove address.";
            addressStatus.className = "status error";
          }
        });
      });
    } catch (_error) {
      addressList.innerHTML = `<div class="empty-state"><h2>Could not load addresses</h2><p>Please refresh this page in a moment.</p></div>`;
    }
  }

  async function loadWishlist() {
    try {
      const wishlistProducts = await JFApp.fetchWishlistProducts();
      document.getElementById("wishlistCountValue").textContent = wishlistProducts.length;
      JFApp.renderProducts(wishlistGrid, wishlistProducts, "Save products from the shop and they will appear here.");
    } catch (_error) {
      wishlistGrid.innerHTML = `<div class="empty-state"><h2>Could not load wishlist</h2><p>Please refresh this page in a moment.</p></div>`;
    }
  }

  async function loadOrders() {
    try {
      const orders = await JFApp.request("/orders/my", { method: "GET" });
      document.getElementById("orderCountValue").textContent = orders.length;

      if (!orders.length) {
        orderHistory.innerHTML = `<div class="empty-state"><h2>No orders yet</h2><p>Your placed orders will appear here after checkout.</p></div>`;
        return;
      }

      orderHistory.innerHTML = orders.map((order) => `
        <article class="order-card">
          <div class="order-head">
            <div>
              <h3 style="margin:0;">Order ${String(order._id).slice(-6).toUpperCase()}</h3>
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
          ${["Pending", "Confirmed"].includes(order.status) ? `
            <div class="admin-actions">
              <button class="btn btn-ghost" type="button" data-cancel-order="${order._id}">Cancel Order</button>
            </div>
          ` : ""}
        </article>
      `).join("");

      orderHistory.querySelectorAll("[data-cancel-order]").forEach((button) => {
        button.addEventListener("click", async () => {
          try {
            await JFApp.request(`/orders/${button.dataset.cancelOrder}/cancel`, {
              method: "PATCH"
            });
            await loadOrders();
          } catch (error) {
            status.textContent = error.message || "Could not cancel order.";
            status.className = "status error";
          }
        });
      });
    } catch (_error) {
      orderHistory.innerHTML = `<div class="empty-state"><h2>Could not load orders</h2><p>Please refresh the page in a moment.</p></div>`;
    }
  }

  accountForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "Sending OTP...";
    status.className = "status";

    try {
      const data = await requestProfileOtp();

      pendingVerificationId = data.verificationId;
      otpForm.classList.remove("hidden");
      otpHint.classList.remove("hidden");
      otpHint.textContent = data.devOtp
        ? `Dev OTP: ${data.devOtp}. In production, this will be sent by SMS.`
        : `OTP sent to ${data.targetMobile}. Enter it below to confirm your changes.`;
      status.textContent = "OTP sent. Verify it to save your updates.";
      status.className = "status success";
      accountOtpTimer.start();
    } catch (error) {
      status.textContent = error.message || "Could not send OTP.";
      status.className = "status error";
    }
  });

  otpForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const otpError = JFApp.validateOtp(document.getElementById("accountOtp").value);
    if (otpError) {
      status.textContent = otpError;
      status.className = "status error";
      return;
    }
    status.textContent = "Verifying OTP and saving changes...";
    status.className = "status";

    try {
      const data = await JFApp.request("/auth/verify-profile-otp", {
        method: "POST",
        body: JSON.stringify({
          verificationId: pendingVerificationId,
          otp: document.getElementById("accountOtp").value.trim()
        })
      });

      JFApp.setUser({
        token: user.token,
        user: { _id: user.id, name: data.user.name, email: data.user.email, mobile: data.user.mobile, role: user.role }
      });
      JFApp.syncHeader();
      pendingVerificationId = null;
      otpForm.reset();
      otpForm.classList.add("hidden");
      otpHint.classList.add("hidden");
      status.textContent = "Account updated successfully.";
      status.className = "status success";
      accountOtpTimer.stop();
    } catch (error) {
      status.textContent = error.message || "Could not save changes.";
      status.className = "status error";
    }
  });

  document.getElementById("cancelAccountOtp").addEventListener("click", () => {
    pendingVerificationId = null;
    otpForm.reset();
    otpForm.classList.add("hidden");
    otpHint.classList.add("hidden");
    status.textContent = "";
    accountOtpTimer.stop();
  });

  resendAccountOtpButton.addEventListener("click", async () => {
    status.textContent = "Sending a fresh OTP...";
    status.className = "status";

    try {
      const data = await requestProfileOtp();
      pendingVerificationId = data.verificationId;
      otpHint.classList.remove("hidden");
      otpHint.textContent = data.devOtp
        ? `Dev OTP: ${data.devOtp}. In production, this will be sent by SMS.`
        : `OTP sent again to ${data.targetMobile}.`;
      status.textContent = "A new OTP has been sent.";
      status.className = "status success";
      accountOtpTimer.start();
    } catch (error) {
      status.textContent = error.message || "Could not resend OTP.";
      status.className = "status error";
    }
  });

  addressForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    addressStatus.textContent = editingAddressId ? "Updating address..." : "Saving address...";
    addressStatus.className = "status";

    try {
      await JFApp.request(
        editingAddressId ? `/users/${user.id}/addresses/${editingAddressId}` : `/users/${user.id}/addresses`,
        {
          method: editingAddressId ? "PUT" : "POST",
          body: JSON.stringify(addressPayload())
        }
      );
      resetAddressForm();
      addressStatus.textContent = "Address saved successfully.";
      addressStatus.className = "status success";
      await loadAddresses();
    } catch (error) {
      addressStatus.textContent = error.message || "Could not save address.";
      addressStatus.className = "status error";
    }
  });

  cancelAddressEditButton.addEventListener("click", () => {
    resetAddressForm();
    addressStatus.textContent = "";
  });

  window.addEventListener("jf:wishlist-changed", loadWishlist);

  resetAddressForm();
  loadAddresses();
  loadWishlist();
  loadOrders();
});

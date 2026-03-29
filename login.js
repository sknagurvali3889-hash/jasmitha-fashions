document.addEventListener("DOMContentLoaded", () => {
  const existingUser = JFApp.getUser();
  if (existingUser) {
    window.location.href = JFApp.pageUrl(existingUser.role === "admin" ? "admin.html" : "user_home.html");
    return;
  }

  const form = document.getElementById("loginForm");
  const status = document.getElementById("loginStatus");
  const forgotForm = document.getElementById("forgotPasswordForm");
  const forgotHint = document.getElementById("forgotPasswordHint");
  const showForgotButton = document.getElementById("showForgotPassword");
  const forgotSubmitButton = document.getElementById("forgotPasswordButton");
  const resetOtpInput = document.getElementById("resetOtp");
  const newPasswordInput = document.getElementById("newPassword");
  const cancelForgotButton = document.getElementById("cancelForgotPassword");
  const resendResetButton = document.getElementById("resendResetOtp");
  let resetVerificationId = null;
  const resetTimer = JFApp.createOtpCountdown(resendResetButton, 30, "Resend OTP");

  async function requestResetOtp() {
    const identifier = document.getElementById("resetIdentifier").value.trim();
    if (!identifier) {
      throw new Error("Enter your email or mobile number.");
    }
    return JFApp.request("/auth/request-password-reset-otp", {
      method: "POST",
      body: JSON.stringify({ identifier })
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "Logging you in...";
    status.className = "status";

    try {
      const data = await JFApp.request("/login", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("email").value.trim(),
          password: document.getElementById("password").value
        })
      });
      JFApp.setUser(data);
      status.textContent = "Login successful. Redirecting...";
      status.className = "status success";
      setTimeout(() => { window.location.href = JFApp.pageUrl(data.user.role === "admin" ? "admin.html" : "user_home.html"); }, 700);
    } catch (error) {
      status.textContent = error.message || "Login failed.";
      status.className = "status error";
    }
  });

  showForgotButton.addEventListener("click", () => {
    forgotForm.classList.toggle("hidden");
    forgotHint.classList.add("hidden");
  });

  cancelForgotButton.addEventListener("click", () => {
    resetVerificationId = null;
    forgotForm.reset();
    forgotForm.classList.add("hidden");
    resetOtpInput.classList.add("hidden");
    newPasswordInput.classList.add("hidden");
    cancelForgotButton.classList.add("hidden");
    forgotSubmitButton.textContent = "Send Password Reset OTP";
    forgotHint.classList.add("hidden");
    resendResetButton.classList.add("hidden");
    resetTimer.stop();
  });

  forgotForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.className = "status";

    try {
      if (!resetVerificationId) {
        const data = await requestResetOtp();
        resetVerificationId = data.verificationId;
        resetOtpInput.classList.remove("hidden");
        newPasswordInput.classList.remove("hidden");
        cancelForgotButton.classList.remove("hidden");
        resendResetButton.classList.remove("hidden");
        forgotSubmitButton.textContent = "Verify OTP and Reset Password";
        forgotHint.classList.remove("hidden");
        forgotHint.textContent = data.devOtp
          ? `Dev OTP: ${data.devOtp}. In production, this will arrive by SMS.`
          : `OTP sent to ${data.targetMobile}.`;
        status.textContent = "Password reset OTP sent.";
        status.className = "status success";
        resetTimer.start();
        return;
      }

      const otpError = JFApp.validateOtp(resetOtpInput.value);
      if (otpError) {
        throw new Error(otpError);
      }
      const passwordError = JFApp.validatePassword(newPasswordInput.value);
      if (passwordError) {
        throw new Error(passwordError);
      }

      await JFApp.request("/auth/verify-password-reset-otp", {
        method: "POST",
        body: JSON.stringify({
          verificationId: resetVerificationId,
          otp: resetOtpInput.value.trim(),
          newPassword: newPasswordInput.value
        })
      });

      status.textContent = "Password reset successfully. You can login now.";
      status.className = "status success";
      cancelForgotButton.click();
    } catch (error) {
      status.textContent = error.message || "Password reset failed.";
      status.className = "status error";
    }
  });

  resendResetButton.addEventListener("click", async () => {
    status.className = "status";
    status.textContent = "Sending a fresh OTP...";

    try {
      const data = await requestResetOtp();
      resetVerificationId = data.verificationId;
      forgotHint.classList.remove("hidden");
      forgotHint.textContent = data.devOtp
        ? `Dev OTP: ${data.devOtp}. In production, this will arrive by SMS.`
        : `OTP sent again to ${data.targetMobile}.`;
      status.textContent = "A new OTP has been sent.";
      status.className = "status success";
      resetTimer.start();
    } catch (error) {
      status.textContent = error.message || "Could not resend OTP.";
      status.className = "status error";
    }
  });
});

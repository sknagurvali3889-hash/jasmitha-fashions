document.addEventListener("DOMContentLoaded", () => {
  if (JFApp.getUser()) {
    window.location.href = JFApp.pageUrl("user_home.html");
    return;
  }

  const form = document.getElementById("registerForm");
  const otpForm = document.getElementById("otpForm");
  const status = document.getElementById("registerStatus");
  const otpHint = document.getElementById("registerOtpHint");
  const editButton = document.getElementById("editSignupDetails");
  const resendButton = document.getElementById("resendSignupOtp");
  let pendingVerificationId = null;
  const resendTimer = JFApp.createOtpCountdown(resendButton, 30, "Resend OTP");

  function signupPayload() {
    return {
      name: document.getElementById("name").value.trim(),
      email: document.getElementById("email").value.trim(),
      password: document.getElementById("password").value,
      mobile: document.getElementById("mobile").value.trim()
    };
  }

  async function requestSignupOtp() {
    const payload = signupPayload();
    if (!payload.name) {
      throw new Error("Full name is required.");
    }
    const emailError = JFApp.validateEmail(payload.email);
    if (emailError) {
      throw new Error(emailError);
    }
    const passwordError = JFApp.validatePassword(payload.password);
    if (passwordError) {
      throw new Error(passwordError);
    }
    if (!payload.mobile || payload.mobile.replace(/\D/g, "").length < 10) {
      throw new Error("Enter a valid mobile number.");
    }

    return JFApp.request("/auth/request-signup-otp", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "Sending OTP to your mobile...";
    status.className = "status";

    try {
      const data = await requestSignupOtp();

      pendingVerificationId = data.verificationId;
      form.classList.add("hidden");
      otpForm.classList.remove("hidden");
      document.getElementById("signupOtp").focus();
      otpHint.classList.remove("hidden");
      otpHint.textContent = data.devOtp
        ? `Dev OTP: ${data.devOtp}. In production, this will be sent by SMS.`
        : `OTP sent to ${data.targetMobile}. Enter it below to complete signup.`;
      status.textContent = "OTP sent. Please verify your mobile number.";
      status.className = "status success";
      resendTimer.start();
    } catch (error) {
      status.textContent = error.message || "Registration failed.";
      status.className = "status error";
    }
  });

  otpForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const otpError = JFApp.validateOtp(document.getElementById("signupOtp").value);
    if (otpError) {
      status.textContent = otpError;
      status.className = "status error";
      return;
    }
    status.textContent = "Verifying OTP...";
    status.className = "status";

    try {
      await JFApp.request("/auth/verify-signup-otp", {
        method: "POST",
        body: JSON.stringify({
          verificationId: pendingVerificationId,
          otp: document.getElementById("signupOtp").value.trim()
        })
      });
      status.textContent = "Account created. You can login now.";
      status.className = "status success";
      otpForm.reset();
      form.reset();
      otpForm.classList.add("hidden");
      otpHint.classList.add("hidden");
      resendTimer.stop();
      setTimeout(() => { window.location.href = JFApp.pageUrl("login.html"); }, 900);
    } catch (error) {
      status.textContent = error.message || "OTP verification failed.";
      status.className = "status error";
    }
  });

  resendButton.addEventListener("click", async () => {
    status.textContent = "Sending a fresh OTP...";
    status.className = "status";

    try {
      const data = await requestSignupOtp();
      pendingVerificationId = data.verificationId;
      otpHint.classList.remove("hidden");
      otpHint.textContent = data.devOtp
        ? `Dev OTP: ${data.devOtp}. In production, this will be sent by SMS.`
        : `OTP sent again to ${data.targetMobile}.`;
      status.textContent = "A new OTP has been sent.";
      status.className = "status success";
      resendTimer.start();
    } catch (error) {
      status.textContent = error.message || "Could not resend OTP.";
      status.className = "status error";
    }
  });

  editButton.addEventListener("click", () => {
    pendingVerificationId = null;
    otpForm.reset();
    otpForm.classList.add("hidden");
    otpHint.classList.add("hidden");
    form.classList.remove("hidden");
    status.textContent = "";
    resendTimer.stop();
  });
});

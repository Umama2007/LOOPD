(function () {
/**
 * Login / Register page logic.
 */
const { showError, showToast, setButtonLoading, qs } = window.LoopdCommon;

function clearFieldErrors(form) {
  window.LoopdCommon.qsa(".field", form).forEach((f) => {
    f.classList.remove("has-error");
    const err = f.querySelector(".field-error");
    if (err) err.textContent = "";
  });
}

function setFieldError(fieldEl, message) {
  fieldEl.classList.add("has-error");
  const err = fieldEl.querySelector(".field-error");
  if (err) err.textContent = message;
}

async function redirectIfLoggedIn() {
  try {
    await Api.get("/auth/me");
    window.location.href = "/dashboard.html";
  } catch (err) {
    // not logged in — stay on page
  }
}

function initLoginPage() {
  redirectIfLoggedIn();
  const form = qs("#login-form");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(form);

    const email = qs("#login-email").value.trim();
    const password = qs("#login-password").value;

    let hasError = false;
    if (!email) {
      setFieldError(qs("#login-email").closest(".field"), "Email is required.");
      hasError = true;
    }
    if (!password) {
      setFieldError(qs("#login-password").closest(".field"), "Password is required.");
      hasError = true;
    }
    if (hasError) return;

    const btn = qs("#login-submit");
    setButtonLoading(btn, true, "Logging in…");
    try {
      await Api.post("/auth/login", { email, password });
      showToast("Welcome back!", "success", 1500);
      window.location.href = "/dashboard.html";
    } catch (err) {
      setButtonLoading(btn, false);
      if (err.status === 401) {
        setFieldError(qs("#login-password").closest(".field"), err.message);
      } else {
        showError(err);
      }
    }
  });
}

function initRegisterPage() {
  redirectIfLoggedIn();
  const form = qs("#register-form");
  if (!form) return;

  const params = new URLSearchParams(window.location.search);
  const inviteToken = params.get("invite");
  const inviteEmail = params.get("email");
  if (inviteEmail) {
    const emailInput = qs("#register-email");
    if (emailInput) {
      emailInput.value = inviteEmail;
      emailInput.readOnly = true;
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFieldErrors(form);

    const name = qs("#register-name").value.trim();
    const email = qs("#register-email").value.trim();
    const password = qs("#register-password").value;
    const confirmPassword = qs("#register-confirm").value;

    let hasError = false;
    if (!name) {
      setFieldError(qs("#register-name").closest(".field"), "Full name is required.");
      hasError = true;
    }
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setFieldError(qs("#register-email").closest(".field"), "Enter a valid email address.");
      hasError = true;
    }
    if (!password || password.length < 8) {
      setFieldError(qs("#register-password").closest(".field"), "Password must be at least 8 characters.");
      hasError = true;
    }
    if (password !== confirmPassword) {
      setFieldError(qs("#register-confirm").closest(".field"), "Passwords do not match.");
      hasError = true;
    }
    if (hasError) return;

    const btn = qs("#register-submit");
    setButtonLoading(btn, true, "Creating account…");
    try {
      await Api.post("/auth/register", { name, email, password, confirmPassword });
      showToast("Account created successfully.", "success", 1500);

      if (inviteToken) {
        try {
          await Api.post(`/organizations/invitations/${inviteToken}/accept`);
        } catch (err) {
          // Non-fatal — user still has an account, just show the message
          showToast(err.message, "error");
        }
      }
      window.location.href = "/dashboard.html";
    } catch (err) {
      setButtonLoading(btn, false);
      if (err.status === 409) {
        setFieldError(qs("#register-email").closest(".field"), err.message);
      } else {
        showError(err);
      }
    }
  });
}

window.LoopdAuth = { initLoginPage, initRegisterPage };

})();

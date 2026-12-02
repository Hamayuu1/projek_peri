(() => {
  "use strict";

  const TOKEN_KEY = "periAdminToken";
  const $ = (selector) => document.querySelector(selector);
  let tokenRequired = true;

  async function requestJson(url, options = {}, tokenOverride) {
    let response;
    const token = tokenOverride === undefined
      ? sessionStorage.getItem(TOKEN_KEY) || ""
      : tokenOverride;
    const headers = { ...(options.headers || {}) };
    if (token) headers["X-Admin-Token"] = token;
    try {
      response = await fetch(url, { ...options, headers });
    } catch {
      throw new Error("Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.");
    }
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Server mengirim respons yang bukan JSON valid.");
    }
    if (!response.ok) throw new Error(result.detail || "Permintaan admin gagal.");
    return result;
  }

  function showLoginError(message) {
    $("#loginError").textContent = message;
    $("#loginError").classList.remove("hidden");
  }

  async function enterWorkspace(token, onAuthorized) {
    if (tokenRequired) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
    $("#loginError").classList.add("hidden");
    try {
      await requestJson("/api/overview?model=ensemble", {}, tokenRequired ? token : "");
      $("#loginGate").classList.add("hidden");
      $("#adminWorkspace").classList.remove("hidden");
      $("#adminLogoutButton").classList.toggle("hidden", !tokenRequired);
      await onAuthorized();
    } catch (error) {
      sessionStorage.removeItem(TOKEN_KEY);
      showLoginError(error.message);
      $("#adminToken").focus();
    }
  }

  async function initialize(onAuthorized) {
    try {
      const status = await requestJson("/api/admin/status", {}, "");
      tokenRequired = Boolean(status.token_required);
      $("#adminTokenLabel").classList.toggle("hidden", !tokenRequired);
      $("#tokenDescription").textContent = tokenRequired
        ? "Masukkan token untuk melanjutkan."
        : "Akses admin lokal tersedia dalam mode demo.";
      if (!tokenRequired) {
        await enterWorkspace("", onAuthorized);
        return;
      }

      const savedToken = sessionStorage.getItem(TOKEN_KEY);
      if (savedToken) {
        $("#adminToken").value = savedToken;
        await enterWorkspace(savedToken, onAuthorized);
      } else {
        $("#adminToken").focus();
      }
    } catch (error) {
      showLoginError(`Status akses tidak dapat diperiksa: ${error.message}`);
    }
  }

  $("#adminLoginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const token = $("#adminToken").value.trim();
    if (tokenRequired && !token) {
      showLoginError("Masukkan token admin terlebih dahulu.");
      $("#adminToken").focus();
      return;
    }
    await enterWorkspace(token, window.adminAuthorized);
  });

  $("#adminLogoutButton").addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    $("#adminWorkspace").classList.add("hidden");
    $("#loginGate").classList.remove("hidden");
    $("#adminToken").value = "";
    $("#adminToken").focus();
  });

  window.AdminAuth = { initialize, requestJson };
})();

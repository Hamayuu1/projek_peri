(() => {
  "use strict";

  const panels = {
    overview: "#overviewAdminPanel",
    detail: "#detailAdminPanel",
    followup: "#followupAdminPanel",
    lab: "#labAdminPanel",
  };

  function showPanel(name) {
    document.querySelectorAll("[data-admin-panel]").forEach((button) => {
      const active = button.dataset.adminPanel === name;
      button.classList.toggle("active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
    Object.entries(panels).forEach(([key, selector]) => {
      document.querySelector(selector).classList.toggle("active", key === name);
    });
    if (name === "detail") window.AdminDashboard.loadDetail();
    if (name === "lab") window.AdminLab.load();
    if (name === "followup") window.AdminFollowup.load();
  }

  window.AdminApp = { showPanel };
  window.adminAuthorized = async () => {
    showPanel("overview");
    await Promise.all([
      window.AdminDashboard.initialize(),
      window.AdminLab.load(),
    ]);
  };

  document.querySelectorAll("[data-admin-panel]").forEach((button) => {
    button.addEventListener("click", () => showPanel(button.dataset.adminPanel));
  });
  document.querySelector("#reviewFollowupLink").addEventListener(
    "click",
    () => showPanel("followup"),
  );

  window.AdminAuth.initialize(window.adminAuthorized);
})();

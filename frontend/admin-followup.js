(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const statuses = [
    { value: "baru", label: "Baru" },
    { value: "ditinjau", label: "Ditinjau" },
    { value: "ditindaklanjuti", label: "Ditindaklanjuti" },
    { value: "selesai", label: "Selesai" },
  ];
  const sentiments = ["positif", "netral", "negatif"];
  const state = {
    initialized: false,
    programsPromise: null,
    status: "baru",
    programId: "",
    sentiment: "",
    offset: 0,
    total: 0,
    reviews: [],
    requestId: 0,
  };
  const pageSize = 50;

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function sentimentName(value) {
    const sentiment = String(value ?? "").toLowerCase();
    return sentiments.includes(sentiment) ? sentiment : "netral";
  }

  function sentimentLabel(value) {
    const sentiment = sentimentName(value);
    return sentiment.charAt(0).toUpperCase() + sentiment.slice(1);
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Tanggal tidak tersedia"
      : date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
  }

  async function api(url, options = {}) {
    return window.AdminAuth.requestJson(url, options);
  }

  async function ensurePrograms() {
    if (state.initialized) return;
    if (!state.programsPromise) {
      state.programsPromise = api("/api/program").then((programs) => {
        $("#followupProgramFilter").insertAdjacentHTML(
          "beforeend",
          programs.map((program) =>
            `<option value="${Number(program.id)}">${escapeHtml(program.nama)}</option>`
          ).join(""),
        );
        state.initialized = true;
      }).catch((error) => {
        state.programsPromise = null;
        throw error;
      });
    }
    await state.programsPromise;
  }

  function queryString({ status, sentiment, offset = 0, limit = pageSize }) {
    const params = new URLSearchParams();
    if (state.programId) params.set("program_id", state.programId);
    if (sentiment) params.set("sentimen", sentiment);
    if (status) params.set("status", status);
    params.set("limit", String(limit));
    params.set("offset", String(offset));
    return params.toString();
  }

  function renderCard(review) {
    const sentiment = sentimentName(review.sentimen);
    const keywords = review.kata_kunci.length
      ? review.kata_kunci.map((keyword) =>
        `<span class="word-chip">${escapeHtml(keyword)}</span>`
      ).join("")
      : '<span class="muted-caption">Tidak ada kata kunci.</span>';
    const statusOptions = statuses.map((item) =>
      `<option value="${item.value}"${item.value === review.status_tindak_lanjut ? " selected" : ""}>${item.label}</option>`
    ).join("");

    return `<article class="followup-card" data-followup-card>
      <div class="followup-card-heading">
        <div><strong>${escapeHtml(review.program_nama)}</strong><time>${escapeHtml(formatDate(review.tanggal))}</time></div>
        <span class="sentiment-badge ${sentiment}">${sentimentLabel(sentiment)}</span>
      </div>
      <p class="followup-comment">${escapeHtml(review.komentar)}</p>
      <div class="followup-keywords">${keywords}</div>
      <div class="followup-edit">
        <label class="filter-field">Status tindak lanjut
          <select data-followup-status-input="${review.id}" aria-label="Status tindak lanjut">
            ${statusOptions}
          </select>
        </label>
        <label class="form-label">Catatan admin
          <textarea data-followup-note="${review.id}" rows="2" maxlength="10000" placeholder="Catatan pemeriksaan atau langkah perbaikan...">${escapeHtml(review.catatan_admin || "")}</textarea>
        </label>
        <button type="button" class="button button-primary followup-save" data-followup-save-id="${review.id}">Simpan perubahan</button>
      </div>
    </article>`;
  }

  function renderTabs(counts) {
    document.querySelectorAll("[data-followup-status-tab]").forEach((button) => {
      const active = button.dataset.followupStatusTab === state.status;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
      button.querySelector("[data-followup-count]").textContent =
        Number(counts[button.dataset.followupStatusTab] || 0).toLocaleString("id-ID");
    });
  }

  function renderPriority(result) {
    $("#followupPriorityCount").textContent =
      `${Number(result.jumlah_perlu_ditinjau || 0).toLocaleString("id-ID")} masukan`;
    $("#followupPriorityList").innerHTML =
      result.ulasan.map(renderCard).join("");
    $("#followupPriorityEmpty").classList.toggle("hidden", result.ulasan.length > 0);
    $("#followupPriorityMore").classList.toggle(
      "hidden",
      result.jumlah_perlu_ditinjau <= result.ulasan.length,
    );
  }

  function renderList(result, append) {
    state.reviews = append
      ? state.reviews.concat(result.ulasan)
      : result.ulasan;
    state.total = result.total;
    state.offset = result.offset + result.ulasan.length;
    $("#followupList").innerHTML = state.reviews.map(renderCard).join("");
    $("#followupListEmpty").classList.toggle("hidden", state.reviews.length > 0);
    $("#followupLoadMore").classList.toggle("hidden", state.offset >= state.total);
    renderTabs(result.jumlah_per_status);
  }

  async function load(append = false) {
    const requestId = ++state.requestId;
    $("#followupError").classList.add("hidden");
    $("#followupLoadMore").disabled = true;
    try {
      await ensurePrograms();
      const priorityQuery = queryString({
        status: "baru",
        sentiment: "negatif",
        limit: 20,
      });
      const listQuery = queryString({
        status: state.status,
        sentiment: state.sentiment,
        offset: append ? state.offset : 0,
      });
      const [priority, result] = await Promise.all([
        api(`/api/admin/masukan?${priorityQuery}`),
        api(`/api/admin/masukan?${listQuery}`),
      ]);
      if (requestId !== state.requestId) return;
      renderPriority(priority);
      renderList(result, append);
    } catch (error) {
      $("#followupError").textContent =
        `Masukan tindak lanjut tidak dapat dimuat: ${error.message}`;
      $("#followupError").classList.remove("hidden");
    } finally {
      if (requestId === state.requestId) {
        $("#followupLoadMore").disabled = false;
      }
    }
  }

  async function saveReview(button) {
    const card = button.closest("[data-followup-card]");
    const reviewId = button.dataset.followupSaveId;
    const status = card.querySelector("[data-followup-status-input]").value;
    const note = card.querySelector("[data-followup-note]").value;
    button.disabled = true;
    try {
      await api(`/api/admin/masukan/${encodeURIComponent(reviewId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status_tindak_lanjut: status,
          catatan_admin: note,
        }),
      });
      const notice = $("#adminNotice");
      notice.textContent = "Perubahan tindak lanjut berhasil disimpan.";
      notice.className = "notice";
      await Promise.all([
        load(),
        window.AdminDashboard.loadOverview(),
      ]);
    } catch (error) {
      $("#followupError").textContent =
        `Perubahan tidak dapat disimpan: ${error.message}`;
      $("#followupError").classList.remove("hidden");
    } finally {
      if (button.isConnected) button.disabled = false;
    }
  }

  $("#followupProgramFilter").addEventListener("change", (event) => {
    state.programId = event.target.value;
    load();
  });
  $("#followupSentimentFilter").addEventListener("change", (event) => {
    state.sentiment = event.target.value;
    load();
  });
  $("#followupAdminPanel").addEventListener("click", (event) => {
    const tab = event.target.closest("[data-followup-status-tab]");
    if (tab) {
      state.status = tab.dataset.followupStatusTab;
      load();
      return;
    }
    if (event.target.closest("#followupPriorityMore")) {
      state.status = "baru";
      state.sentiment = "negatif";
      $("#followupSentimentFilter").value = "negatif";
      load();
      return;
    }
    const saveButton = event.target.closest("[data-followup-save-id]");
    if (saveButton) saveReview(saveButton);
    if (event.target.closest("#followupLoadMore")) load(true);
  });

  window.AdminFollowup = { load };
})();

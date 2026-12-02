(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const aspectLabels = {
    fasilitas: "Fasilitas",
    pengajar: "Pengajar",
    materi: "Materi",
    pelaksanaan: "Pelaksanaan",
    pelayanan: "Pelayanan",
    manfaat: "Manfaat",
  };
  const state = { programs: [], keywords: [] };

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character]);
  }

  function showNotice(element, message, isError = false) {
    element.textContent = message;
    element.className = `notice${isError ? " error" : ""}`;
    element.classList.remove("hidden");
  }

  async function fetchJson(url, options = {}) {
    let response;
    try {
      response = await fetch(url, options);
    } catch {
      throw new Error("Tidak dapat terhubung. Periksa koneksi lalu coba lagi.");
    }
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Respons dari layanan tidak dapat dibaca.");
    }
    if (!response.ok) throw new Error(result.detail || "Permintaan tidak berhasil.");
    return result;
  }

  function renderProgramCards(programs) {
    $("#publicProgramCards").innerHTML = programs.map((program) => {
      const score = program.rating_overall == null ? null : Number(program.rating_overall);
      const filledStars = score == null ? 0 : Math.max(0, Math.min(5, Math.round(score)));
      const stars = "★".repeat(filledStars) + "☆".repeat(5 - filledStars);
      return `<article class="card public-program-card">
        <h3>${escapeHtml(program.nama)}</h3>
        <div class="public-score-label">Skor Layanan</div>
        <div class="public-score-line">
          <span class="public-stars" aria-label="${score == null ? "Belum ada skor" : `${score.toLocaleString("id-ID")} dari 5 bintang`}">${stars}</span>
          <strong>${score == null ? "—" : score.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}</strong>
        </div>
        <span class="public-category">${escapeHtml(program.kategori_rating || "Belum ada rating")}</span>
        <p class="public-participants">${Number(program.jumlah_responden || 0).toLocaleString("id-ID")} peserta</p>
        ${program.data_sedikit ? '<small class="small-data-note">Jumlah peserta masih sedikit.</small>' : ""}
      </article>`;
    }).join("");
    $("#publicProgramsEmpty").classList.toggle("hidden", programs.length > 0);
  }

  function renderProgramOptions(programs) {
    const select = $("#formProgramSelect");
    select.innerHTML = `<option value="">Pilih program</option>${programs.map((program) =>
      `<option value="${Number(program.id)}">${escapeHtml(program.nama)}</option>`
    ).join("")}`;
    $("#submitButton").disabled = programs.length === 0;
  }

  function configureRatings(aspects) {
    $("#ratingFields").innerHTML = aspects.map((aspect) => `
      <fieldset class="rating-control">
        <legend class="rating-control-label">${escapeHtml(aspectLabels[aspect] || aspect)}</legend>
        <div class="stars" role="radiogroup" aria-label="Rating ${escapeHtml(aspectLabels[aspect] || aspect)}">
          ${[1, 2, 3, 4, 5].map((rating) => {
            const id = `public-rating-${aspect}-${rating}`;
            return `<input class="star-radio sr-only" type="radio" id="${id}" name="${escapeHtml(aspect)}" value="${rating}" ${rating === 1 ? "required" : ""}>
              <label class="star-button" for="${id}" aria-label="${rating} dari 5 bintang">★</label>`;
          }).join("")}
          <span class="star-value" aria-live="polite">Pilih</span>
        </div>
      </fieldset>`).join("");
  }

  function updateStarDisplay(group) {
    const selected = Number(group.querySelector("input:checked")?.value || 0);
    group.querySelectorAll(".star-button").forEach((label) => {
      const rating = Number(label.htmlFor.split("-").pop());
      label.classList.toggle("selected", rating <= selected);
    });
    group.querySelector(".star-value").textContent = selected ? `${selected}/5` : "Pilih";
  }

  function renderKeywords() {
    $("#selectedKeywords").innerHTML = state.keywords.map((keyword) => `
      <button class="selected-keyword" type="button" data-remove-keyword="${escapeHtml(keyword)}" aria-label="Hapus kata kunci ${escapeHtml(keyword)}">
        ${escapeHtml(keyword)} <span aria-hidden="true">×</span>
      </button>`).join("");
    $("#keywordSuggestions").querySelectorAll("[data-keyword-suggestion]").forEach((button) => {
      const selected = state.keywords.includes(button.dataset.keywordSuggestion);
      button.disabled = selected || state.keywords.length >= 3;
      button.setAttribute("aria-pressed", String(selected));
    });
    $("#keywordHint").textContent = `${state.keywords.length}/3 kata kunci dipilih. Tekan Enter atau koma untuk menambahkan kata sendiri.`;
  }

  function addKeyword(value) {
    const keyword = String(value).trim().toLocaleLowerCase("id");
    if (!keyword) return;
    if (keyword.length < 2 || keyword.length > 30) {
      $("#keywordHint").textContent = "Kata kunci harus terdiri dari 2–30 karakter.";
      return;
    }
    if (state.keywords.includes(keyword)) return;
    if (state.keywords.length >= 3) {
      $("#keywordHint").textContent = "Maksimal 3 kata kunci.";
      return;
    }
    state.keywords.push(keyword);
    renderKeywords();
  }

  function processKeywordInput(commitAll = false) {
    const input = $("#keywordInput");
    const parts = input.value.split(",");
    const completed = commitAll ? parts : parts.slice(0, -1);
    completed.filter((part) => part.trim()).forEach(addKeyword);
    input.value = commitAll ? "" : parts[parts.length - 1];
  }

  async function loadPublicSummary() {
    try {
      const summaries = await fetchJson("/api/public/ringkasan");
      renderProgramCards(summaries);
    } catch (error) {
      showNotice($("#publicNotice"), `Informasi program tidak dapat dimuat: ${error.message}`, true);
    }
  }

  function showPage(page) {
    $("#homePage").classList.toggle("hidden", page !== "home");
    $("#reviewPage").classList.toggle("hidden", page !== "review");
    $("#thanksPage").classList.toggle("hidden", page !== "thanks");
    if (page === "thanks") $("#thanksPage").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submitReview(event) {
    event.preventDefault();
    const form = event.currentTarget;
    $("#formNotice").classList.add("hidden");
    processKeywordInput(true);
    if (!form.reportValidity()) return;

    const formData = new FormData(form);
    const payload = {
      program_id: Number(formData.get("program_id")),
      komentar: String(formData.get("komentar")).trim(),
      kata_kunci: [...state.keywords],
    };
    for (const aspect of Object.keys(aspectLabels)) {
      const value = formData.get(aspect);
      if (value == null) {
        showNotice($("#formNotice"), `Mohon pilih bintang untuk ${aspectLabels[aspect]}.`, true);
        return;
      }
      payload[aspect] = Number(value);
    }

    const button = $("#submitButton");
    button.disabled = true;
    button.textContent = "Mengirim...";
    try {
      await fetchJson("/api/ulasan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      form.reset();
      state.keywords = [];
      renderKeywords();
      document.querySelectorAll(".stars").forEach(updateStarDisplay);
      showPage("thanks");
      await loadPublicSummary();
    } catch (error) {
      showNotice($("#formNotice"), `Evaluasi belum terkirim: ${error.message}`, true);
    } finally {
      button.disabled = false;
      button.innerHTML = 'Kirim Evaluasi <span aria-hidden="true">→</span>';
    }
  }

  $("#openReviewButton").addEventListener("click", () => showPage("review"));
  $("#backHomeButton").addEventListener("click", () => showPage("home"));
  $("#thanksHomeButton").addEventListener("click", () => showPage("home"));
  $("#ratingFields").addEventListener("change", (event) => {
    if (event.target.matches(".star-radio")) updateStarDisplay(event.target.closest(".stars"));
  });
  $("#keywordInput").addEventListener("input", () => processKeywordInput());
  $("#keywordInput").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      processKeywordInput(true);
    }
  });
  $("#keywordSuggestions").addEventListener("click", (event) => {
    const button = event.target.closest("[data-keyword-suggestion]");
    if (button && !button.disabled) addKeyword(button.dataset.keywordSuggestion);
  });
  $("#selectedKeywords").addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-keyword]");
    if (!button) return;
    state.keywords = state.keywords.filter((keyword) => keyword !== button.dataset.removeKeyword);
    renderKeywords();
  });
  $("#reviewForm").addEventListener("submit", submitReview);

  async function initialize() {
    try {
      const [config, programs] = await Promise.all([
        fetchJson("/api/config"),
        fetchJson("/api/program"),
      ]);
      state.programs = programs;
      configureRatings(config.aspects);
      renderProgramOptions(programs);
      await loadPublicSummary();
    } catch (error) {
      showNotice($("#publicNotice"), `Halaman belum dapat dimuat: ${error.message}`, true);
      $("#submitButton").disabled = true;
    }
  }

  renderKeywords();
  initialize();
})();

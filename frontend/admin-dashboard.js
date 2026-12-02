(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const labels = ["positif", "netral", "negatif"];
  const modelNames = { ensemble: "Ensemble", nb: "Naive Bayes", svm: "SVM" };
  const modelFields = {
    ensemble: ["pred_ensemble", "proba_ensemble"],
    nb: ["pred_nb", "proba_nb"],
    svm: ["pred_svm", "proba_svm"],
  };
  const aspectLabels = {
    fasilitas: "Fasilitas",
    pengajar: "Pengajar",
    materi: "Materi",
    pelaksanaan: "Pelaksanaan",
    pelayanan: "Pelayanan",
    manfaat: "Manfaat",
  };
  const state = {
    model: "ensemble",
    programs: [],
    selectedProgram: "",
    detail: null,
    reviews: [],
    offset: 0,
    hasMore: false,
    loadingMore: false,
    charts: { radar: null, donut: null, trend: null, minis: [] },
    explanations: new Map(),
  };

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function colorWithAlpha(name, alpha) {
    const color = cssVar(name).replace("#", "");
    const channels = [0, 2, 4].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16));
    return `rgba(${channels.join(", ")}, ${alpha})`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character]);
  }

  function sentimentName(value) {
    const normalized = String(value ?? "").toLowerCase();
    return labels.includes(normalized) ? normalized : "netral";
  }

  function sentimentLabel(value) {
    const normalized = sentimentName(value);
    return normalized.charAt(0).toUpperCase() + normalized.slice(1);
  }

  function showError(element, error, prefix) {
    element.textContent = `${prefix}: ${error.message}`;
    element.classList.remove("hidden");
  }

  async function api(url, options = {}) {
    return window.AdminAuth.requestJson(url, options);
  }

  function renderKpis(overview) {
    const positive = Number(overview.distribusi_sentimen?.positif?.persen || 0);
    const rating = overview.rating_overall;
    const items = [
      { label: "Total ulasan", value: Number(overview.total_ulasan).toLocaleString("id-ID"), sub: "Masukan yang diterima", tint: cssVar("--rose-soft") },
      { label: "Sentimen positif", value: `${positive.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`, sub: `Dari analisis ${modelNames[state.model]}`, tint: cssVar("--teal-soft") },
      { label: "Skor Layanan", value: rating == null ? "—" : `${Number(rating).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}<small>/5</small>`, sub: `${overview.kategori_rating || "Belum ada rating"} · ${Number(overview.jumlah_responden).toLocaleString("id-ID")} peserta${overview.data_sedikit ? " · data sedikit" : ""}`, tint: cssVar("--amber-soft") },
    ];
    $("#adminKpis").innerHTML = items.map((item) => `
      <article class="kpi-card" style="--kpi-tint:${item.tint}">
        <div class="kpi-label">${item.label}</div><div class="kpi-value">${item.value}</div><div class="kpi-sub">${item.sub}</div>
      </article>`).join("");
    $("#adminKpis").classList.remove("hidden");
    $("#adminOverviewEmpty")?.classList.toggle("hidden", overview.total_ulasan !== 0);
    $("#adminProgramCount").textContent = `${overview.program.length} program`;
    $("#reviewFollowupCount").textContent =
      Number(overview.jumlah_perlu_ditinjau || 0).toLocaleString("id-ID");
    renderProgramCards(overview.program);
  }

  function renderProgramCards(programs) {
    const container = $("#adminProgramCards");
    state.charts.minis.forEach((chart) => chart.destroy());
    state.charts.minis = [];
    container.innerHTML = programs.map((program, index) => `
      <button class="program-card" type="button" data-admin-program-id="${Number(program.id)}" aria-label="Buka detail ${escapeHtml(program.nama)}">
        <canvas id="adminMiniChart${index}" class="mini-donut" role="img" aria-label="Distribusi sentimen ${escapeHtml(program.nama)}"></canvas>
        <span class="program-info"><span class="program-name">${escapeHtml(program.nama)}</span>
          <span class="program-stats">
            <span><strong>${program.rating_overall == null ? "—" : Number(program.rating_overall).toFixed(1)}</strong> /5 · Skor Layanan</span>
            <span><strong>${Number(program.jumlah_responden).toLocaleString("id-ID")}</strong> peserta${program.data_sedikit ? " · data sedikit" : ""}</span>
          </span>
        </span>
      </button>`).join("");

    programs.forEach((program, index) => {
      const canvas = $(`#adminMiniChart${index}`);
      if (!canvas || typeof Chart === "undefined") return;
      state.charts.minis.push(new Chart(canvas, {
        type: "doughnut",
        data: {
          labels: labels.map(sentimentLabel),
          datasets: [{
            data: labels.map((label) => Number(program.distribusi_sentimen?.[label]?.jumlah || 0)),
            backgroundColor: [cssVar("--teal"), cssVar("--amber"), cssVar("--negative")],
            borderWidth: 0,
          }],
        },
        options: { responsive: true, maintainAspectRatio: true, cutout: "73%", plugins: { legend: { display: false } } },
      }));
    });
  }

  async function loadOverview() {
    $("#adminOverviewLoading").classList.remove("hidden");
    $("#adminOverviewError").classList.add("hidden");
    $("#adminKpis").classList.add("hidden");
    try {
      const overview = await api(`/api/overview?model=${encodeURIComponent(state.model)}`);
      renderKpis(overview);
    } catch (error) {
      showError($("#adminOverviewError"), error, "Ringkasan tidak dapat dimuat");
    } finally {
      $("#adminOverviewLoading").classList.add("hidden");
    }
  }

  function renderScore(detail) {
    $("#adminDetailScore").innerHTML = `
      <div><span class="score-label">Skor Layanan</span>
        <strong class="score-value">${detail.rating_overall == null ? "—" : `${Number(detail.rating_overall).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}/5`}</strong>
        <span class="score-category">${escapeHtml(detail.kategori_rating || "Belum ada rating")}</span>
      </div>
      <div class="score-respondents"><strong>${Number(detail.jumlah_responden).toLocaleString("id-ID")}</strong> peserta
        ${detail.data_sedikit ? '<span class="small-data-note">Jumlah peserta masih sedikit.</span>' : ""}
      </div>`;
  }

  function drawCharts(detail) {
    if (typeof Chart === "undefined") return;
    const aspects = Object.keys(aspectLabels);
    const radarData = {
      labels: aspects.map((aspect) => aspectLabels[aspect]),
      datasets: [{
        label: "Rata-rata rating",
        data: aspects.map((aspect) => detail.rata_rata_aspek?.[aspect] ?? null),
        backgroundColor: colorWithAlpha("--plum", .12),
        borderColor: cssVar("--plum"),
        pointBackgroundColor: cssVar("--plum"),
        pointRadius: 3,
        borderWidth: 2,
      }],
    };
    const radarOptions = {
      responsive: true,
      maintainAspectRatio: false,
      scales: { r: { min: 0, max: 5, ticks: { stepSize: 1, backdropColor: "transparent" } } },
      plugins: { legend: { position: "bottom" } },
    };
    if (state.charts.radar) {
      state.charts.radar.data = radarData;
      state.charts.radar.update();
    } else {
      state.charts.radar = new Chart($("#adminRadarChart"), { type: "radar", data: radarData, options: radarOptions });
    }

    const sentimentColors = [cssVar("--teal"), cssVar("--amber"), cssVar("--negative")];
    const donutData = {
      labels: labels.map(sentimentLabel),
      datasets: [{ data: labels.map((label) => Number(detail.distribusi_sentimen?.[label]?.jumlah || 0)), backgroundColor: sentimentColors, borderWidth: 0 }],
    };
    if (state.charts.donut) {
      state.charts.donut.data = donutData;
      state.charts.donut.update();
    } else {
      state.charts.donut = new Chart($("#adminDonutChart"), {
        type: "doughnut",
        data: donutData,
        options: { responsive: true, maintainAspectRatio: false, cutout: "73%", plugins: { legend: { display: false } } },
      });
    }
    $("#adminDetailLegend").innerHTML = labels.map((label, index) => `
      <span class="legend-item"><i class="legend-dot" style="background:${sentimentColors[index]}"></i>
        ${sentimentLabel(label)} <strong>${Number(detail.distribusi_sentimen?.[label]?.persen || 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</strong>
      </span>`).join("");

    const trends = detail.tren_bulanan || [];
    const trendData = {
      labels: trends.map((item) => {
        const [year, month] = item.bulan.split("-");
        return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("id-ID", { month: "short", year: "2-digit" });
      }),
      datasets: labels.map((label, index) => ({
        label: sentimentLabel(label),
        data: trends.map((item) => Number(item.distribusi_sentimen?.[label] || 0)),
        borderColor: sentimentColors[index],
        backgroundColor: sentimentColors[index],
        tension: .35,
        pointRadius: 3,
      })),
    };
    if (state.charts.trend) {
      state.charts.trend.data = trendData;
      state.charts.trend.update();
    } else {
      state.charts.trend = new Chart($("#adminTrendChart"), {
        type: "line",
        data: trendData,
        options: { responsive: true, maintainAspectRatio: false, interaction: { intersect: false, mode: "index" }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
      });
    }
  }

  function renderPopularKeywords(keywords) {
    $("#adminPopularKeywords").innerHTML = keywords.length
      ? keywords.map((item) => {
        const sentiment = sentimentName(item.sentimen_dominan);
        return `<span class="popular-keyword"><strong>${escapeHtml(item.kata)}</strong>
          <span>${Number(item.jumlah).toLocaleString("id-ID")}</span>
          <span class="sentiment-badge ${sentiment}">${sentimentLabel(sentiment)}</span>
        </span>`;
      }).join("")
      : '<p class="empty-inline">Belum ada kata kunci yang disampaikan.</p>';
  }

  function currentSentiment(review) {
    return review[modelFields[state.model][0]];
  }

  function renderReview(review) {
    const sentiment = sentimentName(currentSentiment(review));
    const date = new Date(review.tanggal);
    const dateLabel = Number.isNaN(date.getTime())
      ? "Tanggal tidak tersedia"
      : date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    const rows = Object.entries(modelFields).map(([key, fields]) => {
      const prediction = sentimentName(review[fields[0]]);
      const probability = Number(review[fields[1]]?.[prediction] || 0);
      return `<div class="model-row" data-label="${prediction}">
        <strong>${modelNames[key]}</strong><span>${sentimentLabel(prediction)}</span>
        <span class="prob-track" aria-hidden="true"><span class="prob-fill" style="width:${Math.max(0, Math.min(100, probability * 100))}%"></span></span>
        <span>${(probability * 100).toFixed(0)}%</span>
      </div>`;
    }).join("");
    const explanation = state.explanations.get(`${review.id}:${state.model}`);
    const explanationChips = explanation
      ? explanation.kata.map((word) => {
        const negative = Number(word.kontribusi) < 0;
        return `<span class="word-chip${negative ? " negative" : ""}" title="Kontribusi ${Number(word.kontribusi).toFixed(3)}">${escapeHtml(word.kata)}</span>`;
      }).join("") || '<span class="word-chip">Tidak ada kata penentu</span>'
      : "";

    return `<article class="review-card" data-review-id="${Number(review.id)}">
      <div class="review-top"><div class="review-author">
        <span class="avatar" aria-hidden="true">${escapeHtml((review.nama_peserta || "?").trim().charAt(0).toUpperCase())}</span>
        <div><p class="review-name">${escapeHtml(review.nama_peserta)}</p><p class="review-date">${escapeHtml(dateLabel)}</p></div>
      </div>
      <div class="review-badges">${review.model_berbeda ? '<span class="disagreement" title="Model tidak sepakat">⚑</span>' : ""}
        <span class="sentiment-badge ${sentiment}">${sentimentLabel(sentiment)}</span>
      </div></div>
      <p class="review-comment">${escapeHtml(review.komentar)}</p>
      ${(review.kata_kunci || []).length ? `<div class="review-keywords">${review.kata_kunci.map((word) => `<span class="word-chip">${escapeHtml(word)}</span>`).join("")}</div>` : ""}
      <div class="model-breakdown" aria-label="Prediksi dan probabilitas dari setiap model">${rows}</div>
      <div class="explain-row">
        <button type="button" class="explain-button" data-explain-id="${Number(review.id)}">${explanation ? "Sembunyikan alasan" : "Mengapa?"}</button>
        <div class="explanation">${explanationChips}</div>
      </div>
      <div class="explain-error hidden" role="alert"></div>
    </article>`;
  }

  function renderReviews() {
    const search = $("#adminReviewSearch").value.trim().toLocaleLowerCase("id");
    const sentiment = $("#adminSentimentFilter").value;
    const filtered = state.reviews.filter((review) => {
      const content = `${review.nama_peserta} ${review.komentar} ${(review.kata_kunci || []).join(" ")}`.toLocaleLowerCase("id");
      return (!search || content.includes(search))
        && (!sentiment || sentimentName(currentSentiment(review)) === sentiment);
    });
    const total = state.detail?.total_ulasan || 0;
    $("#adminReviewCount").textContent = `${filtered.length}${filtered.length !== total ? ` dari ${total}` : ""} komentar`;
    $("#adminReviewEmpty").classList.toggle("hidden", filtered.length > 0);
    $("#adminReviewList").innerHTML = filtered.map(renderReview).join("");
    $("#adminLoadMore").classList.toggle("hidden", !state.hasMore || Boolean(search || sentiment));
  }

  async function explainReview(id, button) {
    const cacheKey = `${id}:${state.model}`;
    if (state.explanations.has(cacheKey)) {
      state.explanations.delete(cacheKey);
      renderReviews();
      return;
    }
    button.disabled = true;
    button.textContent = "Memuat...";
    try {
      const result = await api(`/api/ulasan/${encodeURIComponent(id)}/explain?model=${encodeURIComponent(state.model)}`);
      state.explanations.set(cacheKey, result);
      renderReviews();
    } catch (error) {
      const card = button.closest(".review-card");
      const message = card.querySelector(".explain-error");
      message.textContent = error.message;
      message.classList.remove("hidden");
      button.disabled = false;
      button.textContent = "Coba lagi";
    }
  }

  async function loadDetail(programId = state.selectedProgram, append = false) {
    if (!programId) return;
    state.selectedProgram = String(programId);
    $("#adminDetailProgram").value = state.selectedProgram;
    $("#adminDetailError").classList.add("hidden");
    $("#adminReviewError").classList.add("hidden");
    if (!append) {
      $("#adminDetailLoading").classList.remove("hidden");
      $("#adminDetailContent").classList.add("hidden");
      state.reviews = [];
      state.offset = 0;
      state.detail = null;
    } else {
      state.loadingMore = true;
      $("#adminLoadMore").disabled = true;
      $("#adminLoadMore").textContent = "Memuat...";
    }
    const requestedOffset = append ? state.offset : 0;
    try {
      const detail = await api(`/api/program/${encodeURIComponent(programId)}/detail?model=${encodeURIComponent(state.model)}&limit=50&offset=${requestedOffset}`);
      state.detail = detail;
      state.offset = requestedOffset + detail.ulasan.length;
      state.hasMore = state.offset < detail.total_ulasan;
      state.reviews = append ? state.reviews.concat(detail.ulasan) : detail.ulasan;
      $("#detailAdminTitle").textContent = detail.program.nama;
      $("#adminDetailDescription").textContent = `${detail.total_ulasan} ulasan · ${detail.program.deskripsi}`;
      renderScore(detail);
      drawCharts(detail);
      renderPopularKeywords(detail.kata_kunci_populer || []);
      renderReviews();
      $("#adminDetailContent").classList.remove("hidden");
      $("#adminLoadMore").disabled = false;
      $("#adminLoadMore").textContent = "Muat lebih banyak";
      $("#adminLoadMore").classList.toggle("hidden", !state.hasMore);
    } catch (error) {
      showError($("#adminDetailError"), error, "Detail program tidak dapat dimuat");
    } finally {
      $("#adminDetailLoading").classList.add("hidden");
      state.loadingMore = false;
    }
  }

  async function initialize() {
    try {
      state.programs = await api("/api/program");
      const select = $("#adminDetailProgram");
      select.innerHTML = state.programs.map((program) =>
        `<option value="${Number(program.id)}">${escapeHtml(program.nama)}</option>`
      ).join("");
      if (!state.programs.length) {
        select.innerHTML = '<option value="">Belum ada program</option>';
        return;
      }
      state.selectedProgram = String(state.programs[0].id);
      await Promise.all([loadOverview(), loadDetail()]);
    } catch (error) {
      showError($("#adminOverviewError"), error, "Data program tidak dapat dimuat");
    }
  }

  $("#adminModelPicker").addEventListener("change", async (event) => {
    state.model = event.target.value;
    state.explanations.clear();
    await Promise.all([loadOverview(), loadDetail()]);
  });
  $("#adminDetailProgram").addEventListener("change", (event) => loadDetail(event.target.value));
  $("#adminProgramCards").addEventListener("click", (event) => {
    const card = event.target.closest("[data-admin-program-id]");
    if (!card) return;
    loadDetail(card.dataset.adminProgramId);
    window.AdminApp.showPanel("detail");
  });
  $("#adminReviewSearch").addEventListener("input", renderReviews);
  $("#adminSentimentFilter").addEventListener("change", renderReviews);
  $("#adminReviewList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-explain-id]");
    if (button) explainReview(button.dataset.explainId, button);
  });
  $("#adminLoadMore").addEventListener("click", () => {
    if (!state.loadingMore && state.hasMore) loadDetail(state.selectedProgram, true);
  });

  window.AdminDashboard = { initialize, loadDetail, loadOverview };
})();

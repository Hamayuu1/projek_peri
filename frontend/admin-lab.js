(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const examples = {
    positive: "Pendampingnya sangat ramah, materi dijelaskan dengan jelas, dan pelatihan ini bermanfaat untuk usaha saya.",
    neutral: "Materinya cukup menarik, tetapi waktu praktik terasa kurang dan fasilitasnya biasa saja.",
    negative: "Saya tidak puas karena fasilitas kurang nyaman dan penjelasan belum cukup jelas.",
  };
  const modelNames = { nb: "Naive Bayes", svm: "SVM", ensemble: "Ensemble" };
  const colors = {
    positif: "#1f6f5c",
    netral: "#a5822a",
    negatif: "#c2571a",
  };

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character]);
  }

  function setNotice(message, type = "success") {
    const notice = $("#adminNotice");
    notice.textContent = message;
    notice.className = `notice${type === "error" ? " error" : type === "info" ? " info" : ""}`;
    notice.classList.remove("hidden");
  }

  function setBusy(button, busy, label) {
    button.disabled = busy;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = label;
    } else {
      button.innerHTML = button.dataset.originalText || label;
      delete button.dataset.originalText;
    }
  }

  function renderImportReport(report) {
    const rejected = Array.isArray(report.penolakan) ? report.penolakan : [];
    $("#importReport").innerHTML = `<div class="report-summary">
      <div><span>Total baris</span><strong>${Number(report.jumlah_baris || 0).toLocaleString("id-ID")}</strong></div>
      <div class="report-accepted"><span>Berhasil diimpor</span><strong>${Number(report.masuk || 0).toLocaleString("id-ID")}</strong></div>
      <div class="report-rejected"><span>Ditolak</span><strong>${Number(report.ditolak || 0).toLocaleString("id-ID")}</strong></div>
    </div>${rejected.length
      ? `<details class="rejection-details"><summary>Lihat ${rejected.length} catatan penolakan</summary><ul>${rejected.map((item) => `<li><strong>Baris ${Number(item.baris)}:</strong> ${escapeHtml(item.alasan)}</li>`).join("")}</ul></details>`
      : '<p class="success-caption">Semua baris berhasil diimpor.</p>'}`;
    $("#importReport").classList.remove("hidden");
  }

  function setFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setNotice("Pilih file dengan ekstensi .csv.", "error");
      $("#csvFile").value = "";
      $("#fileName").textContent = "Pilih atau letakkan file CSV di sini";
      return;
    }
    $("#fileName").textContent = file.name;
    $("#dropZone").classList.add("file-selected");
  }

  async function importCsv(event) {
    event.preventDefault();
    const file = $("#csvFile").files?.[0];
    if (!file) {
      setNotice("Pilih file CSV yang akan diimpor.", "error");
      return;
    }
    setBusy($("#importButton"), true, "Mengimpor...");
    try {
      const body = new FormData();
      body.append("file", file);
      const report = await window.AdminAuth.requestJson("/api/admin/import", {
        method: "POST",
        body,
      });
      renderImportReport(report);
      setNotice(`${Number(report.masuk || 0)} dari ${Number(report.jumlah_baris || 0)} baris berhasil diimpor.`, report.ditolak ? "info" : "success");
    } catch (error) {
      setNotice(`Impor CSV gagal: ${error.message}`, "error");
    } finally {
      setBusy($("#importButton"), false, "Impor data");
    }
  }

  async function retrain() {
    setBusy($("#retrainButton"), true, "Melatih ulang...");
    $("#retrainResults").classList.add("hidden");
    try {
      const metrics = await window.AdminAuth.requestJson("/api/admin/retrain", { method: "POST" });
      window.PeriMetrics.renderDashboard($("#retrainMetricsDashboard"), metrics, {
        demoMode: false,
        showTopWords: false,
      });
      $("#retrainResults").classList.remove("hidden");
      $("#retrainResults").scrollIntoView({ behavior: "smooth", block: "start" });
      setNotice(`Pelatihan selesai. Model terbaik berdasarkan macro F1: ${window.PeriMetrics.modelLabels[metrics.model_terbaik_macro_f1] || metrics.model_terbaik_macro_f1}.`);
    } catch (error) {
      setNotice(`Pelatihan ulang gagal: ${error.message}`, "error");
    } finally {
      setBusy($("#retrainButton"), false, "Latih ulang model");
    }
  }

  async function deleteDemoData() {
    if (!window.confirm("Hapus semua ulasan yang ditandai sebagai data demo? Ulasan lainnya tidak akan dihapus.")) return;
    setBusy($("#deleteDemoButton"), true, "Menghapus...");
    try {
      const result = await window.AdminAuth.requestJson("/api/admin/demo-data", { method: "DELETE" });
      setNotice(result.message || `${Number(result.terhapus || 0)} ulasan demo dihapus.`);
    } catch (error) {
      setNotice(`Data demo tidak dapat dihapus: ${error.message}`, "error");
    } finally {
      setBusy($("#deleteDemoButton"), false, "Hapus Data Demo");
    }
  }

  function renderAnalysis(result) {
    const stages = result.preprocessing || {};
    const stageNames = [
      ["case_folding", "Penyeragaman huruf"],
      ["cleaning", "Pembersihan teks"],
      ["normalisasi_slang", "Normalisasi kata"],
      ["stopword_removal", "Penyaringan kata umum"],
      ["stemming", "Bentuk dasar kata"],
    ];
    const steps = stageNames.map(([key, title]) => `
      <li><strong>${title}</strong><p>${escapeHtml(stages[key] || "(kosong)")}</p></li>`).join("");
    const predictions = Object.entries(modelNames).map(([key, name]) => {
      const resultModel = result.prediksi?.[key];
      const label = String(resultModel?.prediksi || "netral").toLowerCase();
      const probabilities = resultModel?.probabilitas || {};
      const words = result.penjelasan?.[key]?.kata || [];
      return `<article class="card analysis-model-card">
        <div class="analysis-model-title"><strong>${name}</strong><span class="sentiment-badge ${label}">${escapeHtml(label)}</span></div>
        <div class="probability-list">${Object.entries(probabilities).map(([sentiment, value]) => {
          const percentage = Math.max(0, Math.min(100, Number(value) * 100));
          const normalized = String(sentiment).toLowerCase();
          return `<div class="analysis-prob-row"><span>${escapeHtml(sentiment)}</span>
            <span class="analysis-prob-track"><span style="width:${percentage}%;--prob-color:${colors[normalized] || "#766b72"}"></span></span>
            <strong>${percentage.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</strong></div>`;
        }).join("")}</div>
        <div class="decision-words"><span>Kata penentu</span><div class="explanation">
          ${words.slice(0, 8).map((word) => `<span class="word-chip${Number(word.kontribusi) < 0 ? " negative" : ""}" title="Kontribusi ${Number(word.kontribusi).toFixed(3)}">${escapeHtml(word.kata)}</span>`).join("") || '<span class="muted-caption">Tidak tersedia.</span>'}
        </div></div>
      </article>`;
    }).join("");
    return `<section class="preprocessing-result"><h4>Ringkasan pemrosesan</h4>
      <ol class="preprocessing-steps">${steps}</ol>
      <div class="final-text"><span>Teks yang dianalisis</span><strong>${escapeHtml(result.komentar_bersih)}</strong></div>
    </section><section class="analysis-model-section"><h4>Hasil dari tiap model</h4>
      <div class="analysis-model-grid">${predictions}</div>
      <p class="metric-footnote">Kata penentu menjelaskan pola yang dipakai model, bukan bukti sebab-akibat.</p>
    </section>`;
  }

  async function analyze(event) {
    event.preventDefault();
    const comment = $("#adminAnalysisText").value.trim();
    if (!comment) {
      $("#adminAnalysisText").reportValidity();
      return;
    }
    $("#adminAnalysisError").classList.add("hidden");
    $("#adminAnalysisResults").classList.add("hidden");
    $("#adminAnalysisLoading").classList.remove("hidden");
    setBusy($("#adminAnalysisButton"), true, "Menganalisis...");
    try {
      const result = await window.AdminAuth.requestJson("/api/analisis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ komentar: comment }),
      });
      $("#adminAnalysisResults").innerHTML = renderAnalysis(result);
      $("#adminAnalysisResults").classList.remove("hidden");
    } catch (error) {
      $("#adminAnalysisError").textContent = `Analisis tidak dapat dilakukan: ${error.message}`;
      $("#adminAnalysisError").classList.remove("hidden");
    } finally {
      $("#adminAnalysisLoading").classList.add("hidden");
      setBusy($("#adminAnalysisButton"), false, "Analisis komentar");
    }
  }

  async function loadLabData(force = false) {
    if ($("#labMetricsDashboard").dataset.loaded === "true" && !force) return;
    $("#labMetricsLoading").classList.remove("hidden");
    $("#labMetricsError").classList.add("hidden");
    $("#labMetricsDashboard").classList.add("hidden");
    $("#labTopWordsError").classList.add("hidden");
    $("#labTopWordsGrid").replaceChildren();
    try {
      const metrics = await window.AdminAuth.requestJson("/api/metrics");
      window.PeriMetrics.renderDashboard($("#labMetricsDashboard"), metrics, {
        demoMode: false,
        showTopWords: false,
      });
      $("#labMetricsDashboard").dataset.loaded = "true";
      $("#labMetricsDashboard").classList.remove("hidden");
    } catch (error) {
      $("#labMetricsError").textContent = `Metrik tidak dapat dimuat: ${error.message}`;
      $("#labMetricsError").classList.remove("hidden");
    } finally {
      $("#labMetricsLoading").classList.add("hidden");
    }
    try {
      const topWords = await window.AdminAuth.requestJson("/api/top-words");
      $("#labTopWordsGrid").innerHTML = window.PeriMetrics.topWordCards(topWords);
    } catch (error) {
      $("#labTopWordsError").textContent = `Kata teratas tidak dapat dimuat: ${error.message}`;
      $("#labTopWordsError").classList.remove("hidden");
    }
  }

  const fileInput = $("#csvFile");
  const dropZone = $("#dropZone");
  fileInput.addEventListener("change", () => setFile(fileInput.files?.[0]));
  dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.classList.add("drag-over");
  });
  dropZone.addEventListener("dragleave", (event) => {
    if (!event.relatedTarget || !dropZone.contains(event.relatedTarget)) dropZone.classList.remove("drag-over");
  });
  dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropZone.classList.remove("drag-over");
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      fileInput.files = transfer.files;
      setFile(file);
    } catch {
      setNotice("File tidak dapat dipilih dari area drop. Gunakan tombol pilih file.", "error");
    }
  });
  $("#importForm").addEventListener("submit", importCsv);
  $("#retrainButton").addEventListener("click", retrain);
  $("#deleteDemoButton").addEventListener("click", deleteDemoData);
  $("#labRefreshButton").addEventListener("click", () => loadLabData(true));
  $("#adminAnalysisForm").addEventListener("submit", analyze);
  document.querySelectorAll("[data-example]").forEach((button) => {
    button.addEventListener("click", () => {
      $("#adminAnalysisText").value = examples[button.dataset.example] || "";
      $("#adminAnalysisText").focus();
    });
  });

  window.AdminLab = { load: loadLabData };
})();

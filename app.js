var INCOME_CATEGORIES = [
  "Donasi / Infaq",
  "Setoran PDAM Masjid",
  "Penjualan Galon Personal",
  "Penjualan Galon Agen",
  "Penjualan Air Masak (Jerigen)",
  "Penjualan Galon Kecil",
  "Gratis Pengisian Depot",
  "SPP / Infaq PAUD",
  "SPP / Infaq TPQ",
  "Layanan Ambulance",
  "Lainnya"
];

var EXPENSE_CATEGORIES = [
  "BBM & Transport",
  "Perawatan Kendaraan",
  "Listrik",
  "Air / PDAM",
  "Perlengkapan & Bahan",
  "Kebersihan & Gedung",
  "Honor & SDM",
  "Konsumsi & Kegiatan",
  "Kajian & Dakwah",
  "Santunan Fakir Miskin",
  "Beasiswa Mahasiswa Binaan",
  "Lainnya"
];

var state = {
  auth: null,
  user: null,
  dompet: [],
  allDompetNames: [],
  transaksi: [],
  logAmbulance: [],
  kmAmbulance: [],
  logAktivitas: [],
  penerima: [],
  users: [],
  units: [],
  currentJenis: "Pemasukan",
  buktiBase64: "",
  waParsedRows: [],
  depotCart: {},
  depotExpBuktiBase64: "",
  depotKasLaci: 0,
  ambGiatFotoBase64: "",
  ambCashBuktiBase64: "",
  editAmbFotoBase64: "",
  editTrxBuktiBase64: "",
  sabFotoBase64: "",
  sabPhotoSaldoAkhir: null,
  hasGeminiKey: false,
  importMode: "wa",
  laporanView: "keuangan",
  ringkasanChart: null,
  ringkasanChartMode: "bulanan",
  initialTabSelected: false
};

function getGasUrl() {
  var saved = localStorage.getItem("yayasan_gas_url");
  if (saved && saved.indexOf("https://") === 0) return saved;
  if (window.YAYASAN_CONFIG && window.YAYASAN_CONFIG.GAS_URL && window.YAYASAN_CONFIG.GAS_URL.indexOf("https://") === 0) {
    return window.YAYASAN_CONFIG.GAS_URL;
  }
  return "";
}

function saveTempUrl() {
  var val = document.getElementById("tempGasUrl").value.trim();
  if (val.indexOf("https://") !== 0) {
    showToast("URL harus diawali https://");
    return;
  }
  localStorage.setItem("yayasan_gas_url", val);
  document.getElementById("configWarning").classList.add("hidden");
  showToast("URL tersimpan di browser ini.");
}

function escapeHtml(str) {
  return String(str === undefined || str === null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRp(num) {
  var n = Number(num || 0);
  return "Rp " + n.toLocaleString("id-ID");
}

function todayISO() {
  var d = new Date();
  var m = String(d.getMonth() + 1).padStart(2, "0");
  var day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

function currentMonthISO() {
  return todayISO().slice(0, 7);
}

var BULAN_NAMES_ID = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function formatMonthLabelIndo(ym) {
  var s = String(ym || "").trim();
  var m = s.match(/^(\d{4})-(\d{2})$/);
  if (!m) return s;
  var idx = Number(m[2]) - 1;
  return (BULAN_NAMES_ID[idx] || m[2]) + " " + m[1];
}

function getAvailableMonthOptions() {
  var map = {};
  var now = new Date();
  var curYear = now.getFullYear();

  for (var m = 1; m <= 12; m++) {
    map[curYear + "-" + String(m).padStart(2, "0")] = true;
  }
  for (var back = 0; back < 18; back++) {
    var dt = new Date(now.getFullYear(), now.getMonth() - back, 1);
    var ym = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0");
    map[ym] = true;
  }

  (state.transaksi || []).forEach(function(t) {
    var ym = String(t.tanggal || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) map[ym] = true;
  });
  (state.logAmbulance || []).forEach(function(g) {
    var ym = String(g.tanggal || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) map[ym] = true;
  });
  (state.kmAmbulance || []).forEach(function(k) {
    var ym = String(k.bulan || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) map[ym] = true;
  });

  return Object.keys(map).sort().reverse();
}

function populateMonthSelect(selectId, defaultYm, allowAll) {
  var sel = document.getElementById(selectId);
  if (!sel) return;
  var fallback = defaultYm || currentMonthISO();
  var targetVal = sel.dataset.initialized ? sel.value : (sel.value || fallback);
  var months = getAvailableMonthOptions();
  if (/^\d{4}-\d{2}$/.test(targetVal) && months.indexOf(targetVal) === -1) {
    months.push(targetVal);
    months.sort().reverse();
  }
  var html = allowAll ? '<option value="">Semua Bulan</option>' : "";
  months.forEach(function(ym) {
    html += '<option value="' + ym + '">' + escapeHtml(formatMonthLabelIndo(ym)) + "</option>";
  });
  sel.innerHTML = html;
  if (targetVal === "" && allowAll) {
    sel.value = "";
  } else if (months.indexOf(targetVal) !== -1) {
    sel.value = targetVal;
  } else {
    sel.value = allowAll ? "" : (months[0] || "");
  }
  sel.dataset.initialized = "1";
}

function setSelectMonthValue(selectId, ym) {
  var sel = document.getElementById(selectId);
  if (!sel) return;
  var val = String(ym || "").slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(val)) return;
  var exists = Array.prototype.some.call(sel.options, function(o) { return o.value === val; });
  if (!exists) {
    var opt = document.createElement("option");
    opt.value = val;
    opt.textContent = formatMonthLabelIndo(val);
    var firstMonthIdx = (sel.options[0] && sel.options[0].value === "") ? 1 : 0;
    sel.add(opt, firstMonthIdx < sel.options.length ? sel.options[firstMonthIdx] : null);
  }
  sel.value = val;
  sel.dataset.initialized = "1";
}

function normalizeDateISO(val) {
  if (!val) return "";
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s.indexOf("T") !== -1) {
    var d = new Date(s);
    if (!isNaN(d.getTime())) {
      var m = String(d.getMonth() + 1).padStart(2, "0");
      var day = String(d.getDate()).padStart(2, "0");
      return d.getFullYear() + "-" + m + "-" + day;
    }
  }
  return s.slice(0, 10);
}

function showToast(msg) {
  var el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(function() {
    el.classList.add("hidden");
  }, 3200);
}

var _activeApiCount = 0;

function setGlobalSyncing(active, label) {
  var pill = document.getElementById("syncPill");
  var pillTxt = document.getElementById("syncPillText");
  var bar = document.getElementById("topSyncBar");
  var icon = document.getElementById("refreshTopIcon");
  var btn = document.getElementById("btnRefreshTop");

  document.body.classList.toggle("is-syncing", !!active);
  if (pill) pill.classList.toggle("hidden", !active);
  if (pillTxt && label) pillTxt.textContent = label;
  if (bar) bar.classList.toggle("hidden", !active);
  if (icon) icon.classList.toggle("fa-spin", !!active);
  if (btn) btn.disabled = !!active;
}

function getApiSyncLabel(action) {
  if (action === "getDashboard") return "Memuat ulang data...";
  if (action === "ocrSabBook") return "Membaca tulisan foto (AI)...";
  if (action === "setGeminiKey") return "Menyimpan API Key...";
  if (String(action).indexOf("delete") === 0) return "Menghapus data...";
  if (action === "verifyTransaksi" || action === "approveBatchTransaksi") return "Memverifikasi data...";
  if (action === "login") return "Memeriksa akun...";
  return "Menyimpan data...";
}

async function apiCall(action, extraBody) {
  var url = getGasUrl();
  if (!url) {
    throw new Error("URL Google Apps Script belum diatur.");
  }
  var payload = Object.assign({ action: action }, extraBody || {});
  if (state.auth) {
    payload.auth = state.auth;
  }

  _activeApiCount++;
  setGlobalSyncing(true, getApiSyncLabel(action));
  try {
    var res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });

    var data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || "Terjadi kesalahan pada server.");
    }
    return data;
  } finally {
    _activeApiCount = Math.max(0, _activeApiCount - 1);
    if (_activeApiCount === 0) {
      setGlobalSyncing(false);
    }
  }
}

// INIT & PWA MODE
var deferredInstallPrompt = null;

function getAppMode() {
  return String(window.APP_MODE || "").trim().toLowerCase();
}

function getAuthStorageKey() {
  return "yayasan_auth_" + (getAppMode() || "all");
}

function applyAppModeBranding() {
  var mode = getAppMode();
  var badge = document.getElementById("loginBadge");
  var title = document.getElementById("loginTitle");
  var sub = document.getElementById("loginSubtitle");
  var appTitle = document.getElementById("appTitle");
  var userInput = document.getElementById("loginUsername");

  if (mode === "depot") {
    if (badge) {
      badge.className = "brand-badge badge-blue";
      badge.innerHTML = '<i class="fa-solid fa-droplet"></i> Ash Shalihin Water';
    }
    if (title) title.textContent = "Kasir Depot Air";
    if (sub) sub.textContent = "Aplikasi khusus Penanggung Jawab Depot Air Minum";
    if (appTitle) appTitle.textContent = "Kasir Depot Air";
    if (userInput) userInput.placeholder = "Masukkan username";
  } else if (mode === "bendahara") {
    if (badge) {
      badge.className = "brand-badge";
      badge.innerHTML = '<i class="fa-solid fa-building-columns"></i> Bendahara Yayasan';
    }
    if (title) title.textContent = "Bendahara Umum";
    if (sub) sub.textContent = "Aplikasi khusus Bendahara Umum Yayasan";
    if (appTitle) appTitle.textContent = "Bendahara Yayasan";
    if (userInput) userInput.placeholder = "Masukkan username";
  } else if (mode === "ambulance") {
    if (badge) {
      badge.className = "brand-badge badge-red";
      badge.innerHTML = '<i class="fa-solid fa-truck-medical"></i> Layanan Kesehatan';
    }
    if (title) title.textContent = "Ambulance Ash Shalihin";
    if (sub) sub.textContent = "Aplikasi khusus Penanggung Jawab Ambulance";
    if (appTitle) appTitle.textContent = "Ambulance Ash Shalihin";
    if (userInput) userInput.placeholder = "Masukkan username";
  } else if (mode === "tahfidz") {
    if (badge) {
      badge.className = "brand-badge badge-purple";
      badge.innerHTML = '<i class="fa-solid fa-book-quran"></i> Rumah Tahfidz Ash Shalihin';
    }
    if (title) title.textContent = "Kas Rumah Tahfidz";
    if (sub) sub.textContent = "Aplikasi khusus Penanggung Jawab Rumah Tahfidz";
    if (appTitle) appTitle.textContent = "Kas Rumah Tahfidz";
    if (userInput) userInput.placeholder = "Masukkan username";
  } else if (mode === "tpq") {
    if (badge) {
      badge.className = "brand-badge badge-teal";
      badge.innerHTML = '<i class="fa-solid fa-book-open-reader"></i> TPQ Ash Shalihin';
    }
    if (title) title.textContent = "Kas TPQ";
    if (sub) sub.textContent = "Aplikasi khusus Penanggung Jawab TPQ";
    if (appTitle) appTitle.textContent = "Kas TPQ";
    if (userInput) userInput.placeholder = "Masukkan username";
  } else if (window.YAYASAN_CONFIG && window.YAYASAN_CONFIG.NAMA_YAYASAN && appTitle) {
    appTitle.textContent = window.YAYASAN_CONFIG.NAMA_YAYASAN;
  }
}

function validateUserForAppMode(user) {
  var mode = getAppMode();
  if (mode === "depot" && user.unit !== "Depot Air") {
    return "Aplikasi ini khusus akun PJ Depot Air.";
  }
  if (mode === "bendahara" && user.role !== "bendahara") {
    return "Aplikasi ini khusus akun Bendahara Umum.";
  }
  if (mode === "ambulance" && user.unit !== "Ambulance") {
    return "Aplikasi ini khusus akun PJ Ambulance.";
  }
  if (mode === "tahfidz" && user.unit !== "Rumah Tahfidz") {
    return "Aplikasi ini khusus akun PJ Rumah Tahfidz.";
  }
  if (mode === "tpq" && user.unit !== "TPQ") {
    return "Aplikasi ini khusus akun PJ TPQ.";
  }
  return "";
}

function installPwaApp() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then(function() {
      deferredInstallPrompt = null;
      var b1 = document.getElementById("btnInstallPwa");
      var guide = document.getElementById("installGuideBox");
      if (b1) b1.classList.add("hidden");
      if (guide) guide.classList.add("hidden");
    });
    return;
  }
  var guideEl = document.getElementById("installGuideBox");
  if (!guideEl) return;
  if (!guideEl.classList.contains("hidden")) {
    guideEl.classList.add("hidden");
    return;
  }
  var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
  guideEl.innerHTML = isIos
    ? "<strong>Pasang di iPhone / iPad:</strong><br>Buka di Safari &rarr; ketuk ikon <strong>Share</strong> &rarr; pilih <strong>Add to Home Screen</strong>."
    : "<strong>Pasang Aplikasi:</strong><br>Buka halaman ini di browser <strong>Chrome / Edge</strong> &rarr; ketuk menu <strong>(&vellip;)</strong> &rarr; pilih <strong>Install app / Tambahkan ke layar utama</strong>.";
  guideEl.classList.remove("hidden");
}

window.addEventListener("beforeinstallprompt", function(e) {
  e.preventDefault();
  deferredInstallPrompt = e;
  var b1 = document.getElementById("btnInstallPwa");
  if (b1) b1.classList.remove("hidden");
});

document.addEventListener("DOMContentLoaded", function() {
  applyAppModeBranding();

  var isStandalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone;
  var btnInstall = document.getElementById("btnInstallPwa");
  if (btnInstall && !isStandalone) {
    btnInstall.classList.remove("hidden");
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(function() {});
  }

  if (!getGasUrl()) {
    document.getElementById("configWarning").classList.remove("hidden");
  }

  document.getElementById("trxTanggal").value = todayISO();
  document.getElementById("filterMonthRingkasan").value = todayISO().slice(5, 7);
  populateMonthSelect("filterTrxMonth", currentMonthISO(), true);

  var authKey = getAuthStorageKey();
  var savedAuth = localStorage.getItem(authKey) || (!getAppMode() ? (localStorage.getItem("yayasan_auth") || sessionStorage.getItem("yayasan_auth")) : null);
  if (savedAuth && getGasUrl()) {
    try {
      state.auth = JSON.parse(savedAuth);
      localStorage.setItem(authKey, savedAuth);
      loadDashboard();
    } catch (e) {
      localStorage.removeItem(authKey);
      document.getElementById("loadingScreen").classList.add("hidden");
      document.getElementById("authScreen").classList.remove("hidden");
    }
  } else {
    document.getElementById("loadingScreen").classList.add("hidden");
    document.getElementById("authScreen").classList.remove("hidden");
  }

  document.getElementById("loginForm").addEventListener("submit", handleLogin);
  document.getElementById("trxForm").addEventListener("submit", handleAddTransaksi);
  document.getElementById("penerimaForm").addEventListener("submit", handleAddPenerima);
  document.getElementById("userForm").addEventListener("submit", handleAddUser);
  document.getElementById("dompetForm").addEventListener("submit", handleAddDompet);
});

async function handleLogin(e) {
  e.preventDefault();
  var username = document.getElementById("loginUsername").value.trim();
  var pin = document.getElementById("loginPin").value.trim();
  var alertBox = document.getElementById("loginAlert");
  var btn = document.getElementById("btnLogin");

  alertBox.classList.add("hidden");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Memeriksa...';

  try {
    state.auth = null;
    var res = await apiCall("login", { username: username, pin: pin });
    var modeErr = validateUserForAppMode(res.user);
    if (modeErr) {
      throw new Error(modeErr);
    }
    state.auth = { username: username, pin: pin };
    localStorage.setItem(getAuthStorageKey(), JSON.stringify(state.auth));
    state.user = res.user;
    await loadDashboard();
  } catch (err) {
    alertBox.textContent = err.message;
    alertBox.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Masuk';
  }
}

function logout() {
  localStorage.removeItem(getAuthStorageKey());
  if (!getAppMode()) {
    localStorage.removeItem("yayasan_auth");
    sessionStorage.removeItem("yayasan_auth");
  }
  state.auth = null;
  state.user = null;
  state.initialTabSelected = false;
  document.getElementById("loadingScreen").classList.add("hidden");
  document.getElementById("appScreen").classList.add("hidden");
  document.getElementById("authScreen").classList.remove("hidden");
  document.getElementById("loginPin").value = "";
}

async function refreshData() {
  await loadDashboard();
  showToast("Data berhasil diperbarui.");
}

async function loadDashboard() {
  try {
    var data = await apiCall("getDashboard");
    state.user = data.user;
    state.dompet = data.dompet || [];
    state.allDompetNames = data.allDompetNames || state.dompet.map(function(d) { return d.nama_dompet; });
    state.transaksi = (data.transaksi || []).map(function(t) {
      t.tanggal = normalizeDateISO(t.tanggal);
      return t;
    });
    state.logAmbulance = (data.log_ambulance || []).map(function(g) {
      g.tanggal = normalizeDateISO(g.tanggal);
      return g;
    });
    state.kmAmbulance = (data.km_ambulance || []).map(function(k) {
      k.bulan = String(k.bulan || "").slice(0, 7);
      return k;
    });
    state.logAktivitas = data.log_aktivitas || [];
    state.penerima = data.penerima || [];
    state.users = data.users || [];
    state.units = data.units || [];
    state.hasGeminiKey = !!data.has_gemini_key;

    var modeErrDash = validateUserForAppMode(data.user);
    if (modeErrDash) {
      logout();
      showToast(modeErrDash);
      return;
    }

    document.getElementById("loadingScreen").classList.add("hidden");
    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appScreen").classList.remove("hidden");
    var roleLabel = state.user.role === "bendahara" ? "Bendahara Umum" : ("PJ " + state.user.unit);
    var namaClean = (state.user.nama || "").trim();
    var hasCustomName = namaClean && namaClean.toLowerCase() !== roleLabel.toLowerCase() &&
      namaClean.toLowerCase() !== (state.user.unit || "").toLowerCase();
    var badgeText = hasCustomName ? (namaClean + " (" + roleLabel + ")") : roleLabel;
    var userBadgeEl = document.getElementById("userBadge");
    userBadgeEl.textContent = badgeText;
    userBadgeEl.classList.toggle("hidden", !!getAppMode() && !hasCustomName);

    var isBendahara = state.user.role === "bendahara";
    var isDepot = state.user.unit === "Depot Air";
    var isAmbulance = state.user.unit === "Ambulance";
    document.querySelectorAll(".bendahara-only").forEach(function(el) {
      el.classList.toggle("hidden", !isBendahara);
    });
    document.querySelectorAll(".depot-only").forEach(function(el) {
      el.classList.toggle("hidden", !isDepot);
    });
    document.querySelectorAll(".ambulance-only").forEach(function(el) {
      el.classList.toggle("hidden", !isAmbulance);
    });
    document.querySelectorAll(".bendahara-or-amb").forEach(function(el) {
      el.classList.toggle("hidden", !(isBendahara || isAmbulance));
    });
    document.querySelectorAll(".standard-unit-only").forEach(function(el) {
      el.classList.toggle("hidden", isDepot || isAmbulance);
    });
    document.getElementById("pjPendingHint").classList.toggle("hidden", isBendahara);

    populateSelects();
    renderAll();

    if (!state.initialTabSelected) {
      state.initialTabSelected = true;
      if (isDepot) {
        var depotTabBtn = document.querySelector('[data-tab="tabDepotJual"]');
        switchTab("tabDepotJual", depotTabBtn);
      } else if (isAmbulance) {
        var ambTabBtn = document.querySelector('[data-tab="tabAmbGiat"]');
        switchTab("tabAmbGiat", ambTabBtn);
      } else {
        var sumTabBtn = document.querySelector('[data-tab="tabRingkasan"]');
        switchTab("tabRingkasan", sumTabBtn);
      }
    }
  } catch (err) {
    showToast(err.message);
    if (err.message.toLowerCase().indexOf("sesi") !== -1) {
      logout();
    } else if (document.getElementById("appScreen").classList.contains("hidden")) {
      document.getElementById("loadingScreen").classList.add("hidden");
      document.getElementById("authScreen").classList.remove("hidden");
    }
  }
}

function switchTab(tabId, btn) {
  document.querySelectorAll(".tab-panel").forEach(function(p) {
    p.classList.add("hidden");
  });
  document.querySelectorAll(".tab-btn").forEach(function(b) {
    b.classList.remove("active");
  });
  document.getElementById(tabId).classList.remove("hidden");
  if (btn) btn.classList.add("active");

  var depotBar = document.getElementById("depotSummaryCards");
  if (depotBar) {
    var showDepotBar = state.user && state.user.unit === "Depot Air" &&
      (tabId === "tabDepotJual" || tabId === "tabDepotKeluar" || tabId === "tabDepotSetor");
    depotBar.classList.toggle("hidden", !showDepotBar);
  }

  var ambBar = document.getElementById("ambSummaryCards");
  if (ambBar) {
    var showAmbBar = state.user && state.user.unit === "Ambulance" &&
      (tabId === "tabAmbGiat" || tabId === "tabAmbKeluar");
    ambBar.classList.toggle("hidden", !showAmbBar);
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function populateSelects() {
  var isBendahara = state.user.role === "bendahara";
  var unitSel = document.getElementById("trxUnit");
  var filterUnit = document.getElementById("filterTrxUnit");
  var filterLogUnit = document.getElementById("filterLogUnit");

  unitSel.innerHTML = "";
  filterUnit.innerHTML = '<option value="">Semua Unit</option>';
  if (filterLogUnit) filterLogUnit.innerHTML = '<option value="">Semua Unit</option>';

  var unitOptions = isBendahara ? state.units : [state.user.unit];
  unitOptions.forEach(function(u) {
    unitSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + '</option>');
    filterUnit.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + '</option>');
    if (filterLogUnit) {
      filterLogUnit.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + '</option>');
    }
  });
  if (!isBendahara) filterUnit.value = "";
  if (filterLogUnit && !isBendahara) filterLogUnit.value = "";
  var wrapUnit = unitSel && unitSel.closest ? unitSel.closest(".form-group") : null;
  if (wrapUnit) wrapUnit.classList.toggle("hidden", !isBendahara && unitOptions.length <= 1);

  var sumberSel = document.getElementById("trxDompetSumber");
  var tujuanSel = document.getElementById("trxDompetTujuan");
  sumberSel.innerHTML = "";
  tujuanSel.innerHTML = "";

  var myWallets = state.dompet.map(function(d) { return d.nama_dompet; });
  var targetWallets = isBendahara ? myWallets : state.allDompetNames;

  myWallets.forEach(function(name) {
    sumberSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>');
  });

  targetWallets.forEach(function(name) {
    tujuanSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>');
  });

  // Populate dropdowns di tab Import Chat WA
  var waUnitSel = document.getElementById("waUnit");
  var waDompetSel = document.getElementById("waDompet");
  if (waUnitSel && waDompetSel) {
    waUnitSel.innerHTML = "";
    unitOptions.forEach(function(u) {
      waUnitSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + '</option>');
    });
    if (isBendahara && unitOptions.indexOf("Depot Air") !== -1) {
      waUnitSel.value = "Depot Air";
    }

    waDompetSel.innerHTML = "";
    myWallets.forEach(function(name) {
      waDompetSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + '</option>');
    });
    if (myWallets.indexOf("Kas Tunai Depot") !== -1) {
      waDompetSel.value = "Kas Tunai Depot";
    }
  }

  // Populate dropdowns Mutasi Bank BSI (Bendahara)
  var bsiDompetSel = document.getElementById("bsiDompet");
  var bsiUnitSel = document.getElementById("bsiUnit");
  var bsiMutasiTargetSel = document.getElementById("bsiMutasiTarget");
  if (bsiDompetSel && bsiUnitSel && bsiMutasiTargetSel) {
    bsiDompetSel.innerHTML = "";
    bsiMutasiTargetSel.innerHTML = "";
    myWallets.forEach(function(name) {
      bsiDompetSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + "</option>");
      bsiMutasiTargetSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + "</option>");
    });
    if (myWallets.indexOf("Rekening Kesehatan") !== -1) bsiDompetSel.value = "Rekening Kesehatan";
    if (myWallets.indexOf("Rekening Yayasan") !== -1) bsiMutasiTargetSel.value = "Rekening Yayasan";

    bsiUnitSel.innerHTML = "";
    unitOptions.forEach(function(u) {
      bsiUnitSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + "</option>");
    });
    if (unitOptions.indexOf("Ambulance") !== -1) bsiUnitSel.value = "Ambulance";
  }

  // Populate filter tahun di tab Ringkasan
  var yearSel = document.getElementById("filterYearRingkasan");
  if (yearSel) {
    var curYear = todayISO().slice(0, 4);
    var prevYear = yearSel.value;
    var yearsMap = {};
    yearsMap[curYear] = true;
    state.transaksi.forEach(function(t) {
      var y = String(t.tanggal || "").slice(0, 4);
      if (/^\d{4}$/.test(y)) yearsMap[y] = true;
    });
    var years = Object.keys(yearsMap).sort().reverse();
    yearSel.innerHTML = '<option value="">Semua Tahun</option>';
    years.forEach(function(y) {
      yearSel.insertAdjacentHTML("beforeend", '<option value="' + y + '">Tahun ' + y + "</option>");
    });
    yearSel.value = yearSel.dataset.initialized ? prevYear : curYear;
    yearSel.dataset.initialized = "1";
  }

  populateMonthSelect("filterTrxMonth", currentMonthISO(), true);
  populateMonthSelect("filterLogMonth", "", true);
  populateMonthSelect("depotWaMonth", currentMonthISO(), false);
  populateMonthSelect("ambFilterMonth", currentMonthISO(), false);
  populateMonthSelect("bendAmbMonth", currentMonthISO(), false);
  populateMonthSelect("sabMonth", currentMonthISO(), false);

  // Populate dropdowns Buku Kas SAB (Bendahara)
  var sabDompetSel = document.getElementById("sabDompet");
  var sabUnitSel = document.getElementById("sabUnit");
  if (sabDompetSel && sabUnitSel) {
    sabDompetSel.innerHTML = "";
    myWallets.forEach(function(name) {
      sabDompetSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(name) + '">' + escapeHtml(name) + "</option>");
    });
    if (myWallets.indexOf("Kas Tunai PDAM") !== -1) sabDompetSel.value = "Kas Tunai PDAM";

    sabUnitSel.innerHTML = "";
    unitOptions.forEach(function(u) {
      sabUnitSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + "</option>");
    });
    if (unitOptions.indexOf("PDAM Masjid") !== -1) sabUnitSel.value = "PDAM Masjid";
  }

  setJenis(state.currentJenis);
}

function setJenis(jenis) {
  var hideMutasi = state.user && state.user.role !== "bendahara" && (state.user.unit === "Rumah Tahfidz" || state.user.unit === "TPQ");
  if (hideMutasi && jenis === "Mutasi") jenis = "Pemasukan";
  state.currentJenis = jenis;
  document.getElementById("optMasuk").className = "jenis-opt" + (jenis === "Pemasukan" ? " active-masuk" : "");
  document.getElementById("optKeluar").className = "jenis-opt" + (jenis === "Pengeluaran" ? " active-keluar" : "");
  document.getElementById("optMutasi").className = "jenis-opt" + (jenis === "Mutasi" ? " active-mutasi" : "") + (hideMutasi ? " hidden" : "");

  var wrapSumber = document.getElementById("wrapDompetSumber");
  var wrapTujuan = document.getElementById("wrapDompetTujuan");
  var isBendahara = state.user && state.user.role === "bendahara";
  var singlePjWallet = !isBendahara && state.dompet && state.dompet.length <= 1;

  if (jenis === "Pemasukan") {
    wrapSumber.classList.add("hidden");
    wrapTujuan.classList.toggle("hidden", singlePjWallet);
    if (!isBendahara && state.dompet[0]) {
      document.getElementById("trxDompetTujuan").value = state.dompet[0].nama_dompet;
    } else if (isBendahara) {
      document.getElementById("trxDompetTujuan").value = "Rekening Yayasan";
    }
  } else if (jenis === "Pengeluaran") {
    wrapSumber.classList.toggle("hidden", singlePjWallet);
    wrapTujuan.classList.add("hidden");
    if (!isBendahara && state.dompet[0]) {
      document.getElementById("trxDompetSumber").value = state.dompet[0].nama_dompet;
    } else if (isBendahara) {
      document.getElementById("trxDompetSumber").value = "Rekening Yayasan";
    }
  } else {
    // Mutasi / Setoran Kas
    wrapSumber.classList.toggle("hidden", singlePjWallet);
    wrapTujuan.classList.remove("hidden");
    if (!isBendahara && state.dompet[0]) {
      document.getElementById("trxDompetSumber").value = state.dompet[0].nama_dompet;
      document.getElementById("trxDompetTujuan").value = "Rekening Yayasan";
    }
  }

  onUnitOrJenisChange();
}

function pickDefaultWalletForUnit(unit) {
  var rekUnit = state.dompet.find(function(d) {
    return d.unit_terkait === unit && String(d.nama_dompet).toLowerCase().indexOf("rekening") !== -1;
  });
  if (rekUnit) return rekUnit.nama_dompet;
  return "Rekening Yayasan";
}

function getCategoriesForUnit(unit, jenis) {
  if (jenis === "Mutasi") {
    return ["Setoran Tunai ke Rekening", "Transfer Antar Rekening", "Drop Kas Operasional", "Lainnya"];
  }
  if (jenis === "Pemasukan") {
    if (unit === "Rumah Tahfidz") return ["Donasi / Infaq", "Lainnya"];
    if (unit === "PAUD") return ["SPP / Infaq PAUD", "Donasi / Infaq", "Lainnya"];
    if (unit === "TPQ") return ["SPP / Infaq TPQ", "Donasi / Infaq", "Lainnya"];
    if (unit === "PDAM Masjid") return ["Setoran PDAM Masjid", "Donasi / Infaq", "Lainnya"];
    if (unit === "Ambulance") return ["Layanan Ambulance", "Donasi / Infaq", "Lainnya"];
    if (unit === "Depot Air") {
      return [
        "Penjualan Galon Personal",
        "Penjualan Galon Agen",
        "Penjualan Air Masak (Jerigen)",
        "Penjualan Galon Kecil",
        "Gratis Pengisian Depot",
        "Donasi / Infaq",
        "Lainnya"
      ];
    }
    return INCOME_CATEGORIES;
  }
  if (unit === "Rumah Tahfidz" || unit === "PAUD" || unit === "TPQ") {
    return [
      "Honor & SDM",
      "Konsumsi & Kegiatan",
      "Perlengkapan & Bahan",
      "Kebersihan & Gedung",
      "Listrik",
      "Air / PDAM",
      "Kajian & Dakwah",
      "Lainnya"
    ];
  }
  return EXPENSE_CATEGORIES;
}

function onUnitOrJenisChange() {
  var unit = document.getElementById("trxUnit").value;
  var wrapPen = document.getElementById("wrapPenerima");
  var selPen = document.getElementById("trxPenerimaSelect");
  var selKat = document.getElementById("trxKategori");
  var isBendahara = state.user && state.user.role === "bendahara";

  if (selKat) {
    var listKat = getCategoriesForUnit(unit, state.currentJenis);

    selKat.innerHTML = "";
    listKat.forEach(function(c) {
      selKat.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(c) + '">' + escapeHtml(c) + "</option>");
    });

    if (state.currentJenis === "Pemasukan") {
      if (unit === "PAUD") selKat.value = "SPP / Infaq PAUD";
      else if (unit === "TPQ") selKat.value = "SPP / Infaq TPQ";
      else if (unit === "PDAM Masjid") selKat.value = "Setoran PDAM Masjid";
      else if (unit === "Ambulance") selKat.value = "Layanan Ambulance";
      else if (unit === "Donasi Umum") selKat.value = "Donasi / Infaq";
    } else if (state.currentJenis === "Pengeluaran") {
      if (unit === "Beasiswa Mahasiswa") selKat.value = "Beasiswa Mahasiswa Binaan";
      else if (unit === "Fakir Miskin") selKat.value = "Santunan Fakir Miskin";
      else if (unit === "Ambulance") selKat.value = "BBM & Transport";
    }
  }

  if (isBendahara) {
    var defWallet = pickDefaultWalletForUnit(unit);
    if (state.currentJenis === "Pemasukan") {
      document.getElementById("trxDompetTujuan").value = defWallet;
    } else if (state.currentJenis === "Pengeluaran") {
      document.getElementById("trxDompetSumber").value = defWallet;
    }
  }

  if (
    state.user &&
    state.user.role === "bendahara" &&
    state.currentJenis === "Pengeluaran" &&
    (unit === "Beasiswa Mahasiswa" || unit === "Fakir Miskin")
  ) {
    wrapPen.classList.remove("hidden");
    var list = state.penerima.filter(function(p) {
      return p.program === unit && String(p.aktif).toUpperCase() === "YA";
    });
    selPen.innerHTML = '<option value="">-- Pilih dari daftar / isi manual --</option>';
    list.forEach(function(p) {
      selPen.insertAdjacentHTML(
        "beforeend",
        '<option value="' + escapeHtml(p.nama) + '" data-nominal="' + Number(p.nominal_rutin || 0) + '">' +
          escapeHtml(p.nama) + (p.keterangan ? " (" + escapeHtml(p.keterangan) + ")" : "") +
        "</option>"
      );
    });
  } else {
    wrapPen.classList.add("hidden");
    selPen.innerHTML = "";
  }
}

function onPenerimaSelected() {
  var sel = document.getElementById("trxPenerimaSelect");
  var opt = sel.options[sel.selectedIndex];
  if (opt && opt.value) {
    document.getElementById("trxPenerimaText").value = opt.value;
    var nom = Number(opt.getAttribute("data-nominal") || 0);
    if (nom > 0) {
      document.getElementById("trxNominal").value = nom;
    }
  }
}

function previewBukti(input) {
  var file = input.files && input.files[0];
  var wrap = document.getElementById("buktiPreviewWrap");
  var img = document.getElementById("buktiPreviewImg");

  if (!file) {
    state.buktiBase64 = "";
    wrap.classList.add("hidden");
    return;
  }

  var reader = new FileReader();
  reader.onload = function(ev) {
    var tempImg = new Image();
    tempImg.onload = function() {
      var maxW = 1000;
      var scale = tempImg.width > maxW ? maxW / tempImg.width : 1;
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(tempImg.width * scale);
      canvas.height = Math.round(tempImg.height * scale);
      var ctx = canvas.getContext("2d");
      ctx.drawImage(tempImg, 0, 0, canvas.width, canvas.height);
      state.buktiBase64 = canvas.toDataURL("image/jpeg", 0.72);
      img.src = state.buktiBase64;
      wrap.classList.remove("hidden");
    };
    tempImg.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

async function handleAddTransaksi(e) {
  e.preventDefault();
  var btn = document.getElementById("btnSubmitTrx");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  try {
    var payload = {
      tanggal: document.getElementById("trxTanggal").value,
      jenis: state.currentJenis,
      unit: document.getElementById("trxUnit").value,
      kategori: document.getElementById("trxKategori").value.trim(),
      nominal: Number(document.getElementById("trxNominal").value),
      dompet_sumber: state.currentJenis === "Pemasukan" ? "" : document.getElementById("trxDompetSumber").value,
      dompet_tujuan: state.currentJenis === "Pengeluaran" ? "" : document.getElementById("trxDompetTujuan").value,
      penerima: document.getElementById("trxPenerimaText").value.trim(),
      keterangan: document.getElementById("trxKeterangan").value.trim(),
      bukti_base64: state.buktiBase64
    };

    var res = await apiCall("addTransaksi", { payload: payload });
    showToast("Transaksi tersimpan (" + res.status + ").");

    document.getElementById("trxForm").reset();
    document.getElementById("trxTanggal").value = todayISO();
    state.buktiBase64 = "";
    document.getElementById("buktiPreviewWrap").classList.add("hidden");
    setJenis(state.currentJenis);

    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-save"></i> Simpan Transaksi';
  }
}

function getLogAksiBadgeClass(aksi) {
  var a = String(aksi || "").toLowerCase();
  if (a.indexOf("hapus") !== -1) return "badge-log-del";
  if (a.indexOf("edit") !== -1 || a.indexOf("saldo awal") !== -1 || a.indexOf("ubah") !== -1) return "badge-log-edit";
  if (a.indexOf("verifikasi") !== -1 || a.indexOf("approve") !== -1) return "badge-log-verify";
  if (a.indexOf("tambah") !== -1 || a.indexOf("import") !== -1 || a.indexOf("simpan") !== -1) return "badge-log-add";
  return "badge-log-setting";
}

function renderLogAktivitas() {
  var listEl = document.getElementById("logAktivitasList");
  if (!listEl) return;

  var q = String((document.getElementById("filterLogSearch") && document.getElementById("filterLogSearch").value) || "").trim().toLowerCase();
  var aksiFilter = (document.getElementById("filterLogAksi") && document.getElementById("filterLogAksi").value) || "";
  var unitFilter = (document.getElementById("filterLogUnit") && document.getElementById("filterLogUnit").value) || "";
  var ymFilter = (document.getElementById("filterLogMonth") && document.getElementById("filterLogMonth").value) || "";

  var allLogs = state.logAktivitas || [];
  var filtered = allLogs.filter(function(l) {
    if (aksiFilter && String(l.aksi || "") !== aksiFilter) return false;
    if (unitFilter && String(l.unit || "") !== unitFilter) return false;
    if (ymFilter && String(l.waktu || "").slice(0, 7) !== ymFilter) return false;
    if (q) {
      var hay = [
        l.waktu, l.username, l.nama_user, l.unit, l.aksi, l.target_id, l.ringkasan, l.detail
      ].join(" ").toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });

  var countEl = document.getElementById("logAktivitasCount");
  if (countEl) {
    countEl.textContent = filtered.length + " dari " + allLogs.length + " aktivitas";
  }

  if (!filtered.length) {
    listEl.innerHTML =
      '<div class="empty-state" style="padding:24px 12px;">' +
      (allLogs.length
        ? "Tidak ada log aktivitas yang cocok dengan filter."
        : "Belum ada catatan log aktivitas. Setiap input, edit, hapus, verifikasi, dan perubahan saldo awal berikutnya akan otomatis tercatat di sini.") +
      "</div>";
    return;
  }

  var html = "";
  filtered.forEach(function(l) {
    var badgeCls = getLogAksiBadgeClass(l.aksi);
    var detailHtml = l.detail
      ? '<div class="audit-log-detail">' + escapeHtml(String(l.detail)).replace(/\n/g, "<br>") + "</div>"
      : "";
    var actor = escapeHtml(l.nama_user || l.username || "-") +
      (l.username ? ' <span class="audit-log-user">@' + escapeHtml(l.username) + "</span>" : "");
    html +=
      '<div class="audit-log-item">' +
        '<div class="audit-log-head">' +
          '<div class="audit-log-badges">' +
            '<span class="badge ' + badgeCls + '">' + escapeHtml(l.aksi || "Aktivitas") + "</span>" +
            (l.unit ? '<span class="audit-log-unit">' + escapeHtml(l.unit) + "</span>" : "") +
          "</div>" +
          '<div class="audit-log-time">' + escapeHtml(String(l.waktu || "-")) + "</div>" +
        "</div>" +
        '<div class="audit-log-summary">' + escapeHtml(l.ringkasan || "-") + "</div>" +
        detailHtml +
        '<div class="audit-log-meta">' +
          '<span><i class="fa-solid fa-user"></i> ' + actor + "</span>" +
          (l.target_id ? '<span>ID: <code>' + escapeHtml(l.target_id) + "</code></span>" : "") +
        "</div>" +
      "</div>";
  });
  listEl.innerHTML = html;
}

function renderAll() {
  var pendingCount = state.transaksi.filter(function(t) { return t.status === "Pending"; }).length;
  var badge = document.getElementById("pendingCountBadge");
  badge.textContent = pendingCount;
  badge.classList.toggle("hidden", pendingCount === 0);

  renderRingkasan();
  renderRiwayat();
  renderLogAktivitas();
  if (state.user.unit === "Depot Air") {
    renderDepotSection();
  }
  if (state.user.unit === "Ambulance") {
    renderAmbSection();
  }
  if (state.user.role === "bendahara" || state.user.unit === "Ambulance") {
    renderBendAmbLog();
  }
  if (state.user.role === "bendahara") {
    renderPenerima();
    renderSettings();
  }
}

function jumpToPendingLaporan() {
  var mEl = document.getElementById("filterTrxMonth");
  var sEl = document.getElementById("filterTrxStatus");
  var uEl = document.getElementById("filterTrxUnit");
  if (mEl) mEl.value = "";
  if (sEl) sEl.value = "Pending";
  if (uEl) uEl.value = "";
  var tabBtn = document.querySelector('[data-tab="tabRiwayat"]');
  switchTab("tabRiwayat", tabBtn);
  if (typeof setLaporanView === "function") setLaporanView("keuangan");
  renderRiwayat();
}

function jumpToUnitLaporan(unitName) {
  var yr = document.getElementById("filterYearRingkasan") ? document.getElementById("filterYearRingkasan").value : "";
  var mo = document.getElementById("filterMonthRingkasan") ? document.getElementById("filterMonthRingkasan").value : "";
  var mEl = document.getElementById("filterTrxMonth");
  var sEl = document.getElementById("filterTrxStatus");
  var uEl = document.getElementById("filterTrxUnit");
  if (mEl) {
    if (yr && mo) setSelectMonthValue("filterTrxMonth", yr + "-" + mo);
    else mEl.value = "";
  }
  if (sEl) sEl.value = "";
  if (uEl) uEl.value = unitName || "";
  var tabBtn = document.querySelector('[data-tab="tabRiwayat"]');
  switchTab("tabRiwayat", tabBtn);
  if (typeof setLaporanView === "function") setLaporanView("keuangan");
  renderRiwayat();
}

function computeRingkasanData() {
  var isBendahara = state.user.role === "bendahara";
  var year = document.getElementById("filterYearRingkasan") ? document.getElementById("filterYearRingkasan").value : "";
  var month = document.getElementById("filterMonthRingkasan").value;
  var activeAll = state.transaksi.filter(function(t) { return t.status !== "Ditolak"; });
  var activePeriod = activeAll.filter(function(t) {
    var tStr = String(t.tanggal || "");
    if (year && tStr.slice(0, 4) !== year) return false;
    if (month && tStr.slice(5, 7) !== month) return false;
    return true;
  });

  var totalSaldoSemua = 0;
  var totalSaldoSah = 0;
  var wallets = [];
  state.dompet.forEach(function(d) {
    var awal = Number(d.saldo_awal || 0);
    var masuk = 0;
    var keluar = 0;
    var sahMasuk = 0;
    var sahKeluar = 0;
    activeAll.forEach(function(t) {
      var nom = Number(t.nominal || 0);
      if (t.dompet_tujuan === d.nama_dompet) {
        masuk += nom;
        if (t.status === "Disetujui") sahMasuk += nom;
      }
      if (t.dompet_sumber === d.nama_dompet) {
        keluar += nom;
        if (t.status === "Disetujui") sahKeluar += nom;
      }
    });
    var akhir = awal + masuk - keluar;
    var saldoSah = awal + sahMasuk - sahKeluar;
    totalSaldoSemua += akhir;
    totalSaldoSah += saldoSah;
    wallets.push({
      nama: d.nama_dompet,
      unit: d.unit_terkait,
      akhir: akhir,
      saldoSah: saldoSah
    });
  });

  var totalMasukPeriod = 0;
  var totalKeluarPeriod = 0;
  var countIn = 0;
  var countOut = 0;
  var unitMap = {};
  var catInMap = {};
  var catOutMap = {};
  var unitList = isBendahara ? state.units : [state.user.unit];
  unitList.forEach(function(u) { unitMap[u] = { masuk: 0, keluar: 0 }; });

  activePeriod.forEach(function(t) {
    var nom = Number(t.nominal || 0);
    if (!unitMap[t.unit]) unitMap[t.unit] = { masuk: 0, keluar: 0 };
    var catName = t.kategori || "Lainnya";
    if (t.jenis === "Pemasukan") {
      totalMasukPeriod += nom;
      countIn++;
      unitMap[t.unit].masuk += nom;
      catInMap[catName] = (catInMap[catName] || 0) + nom;
    } else if (t.jenis === "Pengeluaran") {
      totalKeluarPeriod += nom;
      countOut++;
      unitMap[t.unit].keluar += nom;
      catOutMap[catName] = (catOutMap[catName] || 0) + nom;
    }
  });

  var shortMonths = {
    "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr", "05": "Mei", "06": "Jun",
    "07": "Jul", "08": "Agu", "09": "Sep", "10": "Okt", "11": "Nov", "12": "Des"
  };
  var labelPeriode = year
    ? (month ? (shortMonths[month] || month) + " " + year : "Tahun " + year)
    : (month ? "Bulan " + (shortMonths[month] || month) : "Semua Periode");

  return {
    isBendahara: isBendahara,
    labelPeriode: labelPeriode,
    totalSaldoSemua: totalSaldoSemua,
    totalSaldoSah: totalSaldoSah,
    wallets: wallets,
    totalMasukPeriod: totalMasukPeriod,
    totalKeluarPeriod: totalKeluarPeriod,
    countIn: countIn,
    countOut: countOut,
    surplus: totalMasukPeriod - totalKeluarPeriod,
    unitMap: unitMap,
    catInMap: catInMap,
    catOutMap: catOutMap
  };
}

function renderRingkasan() {
  var d = computeRingkasanData();
  var pendingCount = state.transaksi.filter(function(t) { return t.status === "Pending"; }).length;

  // 1. Kartu KPI Utama
  var pendingActionHtml = pendingCount
    ? '<div class="stat-sub"><button type="button" class="link-inline-btn" onclick="jumpToPendingLaporan()" style="font-size:11.5px; color:#b45309;">' + pendingCount + " transaksi Pending &rarr;</button></div>"
    : "";

  document.getElementById("summaryCards").innerHTML =
    '<div class="stat-card accent-blue">' +
      '<div class="stat-card-top"><div class="stat-label">Total Saldo Kas</div><span class="stat-icon" style="background:#e0f2fe; color:#0284c7;"><i class="fa-solid fa-wallet"></i></span></div>' +
      '<div class="stat-value text-blue">' + formatRp(d.totalSaldoSemua) + "</div>" +
      (d.totalSaldoSah !== d.totalSaldoSemua ? '<div class="stat-sub">Disetujui: ' + formatRp(d.totalSaldoSah) + "</div>" : '<div class="stat-sub">Semua dompet aktif</div>') +
    "</div>" +
    '<div class="stat-card accent-green">' +
      '<div class="stat-card-top"><div class="stat-label">Masuk (' + escapeHtml(d.labelPeriode) + ')</div><span class="stat-icon" style="background:#dcfce7; color:#059669;"><i class="fa-solid fa-arrow-down"></i></span></div>' +
      '<div class="stat-value text-green">' + formatRp(d.totalMasukPeriod) + "</div>" +
      '<div class="stat-sub">' + d.countIn + " transaksi pemasukan</div>" +
    "</div>" +
    '<div class="stat-card accent-red">' +
      '<div class="stat-card-top"><div class="stat-label">Keluar (' + escapeHtml(d.labelPeriode) + ')</div><span class="stat-icon" style="background:#fee2e2; color:#dc2626;"><i class="fa-solid fa-arrow-up"></i></span></div>' +
      '<div class="stat-value text-red">' + formatRp(d.totalKeluarPeriod) + "</div>" +
      '<div class="stat-sub">' + d.countOut + " transaksi pengeluaran</div>" +
    "</div>" +
    '<div class="stat-card ' + (d.surplus >= 0 ? "accent-green" : "accent-amber") + '">' +
      '<div class="stat-card-top"><div class="stat-label">Surplus / Selisih</div><span class="stat-icon" style="background:#f1f5f9; color:#334155;"><i class="fa-solid fa-scale-balanced"></i></span></div>' +
      '<div class="stat-value ' + (d.surplus >= 0 ? "text-green" : "text-red") + '">' + (d.surplus > 0 ? "+" : "") + formatRp(d.surplus) + "</div>" +
      (pendingActionHtml || '<div class="stat-sub">Masuk dikurangi keluar</div>') +
    "</div>";

  // 2. Kartu Grid Saldo Rekening & Kas
  var walletCard = document.getElementById("ringkasanWalletCard");
  if (walletCard) {
    walletCard.classList.toggle("hidden", !d.isBendahara && state.dompet.length <= 1);
  }
  var totalPillEl = document.getElementById("walletTotalPill");
  if (totalPillEl) {
    totalPillEl.textContent = "Total: " + formatRp(d.totalSaldoSemua);
  }
  var walletGridEl = document.getElementById("walletGridBody");
  if (walletGridEl) {
    if (!d.wallets.length) {
      walletGridEl.innerHTML = '<div style="color:var(--muted); font-size:13px;">Belum ada data dompet.</div>';
    } else {
      walletGridEl.innerHTML = d.wallets.map(function(w) {
        var isBank = /rekening|bank|bsi/i.test(w.nama);
        return (
          '<div class="wallet-item">' +
            '<div class="wallet-item-left">' +
              '<span class="wallet-icon ' + (isBank ? "bank" : "cash") + '"><i class="fa-solid ' + (isBank ? "fa-building-columns" : "fa-wallet") + '"></i></span>' +
              '<div style="min-width:0;">' +
                '<div class="wallet-name">' + escapeHtml(w.nama) + "</div>" +
                '<div class="wallet-unit">' + escapeHtml(w.unit) + "</div>" +
              "</div>" +
            "</div>" +
            '<div class="wallet-bal ' + (w.akhir < 0 ? "text-red" : "") + '">' +
              formatRp(w.akhir) +
              (w.saldoSah !== w.akhir ? '<div style="font-size:11px; font-weight:500; color:var(--muted);">Sah: ' + formatRp(w.saldoSah) + "</div>" : "") +
            "</div>" +
          "</div>"
        );
      }).join("");
    }
  }

  // 3. Rekap per Unit (hanya tampilkan unit aktif agar tidak ramai baris nol, plus catatan unit nol)
  var activeUnits = [];
  var zeroUnits = [];
  Object.keys(d.unitMap).forEach(function(u) {
    var m = d.unitMap[u].masuk;
    var k = d.unitMap[u].keluar;
    if (m > 0 || k > 0) activeUnits.push({ unit: u, masuk: m, keluar: k, net: m - k });
    else zeroUnits.push(u);
  });
  activeUnits.sort(function(a, b) { return (b.masuk + b.keluar) - (a.masuk + a.keluar); });

  var unitRowsHtml = "";
  activeUnits.forEach(function(it) {
    unitRowsHtml +=
      '<tr class="unit-row-click" onclick="jumpToUnitLaporan(\'' + escapeHtml(it.unit) + '\')">' +
        '<td data-label="Unit"><strong>' + escapeHtml(it.unit) + '</strong> <i class="fa-solid fa-chevron-right" style="font-size:10px; color:var(--muted);"></i></td>' +
        '<td data-label="Pemasukan" class="text-green num-col">' + (it.masuk ? formatRp(it.masuk) : "-") + "</td>" +
        '<td data-label="Pengeluaran" class="text-red num-col">' + (it.keluar ? formatRp(it.keluar) : "-") + "</td>" +
        '<td data-label="Selisih" class="num-col ' + (it.net >= 0 ? "text-green" : "text-red") + '"><strong>' + formatRp(it.net) + "</strong></td>" +
      "</tr>";
  });
  if (activeUnits.length > 1) {
    unitRowsHtml +=
      '<tr style="background:#f8fafc; font-weight:700;">' +
        '<td data-label="Unit">TOTAL (' + activeUnits.length + " Unit Aktif)</td>" +
        '<td data-label="Pemasukan" class="text-green num-col">' + formatRp(d.totalMasukPeriod) + "</td>" +
        '<td data-label="Pengeluaran" class="text-red num-col">' + formatRp(d.totalKeluarPeriod) + "</td>" +
        '<td data-label="Selisih" class="num-col ' + (d.surplus >= 0 ? "text-green" : "text-red") + '">' + formatRp(d.surplus) + "</td>" +
      "</tr>";
  }
  document.getElementById("unitTableBody").innerHTML = unitRowsHtml || '<tr><td colspan="4" style="text-align:center; color:var(--muted);">Belum ada arus kas unit pada periode ini.</td></tr>';
  var zeroNoteEl = document.getElementById("unitZeroNote");
  if (zeroNoteEl) {
    if (zeroUnits.length && activeUnits.length) {
      zeroNoteEl.textContent = "Belum ada transaksi periode ini: " + zeroUnits.join(", ");
      zeroNoteEl.classList.remove("hidden");
    } else {
      zeroNoteEl.classList.add("hidden");
    }
  }

  // 4. Rincian Pos Masuk & Biaya dengan Progress Bar Proporsi
  var catWrapEl = document.getElementById("categorySummaryWrap");
  if (catWrapEl) {
    var buildCatList = function(mapObj, totalSum, clsName) {
      var keys = Object.keys(mapObj).sort(function(a, b) { return mapObj[b] - mapObj[a]; });
      if (!keys.length) return '<div style="font-size:13px; color:var(--muted); padding:6px 0;">Belum ada data.</div>';
      return keys.map(function(k) {
        var val = mapObj[k];
        var pct = totalSum > 0 ? Math.round((val / totalSum) * 100) : 0;
        return (
          '<div class="cat-bar-item">' +
            '<div class="cat-bar-head">' +
              '<span><strong>' + escapeHtml(k) + '</strong> <span style="color:var(--muted); font-size:11.5px;">(' + pct + "%)</span></span>" +
              '<span class="' + (clsName === "in" ? "text-green" : "text-red") + '" style="font-weight:700; white-space:nowrap;">' + formatRp(val) + "</span>" +
            "</div>" +
            '<div class="cat-bar-track"><div class="cat-bar-fill ' + clsName + '" style="width:' + Math.max(pct, 3) + '%;"></div></div>' +
          "</div>"
        );
      }).join("");
    };

    var hasIn = Object.keys(d.catInMap).length > 0;
    var hasOut = Object.keys(d.catOutMap).length > 0;
    if (!hasIn && !hasOut) {
      catWrapEl.innerHTML = '<div style="text-align:center; color:var(--muted); font-size:13px; padding:10px 0;">Belum ada transaksi pada periode ini.</div>';
    } else {
      catWrapEl.innerHTML =
        '<div class="cat-split-grid">' +
          '<div>' +
            '<div class="cat-col-title text-green"><span>Pos Pemasukan</span><span>' + formatRp(d.totalMasukPeriod) + "</span></div>" +
            buildCatList(d.catInMap, d.totalMasukPeriod, "in") +
          "</div>" +
          '<div>' +
            '<div class="cat-col-title text-red"><span>Pos Pengeluaran</span><span>' + formatRp(d.totalKeluarPeriod) + "</span></div>" +
            buildCatList(d.catOutMap, d.totalKeluarPeriod, "out") +
          "</div>" +
        "</div>";
    }
  }

  renderRingkasanChart();
}

function setRingkasanChartMode(mode) {
  state.ringkasanChartMode = mode === "harian" ? "harian" : "bulanan";
  var bBul = document.getElementById("btnChartBulanan");
  var bHar = document.getElementById("btnChartHarian");
  if (bBul) bBul.classList.toggle("active", state.ringkasanChartMode === "bulanan");
  if (bHar) bHar.classList.toggle("active", state.ringkasanChartMode === "harian");
  renderRingkasanChart();
}

function renderRingkasanChart() {
  var canvas = document.getElementById("ringkasanBarChart");
  var card = document.getElementById("ringkasanChartCard");
  if (!canvas || !card) return;
  if (typeof Chart === "undefined") {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");

  var yearEl = document.getElementById("filterYearRingkasan");
  var monthEl = document.getElementById("filterMonthRingkasan");
  var targetYear = (yearEl && yearEl.value) ? yearEl.value : todayISO().slice(0, 4);
  var targetMonth = (monthEl && monthEl.value) ? monthEl.value : todayISO().slice(5, 7);
  var isDaily = state.ringkasanChartMode === "harian";

  var shortMonths = {
    "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr", "05": "Mei", "06": "Jun",
    "07": "Jul", "08": "Agu", "09": "Sep", "10": "Okt", "11": "Nov", "12": "Des"
  };

  var badgeEl = document.getElementById("ringkasanChartYearBadge");
  if (badgeEl) {
    badgeEl.textContent = isDaily
      ? ((shortMonths[targetMonth] || targetMonth) + " " + targetYear)
      : ("Tahun " + targetYear);
  }

  var labels = [];
  var inSeries = [];
  var outSeries = [];

  if (isDaily) {
    var daysInMonth = new Date(Number(targetYear), Number(targetMonth), 0).getDate();
    var ymPrefix = targetYear + "-" + targetMonth;
    for (var day = 1; day <= daysInMonth; day++) {
      labels.push(String(day));
      inSeries.push(0);
      outSeries.push(0);
    }
    (state.transaksi || []).forEach(function(t) {
      if (t.status === "Ditolak") return;
      var tStr = String(t.tanggal || "");
      if (tStr.slice(0, 7) !== ymPrefix) return;
      var dIdx = Number(tStr.slice(8, 10)) - 1;
      if (dIdx < 0 || dIdx >= daysInMonth) return;
      var nom = Number(t.nominal || 0);
      if (t.jenis === "Pemasukan") inSeries[dIdx] += nom;
      else if (t.jenis === "Pengeluaran") outSeries[dIdx] += nom;
    });
  } else {
    labels = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    inSeries = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    outSeries = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    (state.transaksi || []).forEach(function(t) {
      if (t.status === "Ditolak") return;
      var tStr = String(t.tanggal || "");
      if (tStr.slice(0, 4) !== targetYear) return;
      var mIdx = Number(tStr.slice(5, 7)) - 1;
      if (mIdx < 0 || mIdx > 11) return;
      var nom = Number(t.nominal || 0);
      if (t.jenis === "Pemasukan") inSeries[mIdx] += nom;
      else if (t.jenis === "Pengeluaran") outSeries[mIdx] += nom;
    });
  }

  if (state.ringkasanChart) {
    state.ringkasanChart.destroy();
    state.ringkasanChart = null;
  }

  var fmtCompactRp = function(val) {
    var n = Number(val || 0);
    if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + " jt";
    if (n >= 1000) return Math.round(n / 1000) + " rb";
    return String(n);
  };

  state.ringkasanChart = new Chart(canvas.getContext("2d"), {
    type: "bar",
    data: {
      labels: labels,
      datasets: [
        {
          label: "Pemasukan",
          data: inSeries,
          backgroundColor: "#10b981",
          borderRadius: 4,
          maxBarThickness: isDaily ? 14 : 22
        },
        {
          label: "Pengeluaran",
          data: outSeries,
          backgroundColor: "#ef4444",
          borderRadius: 4,
          maxBarThickness: isDaily ? 14 : 22
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { boxWidth: 12, usePointStyle: true, pointStyle: "circle", font: { size: 12 } }
        },
        tooltip: {
          callbacks: {
            title: function(items) {
              if (!items || !items.length) return "";
              var lbl = items[0].label;
              return isDaily
                ? (lbl + " " + (shortMonths[targetMonth] || targetMonth) + " " + targetYear)
                : (lbl + " " + targetYear);
            },
            label: function(ctx) {
              return (ctx.dataset.label || "") + ": " + formatRp(ctx.parsed.y || 0);
            }
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: isDaily ? 10 : 11 } } },
        y: {
          beginAtZero: true,
          ticks: {
            callback: function(value) { return fmtCompactRp(value); },
            font: { size: 11 }
          }
        }
      }
    }
  });
}

function printRingkasanA4() {
  var d = computeRingkasanData();
  var namaYayasan = (window.YAYASAN_CONFIG && window.YAYASAN_CONFIG.NAMA_YAYASAN) || "Yayasan Ash Shalihin";

  var walletRows = d.wallets.map(function(w) {
    return "<tr><td>" + escapeHtml(w.nama) + "</td><td>" + escapeHtml(w.unit) + '</td><td class="num-col"><strong>' + formatRp(w.akhir) + "</strong></td></tr>";
  }).join("");

  var unitRows = "";
  if (d.isBendahara) {
    Object.keys(d.unitMap).forEach(function(u) {
      var m = d.unitMap[u].masuk;
      var k = d.unitMap[u].keluar;
      if (m > 0 || k > 0) {
        unitRows += "<tr><td>" + escapeHtml(u) + '</td><td class="num-col text-green">' + formatRp(m) + '</td><td class="num-col text-red">' + formatRp(k) + '</td><td class="num-col"><strong>' + formatRp(m - k) + "</strong></td></tr>";
      }
    });
  }

  var catRows = "";
  var allCats = {};
  Object.keys(d.catInMap).forEach(function(k) { allCats[k] = { m: d.catInMap[k], k: 0 }; });
  Object.keys(d.catOutMap).forEach(function(k) {
    if (!allCats[k]) allCats[k] = { m: 0, k: 0 };
    allCats[k].k = d.catOutMap[k];
  });
  Object.keys(allCats).sort(function(a, b) {
    return (allCats[b].m + allCats[b].k) - (allCats[a].m + allCats[a].k);
  }).forEach(function(k) {
    catRows += "<tr><td>" + escapeHtml(k) + '</td><td class="num-col text-green">' + (allCats[k].m ? formatRp(allCats[k].m) : "-") + '</td><td class="num-col text-red">' + (allCats[k].k ? formatRp(allCats[k].k) : "-") + "</td></tr>";
  });

  var html =
    '<div class="print-header">' +
      '<h2 style="font-size:16px; margin-bottom:2px;">' + escapeHtml(namaYayasan.toUpperCase()) + "</h2>" +
      '<div style="font-size:12px; color:#475569;">Ringkasan Posisi Kas &amp; Arus Kas &bull; Periode: <strong>' + escapeHtml(d.labelPeriode) + "</strong> &bull; Dicetak: " + escapeHtml(formatTanggalIndo(todayISO())) + "</div>" +
    "</div>" +
    '<div class="print-kpi-row">' +
      '<div class="print-kpi"><div class="print-kpi-label">Total Saldo Kas</div><div class="print-kpi-val text-blue">' + formatRp(d.totalSaldoSemua) + "</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Pemasukan</div><div class="print-kpi-val text-green">' + formatRp(d.totalMasukPeriod) + "</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Pengeluaran</div><div class="print-kpi-val text-red">' + formatRp(d.totalKeluarPeriod) + "</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Surplus / Selisih</div><div class="print-kpi-val">' + formatRp(d.surplus) + "</div></div>" +
    "</div>" +
    '<h3 style="font-size:13px; margin:12px 0 6px;">Saldo Rekening &amp; Kas Saat Ini</h3>' +
    '<table><thead><tr><th>Dompet / Rekening</th><th>Unit</th><th class="num-col">Saldo</th></tr></thead><tbody>' +
      (walletRows || '<tr><td colspan="3">Tidak ada dompet.</td></tr>') +
    "</tbody></table>" +
    (unitRows ? '<h3 style="font-size:13px; margin:14px 0 6px;">Arus Kas per Unit</h3><table><thead><tr><th>Unit</th><th class="num-col">Pemasukan</th><th class="num-col">Pengeluaran</th><th class="num-col">Selisih</th></tr></thead><tbody>' + unitRows + "</tbody></table>" : "") +
    '<h3 style="font-size:13px; margin:14px 0 6px;">Rincian Pos Masuk &amp; Biaya</h3>' +
    '<table><thead><tr><th>Kategori</th><th class="num-col">Pemasukan</th><th class="num-col">Pengeluaran</th></tr></thead><tbody>' +
      (catRows || '<tr><td colspan="3">Belum ada transaksi.</td></tr>') +
    "</tbody></table>";

  openPrintPreviewModal(html, "Preview Ringkasan Kas (A4)", "Periode: " + d.labelPeriode);
}

function formatTanggalIndo(iso) {
  var s = normalizeDateISO(iso);
  var p = s.split("-");
  return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : s;
}

function getFilteredTransaksi() {
  var month = document.getElementById("filterTrxMonth").value;
  var unit = document.getElementById("filterTrxUnit").value;
  var jenisEl = document.getElementById("filterTrxJenis");
  var jenis = jenisEl ? jenisEl.value : "";
  var status = document.getElementById("filterTrxStatus").value;
  var q = document.getElementById("filterTrxSearch").value.trim().toLowerCase();

  return state.transaksi.slice().reverse().filter(function(t) {
    if (month && String(t.tanggal).slice(0, 7) !== month) return false;
    if (unit && t.unit !== unit) return false;
    if (jenis && t.jenis !== jenis) return false;
    if (status && t.status !== status) return false;
    if (q) {
      var hay = (t.unit + " " + t.kategori + " " + t.keterangan + " " + t.penerima + " " + t.diinput_oleh).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function renderRiwayat() {
  var rows = getFilteredTransaksi();
  var isBendahara = state.user.role === "bendahara";
  var filterUnitVal = document.getElementById("filterTrxUnit").value;
  var html = "";
  var sumMasuk = 0;
  var sumKeluar = 0;

  rows.forEach(function(t) {
    var statusClass = t.status === "Disetujui" ? "badge-ok" : (t.status === "Pending" ? "badge-pending" : "badge-tolak");

    var nom = Number(t.nominal || 0);
    var masukHtml = "-";
    var keluarHtml = "-";
    if (t.jenis === "Pemasukan") {
      masukHtml = '<strong class="text-green">' + formatRp(nom) + "</strong>";
      if (t.status !== "Ditolak") sumMasuk += nom;
    } else if (t.jenis === "Pengeluaran") {
      keluarHtml = '<strong class="text-red">' + formatRp(nom) + "</strong>";
      if (t.status !== "Ditolak") sumKeluar += nom;
    }

    var alur = "";
    if (t.jenis === "Pemasukan") alur = escapeHtml(t.dompet_tujuan);
    else if (t.jenis === "Pengeluaran") alur = escapeHtml(t.dompet_sumber);
    else alur = "Mutasi " + formatRp(nom) + ": " + escapeHtml(t.dompet_sumber) + " &rarr; " + escapeHtml(t.dompet_tujuan);

    var isLocked = t.status === "Disetujui";
    var canModifyPending = !isLocked && (isBendahara || t.unit === state.user.unit || t.diinput_oleh === state.user.nama);

    var aksiHtml = '<button class="btn btn-outline btn-sm" onclick="printSingleReceipt(\'' + escapeHtml(t.id) + '\')" title="Cetak Bukti / Kuitansi"><i class="fa-solid fa-print"></i></button> ';
    if (isBendahara) {
      if (t.status === "Pending") {
        aksiHtml += '<button class="btn btn-success-soft btn-sm" onclick="verifyTrx(\'' + escapeHtml(t.id) + '\', \'Disetujui\')" title="Setujui"><i class="fa-solid fa-check"></i></button> ';
        aksiHtml += '<button class="btn btn-outline btn-sm" onclick="verifyTrx(\'' + escapeHtml(t.id) + '\', \'Ditolak\')" title="Tolak"><i class="fa-solid fa-xmark"></i></button> ';
      } else if (isLocked) {
        aksiHtml += '<button class="btn btn-amber-soft btn-sm" onclick="verifyTrx(\'' + escapeHtml(t.id) + '\', \'Pending\')" title="Buka Kunci agar bisa diedit/hapus"><i class="fa-solid fa-lock-open"></i> Buka Kunci</button> ';
      }
    } else if (isLocked) {
      aksiHtml += '<span title="Terkunci (Sudah disetujui Bendahara)" style="color:var(--muted); margin:0 4px;"><i class="fa-solid fa-lock"></i></span>';
    }
    if (canModifyPending) {
      aksiHtml += '<button class="btn btn-outline btn-sm" onclick="openEditTrxModal(\'' + escapeHtml(t.id) + '\')" title="Edit"><i class="fa-solid fa-pen"></i></button> ';
      aksiHtml += '<button class="btn btn-danger btn-sm" onclick="deleteTrx(\'' + escapeHtml(t.id) + '\')" title="Hapus"><i class="fa-solid fa-trash"></i></button>';
    }

    var buktiLink = t.bukti_url
      ? ' &middot; <button type="button" class="link-inline-btn" onclick="openTrxBuktiPreview(\'' + escapeHtml(t.id) + '\')"><i class="fa-solid fa-image"></i> Nota</button>'
      : "";

    var unitPrefix = (isBendahara && !filterUnitVal) ? "[" + escapeHtml(t.unit) + "] " : "";
    var mainText = (t.penerima ? escapeHtml(t.penerima) + " — " : "") + escapeHtml(t.keterangan || t.kategori);
    var subText = (t.kategori && t.keterangan && t.kategori !== t.keterangan ? escapeHtml(t.kategori) + " &middot; " : "") + alur + buktiLink;

    html +=
      "<tr>" +
        '<td data-label="Tanggal" style="white-space:nowrap;">' + escapeHtml(formatTanggalIndo(t.tanggal)) + "</td>" +
        '<td data-label="Keterangan"><div>' + unitPrefix + mainText +
          '<div class="no-print" style="font-size:11.5px; color:var(--muted);">' + subText + "</div>" +
        "</div></td>" +
        '<td data-label="Pemasukan" class="num-col">' + masukHtml + "</td>" +
        '<td data-label="Pengeluaran" class="num-col">' + keluarHtml + "</td>" +
        '<td data-label="Status" class="no-print"><span class="badge ' + statusClass + '">' + escapeHtml(t.status) + "</span></td>" +
        '<td data-label="Aksi" class="no-print" style="white-space:nowrap;"><div>' + (aksiHtml || "-") + "</div></td>" +
      "</tr>";
  });

  var pendingRows = rows.filter(function(t) { return t.status === "Pending"; });
  var batchBar = document.getElementById("approveBatchBar");
  var batchCnt = document.getElementById("approveBatchCount");
  if (batchBar) {
    batchBar.classList.toggle("hidden", !isBendahara || pendingRows.length === 0);
  }
  if (batchCnt) batchCnt.textContent = pendingRows.length;

  var printMeta = document.getElementById("printReportMeta");
  if (printMeta) {
    var mVal = document.getElementById("filterTrxMonth").value || "Semua Bulan";
    var uVal = filterUnitVal || (isBendahara ? "Semua Unit" : state.user.unit);
    printMeta.textContent = "Unit: " + uVal + " | Periode: " + mVal + " | Pemasukan: " + formatRp(sumMasuk) + " | Pengeluaran: " + formatRp(sumKeluar) + " | Selisih: " + formatRp(sumMasuk - sumKeluar);
  }

  document.getElementById("trxTableBody").innerHTML =
    html || '<tr><td colspan="6" style="text-align:center; color:var(--muted); padding:24px;">Tidak ada transaksi pada filter ini.</td></tr>';

  var footEl = document.getElementById("trxTableFoot");
  if (footEl) {
    if (!rows.length) {
      footEl.innerHTML = "";
    } else {
      var selisih = sumMasuk - sumKeluar;
      footEl.innerHTML =
        '<tr style="background:#f8fafc; font-weight:700;">' +
          '<td data-label="Ringkasan">TOTAL</td>' +
          '<td data-label="Selisih" class="' + (selisih >= 0 ? "text-green" : "text-red") + '">Selisih: ' + formatRp(selisih) + "</td>" +
          '<td data-label="Total Pemasukan" class="text-green num-col">' + formatRp(sumMasuk) + "</td>" +
          '<td data-label="Total Pengeluaran" class="text-red num-col">' + formatRp(sumKeluar) + "</td>" +
          '<td class="no-print"></td>' +
          '<td class="no-print"></td>' +
        "</tr>";
    }
  }
}

async function verifyTrx(id, status) {
  try {
    await apiCall("verifyTransaksi", { id: id, status: status });
    var msg = status === "Pending"
      ? "Kunci transaksi dibuka (kembali Pending, siap diedit)."
      : ("Transaksi " + status.toLowerCase() + ".");
    showToast(msg);
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

async function approveBatchFiltered() {
  var pendingIds = getFilteredTransaksi()
    .filter(function(t) { return t.status === "Pending"; })
    .map(function(t) { return t.id; });
  if (!pendingIds.length) {
    showToast("Tidak ada transaksi Pending pada filter ini.");
    return;
  }
  var mVal = document.getElementById("filterTrxMonth").value || "Semua Bulan";
  var uVal = document.getElementById("filterTrxUnit").value || "Semua Unit";
  if (!confirm("Setujui & kunci " + pendingIds.length + " transaksi Pending (Unit: " + uVal + ", Bulan: " + mVal + ")?")) {
    return;
  }
  var btn = document.getElementById("btnApproveMonthBatch");
  if (btn) btn.disabled = true;
  try {
    var res = await apiCall("approveBatchTransaksi", { ids: pendingIds });
    showToast("Berhasil menyetujui & mengunci " + res.count + " transaksi!");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function deleteTrx(id) {
  if (!confirm("Yakin ingin menghapus transaksi ini?")) return;
  try {
    await apiCall("deleteTransaksi", { id: id });
    showToast("Transaksi dihapus.");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

// TAB PENERIMA (BEASISWA & FAKIR MISKIN)
async function handleAddPenerima(e) {
  e.preventDefault();
  try {
    await apiCall("savePenerima", {
      payload: {
        program: document.getElementById("penProgram").value,
        nama: document.getElementById("penNama").value.trim(),
        keterangan: document.getElementById("penKet").value.trim(),
        nominal_rutin: Number(document.getElementById("penNominal").value || 0)
      }
    });
    document.getElementById("penerimaForm").reset();
    showToast("Penerima berhasil ditambahkan.");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

async function togglePenerima(id) {
  try {
    await apiCall("togglePenerima", { id: id });
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

function renderPenerima() {
  var thisMonth = currentMonthISO();
  var html = "";
  state.penerima.forEach(function(p) {
    var sudahSalur = state.transaksi.some(function(t) {
      return t.status === "Disetujui" &&
        t.jenis === "Pengeluaran" &&
        String(t.tanggal).slice(0, 7) === thisMonth &&
        t.unit === p.program &&
        String(t.penerima || "").toLowerCase() === String(p.nama || "").toLowerCase();
    });

    html +=
      "<tr>" +
        '<td data-label="Program">' + escapeHtml(p.program) + "</td>" +
        '<td data-label="Nama"><strong>' + escapeHtml(p.nama) + "</strong></td>" +
        '<td data-label="Keterangan">' + escapeHtml(p.keterangan) + "</td>" +
        '<td data-label="Nominal Rutin">' + formatRp(p.nominal_rutin) + "</td>" +
        '<td data-label="Status Bulan Ini">' + (sudahSalur ? '<span class="badge badge-ok">Sudah Disalurkan</span>' : '<span class="badge badge-pending">Belum Bulan Ini</span>') + "</td>" +
        '<td data-label="Aktif">' + escapeHtml(p.aktif) + "</td>" +
        '<td data-label="Aksi"><button class="btn btn-outline btn-sm" onclick="togglePenerima(\'' + escapeHtml(p.id) + '\')">Ubah Aktif</button></td>' +
      "</tr>";
  });
  document.getElementById("penerimaTableBody").innerHTML = html || '<tr><td colspan="7">Belum ada data penerima.</td></tr>';
}

// TAB PENGATURAN (DOMPET & USERS)
function toggleUsrUnit() {
  var role = document.getElementById("usrRole").value;
  document.getElementById("wrapUsrUnit").classList.toggle("hidden", role === "bendahara");
}

async function handleAddUser(e) {
  e.preventDefault();
  try {
    await apiCall("saveUser", {
      payload: {
        nama: document.getElementById("usrNama").value.trim(),
        username: document.getElementById("usrUsername").value.trim(),
        pin: document.getElementById("usrPin").value.trim(),
        role: document.getElementById("usrRole").value,
        unit: document.getElementById("usrUnit").value
      }
    });
    document.getElementById("userForm").reset();
    toggleUsrUnit();
    showToast("Akun PJ berhasil dibuat.");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

async function handleAddDompet(e) {
  e.preventDefault();
  try {
    await apiCall("saveDompet", {
      payload: {
        nama_dompet: document.getElementById("domNama").value.trim(),
        unit_terkait: document.getElementById("domUnit").value,
        saldo_awal: Number(document.getElementById("domSaldoAwal").value || 0)
      }
    });
    document.getElementById("dompetForm").reset();
    showToast("Rekening / Dompet baru berhasil ditambahkan.");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

function parseSaldoAwalInput(raw) {
  var s = String(raw || "").trim().replace(/rp\.?\s*/gi, "").replace(/\s+/g, "");
  if (!s) return NaN;
  var sign = 1;
  if (s.charAt(0) === "-") {
    sign = -1;
    s = s.slice(1);
  }
  if (!s) return NaN;
  // Jika ada titik/koma pemisah ribuan (misal 10.362.000 atau 10,362,000), hapus pemisah ribuan
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, "");
  } else if (/^\d+[.,]\d{1,2}$/.test(s)) {
    s = s.replace(",", ".");
  } else {
    s = s.replace(/[^\d]/g, "");
  }
  var n = Number(s);
  return isNaN(n) ? NaN : sign * n;
}

async function saveSaldoAwal(id, btn, namaDompet) {
  var rowEl = btn && btn.closest ? btn.closest("tr") : null;
  var input = (rowEl && rowEl.querySelector("input")) || document.getElementById("saldoAwal-" + id);
  var saldoVal = parseSaldoAwalInput(input ? input.value : "");
  if (isNaN(saldoVal)) {
    showToast("Masukkan angka saldo awal yang valid (ketik 0 jika nol).");
    return;
  }
  var oldHtml = btn ? btn.innerHTML : "";
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
  }
  try {
    await apiCall("updateSaldoAwal", {
      id: id,
      nama_dompet: namaDompet || "",
      saldo_awal: saldoVal
    });
    showToast("Saldo awal " + (namaDompet ? namaDompet + " " : "") + "diperbarui menjadi " + formatRp(saldoVal) + ".");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = oldHtml || "Simpan";
    }
  }
}

async function saveUserPin(id, username, btn) {
  var rowEl = btn && btn.closest ? btn.closest("tr") : null;
  var inp = (rowEl && rowEl.querySelector("input")) || document.getElementById("userPin-" + id);
  var newPin = inp ? inp.value.trim() : "";
  if (newPin.length < 4) {
    showToast("PIN / Password baru minimal 4 karakter.");
    return;
  }
  try {
    await apiCall("updateUser", { id: id, pin: newPin });
    if (state.auth && String(state.auth.username).toLowerCase() === String(username).toLowerCase()) {
      state.auth.pin = newPin;
      localStorage.setItem(getAuthStorageKey(), JSON.stringify(state.auth));
    }
    inp.value = "";
    showToast("Password akun " + username + " berhasil diubah!");
  } catch (err) {
    showToast(err.message);
  }
}

async function toggleUserAktif(id) {
  try {
    await apiCall("updateUser", { id: id, toggleAktif: true });
    showToast("Status akun diperbarui.");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

function renderSettings() {
  var dHtml = "";
  state.dompet.forEach(function(d, idx) {
    dHtml +=
      "<tr>" +
        '<td data-label="Nama Dompet"><strong>' + escapeHtml(d.nama_dompet) + "</strong></td>" +
        '<td data-label="Unit Terkait">' + escapeHtml(d.unit_terkait) + "</td>" +
        '<td data-label="Saldo Awal (Rp)" class="cell-stack"><input type="text" inputmode="numeric" id="saldoAwal-' + idx + "-" + escapeHtml(d.id) + '" value="' + Number(d.saldo_awal || 0) + '"></td>' +
        '<td data-label="Simpan"><button type="button" class="btn btn-dark btn-sm" data-dom-id="' + escapeHtml(d.id) + '" data-dom-name="' + escapeHtml(d.nama_dompet) + '" onclick="saveSaldoAwal(this.dataset.domId, this, this.dataset.domName)">Simpan</button></td>' +
      "</tr>";
  });
  document.getElementById("dompetSettingBody").innerHTML = dHtml;

  var uHtml = "";
  state.users.forEach(function(u, idx) {
    var isAktif = String(u.aktif).toUpperCase() === "YA";
    uHtml +=
      "<tr>" +
        '<td data-label="Nama"><strong>' + escapeHtml(u.nama) + "</strong></td>" +
        '<td data-label="Username"><code>' + escapeHtml(u.username) + "</code></td>" +
        '<td data-label="Role / Unit">' + escapeHtml(u.role === "bendahara" ? "Bendahara Umum" : "PJ " + u.unit) + "</td>" +
        '<td data-label="PIN / PW Baru" class="cell-stack"><input type="password" id="userPin-' + idx + "-" + escapeHtml(u.id) + '" placeholder="Ketik PW baru..."></td>' +
        '<td data-label="Status"><span class="badge ' + (isAktif ? "badge-ok" : "badge-tolak") + '">' + (isAktif ? "Aktif" : "Nonaktif") + "</span></td>" +
        '<td data-label="Aksi" style="white-space:nowrap;">' +
          '<button type="button" class="btn btn-dark btn-sm" onclick="saveUserPin(\'' + escapeHtml(u.id) + '\', \'' + escapeHtml(u.username) + '\', this)">Simpan PW</button> ' +
          '<button class="btn btn-outline btn-sm" onclick="toggleUserAktif(\'' + escapeHtml(u.id) + '\')">' + (isAktif ? "Nonaktifkan" : "Aktifkan") + "</button>" +
        "</td>" +
      "</tr>";
  });
  document.getElementById("usersTableBody").innerHTML = uHtml;

  var keyBadge = document.getElementById("geminiKeyStatusBadge");
  if (keyBadge) {
    keyBadge.className = "badge " + (state.hasGeminiKey ? "badge-ok" : "badge-pending");
    keyBadge.textContent = state.hasGeminiKey ? "Aktif (Siap Baca Foto)" : "Belum Diatur";
  }
  var sabHint = document.getElementById("sabOcrKeyHint");
  if (sabHint) {
    sabHint.classList.toggle("hidden", !!state.hasGeminiKey);
  }
}

function openSettingTab() {
  var btn = document.querySelector('[data-tab="tabSetting"]');
  switchTab("tabSetting", btn);
  var inp = document.getElementById("geminiApiKeyInput");
  if (inp) setTimeout(function() { inp.focus(); }, 100);
}

async function saveGeminiApiKey() {
  var inp = document.getElementById("geminiApiKeyInput");
  var keyVal = inp ? inp.value.trim() : "";
  if (!keyVal) {
    showToast("Tempel Gemini API Key terlebih dahulu.");
    return;
  }
  var btn = document.getElementById("btnSaveGeminiKey");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  }
  try {
    var res = await apiCall("setGeminiKey", { api_key: keyVal });
    state.hasGeminiKey = !!res.has_gemini_key;
    if (inp) inp.value = "";
    renderSettings();
    showToast("Gemini API Key tersimpan! Baca foto otomatis aktif.");
  } catch (err) {
    showToast(err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-save"></i> Simpan Key';
    }
  }
}

async function clearGeminiApiKey() {
  if (!confirm("Hapus Gemini API Key yang tersimpan?")) return;
  try {
    await apiCall("setGeminiKey", { api_key: "" });
    state.hasGeminiKey = false;
    renderSettings();
    showToast("Gemini API Key dihapus.");
  } catch (err) {
    showToast(err.message);
  }
}

// =========================
// IMPORT LAPORAN CHAT WA
// =========================
function parseRupiahText(raw) {
  if (!raw) return 0;
  var cleaned = String(raw).replace(/,\d{1,2}\b/g, "").replace(/[^\d]/g, "");
  return cleaned ? Number(cleaned) : 0;
}

function detectReportEndDate(text) {
  var months = {
    januari: 1, jan: 1,
    februari: 2, feb: 2, pebruari: 2,
    maret: 3, mar: 3,
    april: 4, apr: 4,
    mei: 5,
    juni: 6, jun: 6,
    juli: 7, jul: 7,
    agustus: 8, agust: 8, ags: 8, agu: 8,
    september: 9, sep: 9, sept: 9,
    oktober: 10, okt: 10, oct: 10,
    november: 11, nov: 11, nopember: 11, nop: 11,
    desember: 12, des: 12, dec: 12
  };
  // 1. Cek tanggal harian lengkap (misal "Minggu, 29 November 2026")
  var dMatch = text.match(/(?:senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)?[,\s]*(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})/i);
  if (dMatch) {
    var dNum = Number(dMatch[1]);
    var dmNum = months[dMatch[2].toLowerCase()];
    var dYr = Number(dMatch[3]);
    if (dNum >= 1 && dNum <= 31 && dmNum && dYr) {
      return dYr + "-" + String(dmNum).padStart(2, "0") + "-" + String(dNum).padStart(2, "0");
    }
  }
  // 2. Cek bulan laporan bulanan (misal "Bulan: Oktober 2026")
  var m = text.match(/bulan\s*:\s*([a-zA-Z]+)\s+(\d{4})/i);
  if (m) {
    var mNum = months[m[1].toLowerCase()];
    var yr = Number(m[2]);
    if (mNum && yr) {
      var lastDay = new Date(yr, mNum, 0).getDate();
      return yr + "-" + String(mNum).padStart(2, "0") + "-" + String(lastDay).padStart(2, "0");
    }
  }
  return todayISO();
}

function guessExpenseCategory(desc) {
  var d = desc.toLowerCase();
  if (d.indexOf("servis") !== -1 || d.indexOf("oli") !== -1 || d.indexOf("ban") !== -1 || d.indexOf("bengkel") !== -1 || d.indexOf("rem") !== -1 || d.indexOf("aki") !== -1) return "Perawatan Kendaraan";
  if (d.indexOf("bensin") !== -1 || d.indexOf("bbm") !== -1 || d.indexOf("solar") !== -1 || d.indexOf("pickup") !== -1 || d.indexOf("pertalite") !== -1) return "BBM & Transport";
  if (d.indexOf("listrik") !== -1 || d.indexOf("token") !== -1 || d.indexOf("pln") !== -1) return "Listrik";
  if (d.indexOf("pam") !== -1 || d.indexOf("pdam") !== -1) return "Air / PDAM";
  if (d.indexOf("segel") !== -1 || d.indexOf("tutup") !== -1 || d.indexOf("galon") !== -1 || d.indexOf("lab") !== -1 || d.indexOf("uji") !== -1 || d.indexOf("atk") !== -1) return "Perlengkapan & Bahan";
  if (d.indexOf("soklin") !== -1 || d.indexOf("sabun") !== -1 || d.indexOf("bersih") !== -1 || d.indexOf("pipa") !== -1 || d.indexOf("toren") !== -1) return "Kebersihan & Gedung";
  if (d.indexOf("honor") !== -1 || d.indexOf("gaji") !== -1 || d.indexOf("insentif") !== -1 || d.indexOf("upah") !== -1) return "Honor & SDM";
  if (d.indexOf("snack") !== -1 || d.indexOf("minum") !== -1 || d.indexOf("makan") !== -1 || d.indexOf("konsumsi") !== -1) return "Konsumsi & Kegiatan";
  if (d.indexOf("kajian") !== -1 || d.indexOf("ustadz") !== -1 || d.indexOf("dakwah") !== -1) return "Kajian & Dakwah";
  if (d.indexOf("fakir") !== -1 || d.indexOf("miskin") !== -1 || d.indexOf("santunan") !== -1) return "Santunan Fakir Miskin";
  if (d.indexOf("beasiswa") !== -1 || d.indexOf("mahasiswa") !== -1) return "Beasiswa Mahasiswa Binaan";
  return "Lainnya";
}

function parseWaReport() {
  var text = document.getElementById("waImportText").value || "";
  if (!text.trim()) {
    showToast("Tempel dulu teks laporan WhatsApp.");
    return;
  }

  var lines = text.split(/\r?\n/);
  var reportEndDate = detectReportEndDate(text);
  var rows = [];

  // Ambil info tambahan Sales & Catatan untuk memperkaya keterangan pemasukan
  var salesPersonal = (text.match(/Personal\s*:\s*([\d\.]+\s*galon)/i) || [])[1] || "";
  var salesAgen = (text.match(/Agen\s*:\s*([\d\.]+\s*galon)/i) || [])[1] || "";
  var salesJerigen = (text.match(/(\d[\d\.]*\s*Jerigen)/i) || [])[1] || "";
  var gratisNote = (text.match(/gratis\s*pengisian\s*=\s*(\d+)/i) || [])[1] || "";

  var inCashInSection = false;

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) continue;

    if (/cash\s*in/i.test(line)) {
      inCashInSection = true;
      continue;
    }
    if (/cash\s*out/i.test(line) || /^saldo\s*[:\*]/i.test(line.replace(/[^\w\s:]/g, ""))) {
      inCashInSection = false;
    }

    // 1. Cek baris pengeluaran bertanggal: contoh "- *1/10/26* Beli segel galon 10 bandel Rp.122.000"
    var dateMatch = line.match(/^[\-\•\*\s]*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})[\*\s]+(.+)$/);
    if (dateMatch) {
      inCashInSection = false;
      var dd = String(Number(dateMatch[1])).padStart(2, "0");
      var mm = String(Number(dateMatch[2])).padStart(2, "0");
      var yy = dateMatch[3].length === 2 ? "20" + dateMatch[3] : dateMatch[3];
      var isoDate = yy + "-" + mm + "-" + dd;
      var rest = dateMatch[4].trim();

      var amtMatch = rest.match(/(?:rp\.?\s*)(\d[\d\.]*(?:,\d{1,2})?)[\*\s]*$/i);
      if (!amtMatch) {
        amtMatch = rest.match(/\s+(\d[\d\.]*(?:,\d{1,2})?)[\*\s]*$/);
      }

      if (amtMatch) {
        var nominalOut = parseRupiahText(amtMatch[1]);
        var descOut = rest.slice(0, amtMatch.index).replace(/[\*]+/g, "").trim();
        if (nominalOut > 0 && descOut) {
          rows.push({
            tanggal: isoDate,
            jenis: "Pengeluaran",
            kategori: guessExpenseCategory(descOut),
            nominal: nominalOut,
            keterangan: descOut
          });
          continue;
        }
      }
    }

    // 2. Cek baris Cash In (misal "*Personal : Rp.287.000,00*")
    if (inCashInSection) {
      if (/total/i.test(line)) continue;
      var rpMatch = line.match(/rp\.?\s*(\d[\d\.]*(?:,\d{1,2})?)/i);
      if (rpMatch) {
        var nominalIn = parseRupiahText(rpMatch[1]);
        if (nominalIn > 0) {
          var labelRaw = line.split(":")[0].replace(/[\*\-\•]/g, "").trim();
          var kategoriIn = "Penjualan " + labelRaw;
          var ketIn = "Rekap Cash In " + labelRaw;

          if (/personal/i.test(labelRaw)) {
            kategoriIn = "Penjualan Galon Personal";
            ketIn = salesPersonal ? salesPersonal + (gratisNote ? " (termasuk info " + gratisNote + " gratis)" : "") : ketIn;
          } else if (/agen/i.test(labelRaw)) {
            kategoriIn = "Penjualan Galon Agen";
            ketIn = salesAgen || ketIn;
          } else if (/jerigen/i.test(labelRaw)) {
            kategoriIn = "Penjualan Air Masak (Jerigen)";
            ketIn = salesJerigen ? salesJerigen + " (paket & tip)" : ketIn;
          }

          rows.push({
            tanggal: reportEndDate,
            jenis: "Pemasukan",
            kategori: kategoriIn,
            nominal: nominalIn,
            keterangan: ketIn
          });
        }
      }
    }
  }

  // 3. Dukungan format Daily Report (Cash in 1 baris total + rincian Sales galon/jerigen)
  var hasPemasukan = rows.some(function(r) { return r.jenis === "Pemasukan"; });
  if (!hasPemasukan) {
    var dailyCashInMatch = text.match(/cash\s*in\s*:\s*\*?\s*rp\.?\s*(\d[\d\.]*(?:,\d{1,2})?)/i);
    var cashInTotal = dailyCashInMatch ? parseRupiahText(dailyCashInMatch[1]) : 0;

    var agenQty = Number(((text.match(/air\s*mineral\s*agen\s*:\s*(\d[\d\.]*)\s*galon/i) || [])[1] || "0").replace(/\./g, ""));
    var personalQty = Number(((text.match(/air\s*mineral\s*personal\s*:\s*(\d[\d\.]*)\s*galon/i) || [])[1] || "0").replace(/\./g, ""));
    var jerigenQty = Number(((text.match(/air\s*masak\s*:\s*(\d[\d\.]*)\s*jerigen/i) || [])[1] || "0").replace(/\./g, ""));
    var kecilQty = Number(((text.match(/galon\s*kecil\s*:\s*(\d[\d\.]*)\s*galon/i) || [])[1] || "0").replace(/\./g, ""));

    if (cashInTotal > 0 || agenQty > 0 || personalQty > 0 || jerigenQty > 0 || kecilQty > 0) {
      var agenAmt = agenQty * 6000;
      var personalAmt = personalQty * 7000;
      var kecilAmt = kecilQty * 5000;
      var remaining = cashInTotal > 0 ? (cashInTotal - agenAmt - personalAmt - kecilAmt) : 0;
      var jerigenAmt = 0;

      if (jerigenQty > 0) {
        jerigenAmt = remaining > 0 ? remaining : (Math.floor(jerigenQty / 3) * 10000 + (jerigenQty % 3) * 3000);
        if (cashInTotal > 0) remaining -= jerigenAmt;
      }

      if (agenQty > 0 && agenAmt > 0) {
        rows.push({
          tanggal: reportEndDate,
          jenis: "Pemasukan",
          kategori: "Penjualan Galon Agen",
          nominal: agenAmt,
          keterangan: agenQty + " galon (Daily Report)"
        });
      }
      if (personalQty > 0 && personalAmt > 0) {
        rows.push({
          tanggal: reportEndDate,
          jenis: "Pemasukan",
          kategori: "Penjualan Galon Personal",
          nominal: personalAmt,
          keterangan: personalQty + " galon (Daily Report)"
        });
      }
      if (kecilQty > 0 && kecilAmt > 0) {
        rows.push({
          tanggal: reportEndDate,
          jenis: "Pemasukan",
          kategori: "Penjualan Galon Kecil",
          nominal: kecilAmt,
          keterangan: kecilQty + " galon kecil (Daily Report)"
        });
      }
      if (jerigenQty > 0 && jerigenAmt > 0) {
        rows.push({
          tanggal: reportEndDate,
          jenis: "Pemasukan",
          kategori: "Penjualan Air Masak (Jerigen)",
          nominal: jerigenAmt,
          keterangan: jerigenQty + " jerigen (Daily Report)"
        });
      }

      if (cashInTotal > 0 && (rows.filter(function(r) { return r.jenis === "Pemasukan"; }).length === 0 || remaining > 0)) {
        rows.push({
          tanggal: reportEndDate,
          jenis: "Pemasukan",
          kategori: "Penjualan Depot Air",
          nominal: rows.some(function(r) { return r.jenis === "Pemasukan"; }) ? remaining : cashInTotal,
          keterangan: "Rekap Cash In Daily Report"
        });
      }
    }
  }

  var hasPengeluaran = rows.some(function(r) { return r.jenis === "Pengeluaran"; });
  if (!hasPengeluaran) {
    var dailyCashOutMatch = text.match(/cash\s*out\s*:\s*\*?\s*rp\.?\s*(\d[\d\.]*(?:,\d{1,2})?)/i);
    var cashOutTotal = dailyCashOutMatch ? parseRupiahText(dailyCashOutMatch[1]) : 0;
    if (cashOutTotal > 0) {
      var catatanMatches = text.match(/\*\(\d+\)\*\s*([^\r\n]+)/g) || [];
      var catatanText = catatanMatches.map(function(c) {
        return c.replace(/\*\(\d+\)\*\s*/, "").trim();
      }).filter(Boolean).join("; ");
      rows.push({
        tanggal: reportEndDate,
        jenis: "Pengeluaran",
        kategori: catatanText ? guessExpenseCategory(catatanText) : "Operasional Unit",
        nominal: cashOutTotal,
        keterangan: catatanText || "Cash Out Daily Report"
      });
    }
  }

  state.waParsedRows = rows;
  if (!rows.length) {
    document.getElementById("waPreviewCard").classList.add("hidden");
    showToast("Tidak ada baris Pemasukan/Pengeluaran yang terbaca. Cek format teks.");
    return;
  }

  document.getElementById("waPreviewCard").classList.remove("hidden");
  renderWaPreview();
  showToast("Berhasil membaca " + rows.length + " baris transaksi.");
}

function renderWaPreview() {
  var rows = state.waParsedRows;
  var isBsi = state.importMode === "bsi";
  var isSab = state.importMode === "sab";
  document.getElementById("waPreviewCount").textContent = rows.length;

  var bsiDompet = document.getElementById("bsiDompet") ? document.getElementById("bsiDompet").value : "";
  var bsiMutasiTarget = document.getElementById("bsiMutasiTarget") ? document.getElementById("bsiMutasiTarget").value : "";
  var sabDompet = document.getElementById("sabDompet") ? document.getElementById("sabDompet").value : "Kas Tunai PDAM";
  var walletOpts = (state.allDompetNames && state.allDompetNames.length)
    ? state.allDompetNames
    : (state.dompet || []).map(function(d) { return d.nama_dompet; });

  var totIn = 0;
  var totOut = 0;
  var totMut = 0;
  var html = "";

  rows.forEach(function(r, idx) {
    var nom = Number(r.nominal || 0);
    if (r.jenis === "Pemasukan") totIn += nom;
    else if (r.jenis === "Pengeluaran") totOut += nom;
    else if (r.jenis === "Mutasi") totMut += nom;

    var alurHint = "";
    if (isBsi || isSab) {
      var activeDompet = isSab ? sabDompet : bsiDompet;
      if (r.jenis === "Mutasi") {
        if (isSab) {
          var curDst = r.dompet_tujuan || "Rekening Yayasan";
          var dstOptsHtml = walletOpts.map(function(w) {
            return '<option value="' + escapeHtml(w) + '"' + (w === curDst ? " selected" : "") + ">" + escapeHtml(w) + "</option>";
          }).join("");
          alurHint = '<div style="font-size:11px; color:var(--blue); margin-top:4px;">Tujuan Mutasi:' +
            '<select onchange="updateWaRow(' + idx + ', \'dompet_tujuan\', this.value)" style="margin-top:2px;">' + dstOptsHtml + "</select></div>";
        } else {
          alurHint = '<div style="font-size:11px; color:var(--blue); margin-top:4px;">' +
            escapeHtml(r.dompet_sumber || bsiDompet) + " &rarr; " + escapeHtml(r.dompet_tujuan || bsiMutasiTarget) + "</div>";
        }
      }
      var dupFound = nom > 0 && state.transaksi.some(function(tx) {
        return tx.status !== "Ditolak" &&
          String(tx.tanggal) === String(r.tanggal) &&
          Math.abs(Number(tx.nominal || 0) - nom) < 0.01 &&
          (tx.dompet_tujuan === (r.dompet_tujuan || activeDompet) || tx.dompet_sumber === (r.dompet_sumber || activeDompet));
      });
      if (dupFound) {
        alurHint += '<div style="font-size:11px; color:var(--amber); margin-top:2px;">Kemungkinan sudah tercatat</div>';
      }
    }

    var donaturField = (isBsi || isSab)
      ? '<input type="text" placeholder="' + (isSab ? "Pihak / catatan (opsional)" : "Nama donatur / pengirim") + '" value="' + escapeHtml(r.penerima || "") + '" onchange="updateWaRow(' + idx + ', \'penerima\', this.value)" style="margin-bottom:4px;">'
      : "";

    html +=
      "<tr>" +
        '<td data-label="Tanggal" class="cell-stack"><input type="date" value="' + escapeHtml(r.tanggal) + '" onchange="updateWaRow(' + idx + ', \'tanggal\', this.value)"></td>' +
        '<td data-label="Jenis" class="cell-stack"><select onchange="updateWaRow(' + idx + ', \'jenis\', this.value)">' +
          '<option value="Pemasukan"' + (r.jenis === "Pemasukan" ? " selected" : "") + ">Pemasukan</option>" +
          '<option value="Pengeluaran"' + (r.jenis === "Pengeluaran" ? " selected" : "") + ">Pengeluaran</option>" +
          ((isBsi || isSab) ? '<option value="Mutasi"' + (r.jenis === "Mutasi" ? " selected" : "") + ">Mutasi</option>" : "") +
        "</select></td>" +
        '<td data-label="Kategori" class="cell-stack"><input type="text" value="' + escapeHtml(r.kategori) + '" onchange="updateWaRow(' + idx + ', \'kategori\', this.value)">' + alurHint + "</td>" +
        '<td data-label="Nominal (Rp)" class="cell-stack"><input type="number" inputmode="decimal" min="0.01" step="any" value="' + nom + '" onchange="updateWaRow(' + idx + ', \'nominal\', Number(this.value))"></td>' +
        '<td data-label="Keterangan" class="cell-stack">' + donaturField + '<input type="text" value="' + escapeHtml(r.keterangan) + '" onchange="updateWaRow(' + idx + ', \'keterangan\', this.value)"></td>' +
        '<td data-label="Hapus"><button type="button" class="btn btn-danger btn-sm" onclick="removeWaRow(' + idx + ')"><i class="fa-solid fa-trash"></i> Hapus</button></td>' +
      "</tr>";
  });

  var netto = totIn - totOut;
  document.getElementById("waPreviewBody").innerHTML = html;
  document.getElementById("waNettoLabel").textContent = formatRp(Math.max(netto, 0));

  var autoMutasiWrap = document.getElementById("waAutoMutasi").parentElement;
  autoMutasiWrap.classList.toggle("hidden", isBsi || isSab || netto <= 0 || document.getElementById("waDompet").value === "Rekening Yayasan");

  if (isSab) {
    var sabAwalEl = document.getElementById("sabSaldoAwal");
    var hasAwal = sabAwalEl && String(sabAwalEl.value).trim() !== "";
    var sabAwal = hasAwal ? Number(sabAwalEl.value || 0) : 0;
    var totKeluarAll = totOut + totMut;
    var sabAkhir = sabAwal + totIn - totKeluarAll;
    var diffFoto = (hasAwal && state.sabPhotoSaldoAkhir && state.sabPhotoSaldoAkhir > 0)
      ? (sabAkhir - state.sabPhotoSaldoAkhir)
      : null;
    var statusSub = "";
    if (diffFoto !== null) {
      statusSub = diffFoto === 0
        ? '<div style="font-size:11px; color:var(--accent); font-weight:600; margin-top:2px;"><i class="fa-solid fa-circle-check"></i> Cocok dengan saldo akhir di foto</div>'
        : '<div style="font-size:11px; color:var(--amber); font-weight:600; margin-top:2px;">Selisih ' + formatRp(Math.abs(diffFoto)) + " vs foto (" + formatRp(state.sabPhotoSaldoAkhir) + ")</div>";
    } else if (hasAwal) {
      statusSub = '<div style="font-size:11px; color:var(--muted); margin-top:2px;">Awal ' + formatRp(sabAwal) + "</div>";
    }
    document.getElementById("waPreviewSummary").innerHTML =
      '<div class="stat-card"><div class="stat-label">Total Masuk</div><div class="stat-value text-green">' + formatRp(totIn) + "</div></div>" +
      '<div class="stat-card"><div class="stat-label">Total Keluar / Mutasi</div><div class="stat-value text-red">' + formatRp(totKeluarAll) + "</div></div>" +
      '<div class="stat-card"><div class="stat-label">' + (hasAwal ? "Perkiraan Saldo Akhir (Cek Foto)" : "Selisih Bulan Ini") + '</div><div class="stat-value text-blue">' + formatRp(hasAwal ? sabAkhir : (totIn - totKeluarAll)) + "</div>" +
        statusSub + "</div>";
  } else {
    document.getElementById("waPreviewSummary").innerHTML = isBsi
      ? ('<div class="stat-card"><div class="stat-label">Kredit (Masuk)</div><div class="stat-value text-green">' + formatRp(totIn) + "</div></div>" +
         '<div class="stat-card"><div class="stat-label">Debet Biaya</div><div class="stat-value text-red">' + formatRp(totOut) + "</div></div>" +
         '<div class="stat-card"><div class="stat-label">Mutasi Transfer</div><div class="stat-value text-blue">' + formatRp(totMut) + "</div></div>")
      : ('<div class="stat-card"><div class="stat-label">Total Pemasukan</div><div class="stat-value text-green">' + formatRp(totIn) + "</div></div>" +
         '<div class="stat-card"><div class="stat-label">Total Pengeluaran</div><div class="stat-value text-red">' + formatRp(totOut) + "</div></div>" +
         '<div class="stat-card"><div class="stat-label">Selisih (Saldo Bersih)</div><div class="stat-value ' + (netto >= 0 ? "text-blue" : "text-red") + '">' + formatRp(netto) + "</div></div>");
  }
}

function updateWaRow(idx, field, val) {
  if (!state.waParsedRows[idx]) return;
  var r = state.waParsedRows[idx];
  r[field] = val;
  if (field === "jenis" && state.importMode === "sab") {
    var sabDom = (document.getElementById("sabDompet") && document.getElementById("sabDompet").value) || "Kas Tunai PDAM";
    if (val === "Pemasukan") {
      r.dompet_sumber = "";
      r.dompet_tujuan = sabDom;
    } else if (val === "Pengeluaran") {
      r.dompet_sumber = sabDom;
      r.dompet_tujuan = "";
    } else if (val === "Mutasi") {
      r.dompet_sumber = sabDom;
      if (!r.dompet_tujuan || r.dompet_tujuan === sabDom) r.dompet_tujuan = "Rekening Yayasan";
    }
    if (!r.kategori || r.kategori === "Transfer Antar Rekening" || r.kategori === "Setoran PDAM Masjid") {
      r.kategori = guessSabCategory(val, r.keterangan);
    }
  }
  renderWaPreview();
}

function removeWaRow(idx) {
  state.waParsedRows.splice(idx, 1);
  if (!state.waParsedRows.length) {
    document.getElementById("waPreviewCard").classList.add("hidden");
    return;
  }
  renderWaPreview();
}

function clearWaImport() {
  var waTxt = document.getElementById("waImportText");
  var bsiTxt = document.getElementById("bsiImportText");
  var bsiFile = document.getElementById("bsiPdfFile");
  var sabTxt = document.getElementById("sabImportText");
  if (waTxt) waTxt.value = "";
  if (bsiTxt) bsiTxt.value = "";
  if (bsiFile) bsiFile.value = "";
  if (sabTxt) sabTxt.value = "";
  clearSabFoto();
  state.waParsedRows = [];
  document.getElementById("waPreviewCard").classList.add("hidden");
}

async function submitWaBatch() {
  if (!state.waParsedRows.length) return;
  var isBsi = state.importMode === "bsi";
  var isSab = state.importMode === "sab";
  var unit = isBsi
    ? (document.getElementById("bsiUnit") ? document.getElementById("bsiUnit").value : "Ambulance")
    : (isSab ? (document.getElementById("sabUnit") ? document.getElementById("sabUnit").value : "PDAM Masjid") : document.getElementById("waUnit").value);
  var dompet = isBsi
    ? (document.getElementById("bsiDompet") ? document.getElementById("bsiDompet").value : "Rekening Kesehatan")
    : (isSab ? (document.getElementById("sabDompet") ? document.getElementById("sabDompet").value : "Kas Tunai PDAM") : document.getElementById("waDompet").value);
  var mutasiTarget = document.getElementById("bsiMutasiTarget") ? document.getElementById("bsiMutasiTarget").value : "Rekening Yayasan";
  var autoMutasi = !isBsi && !isSab && document.getElementById("waAutoMutasi").checked;

  var items = state.waParsedRows.map(function(r) {
    var src = r.dompet_sumber || (r.jenis === "Pengeluaran" || r.jenis === "Mutasi" ? dompet : "");
    var dst = r.dompet_tujuan || (r.jenis === "Pemasukan" ? dompet : (r.jenis === "Mutasi" ? mutasiTarget : ""));
    return {
      tanggal: r.tanggal,
      jenis: r.jenis,
      unit: r.unit || unit,
      kategori: r.kategori,
      dompet_sumber: r.jenis === "Pemasukan" ? "" : src,
      dompet_tujuan: r.jenis === "Pengeluaran" ? "" : dst,
      nominal: Number(r.nominal || 0),
      keterangan: r.keterangan,
      penerima: r.penerima || ""
    };
  }).filter(function(it) { return it.nominal > 0; });

  if (!items.length) {
    showToast("Nominal tiap baris harus lebih dari 0.");
    return;
  }

  if (autoMutasi && dompet !== "Rekening Yayasan") {
    var totIn = 0;
    var totOut = 0;
    items.forEach(function(it) {
      if (it.jenis === "Pemasukan") totIn += it.nominal;
      else if (it.jenis === "Pengeluaran") totOut += it.nominal;
    });
    var netto = totIn - totOut;
    if (netto > 0) {
      var lastDate = items.reduce(function(mx, it) { return it.tanggal > mx ? it.tanggal : mx; }, items[0].tanggal);
      items.push({
        tanggal: lastDate,
        jenis: "Mutasi",
        unit: unit,
        kategori: "Setoran Tunai ke Rekening",
        dompet_sumber: dompet,
        dompet_tujuan: "Rekening Yayasan",
        nominal: netto,
        keterangan: "Setoran saldo bersih hasil import laporan WA",
        penerima: ""
      });
    }
  }

  var btn = document.getElementById("btnSaveWaBatch");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  try {
    var savedCount = 0;
    var lastStatus = "";
    if (isSab && state.sabFotoBase64) {
      var firstPayload = Object.assign({}, items[0], { bukti_base64: state.sabFotoBase64 });
      var resFirst = await apiCall("addTransaksi", { payload: firstPayload });
      savedCount += 1;
      lastStatus = resFirst.status || "";
      if (items.length > 1) {
        var resRest = await apiCall("addBatchTransaksi", { items: items.slice(1) });
        savedCount += Number(resRest.count || 0);
        lastStatus = resRest.status || lastStatus;
      }
      showToast("Berhasil menyimpan " + savedCount + " transaksi + foto buku kas (" + lastStatus + ").");
    } else {
      var res = await apiCall("addBatchTransaksi", { items: items });
      showToast("Berhasil menyimpan " + res.count + " transaksi (" + res.status + ").");
    }
    clearWaImport();
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> Simpan Semua ke Google Sheets';
  }
}

// =========================
// KASIR DEPOT (ASH SHALIHIN WATER)
// =========================
var DEPOT_PRODUCTS = [
  { id: "personal", name: "Galon Personal", price: 7000, icon: "fa-bottle-water", kategori: "Penjualan Galon Personal", unitLabel: "galon" },
  { id: "agen", name: "Galon Agen", price: 6000, icon: "fa-truck-fast", kategori: "Penjualan Galon Agen", unitLabel: "galon" },
  { id: "jerigen", name: "Jerigen Eceran", price: 3000, icon: "fa-jug-detergent", kategori: "Penjualan Air Masak (Jerigen)", unitLabel: "jerigen" },
  { id: "paket3", name: "Paket 3 Jerigen", price: 10000, icon: "fa-boxes-stacked", kategori: "Penjualan Air Masak (Jerigen)", unitLabel: "paket (3 jerigen)" },
  { id: "kecil", name: "Galon Kecil", price: 5000, icon: "fa-glass-water", kategori: "Penjualan Galon Kecil", unitLabel: "galon kecil" },
  { id: "gratis", name: "Gratis Pengisian", price: 0, icon: "fa-hand-holding-heart", kategori: "Gratis Pengisian Depot", unitLabel: "galon gratis" }
];

function renderDepotSection() {
  var today = todayISO();
  var expDateEl = document.getElementById("depotExpTanggal");
  if (expDateEl && !expDateEl.value) expDateEl.value = today;
  var waDateEl = document.getElementById("depotWaDate");
  if (waDateEl && !waDateEl.value) waDateEl.value = today;
  var waWeekStartEl = document.getElementById("depotWaWeekStart");
  var waWeekEndEl = document.getElementById("depotWaWeekEnd");
  if (waWeekStartEl && waWeekEndEl && (!waWeekStartEl.value || !waWeekEndEl.value)) {
    var nowDt = new Date();
    var dayOfWeek = nowDt.getDay(); // 0=Minggu .. 6=Sabtu
    var diffToMon = dayOfWeek === 0 ? -6 : (1 - dayOfWeek);
    var monDt = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate() + diffToMon);
    var sunDt = new Date(monDt.getFullYear(), monDt.getMonth(), monDt.getDate() + 6);
    var fmtLocal = function(d) {
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    };
    if (!waWeekStartEl.value) waWeekStartEl.value = fmtLocal(monDt);
    if (!waWeekEndEl.value) waWeekEndEl.value = fmtLocal(sunDt);
  }
  var waMonthEl = document.getElementById("depotWaMonth");
  if (waMonthEl && !waMonthEl.value) setSelectMonthValue("depotWaMonth", currentMonthISO());

  var depotTrx = state.transaksi.filter(function(t) {
    return t.unit === "Depot Air" && t.status !== "Ditolak";
  });

  var masukToday = 0;
  var keluarToday = 0;
  var pendingToday = 0;
  depotTrx.forEach(function(t) {
    if (String(t.tanggal) === today) {
      var nom = Number(t.nominal || 0);
      if (t.jenis === "Pemasukan") masukToday += nom;
      else if (t.jenis === "Pengeluaran") keluarToday += nom;
      if (t.status === "Pending") pendingToday++;
    }
  });

  // Saldo Kas Tunai Depot (Disetujui + Pending agar kasir langsung lihat uang laci)
  var dompetDepot = state.dompet.find(function(d) { return d.nama_dompet === "Kas Tunai Depot"; });
  var saldoKasLaci = dompetDepot ? Number(dompetDepot.saldo_awal || 0) : 0;
  var saldoKasResmi = saldoKasLaci;
  state.transaksi.forEach(function(t) {
    if (t.status === "Ditolak") return;
    var nom = Number(t.nominal || 0);
    if (t.dompet_tujuan === "Kas Tunai Depot") {
      saldoKasLaci += nom;
      if (t.status === "Disetujui") saldoKasResmi += nom;
    }
    if (t.dompet_sumber === "Kas Tunai Depot") {
      saldoKasLaci -= nom;
      if (t.status === "Disetujui") saldoKasResmi -= nom;
    }
  });

  document.getElementById("depotSummaryCards").innerHTML =
    '<div class="depot-mini-card">' +
      '<div class="depot-mini-label">Masuk Hari Ini</div>' +
      '<div class="depot-mini-val text-green">' + formatRp(masukToday) + "</div>" +
    "</div>" +
    '<div class="depot-mini-card">' +
      '<div class="depot-mini-label">Keluar Hari Ini</div>' +
      '<div class="depot-mini-val text-red">' + formatRp(keluarToday) + "</div>" +
    "</div>" +
    '<div class="depot-mini-card">' +
      '<div class="depot-mini-label">Kas Laci</div>' +
      '<div class="depot-mini-val text-blue">' + formatRp(saldoKasLaci) + "</div>" +
    "</div>";

  var setorInput = document.getElementById("depotSetorNominal");
  if (setorInput && (!setorInput.value || Number(setorInput.value) === 0) && saldoKasLaci > 0) {
    setorInput.value = saldoKasLaci;
  }
  state.depotKasLaci = saldoKasLaci;

  renderDepotProducts();
  renderDepotCart();
  checkDepotExpenseBalance();
}

function toggleDepotExtra() {
  document.getElementById("depotExtraWrap").classList.toggle("hidden");
}

function renderDepotProducts() {
  var html = "";
  DEPOT_PRODUCTS.forEach(function(p) {
    var qty = state.depotCart[p.id] ? state.depotCart[p.id].qty : 0;
    html +=
      '<button type="button" class="pos-item' + (qty > 0 ? " has-qty" : "") + '" onclick="addDepotItem(\'' + p.id + '\')">' +
        (qty > 0 ? '<span class="pos-item-badge">' + qty + "x</span>" : "") +
        '<div class="pos-item-name"><i class="fa-solid ' + p.icon + '"></i><span>' + escapeHtml(p.name) + "</span></div>" +
        '<div class="pos-item-price">' + (p.price === 0 ? "Rp 0 (Gratis)" : formatRp(p.price)) + "</div>" +
      "</button>";
  });
  document.getElementById("depotProductGrid").innerHTML = html;
}

function addDepotItem(prodId) {
  var prod = DEPOT_PRODUCTS.find(function(p) { return p.id === prodId; });
  if (!prod) return;
  if (!state.depotCart[prodId]) {
    state.depotCart[prodId] = { qty: 0, price: prod.price };
  }
  state.depotCart[prodId].qty += 1;
  renderDepotProducts();
  renderDepotCart();
}

function changeDepotQty(prodId, delta) {
  if (!state.depotCart[prodId]) return;
  state.depotCart[prodId].qty += delta;
  if (state.depotCart[prodId].qty <= 0) {
    delete state.depotCart[prodId];
  }
  renderDepotProducts();
  renderDepotCart();
}

function setDepotQty(prodId, val) {
  var n = Math.floor(Number(val || 0));
  if (n <= 0) {
    delete state.depotCart[prodId];
  } else {
    if (!state.depotCart[prodId]) {
      var prod = DEPOT_PRODUCTS.find(function(p) { return p.id === prodId; });
      state.depotCart[prodId] = { qty: n, price: prod ? prod.price : 0 };
    } else {
      state.depotCart[prodId].qty = n;
    }
  }
  renderDepotProducts();
  renderDepotCart();
}

function clearDepotCart() {
  state.depotCart = {};
  document.getElementById("depotTip").value = 0;
  document.getElementById("depotBuyer").value = "";
  document.getElementById("depotPayMethod").value = "Kas Tunai Depot";
  document.getElementById("depotExtraWrap").classList.add("hidden");
  renderDepotProducts();
  renderDepotCart();
}

function renderDepotCart() {
  var keys = Object.keys(state.depotCart);
  var listEl = document.getElementById("depotCartList");
  var tip = Math.max(0, Number(document.getElementById("depotTip").value || 0));

  if (!keys.length) {
    listEl.innerHTML = '<div style="color:var(--muted);">Ketuk produk air di atas untuk mencatat.</div>';
    document.getElementById("depotTotalText").textContent = formatRp(tip);
    return;
  }

  var subtotal = 0;
  var html = "";
  keys.forEach(function(k) {
    var prod = DEPOT_PRODUCTS.find(function(p) { return p.id === k; });
    var item = state.depotCart[k];
    var lineSum = item.qty * item.price;
    subtotal += lineSum;

    html +=
      '<div class="pos-cart-row">' +
        '<div>' +
          '<strong style="font-size:13px;">' + escapeHtml(prod.name) + "</strong>" +
          '<div style="font-size:11.5px; color:var(--muted);">' + formatRp(lineSum) + "</div>" +
        "</div>" +
        '<div class="pos-qty-ctrl">' +
          '<button type="button" class="pos-qty-btn" onclick="changeDepotQty(\'' + k + '\', -1)">-</button>' +
          '<input type="number" inputmode="numeric" min="0" class="pos-qty-input" value="' + item.qty + '" onchange="setDepotQty(\'' + k + '\', this.value)">' +
          '<button type="button" class="pos-qty-btn" onclick="changeDepotQty(\'' + k + '\', 1)">+</button>' +
        "</div>" +
      "</div>";
  });

  listEl.innerHTML = html;
  document.getElementById("depotTotalText").textContent = formatRp(subtotal + tip);
}

async function submitDepotSale() {
  var keys = Object.keys(state.depotCart);
  if (!keys.length) {
    showToast("Pilih minimal 1 produk galon/jerigen.");
    return;
  }

  var tip = Math.max(0, Number(document.getElementById("depotTip").value || 0));
  var payTo = document.getElementById("depotPayMethod").value;
  var buyer = document.getElementById("depotBuyer").value.trim();
  var today = todayISO();

  var items = [];
  var tipApplied = false;

  keys.forEach(function(k) {
    var prod = DEPOT_PRODUCTS.find(function(p) { return p.id === k; });
    var item = state.depotCart[k];
    var amount = item.qty * item.price;
    var ket = item.qty + " " + prod.unitLabel + " (" + prod.name + ")";

    if (tip > 0 && !tipApplied && prod.price > 0) {
      amount += tip;
      ket += " + tip " + formatRp(tip);
      tipApplied = true;
    }

    items.push({
      tanggal: today,
      jenis: "Pemasukan",
      unit: "Depot Air",
      kategori: prod.kategori,
      dompet_sumber: "",
      dompet_tujuan: payTo,
      nominal: amount,
      keterangan: ket,
      penerima: buyer
    });
  });

  if (tip > 0 && !tipApplied && items.length) {
    items[0].nominal += tip;
    items[0].keterangan += " + tip " + formatRp(tip);
  }

  var btn = document.getElementById("btnDepotSaveSale");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  try {
    if (items.length === 1) {
      await apiCall("addTransaksi", { payload: items[0] });
    } else {
      await apiCall("addBatchTransaksi", { items: items });
    }
    showToast("Penjualan Depot tersimpan!");
    clearDepotCart();
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-check-circle"></i> Simpan';
  }
}

function pickDepotExpenseCat(btnEl, cat, hintKet, isCustom, skipFocus) {
  document.querySelectorAll("#depotExpenseChips .pos-chip").forEach(function(c) {
    c.classList.remove("active");
  });
  btnEl.classList.add("active");
  document.getElementById("depotExpKategori").value = cat;

  var ketEl = document.getElementById("depotExpKet");
  var nomEl = document.getElementById("depotExpNominal");
  ketEl.placeholder = hintKet ? ("contoh: " + hintKet) : "Tulis rincian pengeluaran...";
  if (isCustom) {
    if (!skipFocus) ketEl.focus();
  } else {
    if (!skipFocus) nomEl.focus();
  }
}

function checkDepotExpenseBalance() {
  var warnEl = document.getElementById("depotExpSaldoWarn");
  if (!warnEl) return;
  var sumber = document.getElementById("depotExpSumber").value;
  var nom = Number(document.getElementById("depotExpNominal").value || 0);
  if (sumber === "Kas Tunai Depot" && nom > 0 && nom > state.depotKasLaci) {
    warnEl.textContent = "Info: Kas Laci saat ini " + formatRp(state.depotKasLaci) + " (tetap bisa disimpan).";
    warnEl.classList.remove("hidden");
  } else {
    warnEl.classList.add("hidden");
  }
}

function clearDepotBukti() {
  state.depotExpBuktiBase64 = "";
  document.getElementById("depotExpBukti").value = "";
  document.getElementById("depotExpPreviewWrap").classList.add("hidden");
}

function compressImageFile(file, onDone, opts) {
  var maxW = (opts && opts.maxW) ? opts.maxW : 1000;
  var quality = (opts && typeof opts.quality === "number") ? opts.quality : 0.72;
  var reader = new FileReader();
  reader.onload = function(ev) {
    var tempImg = new Image();
    tempImg.onload = function() {
      var scale = tempImg.width > maxW ? maxW / tempImg.width : 1;
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(tempImg.width * scale);
      canvas.height = Math.round(tempImg.height * scale);
      canvas.getContext("2d").drawImage(tempImg, 0, 0, canvas.width, canvas.height);
      onDone(canvas.toDataURL("image/jpeg", quality));
    };
    tempImg.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

function previewDepotBukti(input) {
  var file = input.files && input.files[0];
  if (!file) {
    clearDepotBukti();
    return;
  }
  compressImageFile(file, function(dataUrl) {
    state.depotExpBuktiBase64 = dataUrl;
    document.getElementById("depotExpPreviewImg").src = dataUrl;
    document.getElementById("depotExpPreviewWrap").classList.remove("hidden");
  });
}

async function submitDepotExpense(e) {
  e.preventDefault();
  var btn = document.getElementById("btnDepotSaveExp");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  try {
    await apiCall("addTransaksi", {
      payload: {
        tanggal: document.getElementById("depotExpTanggal").value,
        jenis: "Pengeluaran",
        unit: "Depot Air",
        kategori: document.getElementById("depotExpKategori").value.trim(),
        dompet_sumber: document.getElementById("depotExpSumber").value,
        dompet_tujuan: "",
        nominal: Number(document.getElementById("depotExpNominal").value),
        keterangan: document.getElementById("depotExpKet").value.trim(),
        penerima: "",
        bukti_base64: state.depotExpBuktiBase64
      }
    });
    showToast("Pengeluaran Depot tersimpan!");
    document.getElementById("depotExpNominal").value = "";
    document.getElementById("depotExpKet").value = "";
    clearDepotBukti();
    var firstChip = document.querySelector("#depotExpenseChips .pos-chip");
    if (firstChip) pickDepotExpenseCat(firstChip, "BBM & Transport", "Beli bensin pickup", false, true);
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-save"></i> Simpan Pengeluaran';
  }
}

async function submitDepotSetoran() {
  var nominal = Number(document.getElementById("depotSetorNominal").value || 0);
  if (nominal <= 0) {
    showToast("Isi nominal setoran terlebih dahulu.");
    return;
  }
  var btn = document.getElementById("btnDepotSetor");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Mengirim...';

  try {
    await apiCall("addTransaksi", {
      payload: {
        tanggal: todayISO(),
        jenis: "Mutasi",
        unit: "Depot Air",
        kategori: "Setoran Tunai ke Rekening",
        dompet_sumber: "Kas Tunai Depot",
        dompet_tujuan: "Rekening Yayasan",
        nominal: nominal,
        keterangan: document.getElementById("depotSetorKet").value.trim(),
        penerima: "Bendahara Umum"
      }
    });
    showToast("Setoran ke Rekening Yayasan tercatat!");
    document.getElementById("depotSetorNominal").value = "";
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Catat Setoran ke Rekening Yayasan';
  }
}

function copyDepotWaOutput(outText, toastMsg) {
  var outArea = document.getElementById("depotWaOutput");
  outArea.value = outText;
  outArea.classList.remove("hidden");

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(outText).then(function() {
      showToast(toastMsg || "Laporan WA berhasil disalin!");
    }).catch(function() {
      showToast("Laporan siap disalin di kotak bawah.");
    });
  } else {
    showToast("Laporan siap disalin di kotak bawah.");
  }
}

function buildDepotPeriodWaText(title, periodLine, trx, includeSalesQty, includeExtraNotes) {
  var inPersonal = 0, inAgen = 0, inJerigen = 0, inKecil = 0, inLain = 0;
  var qtyAgen = 0, qtyPersonal = 0, qtyJerigen = 0, qtyKecil = 0, qtyGratis = 0;
  var outList = [];
  var totalOut = 0;

  trx.forEach(function(t) {
    var nom = Number(t.nominal || 0);
    if (t.jenis === "Pemasukan") {
      var kat = String(t.kategori || "").toLowerCase();
      var ket = String(t.keterangan || "");
      var qMatch = ket.match(/(\d[\d\.]*)/);
      var qNum = qMatch ? Number(qMatch[1].replace(/\./g, "")) : 0;

      if (kat.indexOf("personal") !== -1) {
        inPersonal += nom;
        qtyPersonal += qNum || Math.round(nom / 7000);
      } else if (kat.indexOf("agen") !== -1) {
        inAgen += nom;
        qtyAgen += qNum || Math.round(nom / 6000);
      } else if (kat.indexOf("jerigen") !== -1) {
        inJerigen += nom;
        if (/paket/i.test(ket)) qtyJerigen += (qNum || 1) * 3;
        else qtyJerigen += qNum || Math.round(nom / 3000);
      } else if (kat.indexOf("kecil") !== -1) {
        inKecil += nom;
        qtyKecil += qNum || Math.round(nom / 5000);
      } else if (kat.indexOf("gratis") !== -1) {
        qtyGratis += qNum || 1;
      } else {
        inLain += nom;
      }
    } else if (t.jenis === "Pengeluaran") {
      totalOut += nom;
      var dParts = String(t.tanggal).split("-");
      var tglShort = dParts.length === 3 ? Number(dParts[2]) + "/" + Number(dParts[1]) + "/" + dParts[0].slice(2) : t.tanggal;
      outList.push("- *" + tglShort + "* " + t.keterangan + " Rp." + nom.toLocaleString("id-ID"));
    }
  });

  var totalIn = inPersonal + inAgen + inJerigen + inKecil + inLain;
  var saldo = totalIn - totalOut;

  var lines = [
    "*" + title + "*",
    "*_Ash Shalihin Water_*",
    periodLine,
    ""
  ];

  if (includeSalesQty) {
    lines.push(
      "A. *Sales:*",
      "✅ Air Mineral Agen : " + qtyAgen + " galon",
      "✅ Air Mineral Personal : " + qtyPersonal + " galon",
      "✅ Air Masak : " + qtyJerigen + " jerigen",
      "✅ Galon Kecil : " + qtyKecil + " galon",
      "✅ Galon Terjual : " + (qtyAgen + qtyPersonal + qtyKecil) + " galon" + (qtyGratis ? " (+ " + qtyGratis + " gratis)" : ""),
      ""
    );
  }

  lines.push(
    "💰 *Cash In :*",
    "*Personal : Rp." + inPersonal.toLocaleString("id-ID") + ",00*",
    "*Agen : Rp." + inAgen.toLocaleString("id-ID") + ",00*",
    "*Jerigen : Rp." + inJerigen.toLocaleString("id-ID") + ",00*"
  );
  if (inKecil > 0) lines.push("*Galon Kecil : Rp." + inKecil.toLocaleString("id-ID") + ",00*");
  if (inLain > 0) lines.push("*Lainnya : Rp." + inLain.toLocaleString("id-ID") + ",00*");
  lines.push(
    "",
    "*TOTAL : Rp." + totalIn.toLocaleString("id-ID") + ",00*",
    "*Cash Out : Rp." + totalOut.toLocaleString("id-ID") + ",00*",
    "💰 *Saldo : Rp." + saldo.toLocaleString("id-ID") + ",00*",
    ""
  );
  if (outList.length) {
    lines = lines.concat(outList);
  } else {
    lines.push("- Belum ada pengeluaran pada periode ini");
  }

  if (includeExtraNotes) {
    var extraNoteEl = document.getElementById("depotWaExtraNote");
    if (extraNoteEl && extraNoteEl.value.trim()) {
      lines.push("", "Catatan :");
      extraNoteEl.value.trim().split(/\r?\n/).forEach(function(line, idx) {
        if (line.trim()) lines.push("*(" + (idx + 1) + ")* " + line.trim());
      });
    }
  }

  return lines.join("\n");
}

function generateDepotWaText() {
  var month = document.getElementById("depotWaMonth").value || currentMonthISO();
  var monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  var parts = month.split("-");
  var labelBulan = parts.length === 2 ? monthNames[Number(parts[1]) - 1] + " " + parts[0] : month;

  var trx = state.transaksi.filter(function(t) {
    return t.unit === "Depot Air" &&
      t.status !== "Ditolak" &&
      String(t.tanggal).slice(0, 7) === month;
  });

  var outText = buildDepotPeriodWaText("Monthly Report", "Bulan: " + labelBulan, trx, false, false);
  copyDepotWaOutput(outText, "Monthly Report WA berhasil disalin!");
}

function generateDepotWeeklyWaText() {
  var startDate = document.getElementById("depotWaWeekStart").value;
  var endDate = document.getElementById("depotWaWeekEnd").value;
  if (!startDate || !endDate) {
    showToast("Pilih tanggal awal dan akhir mingguan.");
    return;
  }
  if (startDate > endDate) {
    var tmp = startDate;
    startDate = endDate;
    endDate = tmp;
  }

  var trx = state.transaksi.filter(function(t) {
    var tg = String(t.tanggal || "");
    return t.unit === "Depot Air" &&
      t.status !== "Ditolak" &&
      tg >= startDate &&
      tg <= endDate;
  }).slice().sort(function(a, b) {
    return String(a.tanggal).localeCompare(String(b.tanggal));
  });

  var periodLine = "Periode: " + formatTanggalIndo(startDate) + " s/d " + formatTanggalIndo(endDate);
  var outText = buildDepotPeriodWaText("Weekly Report", periodLine, trx, true, true);
  copyDepotWaOutput(outText, "Weekly Report WA berhasil disalin!");
}

function generateDepotDailyWaText() {
  var tgl = document.getElementById("depotWaDate").value || todayISO();
  var dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  var monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

  var p = tgl.split("-");
  var labelTgl = tgl;
  if (p.length === 3) {
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    labelTgl = dayNames[dt.getDay()] + ", " + Number(p[2]) + " " + monthNames[Number(p[1]) - 1] + " " + p[0];
  }

  var trx = state.transaksi.filter(function(t) {
    return t.unit === "Depot Air" && t.status !== "Ditolak" && String(t.tanggal) === tgl;
  });

  var qtyAgen = 0, qtyPersonal = 0, qtyJerigen = 0, qtyKecil = 0, qtyGratis = 0;
  var totalIn = 0, totalOut = 0;
  var notes = [];

  trx.forEach(function(t) {
    var nom = Number(t.nominal || 0);
    if (t.jenis === "Pemasukan") {
      totalIn += nom;
      var kat = String(t.kategori || "").toLowerCase();
      var ket = String(t.keterangan || "");
      var qMatch = ket.match(/(\d[\d\.]*)/);
      var qNum = qMatch ? Number(qMatch[1].replace(/\./g, "")) : 0;

      if (kat.indexOf("agen") !== -1) {
        qtyAgen += qNum || Math.round(nom / 6000);
      } else if (kat.indexOf("personal") !== -1) {
        qtyPersonal += qNum || Math.round(nom / 7000);
      } else if (kat.indexOf("jerigen") !== -1) {
        if (/paket/i.test(ket)) qtyJerigen += (qNum || 1) * 3;
        else qtyJerigen += qNum || Math.round(nom / 3000);
      } else if (kat.indexOf("kecil") !== -1) {
        qtyKecil += qNum || Math.round(nom / 5000);
      } else if (kat.indexOf("gratis") !== -1) {
        qtyGratis += qNum || 1;
      }
    } else if (t.jenis === "Pengeluaran") {
      totalOut += nom;
      notes.push(t.keterangan + " Rp." + nom.toLocaleString("id-ID"));
    }
  });

  var saldo = totalIn - totalOut;
  var lines = [
    "*Daily Report*",
    "*_Ash Shalihin Water_*",
    "",
    labelTgl,
    "",
    "A. Sales",
    "",
    "✅ Air Mineral Agen : " + (qtyAgen || "") + " galon",
    "✅ Air Mineral Personal : " + (qtyPersonal || "") + " galon",
    "✅ Air Masak: " + (qtyJerigen || "") + " jerigen",
    "",
    "✅ Galon kecil : " + (qtyKecil || "") + " galon",
    "",
    "✅ Galon Terjual: " + ((qtyAgen + qtyPersonal + qtyKecil) || "") + " galon" + (qtyGratis ? " (+ " + qtyGratis + " gratis)" : ""),
    "",
    "B. Finance",
    "",
    "✅ Cash in : *Rp." + totalIn.toLocaleString("id-ID") + ",00*",
    "",
    "✅ Cash Out : *Rp." + (totalOut > 0 ? totalOut.toLocaleString("id-ID") + ",00" : "") + "*",
    "",
    "✅ Saldo : *Rp." + saldo.toLocaleString("id-ID") + ",00*",
    "",
    "Catatan :"
  ];

  var extraNoteEl = document.getElementById("depotWaExtraNote");
  if (extraNoteEl && extraNoteEl.value.trim()) {
    extraNoteEl.value.trim().split(/\r?\n/).forEach(function(line) {
      if (line.trim()) notes.push(line.trim());
    });
  }

  if (notes.length) {
    notes.forEach(function(n, i) {
      lines.push("*(" + (i + 1) + ")* " + n);
    });
  } else {
    lines.push("*(1)* ");
  }

  var outText = lines.join("\n");
  var outArea = document.getElementById("depotWaOutput");
  outArea.value = outText;
  outArea.classList.remove("hidden");

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(outText).then(function() {
      showToast("Daily Report WA berhasil disalin!");
    }).catch(function() {
      showToast("Daily Report siap disalin di kotak bawah.");
    });
  } else {
    showToast("Daily Report siap disalin di kotak bawah.");
  }
}

// =========================
// CETAK LAPORAN AKUNTANSI & BUKTI TRANSAKSI
// =========================
function extractDriveFileId(url) {
  if (!url) return "";
  var s = String(url).trim();
  if (s.indexOf("data:") === 0 || s.indexOf("blob:") === 0) return "";
  if (!/^(?:https?:)?\/\/(?:drive|docs)\.google\.com\//i.test(s)) return "";
  var m = s.match(/\/d\/([a-zA-Z0-9_-]+)/) || s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m ? m[1] : "";
}

function getDriveImageUrl(url, size) {
  if (!url) return "";
  var fileId = extractDriveFileId(url);
  if (fileId) {
    return "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w" + (size || 1200);
  }
  return url;
}

function openMediaPreviewModal(url, title, subtitle, exportOpts) {
  if (!url) {
    showToast("Tidak ada file foto untuk ditampilkan.");
    return;
  }
  var modal = document.getElementById("mediaPreviewModal");
  var body = document.getElementById("mediaPreviewBody");
  var titleEl = document.getElementById("mediaPreviewTitle");
  var subEl = document.getElementById("mediaPreviewSubtitle");
  var driveLink = document.getElementById("mediaPreviewDriveLink");
  var shareBtn = document.getElementById("mediaPreviewShareBtn");
  var dlBtn = document.getElementById("mediaPreviewDownloadBtn");
  if (!modal || !body) return;

  if (titleEl) titleEl.textContent = title || "Preview Foto";
  if (subEl) subEl.textContent = subtitle || "";
  if (driveLink) {
    driveLink.href = url;
    driveLink.classList.toggle("hidden", String(url).indexOf("data:") === 0 || !!(exportOpts && exportOpts.isGenerated));
  }
  if (dlBtn) {
    if (exportOpts && exportOpts.filename) {
      dlBtn.href = url;
      dlBtn.download = exportOpts.filename;
      dlBtn.classList.remove("hidden");
    } else {
      dlBtn.classList.add("hidden");
    }
  }
  if (shareBtn) {
    if (exportOpts && exportOpts.isGenerated) {
      state._lastGeneratedImgUrl = url;
      state._lastGeneratedImgName = exportOpts.filename || "rekap-kas.png";
      state._lastGeneratedImgTitle = title || "Rekap Buku Kas";
      shareBtn.classList.remove("hidden");
    } else {
      state._lastGeneratedImgUrl = "";
      shareBtn.classList.add("hidden");
    }
  }

  body.innerHTML = '<div class="media-preview-loading"><i class="fa-solid fa-spinner fa-spin" style="font-size:20px;"></i><span>Memuat preview...</span></div>';
  modal.classList.remove("hidden");

  var fileId = extractDriveFileId(url);
  var img = document.createElement("img");
  img.alt = title || "Preview Foto";
  var attempt = 0;
  var candidates = fileId
    ? [
        "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1600",
        "https://lh3.googleusercontent.com/d/" + fileId + "=w1600"
      ]
    : [url];

  img.onload = function() {
    body.innerHTML = "";
    body.appendChild(img);
  };
  img.onerror = function() {
    attempt++;
    if (attempt < candidates.length) {
      img.src = candidates[attempt];
    } else if (fileId) {
      var ifr = document.createElement("iframe");
      ifr.src = "https://drive.google.com/file/d/" + fileId + "/preview";
      ifr.setAttribute("allow", "autoplay");
      body.innerHTML = "";
      body.appendChild(ifr);
    } else {
      body.innerHTML = '<div class="media-preview-loading"><i class="fa-solid fa-triangle-exclamation"></i><span>Preview gagal dimuat di sini. Gunakan tombol "Buka File Asli" di bawah.</span></div>';
    }
  };
  img.src = candidates[0];
}

function openAmbFotoPreview(id) {
  var g = (state.logAmbulance || []).find(function(x) { return x.id === id; });
  if (!g || !g.foto_url) {
    showToast("Foto giat tidak ditemukan.");
    return;
  }
  var sub = formatTanggalIndo(g.tanggal) + (g.tujuan ? " • " + g.tujuan : "");
  openMediaPreviewModal(g.foto_url, "Foto Giat: " + (g.jenis_giat || "Ambulance"), sub);
}

function openTrxBuktiPreview(id) {
  var t = (state.transaksi || []).find(function(x) { return x.id === id; });
  if (!t || !t.bukti_url) {
    showToast("Foto nota tidak ditemukan.");
    return;
  }
  var sub = formatTanggalIndo(t.tanggal) + " • " + formatRp(t.nominal);
  openMediaPreviewModal(t.bukti_url, "Nota: " + (t.keterangan || t.kategori || "Transaksi"), sub);
}

function terbilang(n) {
  n = Math.floor(Math.abs(Number(n || 0)));
  if (n === 0) return "Nol";
  var satuan = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
  function conv(x) {
    if (x < 12) return satuan[x];
    if (x < 20) return conv(x - 10) + " Belas";
    if (x < 100) return conv(Math.floor(x / 10)) + " Puluh" + (x % 10 ? " " + conv(x % 10) : "");
    if (x < 200) return "Seratus" + (x - 100 ? " " + conv(x - 100) : "");
    if (x < 1000) return conv(Math.floor(x / 100)) + " Ratus" + (x % 100 ? " " + conv(x % 100) : "");
    if (x < 2000) return "Seribu" + (x - 1000 ? " " + conv(x - 1000) : "");
    if (x < 1000000) return conv(Math.floor(x / 1000)) + " Ribu" + (x % 1000 ? " " + conv(x % 1000) : "");
    if (x < 1000000000) return conv(Math.floor(x / 1000000)) + " Juta" + (x % 1000000 ? " " + conv(x % 1000000) : "");
    return conv(Math.floor(x / 1000000000)) + " Miliar" + (x % 1000000000 ? " " + conv(x % 1000000000) : "");
  }
  return conv(n);
}

function computeOpeningBalance(month, targetUnit) {
  var isBendahara = state.user.role === "bendahara";
  var startBal = 0;

  state.dompet.forEach(function(d) {
    if (!targetUnit || targetUnit === "Semua Unit") {
      startBal += Number(d.saldo_awal || 0);
    } else if (d.unit_terkait === targetUnit) {
      startBal += Number(d.saldo_awal || 0);
    }
  });

  if (month) {
    var cutoff = month + "-01";
    state.transaksi.forEach(function(t) {
      if (t.status === "Ditolak" || t.jenis === "Mutasi") return;
      if (targetUnit && targetUnit !== "Semua Unit" && t.unit !== targetUnit) return;
      if (!isBendahara && t.unit !== state.user.unit) return;
      if (String(t.tanggal) < cutoff) {
        var nom = Number(t.nominal || 0);
        if (t.jenis === "Pemasukan") startBal += nom;
        else if (t.jenis === "Pengeluaran") startBal -= nom;
      }
    });
  }
  return startBal;
}

function waitImagesAndPrint(containerEl) {
  document.body.classList.add("custom-print-mode");
  var imgs = Array.prototype.slice.call(containerEl.querySelectorAll("img"));
  var promises = imgs.map(function(img) {
    if (img.complete) return Promise.resolve();
    return new Promise(function(resolve) {
      img.onload = resolve;
      img.onerror = resolve;
    });
  });

  var cleanup = function() {
    document.body.classList.remove("custom-print-mode");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);

  var timeout = new Promise(function(resolve) { setTimeout(resolve, 4000); });
  Promise.race([Promise.all(promises), timeout]).then(function() {
    window.print();
    setTimeout(cleanup, 1000);
  });
}

function fitA4PreviewPaper() {
  var modal = document.getElementById("printPreviewModal");
  var paper = document.getElementById("printPreviewPaper");
  if (!modal || !paper || modal.classList.contains("hidden")) return;
  var stage = paper.parentElement;
  if (!stage) return;
  paper.style.zoom = "";
  var availW = Math.max(240, stage.clientWidth - 28);
  var paperW = paper.offsetWidth || 794;
  var scale = availW < paperW ? Math.max(0.4, availW / paperW) : 1;
  if (scale < 1) paper.style.zoom = scale.toFixed(3);
}

window.addEventListener("resize", fitA4PreviewPaper);

function openPrintPreviewModal(html, title, subtitle) {
  var modal = document.getElementById("printPreviewModal");
  var paper = document.getElementById("printPreviewPaper");
  var docEl = document.getElementById("printOnlyDoc");
  if (docEl) docEl.innerHTML = html;
  if (!modal || !paper) {
    if (docEl) waitImagesAndPrint(docEl);
    return;
  }
  var titleEl = document.getElementById("printPreviewTitle");
  var subEl = document.getElementById("printPreviewSubtitle");
  if (titleEl) titleEl.textContent = title || "Preview PDF (A4 Portrait)";
  if (subEl) subEl.textContent = subtitle || "A4 Portrait • Siap cetak atau Simpan sebagai PDF";

  var pages = String(html || "").split(/<div class="print-page-break"><\/div>/i);
  var wrappedHtml = pages.map(function(pgHtml, idx) {
    var badge = pages.length > 1
      ? '<div class="a4-page-label">Halaman ' + (idx + 1) + " dari " + pages.length + " &bull; A4 Portrait (210 &times; 297 mm)</div>"
      : "";
    return badge + '<div class="a4-paper">' + pgHtml + "</div>";
  }).join("");
  paper.innerHTML = wrappedHtml;

  var stage = paper.parentElement;
  if (stage) stage.scrollTop = 0;
  modal.classList.remove("hidden");
  requestAnimationFrame(fitA4PreviewPaper);
}

function confirmPrintPreview() {
  var docEl = document.getElementById("printOnlyDoc");
  if (!docEl || !docEl.innerHTML) return;
  waitImagesAndPrint(docEl);
}

function printLaporanFormal() {
  var isBendahara = state.user.role === "bendahara";
  var month = document.getElementById("filterTrxMonth").value;
  var filterUnit = document.getElementById("filterTrxUnit").value;
  var targetUnit = filterUnit || (isBendahara ? "Semua Unit" : state.user.unit);
  var includeNotas = document.getElementById("chkPrintNotas") && document.getElementById("chkPrintNotas").checked;

  // Urutkan kronologis dari tanggal paling awal (standar akuntansi) & kecualikan Ditolak
  var rows = getFilteredTransaksi()
    .filter(function(t) { return t.status !== "Ditolak"; })
    .sort(function(a, b) {
      if (a.tanggal < b.tanggal) return -1;
      if (a.tanggal > b.tanggal) return 1;
      return String(a.id).localeCompare(String(b.id));
    });

  var saldoAwal = computeOpeningBalance(month, targetUnit);
  var runningSaldo = saldoAwal;
  var sumMasuk = 0;
  var sumKeluar = 0;
  var pendingCount = 0;
  var notaItems = [];
  var tbodyHtml = "";

  if (month) {
    tbodyHtml +=
      '<tr style="background:#f8fafc;">' +
        "<td>" + escapeHtml(formatTanggalIndo(month + "-01")) + "</td>" +
        "<td><em>Saldo Awal Periode</em></td>" +
        '<td class="num-col">-</td>' +
        '<td class="num-col">-</td>' +
        '<td class="num-col"><strong>' + formatRp(saldoAwal) + "</strong></td>" +
      "</tr>";
  }

  rows.forEach(function(t) {
    if (t.status === "Pending") pendingCount++;
    var nom = Number(t.nominal || 0);
    var pIn = "-";
    var pOut = "-";

    if (t.jenis === "Pemasukan") {
      sumMasuk += nom;
      runningSaldo += nom;
      pIn = '<span class="text-green">' + formatRp(nom) + "</span>";
    } else if (t.jenis === "Pengeluaran") {
      sumKeluar += nom;
      runningSaldo -= nom;
      pOut = '<span class="text-red">' + formatRp(nom) + "</span>";
    }

    var prefix = (isBendahara && !filterUnit) ? "[" + escapeHtml(t.unit) + "] " : "";
    var ket = (t.penerima ? escapeHtml(t.penerima) + " — " : "") + escapeHtml(t.keterangan || t.kategori);
    if (t.jenis === "Mutasi") {
      ket = "Mutasi " + formatRp(nom) + ": " + escapeHtml(t.dompet_sumber) + " &rarr; " + escapeHtml(t.dompet_tujuan);
    }

    tbodyHtml +=
      "<tr>" +
        '<td style="white-space:nowrap;">' + escapeHtml(formatTanggalIndo(t.tanggal)) + "</td>" +
        "<td>" + prefix + ket + "</td>" +
        '<td class="num-col">' + pIn + "</td>" +
        '<td class="num-col">' + pOut + "</td>" +
        '<td class="num-col">' + formatRp(runningSaldo) + "</td>" +
      "</tr>";

    if (t.bukti_url) {
      notaItems.push({
        tanggal: formatTanggalIndo(t.tanggal),
        ket: (t.unit ? t.unit + " - " : "") + (t.keterangan || t.kategori),
        nominal: nom,
        jenis: t.jenis,
        url: getDriveImageUrl(t.bukti_url)
      });
    }
  });

  var saldoAkhir = saldoAwal + sumMasuk - sumKeluar;
  var namaYayasan = (window.YAYASAN_CONFIG && window.YAYASAN_CONFIG.NAMA_YAYASAN) || "Sistem Keuangan Yayasan";
  var labelPeriode = month ? formatMonthLabelIndo(month) : "Semua Periode";

  var html =
    '<div class="print-header">' +
      '<h2 style="font-size:16px; margin-bottom:2px;">' + escapeHtml(namaYayasan.toUpperCase()) + "</h2>" +
      '<div style="font-size:12px; color:#475569;">Laporan Keuangan (Buku Kas) &bull; Unit: <strong>' + escapeHtml(targetUnit) + "</strong> &bull; Periode: <strong>" + escapeHtml(labelPeriode) + "</strong> &bull; Dicetak: " + escapeHtml(formatTanggalIndo(todayISO())) + "</div>" +
    "</div>" +
    '<div class="print-kpi-row">' +
      '<div class="print-kpi"><div class="print-kpi-label">Saldo Awal</div><div class="print-kpi-val">' + formatRp(saldoAwal) + "</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Total Pemasukan</div><div class="print-kpi-val text-green">' + formatRp(sumMasuk) + "</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Total Pengeluaran</div><div class="print-kpi-val text-red">' + formatRp(sumKeluar) + "</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Saldo Akhir</div><div class="print-kpi-val">' + formatRp(saldoAkhir) + "</div></div>" +
    "</div>" +
    "<table>" +
      "<thead><tr>" +
        "<th>Tanggal</th><th>Keterangan</th><th class=\"num-col\">Pemasukan</th><th class=\"num-col\">Pengeluaran</th><th class=\"num-col\">Saldo</th>" +
      "</tr></thead>" +
      "<tbody>" + (tbodyHtml || '<tr><td colspan="5" style="text-align:center;">Tidak ada transaksi.</td></tr>') + "</tbody>" +
      '<tfoot><tr style="font-weight:700; background:#f8fafc;">' +
        '<td>TOTAL</td><td>Mutasi Periode (Selisih: ' + formatRp(sumMasuk - sumKeluar) + ")</td>" +
        '<td class="num-col text-green">' + formatRp(sumMasuk) + "</td>" +
        '<td class="num-col text-red">' + formatRp(sumKeluar) + "</td>" +
        '<td class="num-col">' + formatRp(saldoAkhir) + "</td>" +
      "</tr></tfoot>" +
    "</table>" +
    (pendingCount ? '<div style="margin-top:8px; font-size:11px; color:#92400e;">Catatan: Mencakup ' + pendingCount + " transaksi berstatus Pending (menunggu verifikasi Bendahara Umum).</div>" : "") +
    '<div class="print-sign-grid">' +
      '<div class="print-sign-box">Mengetahui / Diperiksa,<br><strong>Bendahara Umum</strong><div class="print-sign-space"></div>( ________________________ )</div>' +
      '<div class="print-sign-box">Dibuat oleh,<br><strong>Penanggung Jawab ' + escapeHtml(targetUnit === "Semua Unit" ? "Yayasan" : targetUnit) + '</strong><div class="print-sign-space"></div>( ' + escapeHtml(state.user.nama) + " )</div>" +
    "</div>";

  if (includeNotas) {
    html += '<div class="print-page-break"></div>' +
      '<div class="print-header"><h2 style="font-size:15px;">LAMPIRAN BUKTI TRANSAKSI / NOTA</h2>' +
      '<div style="font-size:12px; color:#475569;">Unit: ' + escapeHtml(targetUnit) + " &bull; Periode: " + escapeHtml(labelPeriode) + " (" + notaItems.length + " nota)</div></div>";

    if (!notaItems.length) {
      html += '<p style="color:#64748b;">Tidak ada transaksi dengan foto nota pada periode/filter ini.</p>';
    } else {
      html += '<div class="print-nota-grid">';
      notaItems.forEach(function(n, idx) {
        html +=
          '<div class="print-nota-card">' +
            '<div style="font-size:11px; font-weight:700;">#' + (idx + 1) + " &bull; " + escapeHtml(n.tanggal) + " &bull; " + formatRp(n.nominal) + "</div>" +
            '<div style="font-size:11px; color:#475569;">' + escapeHtml(n.ket) + "</div>" +
            '<img src="' + escapeHtml(n.url) + '" alt="Nota #' + (idx + 1) + '">' +
          "</div>";
      });
      html += "</div>";
    }
  }

  openPrintPreviewModal(html, "Preview Laporan Keuangan (A4)", "Unit: " + targetUnit + " • Periode: " + labelPeriode);
}

function printSingleReceipt(trxId) {
  var t = state.transaksi.find(function(x) { return x.id === trxId; });
  if (!t) {
    showToast("Transaksi tidak ditemukan.");
    return;
  }

  var namaYayasan = (window.YAYASAN_CONFIG && window.YAYASAN_CONFIG.NAMA_YAYASAN) || "Sistem Keuangan Yayasan";
  var nom = Number(t.nominal || 0);
  var jenisJudul = t.jenis === "Pemasukan"
    ? "BUKTI PENERIMAAN KAS (KUITANSI)"
    : (t.jenis === "Pengeluaran" ? "BUKTI PENGELUARAN KAS" : "BUKTI MUTASI / SETORAN KAS");
  var pihakLabel = t.jenis === "Pemasukan" ? "Diterima Dari" : (t.jenis === "Pengeluaran" ? "Dibayarkan Kepada" : "Disetor Ke");
  var pihakVal = t.penerima || (t.jenis === "Mutasi" ? t.dompet_tujuan : "-");
  var kasInfo = t.jenis === "Pemasukan"
    ? t.dompet_tujuan
    : (t.jenis === "Pengeluaran" ? t.dompet_sumber : t.dompet_sumber + " -> " + t.dompet_tujuan);

  var notaHtml = "";
  if (t.bukti_url) {
    notaHtml =
      '<div style="margin-top:16px; border-top:1px solid #e2e8f0; padding-top:10px;">' +
        '<div style="font-size:11px; font-weight:700; margin-bottom:6px;">LAMPIRAN FOTO NOTA / BUKTI:</div>' +
        '<img src="' + escapeHtml(getDriveImageUrl(t.bukti_url)) + '" alt="Bukti Nota" style="max-width:100%; max-height:320px; object-fit:contain; border:1px solid #cbd5e1; border-radius:6px;">' +
      "</div>";
  }

  var html =
    '<div class="receipt-box">' +
      '<div style="display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #0f172a; padding-bottom:10px; margin-bottom:12px;">' +
        '<div><h2 style="font-size:16px; margin-bottom:2px;">' + escapeHtml(namaYayasan.toUpperCase()) + '</h2><div style="font-size:12px; font-weight:700;">' + jenisJudul + "</div></div>" +
        '<div style="text-align:right; font-size:11px;"><div>No: <strong>' + escapeHtml(t.id) + "</strong></div><div>Tanggal: <strong>" + escapeHtml(formatTanggalIndo(t.tanggal)) + "</strong></div><div>Status: <strong>" + escapeHtml(t.status) + "</strong></div></div>" +
      "</div>" +
      '<table class="receipt-table" style="width:100%; border-collapse:collapse; font-size:12px;">' +
        '<tr><td style="width:160px; font-weight:600;">Unit / Program</td><td>' + escapeHtml(t.unit) + " (" + escapeHtml(t.kategori) + ")</td></tr>" +
        '<tr><td style="font-weight:600;">' + pihakLabel + "</td><td>" + escapeHtml(pihakVal) + "</td></tr>" +
        '<tr><td style="font-weight:600;">Dompet / Kas</td><td>' + escapeHtml(kasInfo) + "</td></tr>" +
        '<tr><td style="font-weight:600;">Keterangan</td><td>' + escapeHtml(t.keterangan || "-") + "</td></tr>" +
        '<tr><td style="font-weight:600;">Nominal</td><td style="font-size:15px; font-weight:700;">' + formatRp(nom) + "</td></tr>" +
        '<tr><td style="font-weight:600;">Terbilang</td><td><em>' + escapeHtml(terbilang(nom)) + " Rupiah</em></td></tr>" +
      "</table>" +
      '<div class="print-sign-grid" style="margin-top:24px;">' +
        '<div class="print-sign-box">Yang Menyerahkan / Mencatat,<div class="print-sign-space"></div>( ' + escapeHtml(t.diinput_oleh || state.user.nama) + " )</div>" +
        '<div class="print-sign-box">Penerima / Bendahara Umum,<div class="print-sign-space"></div>( ' + escapeHtml(t.diverifikasi_oleh || (t.penerima ? t.penerima : "________________________")) + " )</div>" +
      "</div>" +
      notaHtml +
    "</div>";

  openPrintPreviewModal(html, "Preview Bukti Transaksi (A4)", "No: " + t.id + " • " + formatTanggalIndo(t.tanggal));
}

function printAmbLaporan(scope) {
  var ym = (document.getElementById("bendAmbMonth") && document.getElementById("bendAmbMonth").value) || currentMonthISO();
  var year = ym.slice(0, 4);
  var isYearly = scope === "yearly";
  var monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  var ymParts = ym.split("-");
  var labelPeriode = isYearly
    ? ("Tahun " + year)
    : (ymParts.length === 2 ? (monthNames[Number(ymParts[1]) - 1] + " " + ymParts[0]) : ym);

  var rows = (state.logAmbulance || []).filter(function(g) {
    var tg = String(g.tanggal || "");
    return isYearly ? tg.slice(0, 4) === year : tg.slice(0, 7) === ym;
  }).slice().sort(function(a, b) {
    if (a.tanggal < b.tanggal) return -1;
    if (a.tanggal > b.tanggal) return 1;
    return String(a.id).localeCompare(String(b.id));
  });

  var counts = {};
  var countSosial = 0;
  var countPasien = 0;
  var fotoItems = [];
  rows.forEach(function(g) {
    var jg = g.jenis_giat || "Antar Pasien";
    counts[jg] = (counts[jg] || 0) + 1;
    if (/sosial|dakwah/i.test(jg)) countSosial++;
    else countPasien++;
    if (g.foto_url) {
      fotoItems.push({
        tanggal: formatTanggalIndo(g.tanggal),
        jenis: jg,
        ket: (g.asal ? g.asal + " -> " : "") + (g.tujuan || "") + (g.pasien ? " (a.n. " + g.pasien + ")" : ""),
        url: getDriveImageUrl(g.foto_url)
      });
    }
  });

  var totalKm = 0;
  (state.kmAmbulance || []).forEach(function(k) {
    var kb = String(k.bulan || "").slice(0, 7);
    if (isYearly ? kb.slice(0, 4) === year : kb === ym) {
      totalKm += Number(k.total_km || 0);
    }
  });

  var tbodyHtml = "";
  rows.forEach(function(g, idx) {
    var rute = g.asal ? (escapeHtml(g.asal) + " &rarr; " + escapeHtml(g.tujuan)) : escapeHtml(g.tujuan || "-");
    var pasienStr = g.pasien ? (escapeHtml(g.pasien) + (g.alamat ? " (" + escapeHtml(g.alamat) + ")" : "")) : "-";
    tbodyHtml +=
      "<tr>" +
        '<td style="text-align:center;">' + (idx + 1) + "</td>" +
        '<td style="white-space:nowrap;">' + escapeHtml(formatTanggalIndo(g.tanggal)) + "</td>" +
        "<td>" + escapeHtml(g.jenis_giat || "-") + "</td>" +
        "<td>" + rute + "</td>" +
        "<td>" + pasienStr + "</td>" +
        "<td>" + escapeHtml(g.keterangan || "-") + "</td>" +
      "</tr>";
  });

  var rekapList = Object.keys(counts).sort(function(a, b) { return counts[b] - counts[a]; }).map(function(k) {
    return escapeHtml(k) + ": <strong>" + counts[k] + "x</strong>";
  }).join(" &nbsp;&bull;&nbsp; ");

  var includeFotos = document.getElementById("chkPrintAmbFotos") && document.getElementById("chkPrintAmbFotos").checked;
  var namaYayasan = (window.YAYASAN_CONFIG && window.YAYASAN_CONFIG.NAMA_YAYASAN) || "Yayasan Ash Shalihin";

  var html =
    '<div class="print-header">' +
      '<h2 style="font-size:16px; margin-bottom:2px;">' + escapeHtml(namaYayasan.toUpperCase()) + "</h2>" +
      '<div style="font-size:12px; color:#475569;">Laporan Layanan Ambulance Ash Shalihin &bull; Periode: <strong>' + escapeHtml(labelPeriode) + "</strong> &bull; Dicetak: " + escapeHtml(formatTanggalIndo(todayISO())) + "</div>" +
    "</div>" +
    '<div class="print-kpi-row">' +
      '<div class="print-kpi"><div class="print-kpi-label">Total Giat</div><div class="print-kpi-val text-blue">' + rows.length + " kali</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Layanan Pasien</div><div class="print-kpi-val text-green">' + countPasien + " kali</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Giat Sosial / Dakwah</div><div class="print-kpi-val">' + countSosial + " kali</div></div>" +
      '<div class="print-kpi"><div class="print-kpi-label">Jarak Tempuh</div><div class="print-kpi-val">' + totalKm.toLocaleString("id-ID") + " km</div></div>" +
    "</div>" +
    (rekapList ? '<div style="font-size:11.5px; margin-bottom:10px; padding:6px 10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px;"><strong>Rincian Kategori:</strong> ' + rekapList + "</div>" : "") +
    "<table>" +
      "<thead><tr>" +
        '<th style="width:32px; text-align:center;">No</th><th>Tanggal</th><th>Jenis Giat</th><th>Rute / Lokasi</th><th>Pasien &amp; Alamat</th><th>Keterangan</th>' +
      "</tr></thead>" +
      "<tbody>" + (tbodyHtml || '<tr><td colspan="6" style="text-align:center;">Belum ada catatan giat pada periode ini.</td></tr>') + "</tbody>" +
    "</table>" +
    '<div class="print-sign-grid">' +
      '<div class="print-sign-box">Mengetahui,<br>Bendahara Umum Yayasan<div class="print-sign-space"></div>( ________________________ )</div>' +
      '<div class="print-sign-box">Dicatat oleh,<br>Penanggung Jawab Ambulance<div class="print-sign-space"></div>( ' + escapeHtml(state.user ? state.user.nama : "PJ Ambulance") + " )</div>" +
    "</div>";

  if (includeFotos && fotoItems.length) {
    html += '<div class="print-page-break"></div>';
    html += '<div class="print-header"><h2 style="font-size:15px;">LAMPIRAN FOTO DOKUMENTASI GIAT AMBULANCE</h2><div style="font-size:11.5px; color:#475569;">Periode: ' + escapeHtml(labelPeriode) + " (" + fotoItems.length + " foto)</div></div>";
    html += '<div class="print-nota-grid">';
    fotoItems.forEach(function(item, idx) {
      html +=
        '<div class="print-nota-card">' +
          '<div style="font-size:11px; font-weight:700;">' + (idx + 1) + ". " + escapeHtml(item.tanggal) + " &bull; " + escapeHtml(item.jenis) + "</div>" +
          '<div style="font-size:11px; color:#475569;">' + escapeHtml(item.ket) + "</div>" +
          '<img src="' + escapeHtml(item.url) + '" alt="Foto Giat">' +
        "</div>";
    });
    html += "</div>";
  }

  openPrintPreviewModal(
    html,
    "Preview Laporan Ambulance (A4)",
    (isYearly ? "Laporan Tahunan" : "Laporan Bulanan") + " • " + labelPeriode
  );
}

// =========================
// MODAL EDIT (GIAT AMBULANCE & TRANSAKSI KEUANGAN)
// =========================
function closeModal(id) {
  var el = document.getElementById(id);
  if (el) el.classList.add("hidden");
  if (id === "mediaPreviewModal") {
    var body = document.getElementById("mediaPreviewBody");
    if (body) body.innerHTML = "";
  }
}

function openEditAmbModal(id) {
  var g = (state.logAmbulance || []).find(function(x) { return x.id === id; });
  if (!g) {
    showToast("Data giat tidak ditemukan.");
    return;
  }
  state.editAmbFotoBase64 = "";
  document.getElementById("editAmbId").value = g.id;
  document.getElementById("editAmbTanggal").value = normalizeDateISO(g.tanggal);
  document.getElementById("editAmbJenis").value = g.jenis_giat || "Antar Pasien";
  document.getElementById("editAmbAsal").value = g.asal || "";
  document.getElementById("editAmbTujuan").value = g.tujuan || "";
  document.getElementById("editAmbPasien").value = g.pasien || "";
  document.getElementById("editAmbAlamat").value = g.alamat || "";
  document.getElementById("editAmbKet").value = g.keterangan || "";
  document.getElementById("editAmbFoto").value = "";
  document.getElementById("editAmbFotoInfo").textContent = g.foto_url ? "Sudah ada foto (kosongkan jika tidak diganti)." : "";
  document.getElementById("editAmbModal").classList.remove("hidden");
}

function previewEditAmbFoto(input) {
  var file = input.files && input.files[0];
  if (!file) {
    state.editAmbFotoBase64 = "";
    return;
  }
  compressImageFile(file, function(dataUrl) {
    state.editAmbFotoBase64 = dataUrl;
    document.getElementById("editAmbFotoInfo").textContent = "Foto baru siap diunggah.";
  });
}

async function saveEditAmbGiat(e) {
  e.preventDefault();
  var btn = document.getElementById("btnSaveEditAmb");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  var savedTgl = document.getElementById("editAmbTanggal").value;
  try {
    await apiCall("updateLogAmbulance", {
      id: document.getElementById("editAmbId").value,
      payload: {
        tanggal: savedTgl,
        jenis_giat: document.getElementById("editAmbJenis").value,
        asal: document.getElementById("editAmbAsal").value.trim(),
        tujuan: document.getElementById("editAmbTujuan").value.trim(),
        pasien: document.getElementById("editAmbPasien").value.trim(),
        alamat: document.getElementById("editAmbAlamat").value.trim(),
        keterangan: document.getElementById("editAmbKet").value.trim(),
        foto_base64: state.editAmbFotoBase64
      }
    });
    showToast("Perubahan giat tersimpan!");
    closeModal("editAmbModal");
    if (savedTgl) {
      setSelectMonthValue("ambFilterMonth", savedTgl);
      setSelectMonthValue("bendAmbMonth", savedTgl);
    }
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = "Simpan Perubahan";
  }
}

function openEditTrxModal(id) {
  var t = (state.transaksi || []).find(function(x) { return x.id === id; });
  if (!t) {
    showToast("Transaksi tidak ditemukan.");
    return;
  }
  if (t.status === "Disetujui") {
    showToast("Transaksi sudah disetujui & terkunci. Buka Kunci oleh Bendahara dulu.");
    return;
  }

  var isBendahara = state.user && state.user.role === "bendahara";
  state.editTrxBuktiBase64 = "";

  var unitSel = document.getElementById("editTrxUnit");
  var unitWrap = document.getElementById("editTrxUnitWrap");
  var unitOpts = isBendahara ? state.units : [state.user.unit];
  unitSel.innerHTML = "";
  unitOpts.forEach(function(u) {
    unitSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + "</option>");
  });
  unitSel.value = t.unit;
  unitWrap.classList.toggle("hidden", !isBendahara);

  var srcSel = document.getElementById("editTrxSumber");
  var dstSel = document.getElementById("editTrxTujuan");
  var myWallets = state.dompet.map(function(d) { return d.nama_dompet; });
  var allWallets = state.allDompetNames && state.allDompetNames.length ? state.allDompetNames : myWallets;
  srcSel.innerHTML = "";
  dstSel.innerHTML = "";
  myWallets.forEach(function(w) {
    srcSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(w) + '">' + escapeHtml(w) + "</option>");
  });
  allWallets.forEach(function(w) {
    dstSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(w) + '">' + escapeHtml(w) + "</option>");
  });

  document.getElementById("editTrxId").value = t.id;
  document.getElementById("editTrxTanggal").value = normalizeDateISO(t.tanggal);
  document.getElementById("editTrxJenis").value = t.jenis;
  document.getElementById("editTrxKategori").value = t.kategori || "";
  if (t.dompet_sumber) srcSel.value = t.dompet_sumber;
  if (t.dompet_tujuan) dstSel.value = t.dompet_tujuan;
  document.getElementById("editTrxNominal").value = Number(t.nominal || 0);
  document.getElementById("editTrxPenerima").value = t.penerima || "";
  document.getElementById("editTrxKet").value = t.keterangan || "";
  document.getElementById("editTrxBukti").value = "";
  document.getElementById("editTrxBuktiInfo").textContent = t.bukti_url ? "Sudah ada foto nota (kosongkan jika tidak diganti)." : "";

  onEditTrxJenisChange();
  document.getElementById("editTrxModal").classList.remove("hidden");
}

function onEditTrxJenisChange() {
  var j = document.getElementById("editTrxJenis").value;
  document.getElementById("editTrxSumberWrap").classList.toggle("hidden", j === "Pemasukan");
  document.getElementById("editTrxTujuanWrap").classList.toggle("hidden", j === "Pengeluaran");
}

function previewEditTrxBukti(input) {
  var file = input.files && input.files[0];
  if (!file) {
    state.editTrxBuktiBase64 = "";
    return;
  }
  compressImageFile(file, function(dataUrl) {
    state.editTrxBuktiBase64 = dataUrl;
    document.getElementById("editTrxBuktiInfo").textContent = "Foto nota baru siap diunggah.";
  });
}

async function saveEditTrx(e) {
  e.preventDefault();
  var j = document.getElementById("editTrxJenis").value;
  var btn = document.getElementById("btnSaveEditTrx");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  try {
    await apiCall("updateTransaksi", {
      id: document.getElementById("editTrxId").value,
      payload: {
        tanggal: document.getElementById("editTrxTanggal").value,
        jenis: j,
        unit: document.getElementById("editTrxUnit").value,
        kategori: document.getElementById("editTrxKategori").value.trim(),
        dompet_sumber: j === "Pemasukan" ? "" : document.getElementById("editTrxSumber").value,
        dompet_tujuan: j === "Pengeluaran" ? "" : document.getElementById("editTrxTujuan").value,
        nominal: Number(document.getElementById("editTrxNominal").value),
        penerima: document.getElementById("editTrxPenerima").value.trim(),
        keterangan: document.getElementById("editTrxKet").value.trim(),
        bukti_base64: state.editTrxBuktiBase64
      }
    });
    showToast("Perubahan transaksi tersimpan!");
    closeModal("editTrxModal");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = "Simpan Perubahan";
  }
}

// =========================
// AMBULANCE (LOG GIAT & KAS OPERASIONAL)
// =========================
function renderAmbSection() {
  var gDate = document.getElementById("ambGiatTanggal");
  if (gDate && !gDate.value) gDate.value = todayISO();

  var cDate = document.getElementById("ambCashTanggal");
  if (cDate && !cDate.value) cDate.value = todayISO();

  var mFilter = document.getElementById("ambFilterMonth");
  if (mFilter && !mFilter.value) setSelectMonthValue("ambFilterMonth", currentMonthISO());

  // Hitung ringkasan bar mini Ambulance (giat bulan ini, pemasukan, pengeluaran, total saldo)
  var curYm = currentMonthISO();
  var giatMonth = state.logAmbulance.filter(function(g) { return String(g.tanggal).slice(0, 7) === curYm; }).length;
  var masukMonth = 0;
  var keluarMonth = 0;
  state.transaksi.forEach(function(t) {
    if (t.status !== "Ditolak" && t.unit === "Ambulance" && String(t.tanggal).slice(0, 7) === curYm) {
      var nom = Number(t.nominal || 0);
      if (t.jenis === "Pemasukan") masukMonth += nom;
      else if (t.jenis === "Pengeluaran") keluarMonth += nom;
    }
  });

  var totalSaldoAmb = 0;
  state.dompet.forEach(function(d) {
    var bal = Number(d.saldo_awal || 0);
    state.transaksi.forEach(function(t) {
      if (t.status === "Ditolak") return;
      var nom = Number(t.nominal || 0);
      if (t.dompet_tujuan === d.nama_dompet) bal += nom;
      if (t.dompet_sumber === d.nama_dompet) bal -= nom;
    });
    totalSaldoAmb += bal;
  });

  var ambBar = document.getElementById("ambSummaryCards");
  if (ambBar) {
    ambBar.innerHTML =
      '<div class="depot-mini-card">' +
        '<div class="depot-mini-label">Giat Bulan Ini</div>' +
        '<div class="depot-mini-val text-blue">' + giatMonth + "x</div>" +
      "</div>" +
      '<div class="depot-mini-card">' +
        '<div class="depot-mini-label">Pemasukan</div>' +
        '<div class="depot-mini-val text-green">' + formatRp(masukMonth) + "</div>" +
      "</div>" +
      '<div class="depot-mini-card">' +
        '<div class="depot-mini-label">Pengeluaran</div>' +
        '<div class="depot-mini-val text-red">' + formatRp(keluarMonth) + "</div>" +
      "</div>" +
      '<div class="depot-mini-card">' +
        '<div class="depot-mini-label">Saldo</div>' +
        '<div class="depot-mini-val ' + (totalSaldoAmb >= 0 ? "text-blue" : "text-red") + '">' + formatRp(totalSaldoAmb) + "</div>" +
      "</div>";
  }

  renderAmbLog();
}

function onAmbJenisChange(jenisGiat) {
  var isSos = jenisGiat === "Giat Sosial / Dakwah";
  var asalEl = document.getElementById("ambAsal");
  var ketEl = document.getElementById("ambKet");
  if (isSos) {
    if (asalEl && /^kec\.?\s*eromoko$/i.test(asalEl.value.trim())) asalEl.value = "";
    if (ketEl) ketEl.placeholder = "contoh: Rapat kolaborasi / Pipanisasi";
  } else {
    if (asalEl && !asalEl.value) asalEl.value = "Kec. Eromoko";
    if (ketEl) ketEl.placeholder = "contoh: kontrol / terapi / drop / pasca opname";
  }
}

function clearAmbGiatFoto() {
  state.ambGiatFotoBase64 = "";
  var el = document.getElementById("ambGiatFoto");
  var wrap = document.getElementById("ambGiatFotoPreviewWrap");
  if (el) el.value = "";
  if (wrap) wrap.classList.add("hidden");
}

function previewAmbGiatFoto(input) {
  var file = input.files && input.files[0];
  if (!file) {
    clearAmbGiatFoto();
    return;
  }
  compressImageFile(file, function(dataUrl) {
    state.ambGiatFotoBase64 = dataUrl;
    document.getElementById("ambGiatFotoPreviewImg").src = dataUrl;
    document.getElementById("ambGiatFotoPreviewWrap").classList.remove("hidden");
  });
}

async function submitAmbGiat(e) {
  e.preventDefault();
  var savedTanggal = document.getElementById("ambGiatTanggal").value;
  var btn = document.getElementById("btnAmbSaveGiat");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  try {
    await apiCall("addLogAmbulance", {
      payload: {
        tanggal: savedTanggal,
        jenis_giat: document.getElementById("ambJenisGiat").value,
        asal: document.getElementById("ambAsal").value.trim(),
        tujuan: document.getElementById("ambTujuan").value.trim(),
        pasien: document.getElementById("ambPasien").value.trim(),
        alamat: document.getElementById("ambAlamat").value.trim(),
        keterangan: document.getElementById("ambKet").value.trim(),
        foto_base64: state.ambGiatFotoBase64
      }
    });
    showToast("Giat Ambulance tersimpan!");
    if (savedTanggal) {
      setSelectMonthValue("ambFilterMonth", savedTanggal);
    }
    document.getElementById("ambTujuan").value = "";
    document.getElementById("ambPasien").value = "";
    document.getElementById("ambAlamat").value = "";
    document.getElementById("ambKet").value = "";
    clearAmbGiatFoto();
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-save"></i> Simpan Giat';
  }
}

function buildAmbLogListHtml(rows) {
  if (!rows.length) {
    var totalAll = (state.logAmbulance || []).length;
    var extraHint = totalAll > 0
      ? '<div style="margin-top:4px; font-size:12px;">Ada <strong>' + totalAll + " giat</strong> di bulan lain &mdash; ubah pemilih bulan di atas untuk melihat.</div>"
      : "";
    return '<div style="text-align:center; color:var(--muted); padding:20px; font-size:13px;">Belum ada catatan giat pada bulan ini.' + extraHint + "</div>";
  }
  var isBendahara = state.user && state.user.role === "bendahara";
  var html = "";
  rows.forEach(function(g) {
    var jg = String(g.jenis_giat || "Antar Pasien");
    var bCls = /emergency|rujuk/i.test(jg) ? "badge-amb-emg" : (/sosial|dakwah/i.test(jg) ? "badge-amb-sos" : "badge-amb-info");
    var rute = g.asal ? (escapeHtml(g.asal) + " &rarr; " + escapeHtml(g.tujuan)) : escapeHtml(g.tujuan || "-");
    var metaParts = [];
    if (g.pasien) metaParts.push("a.n. " + escapeHtml(g.pasien) + (g.alamat ? " (" + escapeHtml(g.alamat) + ")" : ""));
    if (g.keterangan) metaParts.push(escapeHtml(g.keterangan));
    if (g.foto_url) metaParts.push('<button type="button" class="link-inline-btn" onclick="openAmbFotoPreview(\'' + escapeHtml(g.id) + '\')"><i class="fa-solid fa-image"></i> Foto</button>');
    var canModify = isBendahara || (state.user && (state.user.unit === "Ambulance" || g.diinput_oleh === state.user.nama));
    var actBtns = canModify
      ? '<div style="display:flex; gap:4px; flex-shrink:0;">' +
          '<button type="button" class="btn btn-outline btn-sm" style="padding:3px 7px; min-height:26px;" onclick="openEditAmbModal(\'' + escapeHtml(g.id) + '\')" title="Edit"><i class="fa-solid fa-pen"></i></button>' +
          '<button type="button" class="btn btn-danger btn-sm" style="padding:3px 7px; min-height:26px;" onclick="deleteAmbGiat(\'' + escapeHtml(g.id) + '\')" title="Hapus"><i class="fa-solid fa-trash"></i></button>' +
        "</div>"
      : "";

    html +=
      '<div class="amb-log-item">' +
        '<div class="amb-log-head">' +
          '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">' +
            '<span class="badge ' + bCls + '">' + escapeHtml(jg) + "</span>" +
            '<span style="font-size:12px; color:var(--muted); font-weight:600;">' + escapeHtml(formatTanggalIndo(g.tanggal)) + "</span>" +
          "</div>" +
          actBtns +
        "</div>" +
        '<div class="amb-log-route">' + rute + "</div>" +
        (metaParts.length ? '<div class="amb-log-meta">' + metaParts.join(" &middot; ") + "</div>" : "") +
      "</div>";
  });
  return html;
}

function getAmbStatsForMonth(ym) {
  var yearPrefix = ym ? String(ym).slice(0, 4) : todayISO().slice(0, 4);
  var rows = state.logAmbulance.filter(function(g) {
    return !ym || String(g.tanggal).slice(0, 7) === ym;
  }).slice().sort(function(a, b) {
    return String(b.tanggal).localeCompare(String(a.tanggal));
  });

  var counts = {};
  rows.forEach(function(g) {
    var jg = g.jenis_giat || "Lainnya";
    counts[jg] = (counts[jg] || 0) + 1;
  });

  var kmRec = state.kmAmbulance.find(function(k) {
    return String(k.bulan).slice(0, 7) === ym;
  }) || null;

  var yearGiat = state.logAmbulance.filter(function(g) {
    return String(g.tanggal).slice(0, 4) === yearPrefix;
  }).length;

  var yearKm = 0;
  state.kmAmbulance.forEach(function(k) {
    if (String(k.bulan).slice(0, 4) === yearPrefix) {
      yearKm += Number(k.total_km || 0);
    }
  });

  return {
    rows: rows,
    counts: counts,
    kmRec: kmRec,
    yearPrefix: yearPrefix,
    yearGiat: yearGiat,
    yearKm: yearKm
  };
}

function buildAmbPillsHtml(counts) {
  var keys = Object.keys(counts).sort(function(a, b) { return counts[b] - counts[a]; });
  if (!keys.length) return "";
  return keys.map(function(k) {
    return '<span class="amb-stat-pill">' + escapeHtml(k) + ": " + counts[k] + "</span>";
  }).join("");
}

function formatKmSummary(kmRec) {
  if (!kmRec || !Number(kmRec.total_km || 0)) return "Belum dicatat";
  var tot = Number(kmRec.total_km || 0).toLocaleString("id-ID") + " km";
  var awal = Number(kmRec.km_awal || 0);
  var akhir = Number(kmRec.km_akhir || 0);
  if (awal > 0 && akhir > awal) {
    tot += " (" + awal.toLocaleString("id-ID") + " &rarr; " + akhir.toLocaleString("id-ID") + ")";
  }
  return tot;
}

function renderAmbKmPanel(ym, kmRec) {
  var dispEl = document.getElementById("ambKmDisplay");
  if (dispEl) {
    dispEl.innerHTML = formatKmSummary(kmRec) +
      (kmRec && kmRec.catatan ? ' <span style="font-weight:400; color:var(--muted);">(' + escapeHtml(kmRec.catatan) + ")</span>" : "");
  }
  var totEl = document.getElementById("ambKmTotal");
  var catEl = document.getElementById("ambKmCatatan");
  if (totEl) totEl.value = kmRec && Number(kmRec.total_km || 0) ? kmRec.total_km : "";
  if (catEl) catEl.value = kmRec && kmRec.catatan ? kmRec.catatan : "";
}

function renderAmbLog() {
  var listEl = document.getElementById("ambLogList");
  var cntEl = document.getElementById("ambMonthCount");
  var pillsEl = document.getElementById("ambGiatSummaryPills");
  if (!listEl) return;
  var ym = (document.getElementById("ambFilterMonth") && document.getElementById("ambFilterMonth").value) || currentMonthISO();
  var stats = getAmbStatsForMonth(ym);
  if (cntEl) cntEl.textContent = stats.rows.length;
  if (pillsEl) {
    var pHtml = buildAmbPillsHtml(stats.counts);
    if (stats.yearGiat > 0 || stats.yearKm > 0) {
      pHtml += '<span class="amb-stat-pill" style="background:#eff6ff; color:#1d4ed8;">Tahun ' +
        escapeHtml(stats.yearPrefix) + ": " + stats.yearGiat + " giat" +
        (stats.yearKm > 0 ? " &middot; " + stats.yearKm.toLocaleString("id-ID") + " km" : "") +
        "</span>";
    }
    pillsEl.innerHTML = pHtml;
    pillsEl.classList.toggle("hidden", !pHtml);
  }
  renderAmbKmPanel(ym, stats.kmRec);
  listEl.innerHTML = buildAmbLogListHtml(stats.rows);
}

function renderBendAmbLog() {
  var monthEl = document.getElementById("bendAmbMonth");
  if (monthEl && !monthEl.value) monthEl.value = currentMonthISO();
  var listEl = document.getElementById("bendAmbLogList");
  var cntEl = document.getElementById("bendAmbMonthCount");
  var pillsEl = document.getElementById("bendAmbSummaryPills");
  var yearBox = document.getElementById("bendAmbYearlyBox");
  if (!listEl) return;
  var ym = (monthEl && monthEl.value) || currentMonthISO();
  var stats = getAmbStatsForMonth(ym);
  if (cntEl) cntEl.textContent = stats.rows.length;
  if (pillsEl) pillsEl.innerHTML = buildAmbPillsHtml(stats.counts);
  if (yearBox) {
    yearBox.innerHTML =
      '<div style="font-size:12.5px;"><span style="color:var(--muted);">KM Bulan Ini:</span> <strong>' + formatKmSummary(stats.kmRec) + "</strong></div>" +
      '<div style="font-size:12.5px;"><span style="color:var(--muted);">Total ' + escapeHtml(stats.yearPrefix) + ":</span> <strong>" +
        stats.yearGiat + " giat &middot; " + stats.yearKm.toLocaleString("id-ID") + " km</strong></div>";
  }
  listEl.innerHTML = buildAmbLogListHtml(stats.rows);
}

function toggleAmbKmForm() {
  var wrap = document.getElementById("ambKmFormWrap");
  if (wrap) wrap.classList.toggle("hidden");
}

async function submitAmbKm(e) {
  e.preventDefault();
  var ym = (document.getElementById("ambFilterMonth") && document.getElementById("ambFilterMonth").value) || currentMonthISO();
  var totalKm = Number(document.getElementById("ambKmTotal").value || 0);
  var catatan = document.getElementById("ambKmCatatan").value.trim();

  var btn = document.getElementById("btnAmbSaveKm");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';
  try {
    await apiCall("saveKmAmbulance", {
      payload: {
        bulan: ym,
        km_awal: 0,
        km_akhir: 0,
        total_km: totalKm,
        catatan: catatan
      }
    });
    showToast("KM jarak tempuh tersimpan!");
    document.getElementById("ambKmFormWrap").classList.add("hidden");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-save"></i> Simpan KM';
  }
}

async function deleteAmbGiat(id) {
  if (!confirm("Hapus catatan giat ini?")) return;
  try {
    await apiCall("deleteLogAmbulance", { id: id });
    showToast("Log giat dihapus.");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

function setLaporanView(view) {
  state.laporanView = view;
  var optKeu = document.getElementById("lapOptKeuangan");
  var optAmb = document.getElementById("lapOptAmb");
  var cardKeu = document.getElementById("lapKeuanganCard");
  var cardAmb = document.getElementById("lapAmbCard");
  if (optKeu) optKeu.className = "jenis-opt" + (view === "keuangan" ? " active-masuk" : "");
  if (optAmb) optAmb.className = "jenis-opt" + (view === "ambulance" ? " active-keluar" : "");
  if (cardKeu) cardKeu.classList.toggle("hidden", view !== "keuangan");
  if (cardAmb) cardAmb.classList.toggle("hidden", view !== "ambulance");
  if (view === "ambulance") renderBendAmbLog();
}

function generateAmbWaText(monthInputId, outputId) {
  var ym = (document.getElementById(monthInputId) && document.getElementById(monthInputId).value) || currentMonthISO();
  var monthNames = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  var parts = ym.split("-");
  var labelBulan = parts.length === 2 ? monthNames[Number(parts[1]) - 1] + " " + parts[0] : ym;

  var stats = getAmbStatsForMonth(ym);
  var rows = stats.rows.slice().reverse();
  var kmRec = stats.kmRec;
  var hasKm = kmRec && Number(kmRec.total_km || 0) > 0;

  if (!rows.length && !hasKm) {
    showToast("Belum ada data giat atau KM pada bulan " + labelBulan + ".");
    return;
  }

  var lines = [
    "*Laporan Layanan Ambulance*",
    "*_Yayasan Ash Shalihin_*",
    "Bulan: *" + labelBulan + "*",
    "",
    "*Rekap Giat (" + rows.length + " kali):*"
  ];
  Object.keys(stats.counts).forEach(function(k) {
    lines.push("- " + k + ": " + stats.counts[k] + " kali");
  });
  if (hasKm) {
    var kmLine = "*Total Jarak Tempuh: " + Number(kmRec.total_km).toLocaleString("id-ID") + " km*";
    var awalKm = Number(kmRec.km_awal || 0);
    var akhirKm = Number(kmRec.km_akhir || 0);
    if (awalKm > 0 && akhirKm > awalKm) {
      kmLine += " (" + awalKm.toLocaleString("id-ID") + " -> " + akhirKm.toLocaleString("id-ID") + ")";
    }
    lines.push("", kmLine);
    if (kmRec.catatan) lines.push("_Catatan KM: " + kmRec.catatan + "_");
  }
  lines.push("");
  lines.push("*Rincian Perjalanan:*");
  rows.forEach(function(g, idx) {
    var rute = g.asal ? (g.asal + " -> " + g.tujuan) : g.tujuan;
    var pStr = g.pasien ? (" a.n. " + g.pasien + (g.alamat ? " " + g.alamat : "")) : "";
    var kStr = g.keterangan ? (" (" + g.keterangan + ")") : "";
    lines.push((idx + 1) + ". *" + formatTanggalIndo(g.tanggal) + "* [" + g.jenis_giat + "] " + rute + pStr + kStr);
  });

  var outText = lines.join("\n");
  var outEl = document.getElementById(outputId);
  if (outEl) {
    outEl.value = outText;
    outEl.classList.remove("hidden");
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(outText).then(function() {
      showToast("Rekap WA Ambulance disalin!");
    }).catch(function() {
      showToast("Rekap siap disalin di kotak teks.");
    });
  } else {
    showToast("Rekap siap disalin di kotak teks.");
  }
}

var AMB_CASH_CAT_OPTIONS = {
  Pengeluaran: [
    { label: "BBM Ambulance", cat: "BBM & Transport", hint: "Beli bensin / solar ambulance" },
    { label: "Servis / Oli", cat: "Perawatan Kendaraan", hint: "Servis / ganti oli / ban" },
    { label: "Tol & Parkir", cat: "BBM & Transport", hint: "Bayar tol / parkir RS" },
    { label: "Alat Medis", cat: "Perlengkapan & Bahan", hint: "Beli oksigen / alat P3K" },
    { label: "Konsumsi", cat: "Konsumsi & Kegiatan", hint: "Konsumsi giat / pengawalan" },
    { label: "Lainnya", cat: "Lainnya", hint: "" }
  ],
  Pemasukan: [
    { label: "Infaq Layanan", cat: "Layanan Ambulance", hint: "Infaq layanan dari keluarga pasien" },
    { label: "Donasi Ambulance", cat: "Donasi / Infaq", hint: "Donasi tunai ambulance" }
  ]
};

function setAmbCashMode(jenis) {
  var mode = jenis === "Pemasukan" ? "Pemasukan" : "Pengeluaran";
  document.getElementById("ambCashJenis").value = mode;
  document.getElementById("ambOptKeluar").className = "jenis-opt" + (mode === "Pengeluaran" ? " active-keluar" : "");
  document.getElementById("ambOptMasuk").className = "jenis-opt" + (mode === "Pemasukan" ? " active-masuk" : "");

  var penWrap = document.getElementById("ambCashPenerimaWrap");
  if (penWrap) penWrap.classList.toggle("hidden", mode !== "Pemasukan");

  var sel = document.getElementById("ambCashCatSelect");
  var opts = AMB_CASH_CAT_OPTIONS[mode] || [];
  if (sel) {
    sel.innerHTML = opts.map(function(o) {
      return '<option value="' + escapeHtml(o.label) + '">' + escapeHtml(o.label) + "</option>";
    }).join("");
    onAmbCashCatChange(sel, true);
  }

  var btnEl = document.getElementById("btnAmbSaveCash");
  if (btnEl) {
    btnEl.innerHTML = mode === "Pemasukan"
      ? '<i class="fa-solid fa-save"></i> Simpan Pemasukan Tunai'
      : '<i class="fa-solid fa-save"></i> Simpan Pengeluaran';
  }
}

function onAmbCashCatChange(selEl, skipFocus) {
  var jenis = document.getElementById("ambCashJenis").value === "Pemasukan" ? "Pemasukan" : "Pengeluaran";
  var opts = AMB_CASH_CAT_OPTIONS[jenis] || [];
  var pickedLabel = selEl ? selEl.value : "";
  var item = opts.find(function(o) { return o.label === pickedLabel; }) || opts[0];
  if (!item) return;

  document.getElementById("ambCashKategori").value = item.cat;
  var ketEl = document.getElementById("ambCashKet");
  if (ketEl) {
    ketEl.placeholder = item.hint
      ? ("contoh: " + item.hint)
      : (jenis === "Pemasukan" ? "Tulis rincian pemasukan..." : "Tulis rincian pengeluaran...");
    if (!skipFocus && item.label === "Lainnya") ketEl.focus();
  }
}

function clearAmbBukti() {
  state.ambCashBuktiBase64 = "";
  var el = document.getElementById("ambCashBukti");
  var wrap = document.getElementById("ambCashPreviewWrap");
  if (el) el.value = "";
  if (wrap) wrap.classList.add("hidden");
}

function previewAmbBukti(input) {
  var file = input.files && input.files[0];
  if (!file) {
    clearAmbBukti();
    return;
  }
  compressImageFile(file, function(dataUrl) {
    state.ambCashBuktiBase64 = dataUrl;
    document.getElementById("ambCashPreviewImg").src = dataUrl;
    document.getElementById("ambCashPreviewWrap").classList.remove("hidden");
  });
}

async function submitAmbCash(e) {
  e.preventDefault();
  var jenis = document.getElementById("ambCashJenis").value;
  var dompet = document.getElementById("ambCashDompet").value;
  var penerimaVal = jenis === "Pemasukan" && document.getElementById("ambCashPenerima")
    ? document.getElementById("ambCashPenerima").value.trim()
    : "";

  var btn = document.getElementById("btnAmbSaveCash");
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...';

  try {
    await apiCall("addTransaksi", {
      payload: {
        tanggal: document.getElementById("ambCashTanggal").value,
        jenis: jenis,
        unit: "Ambulance",
        kategori: document.getElementById("ambCashKategori").value,
        dompet_sumber: jenis === "Pengeluaran" ? dompet : "",
        dompet_tujuan: jenis === "Pemasukan" ? dompet : "",
        nominal: Number(document.getElementById("ambCashNominal").value),
        keterangan: document.getElementById("ambCashKet").value.trim(),
        penerima: penerimaVal,
        bukti_base64: state.ambCashBuktiBase64
      }
    });
    showToast(jenis === "Pemasukan" ? "Pemasukan tunai tersimpan!" : "Pengeluaran Ambulance tersimpan!");
    document.getElementById("ambCashNominal").value = "";
    document.getElementById("ambCashKet").value = "";
    if (document.getElementById("ambCashPenerima")) document.getElementById("ambCashPenerima").value = "";
    clearAmbBukti();
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = jenis === "Pemasukan"
      ? '<i class="fa-solid fa-save"></i> Simpan Pemasukan Tunai'
      : '<i class="fa-solid fa-save"></i> Simpan Pengeluaran';
  }
}

// =========================
// IMPORT MUTASI REKENING BSI (PDF & TEKS)
// =========================
function setImportMode(mode) {
  state.importMode = mode;
  var optWa = document.getElementById("impOptWa");
  var optBsi = document.getElementById("impOptBsi");
  var optSab = document.getElementById("impOptSab");
  var panelWa = document.getElementById("waImportPanel");
  var panelBsi = document.getElementById("bsiImportPanel");
  var panelSab = document.getElementById("sabImportPanel");
  if (optWa) optWa.className = "jenis-opt" + (mode === "wa" ? " active-masuk" : "");
  if (optBsi) optBsi.className = "jenis-opt" + (mode === "bsi" ? " active-mutasi" : "");
  if (optSab) optSab.className = "jenis-opt" + (mode === "sab" ? " active-keluar" : "");
  if (panelWa) panelWa.classList.toggle("hidden", mode !== "wa");
  if (panelBsi) panelBsi.classList.toggle("hidden", mode !== "bsi");
  if (panelSab) panelSab.classList.toggle("hidden", mode !== "sab");
  state.waParsedRows = [];
  var prevCard = document.getElementById("waPreviewCard");
  if (prevCard) prevCard.classList.add("hidden");
  if (mode !== "sab") {
    toggleSabStickyPhoto(false);
  } else if (state.sabFotoBase64) {
    toggleSabStickyPhoto(true);
  }
}

var _sabZoomLevel = 1;

function toggleSabStickyPhoto(show) {
  var box = document.getElementById("sabStickyPhotoBox");
  var img = document.getElementById("sabStickyPhotoImg");
  if (!box) return;
  if (!show || !state.sabFotoBase64) {
    box.classList.add("hidden");
    return;
  }
  _sabZoomLevel = 1;
  if (img) {
    img.src = state.sabFotoBase64;
    img.style.width = "100%";
  }
  var lbl = document.getElementById("sabStickyZoomLabel");
  if (lbl) lbl.textContent = "100%";
  box.classList.remove("hidden");
}

function zoomSabStickyPhoto(delta) {
  var img = document.getElementById("sabStickyPhotoImg");
  var lbl = document.getElementById("sabStickyZoomLabel");
  _sabZoomLevel = Math.min(3, Math.max(1, Number((_sabZoomLevel + delta).toFixed(2))));
  if (img) img.style.width = Math.round(_sabZoomLevel * 100) + "%";
  if (lbl) lbl.textContent = Math.round(_sabZoomLevel * 100) + "%";
}

function openSabFotoModal() {
  if (!state.sabFotoBase64) return;
  openMediaPreviewModal(state.sabFotoBase64, "Foto Buku Kas SAB", "Periksa & cocokkan angka di buku kas");
}

function setSabOcrStatus(msg, tone) {
  var stEl = document.getElementById("sabOcrStatus");
  if (!stEl) return;
  if (!msg) {
    stEl.classList.add("hidden");
    stEl.innerHTML = "";
    return;
  }
  var bg = tone === "ok" ? "#ecfdf5" : (tone === "warn" ? "#fffbeb" : (tone === "err" ? "#fef2f2" : "#eff6ff"));
  var bd = tone === "ok" ? "#a7f3d0" : (tone === "warn" ? "#fde68a" : (tone === "err" ? "#fecaca" : "#bfdbfe"));
  var fg = tone === "ok" ? "#065f46" : (tone === "warn" ? "#92400e" : (tone === "err" ? "#b91c1c" : "#1e40af"));
  stEl.style.background = bg;
  stEl.style.border = "1px solid " + bd;
  stEl.style.color = fg;
  stEl.innerHTML = msg;
  stEl.classList.remove("hidden");
}

function clearSabFoto() {
  state.sabFotoBase64 = "";
  state.sabPhotoSaldoAkhir = null;
  var el = document.getElementById("sabFotoFile");
  var wrap = document.getElementById("sabFotoPreviewWrap");
  if (el) el.value = "";
  if (wrap) wrap.classList.add("hidden");
  toggleSabStickyPhoto(false);
  setSabOcrStatus("", "");
}

function previewSabFoto(input) {
  var file = input.files && input.files[0];
  if (!file) {
    clearSabFoto();
    return;
  }
  state.sabPhotoSaldoAkhir = null;
  setSabOcrStatus('<i class="fa-solid fa-spinner fa-spin"></i> Menyiapkan foto resolusi tinggi...', "info");
  compressImageFile(file, function(dataUrl) {
    state.sabFotoBase64 = dataUrl;
    var img = document.getElementById("sabFotoPreviewImg");
    var wrap = document.getElementById("sabFotoPreviewWrap");
    if (img) img.src = dataUrl;
    if (wrap) wrap.classList.remove("hidden");
    toggleSabStickyPhoto(true);
    readSabFotoAuto();
  }, { maxW: 2048, quality: 0.92 });
}

async function readSabFotoAuto() {
  if (!state.sabFotoBase64) {
    showToast("Upload foto buku kas SAB terlebih dahulu.");
    return;
  }
  var sabYm = (document.getElementById("sabMonth") && document.getElementById("sabMonth").value) || currentMonthISO();
  var btn = document.getElementById("btnOcrSab");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Membaca Foto...';
  }
  setSabOcrStatus('<i class="fa-solid fa-spinner fa-spin"></i> AI sedang membaca tulisan tangan pada foto buku kas...', "info");

  try {
    var res = await apiCall("ocrSabBook", {
      image_base64: state.sabFotoBase64,
      month: sabYm
    });
    var ocr = res.data || {};
    if (ocr.bulan_ym && /^\d{4}-\d{2}$/.test(ocr.bulan_ym)) {
      setSelectMonthValue("sabMonth", ocr.bulan_ym);
      sabYm = ocr.bulan_ym;
    }
    if (Number(ocr.saldo_awal || 0) > 0 && document.getElementById("sabSaldoAwal")) {
      document.getElementById("sabSaldoAwal").value = Math.round(Number(ocr.saldo_awal));
    }
    state.sabPhotoSaldoAkhir = Number(ocr.saldo_akhir || 0) > 0 ? Math.round(Number(ocr.saldo_akhir)) : null;

    var sabUnit = (document.getElementById("sabUnit") && document.getElementById("sabUnit").value) || "PDAM Masjid";
    var sabDompet = (document.getElementById("sabDompet") && document.getElementById("sabDompet").value) || "Kas Tunai PDAM";
    var fallbackDate = getSabDefaultDate(sabYm);
    var lastDateSeen = "";
    var textLines = [];
    var parsedRows = [];

    (ocr.rows || []).forEach(function(item) {
      var nomIn = Math.round(Number(item.masuk || 0));
      var nomOut = Math.round(Number(item.keluar || 0));
      if (nomIn <= 0 && nomOut <= 0) return;

      var tglRaw = String(item.tanggal || "").trim();
      var isoDate = fallbackDate;
      if (/^\d{4}-\d{2}-\d{2}$/.test(tglRaw)) {
        isoDate = tglRaw;
        lastDateSeen = tglRaw;
      } else if (/^\d{1,2}$/.test(tglRaw)) {
        isoDate = sabYm + "-" + String(tglRaw).padStart(2, "0");
        lastDateSeen = isoDate;
      } else if (lastDateSeen) {
        isoDate = lastDateSeen;
      }

      var desc = String(item.keperluan || "").trim();
      var ketExtra = String(item.keterangan || "").trim();
      if (ketExtra && desc.toLowerCase().indexOf(ketExtra.toLowerCase()) === -1) {
        desc = desc ? (desc + " " + ketExtra) : ketExtra;
      }

      var isMasuk = nomIn > 0;
      var nominal = isMasuk ? nomIn : nomOut;
      var jenis = isMasuk ? "Pemasukan" : "Pengeluaran";
      var domSumber = isMasuk ? "" : sabDompet;
      var domTujuan = isMasuk ? sabDompet : "";

      if (!isMasuk && /\b(ambulance|pendidikan|paud|tpq|tahfidz|depot)\b/i.test(desc)) {
        // Deteksi kemungkinan setoran/alokasi internal unit Yayasan (bisa diganti di dropdown preview jika tunai langsung)
        jenis = "Mutasi";
        domTujuan = resolveSabTargetWallet(desc);
      }

      textLines.push(isoDate.slice(8, 10) + " " + desc + " " + (isMasuk ? "+" : "-") + nominal);
      parsedRows.push({
        tanggal: isoDate,
        jenis: jenis,
        unit: sabUnit,
        kategori: guessSabCategory(jenis, desc),
        dompet_sumber: domSumber,
        dompet_tujuan: domTujuan,
        nominal: nominal,
        penerima: "",
        keterangan: desc
      });
    });

    var ta = document.getElementById("sabImportText");
    if (ta) ta.value = textLines.join("\n");

    state.importMode = "sab";
    state.waParsedRows = parsedRows;
    if (!parsedRows.length) {
      document.getElementById("waPreviewCard").classList.add("hidden");
      setSabOcrStatus("Tidak ada baris transaksi yang terbaca dari foto. Pastikan foto terang & tegak, atau ketik manual.", "warn");
      return;
    }

    document.getElementById("waPreviewCard").classList.remove("hidden");
    renderWaPreview();

    var calcAwal = Number((document.getElementById("sabSaldoAwal") && document.getElementById("sabSaldoAwal").value) || 0);
    var calcIn = 0;
    var calcOut = 0;
    parsedRows.forEach(function(r) {
      if (r.jenis === "Pemasukan") calcIn += r.nominal;
      else calcOut += r.nominal;
    });
    var calcEnd = calcAwal + calcIn - calcOut;
    var oddRows = parsedRows.filter(function(r) { return r.nominal % 1000 !== 0; });
    var oddHint = oddRows.length
      ? ('<div style="margin-top:4px; font-size:12px;"><strong>Cek nominal tidak kelipatan ribuan:</strong> ' +
        oddRows.map(function(o) { return escapeHtml(o.keterangan) + " (" + formatRp(o.nominal) + ")"; }).join(", ") + "</div>")
      : "";

    if (state.sabPhotoSaldoAkhir && calcAwal > 0 && calcEnd === state.sabPhotoSaldoAkhir) {
      setSabOcrStatus('<i class="fa-solid fa-circle-check"></i> Foto terbaca otomatis (<strong>' + parsedRows.length + " baris</strong>) &bull; Saldo Akhir <strong>" + formatRp(calcEnd) + " COCOK 100%</strong> dengan buku kas!" + oddHint, "ok");
      showToast("Foto buku kas terbaca (" + parsedRows.length + " baris) & Saldo Akhir cocok!");
    } else if (state.sabPhotoSaldoAkhir) {
      var diff = calcEnd - state.sabPhotoSaldoAkhir;
      setSabOcrStatus('<i class="fa-solid fa-triangle-exclamation"></i> Foto terbaca (<strong>' + parsedRows.length + " baris</strong>), ada selisih <strong>" + formatRp(Math.abs(diff)) + "</strong> dibanding Saldo Akhir di foto (" + formatRp(state.sabPhotoSaldoAkhir) + "). Silakan periksa tabel di bawah." + oddHint, "warn");
      showToast("Foto terbaca (" + parsedRows.length + " baris). Mohon cek selisih angka di tabel.");
    } else {
      setSabOcrStatus('<i class="fa-solid fa-circle-check"></i> Foto terbaca otomatis (<strong>' + parsedRows.length + " baris</strong>). Silakan periksa tabel di bawah sebelum menyimpan." + oddHint, oddHint ? "warn" : "ok");
      showToast("Foto buku kas terbaca (" + parsedRows.length + " baris)!");
    }
  } catch (err) {
    var msg = err && err.message ? err.message : "Gagal membaca foto.";
    if (msg.indexOf("API Key") !== -1) {
      setSabOcrStatus('<i class="fa-solid fa-key"></i> ' + escapeHtml(msg) + ' <button type="button" class="btn btn-outline btn-sm" style="margin-left:6px;" onclick="openSettingTab()">Atur API Key</button>', "warn");
    } else if (msg.indexOf("tidak dikenali") !== -1) {
      setSabOcrStatus('<i class="fa-solid fa-cloud-arrow-up"></i> Fitur OCR otomatis membutuhkan update <strong>Backend_AppsScript.gs</strong> (tempel kode terbaru &amp; Deploy New Version di Apps Script).', "warn");
    } else {
      setSabOcrStatus('<i class="fa-solid fa-circle-exclamation"></i> ' + escapeHtml(msg), "err");
    }
    showToast(msg);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Baca Foto Otomatis';
    }
  }
}

function appendSabTemplate(line) {
  var ta = document.getElementById("sabImportText");
  if (!ta) return;
  var cur = ta.value.replace(/\s+$/, "");
  ta.value = cur ? (cur + "\n" + line) : line;
  ta.focus();
}

function getSabDefaultDate(ym) {
  var m = String(ym || currentMonthISO()).match(/^(\d{4})-(\d{2})$/);
  if (!m) return todayISO();
  var yr = Number(m[1]);
  var mo = Number(m[2]);
  var lastDay = new Date(yr, mo, 0).getDate();
  return m[1] + "-" + m[2] + "-" + String(lastDay).padStart(2, "0");
}

function addBlankSabRow() {
  var sabYm = (document.getElementById("sabMonth") && document.getElementById("sabMonth").value) || currentMonthISO();
  var sabUnit = (document.getElementById("sabUnit") && document.getElementById("sabUnit").value) || "PDAM Masjid";
  var sabDompet = (document.getElementById("sabDompet") && document.getElementById("sabDompet").value) || "Kas Tunai PDAM";
  if (state.importMode !== "sab") state.importMode = "sab";
  state.waParsedRows.push({
    tanggal: getSabDefaultDate(sabYm),
    jenis: "Pengeluaran",
    unit: sabUnit,
    kategori: "Listrik",
    dompet_sumber: sabDompet,
    dompet_tujuan: "",
    nominal: 0,
    penerima: "",
    keterangan: ""
  });
  document.getElementById("waPreviewCard").classList.remove("hidden");
  renderWaPreview();
}

function parseSabLineAmount(line) {
  var s = String(line || "").trim();
  // Cari nominal di akhir baris (format: +1056rb, -205rb, -1.2jt, -1.738.000, 205000)
  var m = s.match(/([+-])?\s*(?:rp\.?\s*)?(\d[\d.,]*)\s*(rb|ribu|k|jt|juta)?\s*$/i);
  if (!m) return null;
  var sign = m[1] || "";
  var rawNum = m[2];
  var unit = (m[3] || "").toLowerCase();
  var val = 0;

  if (unit === "rb" || unit === "ribu" || unit === "k") {
    var numRb = /^\d+[.,]\d{1,2}$/.test(rawNum)
      ? Number(rawNum.replace(",", "."))
      : Number(rawNum.replace(/\./g, "").replace(",", "."));
    val = numRb * 1000;
  } else if (unit === "jt" || unit === "juta") {
    var numJt = /^\d+[.,]\d{1,2}$/.test(rawNum)
      ? Number(rawNum.replace(",", "."))
      : Number(rawNum.replace(/\./g, "").replace(",", "."));
    val = numJt * 1000000;
  } else {
    val = Number(rawNum.replace(/\./g, "").replace(",", "."));
  }
  if (!val || isNaN(val) || val <= 0) return null;

  var desc = s.slice(0, m.index).trim();
  return { nominal: Math.round(val), sign: sign, rest: desc };
}

function resolveSabTargetWallet(desc) {
  var d = String(desc || "").toLowerCase();
  var wallets = (state.allDompetNames && state.allDompetNames.length)
    ? state.allDompetNames
    : (state.dompet || []).map(function(w) { return w.nama_dompet; });
  var findW = function(kw) {
    return wallets.find(function(w) { return w.toLowerCase().indexOf(kw) !== -1; });
  };
  if (d.indexOf("ambulance") !== -1) return findW("ambulance") || "Kas Tunai Ambulance";
  if (d.indexOf("paud") !== -1) return findW("paud") || "Kas Tunai PAUD";
  if (d.indexOf("tpq") !== -1) return findW("tpq") || "Kas Tunai TPQ";
  if (d.indexOf("tahfidz") !== -1) return findW("tahfidz") || "Kas Tunai Rumah Tahfidz";
  if (d.indexOf("depot") !== -1) return findW("depot") || "Kas Tunai Depot";
  if (d.indexOf("kesehatan") !== -1) return findW("kesehatan") || "Rekening Kesehatan";
  return findW("yayasan") || "Rekening Yayasan";
}

function guessSabCategory(jenis, desc) {
  if (jenis === "Mutasi") return "Transfer Antar Rekening";
  if (jenis === "Pemasukan") return "Setoran PDAM Masjid";
  var d = String(desc || "").toLowerCase();
  if (/pulsa|token|listrik|pln/.test(d)) return "Listrik";
  if (/pralon|pipa|peralatan|borongan|kran|lem|meteran|servis|pasang/.test(d)) return "Perlengkapan & Bahan";
  if (/petugas|honor|gaji|upah|insentif/.test(d)) return "Honor & SDM";
  if (/kajian|dakwah/.test(d)) return "Kajian & Dakwah";
  if (/ambulance|pendidikan|santunan/.test(d)) return "Lainnya";
  return guessExpenseCategory(desc);
}

function parseSabText() {
  var rawText = document.getElementById("sabImportText") ? document.getElementById("sabImportText").value : "";
  if (!rawText.trim()) {
    showToast("Ketik catatan buku kas SAB terlebih dahulu atau klik 'Tambah Baris di Tabel'.");
    return;
  }

  var sabYm = (document.getElementById("sabMonth") && document.getElementById("sabMonth").value) || currentMonthISO();
  var sabUnit = (document.getElementById("sabUnit") && document.getElementById("sabUnit").value) || "PDAM Masjid";
  var sabDompet = (document.getElementById("sabDompet") && document.getElementById("sabDompet").value) || "Kas Tunai PDAM";
  var defaultDate = getSabDefaultDate(sabYm);

  var parsed = [];
  rawText.split(/\r?\n/).forEach(function(line) {
    var s = line.trim();
    if (!s) return;

    var amtInfo = parseSabLineAmount(s);
    if (!amtInfo) return;

    var desc = amtInfo.rest;
    var isoDate = defaultDate;

    // Cek tanggal DD-MM-YYYY / DD/MM/YY atau hanya hari DD di awal baris
    var fullDt = desc.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\s+(.+)$/);
    if (fullDt) {
      var dd = String(fullDt[1]).padStart(2, "0");
      var mm = String(fullDt[2]).padStart(2, "0");
      var yy = fullDt[3].length === 2 ? ("20" + fullDt[3]) : fullDt[3];
      isoDate = yy + "-" + mm + "-" + dd;
      desc = fullDt[4].trim();
    } else {
      var dayOnly = desc.match(/^(\d{1,2})\s+(.+)$/);
      if (dayOnly && Number(dayOnly[1]) >= 1 && Number(dayOnly[1]) <= 31) {
        isoDate = sabYm + "-" + String(dayOnly[1]).padStart(2, "0");
        desc = dayOnly[2].trim();
      }
    }

    var isMutasi = /^mutasi\b/i.test(desc);
    var jenis = "Pengeluaran";
    var domSumber = sabDompet;
    var domTujuan = "";

    if (isMutasi) {
      jenis = "Mutasi";
      domTujuan = resolveSabTargetWallet(desc);
      desc = desc.replace(/^mutasi\s+(?:[a-z]+\s+)?/i, "").trim() || ("Mutasi SAB ke " + domTujuan);
    } else if (amtInfo.sign === "+" || (!amtInfo.sign && /\b(tarikan|masuk|pemasukan|iuran|setoran|infaq)\b/i.test(desc))) {
      jenis = "Pemasukan";
      domSumber = "";
      domTujuan = sabDompet;
    }

    parsed.push({
      tanggal: isoDate,
      jenis: jenis,
      unit: sabUnit,
      kategori: guessSabCategory(jenis, desc),
      dompet_sumber: domSumber,
      dompet_tujuan: domTujuan,
      nominal: amtInfo.nominal,
      penerima: "",
      keterangan: desc
    });
  });

  state.importMode = "sab";
  state.waParsedRows = parsed;
  if (!parsed.length) {
    document.getElementById("waPreviewCard").classList.add("hidden");
    showToast("Tidak ada baris valid terbaca. Akhiri setiap baris dengan nominal (contoh: -205rb atau +1056rb).");
    return;
  }

  document.getElementById("waPreviewCard").classList.remove("hidden");
  renderWaPreview();
  showToast("Berhasil membaca " + parsed.length + " baris Buku Kas SAB.");
}

function loadPdfJsLib() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return new Promise(function(resolve, reject) {
    var script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.onload = function() {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(window.pdfjsLib);
      } else {
        reject(new Error("Gagal memuat pembaca PDF."));
      }
    };
    script.onerror = function() {
      reject(new Error("Tidak bisa memuat library PDF. Periksa koneksi internet atau tempel teks manual."));
    };
    document.head.appendChild(script);
  });
}

function detectBsiColumnsFromItems(items) {
  var descHeaders = items.filter(function(it) { return /^deskripsi$/i.test(it.str); });
  if (!descHeaders.length) return null;
  var headerY = descHeaders[0].y;
  var bandItems = items.filter(function(it) { return Math.abs(it.y - headerY) <= 18; })
    .sort(function(a, b) { return a.x - b.x; });

  // Gabungkan header 2 baris (mis. "Nama" + "Pengirim", "Bank" + "Pengirim", "Saldo" + "Riil")
  var clusters = [];
  bandItems.forEach(function(it) {
    var cx = it.x + (it.width || 0) / 2;
    var match = clusters.find(function(c) { return Math.abs(c.center - cx) <= 26; });
    if (match) {
      match.items.push(it);
      var minX = Math.min(match.x, it.x);
      var maxX = Math.max(match.maxX, it.x + (it.width || 0));
      match.x = minX;
      match.maxX = maxX;
      match.center = (minX + maxX) / 2;
    } else {
      clusters.push({
        items: [it],
        x: it.x,
        maxX: it.x + (it.width || 0),
        center: cx
      });
    }
  });

  clusters.forEach(function(c) {
    c.text = c.items.sort(function(a, b) {
      if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
      return a.x - b.x;
    }).map(function(it) { return it.str; }).join(" ").replace(/\s+/g, " ").trim();
  });

  var defs = [
    { key: "no", re: /^no$/i },
    { key: "waktu", re: /^waktu/i },
    { key: "ref", re: /referensi/i },
    { key: "pengirim", re: /nama\s*pengirim/i },
    { key: "bankPengirim", re: /bank\s*pengirim/i },
    { key: "penerima", re: /nama\s*penerima/i },
    { key: "bankPenerima", re: /bank\s*penerima/i },
    { key: "deskripsi", re: /^deskripsi$/i },
    { key: "debet", re: /^debet$/i },
    { key: "kredit", re: /^kredit$/i },
    { key: "saldo", re: /^saldo/i },
    { key: "kode", re: /^kode$/i }
  ];

  var cols = [];
  defs.forEach(function(d) {
    var hit = clusters.find(function(c) { return d.re.test(c.text); });
    if (hit) cols.push({ key: d.key, x: hit.x, center: hit.center || hit.x });
  });
  cols.sort(function(a, b) { return a.center - b.center; });
  return cols.length >= 6 ? cols : null;
}

function getBsiColKey(item, cols) {
  var cx = item.x + (item.width || 0) / 2;
  for (var i = 0; i < cols.length - 1; i++) {
    var midpoint = (cols[i].center + cols[i + 1].center) / 2;
    if (cx < midpoint) return cols[i].key;
  }
  return cols[cols.length - 1].key;
}

async function handleBsiPdfUpload(input) {
  var file = input.files && input.files[0];
  if (!file) return;
  showToast("Membaca PDF Rekening Koran BSI...");
  try {
    var pdfjs = await loadPdfJsLib();
    var buf = await file.arrayBuffer();
    var pdf = await pdfjs.getDocument({ data: buf }).promise;
    var structuredLines = [];
    var rawLines = [];
    var cols = null;

    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p);
      var tc = await page.getTextContent();
      var items = tc.items.map(function(item) {
        return {
          x: item.transform[4],
          y: item.transform[5],
          width: Number(item.width || 0),
          str: String(item.str || "").trim()
        };
      }).filter(function(it) { return it.str; });

      if (!cols) cols = detectBsiColumnsFromItems(items);

      if (cols) {
        var waktuCol = cols.find(function(c) { return c.key === "waktu"; });
        var maxDateX = waktuCol ? waktuCol.x + 80 : 160;
        var dateAnchors = items.filter(function(it) {
          return /^\d{2}-\d{2}-\d{4}$/.test(it.str) && it.x <= maxDateX;
        }).sort(function(a, b) { return b.y - a.y; });

        for (var i = 0; i < dateAnchors.length; i++) {
          var topY = dateAnchors[i].y + 8;
          var botY = (i + 1 < dateAnchors.length) ? (dateAnchors[i + 1].y + 8) : -99999;
          var rowItems = items.filter(function(it) { return it.y <= topY && it.y > botY; });

          var buckets = {};
          rowItems.forEach(function(it) {
            var ck = getBsiColKey(it, cols);
            if (!buckets[ck]) buckets[ck] = [];
            buckets[ck].push(it);
          });

          var getCell = function(key) {
            if (!buckets[key]) return "";
            return buckets[key].sort(function(a, b) {
              if (Math.abs(b.y - a.y) > 2) return b.y - a.y;
              return a.x - b.x;
            }).map(function(it) { return it.str; }).join(" ").replace(/\s+/g, " ").trim();
          };

          var debVal = parseBankDecimalAmount(getCell("debet"));
          var kreVal = parseBankDecimalAmount(getCell("kredit"));
          if (!debVal && !kreVal) continue;
          var amtPart = debVal > 0 ? ("DEBET " + debVal) : ("KREDIT " + kreVal);
          var pengirimStr = getCell("pengirim");
          var bankSrcStr = getCell("bankPengirim");
          var penerimaStr = getCell("penerima");
          var bankDstStr = getCell("bankPenerima");
          var senderPart = pengirimStr + (bankSrcStr ? " (" + bankSrcStr + ")" : "");
          var recipPart = penerimaStr + (bankDstStr ? " (" + bankDstStr + ")" : "");
          structuredLines.push([
            dateAnchors[i].str,
            amtPart,
            senderPart.trim() + (recipPart.trim() ? (" -> " + recipPart.trim()) : ""),
            getCell("deskripsi"),
            "[" + getCell("kode") + "]"
          ].join(" | "));
        }
      }

      // Fallback raw line reconstruction jika header tabel berbeda
      var rowsByY = {};
      items.forEach(function(item) {
        var yKey = Math.round(item.y / 3) * 3;
        if (!rowsByY[yKey]) rowsByY[yKey] = [];
        rowsByY[yKey].push(item);
      });
      Object.keys(rowsByY).map(Number).sort(function(a, b) { return b - a; }).forEach(function(yk) {
        rawLines.push(rowsByY[yk].sort(function(a, b) { return a.x - b.x; }).map(function(it) { return it.str; }).join(" "));
      });
    }

    var textOut = structuredLines.length ? structuredLines.join("\n") : rawLines.join("\n");
    var ta = document.getElementById("bsiImportText");
    if (ta) ta.value = textOut;
    parseBsiMutation();
  } catch (err) {
    showToast(err.message || "Gagal membaca file PDF.");
  }
}

function parseBankDecimalAmount(token) {
  if (!token) return 0;
  var clean = String(token).replace(/-$/, "").trim();
  // Format BSI AS: 1,000,000.00 atau 77.65
  if (/^\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(clean) || /^\d+\.\d{1,2}$/.test(clean)) {
    return Number(clean.replace(/,/g, ""));
  }
  // Format ID: 1.000.000,00
  if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(clean)) {
    return Number(clean.replace(/\./g, "").replace(",", "."));
  }
  return parseRupiahText(clean);
}

function cleanBsiBankName(bank) {
  return String(bank || "")
    .replace(/\bJkt\b/gi, "")
    .replace(/\bIndonesia\b/gi, function(m, off, full) {
      return /syariah/i.test(full) ? "Indonesia" : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function cleanBsiNoise(text) {
  var s = String(text || "").trim();
  if (!s) return "";
  s = s
    .replace(/\b\d{1,3}\s+(?=FT\d{5,})/gi, "")
    .replace(/\bFT\d{5,}[A-Z0-9\\\/-]*\b/gi, " ")
    .replace(/\bBank\s+Syariah(?:\s+Indonesia)?\b/gi, " ")
    .replace(/\bYAYASAN(?:\s+ASH)?\s+SHOLIHIN\b/gi, " ")
    .replace(/\bASH\s+SHOLIHIN\b/gi, " ")
    .replace(/\bSHOLIHIN\b/gi, " ")
    .replace(/\bINDONES(?:IA)?\b/gi, " ")
    .replace(/^\d{1,3}\s+/, "")
    .replace(/\s*-\s*$/g, "")
    .replace(/^\s*-\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // Hapus kata berulang berturutan (misal "Bank BRI Bank BRI")
  var words = s.split(" ").filter(Boolean);
  var dedup = [];
  words.forEach(function(w) {
    if (!dedup.length || dedup[dedup.length - 1].toLowerCase() !== w.toLowerCase()) {
      dedup.push(w);
    }
  });
  return dedup.join(" ").trim();
}

function classifyBsiRow(isoDate, isDebit, nominal, senderName, bankSrc, recipientName, bankDst, descRaw, txCode, ctx) {
  var jenis = isDebit ? "Pengeluaran" : "Pemasukan";
  var kategori = isDebit ? "Lainnya" : "Donasi / Infaq";
  var penerima = "";
  var keterangan = "";
  var domSumber = isDebit ? ctx.bsiDompet : "";
  var domTujuan = isDebit ? "" : ctx.bsiDompet;
  var body = String(descRaw || "").trim();
  var cleanSender = cleanBsiNoise(senderName || "");
  var cleanBankSrc = cleanBsiBankName(bankSrc || "");
  var cleanRecip = String(recipientName || "").trim();
  var cleanBankDst = cleanBsiBankName(bankDst || "");

  var isTransferToYayasan = isDebit && (
    /trf\s*ke\s*-/i.test(body) ||
    /\bke\s*-\s*yayasan/i.test(body) ||
    /ash\s*sholihin|yayasan\s*ash/i.test(cleanRecip + " " + body)
  );

  if (/biaya\s*administrasi/i.test(body)) {
    if (!isDebit && txCode === "962" && ctx.skipAdminRev) return null;
    if (isDebit) {
      jenis = "Pengeluaran";
      kategori = "Lainnya";
      keterangan = "Biaya Administrasi Bank BSI";
    } else {
      jenis = "Pemasukan";
      kategori = "Lainnya";
      keterangan = "Koreksi Biaya Administrasi Bank BSI";
    }
  } else if (/bagi\s*hasil|bonus/i.test(body)) {
    if (!ctx.includeBonus) return null;
    jenis = "Pemasukan";
    kategori = "Lainnya";
    keterangan = "Bagi Hasil / Bonus Bank BSI";
  } else if (isTransferToYayasan) {
    jenis = "Mutasi";
    kategori = "Transfer Antar Rekening";
    domSumber = ctx.bsiDompet;
    domTujuan = ctx.mutasiTarget;
    keterangan = "Transfer ke " + (ctx.mutasiTarget || "Rekening Yayasan Ash Shalihin");
  } else if (!isDebit) {
    var bifastM = body.match(/BIFAST\s*-\s*TRF\s*Dari\s*-\s*([^-]+?)\s*-\s*(.+)$/i);
    var trfDariM = body.match(/TRF\s*Dari\s*-\s*(\d+)\s*-\s*(.+)$/i);
    if (bifastM) {
      penerima = cleanSender || cleanBsiNoise(bifastM[2]);
      var bankUsed = cleanBankSrc || cleanBsiBankName(bifastM[1]);
      keterangan = bankUsed ? ("Transfer masuk via " + bankUsed) : "Transfer masuk / Infaq";
    } else if (trfDariM) {
      penerima = cleanSender || cleanBsiNoise(trfDariM[2]);
      var bankUsed2 = cleanBankSrc || cleanBsiBankName(trfDariM[1]);
      keterangan = bankUsed2 ? ("Transfer masuk via " + bankUsed2) : "Transfer masuk / Infaq";
    } else {
      var cleanBody = cleanBsiNoise(body);
      penerima = cleanSender;
      if (penerima && cleanBankSrc) {
        keterangan = "Transfer masuk via " + cleanBankSrc;
      } else if (cleanBankSrc && cleanBody) {
        keterangan = "Transfer masuk via " + cleanBankSrc + (cleanBody.toLowerCase().indexOf(cleanBankSrc.toLowerCase()) === -1 ? " — " + cleanBody.slice(0, 60) : "");
      } else {
        keterangan = cleanBody ? cleanBody.slice(0, 80) : (cleanBankSrc ? ("Transfer masuk via " + cleanBankSrc) : "Pemasukan Rekening BSI");
      }
    }
  } else {
    kategori = guessExpenseCategory(body);
    var cleanRecipOut = cleanBsiNoise(cleanRecip);
    var cleanBodyOut = cleanBsiNoise(body);
    penerima = cleanRecipOut;
    if (cleanRecipOut) {
      keterangan = "Transfer ke " + cleanRecipOut + (cleanBankDst ? " (" + cleanBankDst + ")" : "");
    } else {
      keterangan = cleanBodyOut ? cleanBodyOut.slice(0, 90) : "Pengeluaran Rekening BSI";
    }
  }

  return {
    tanggal: isoDate,
    jenis: jenis,
    unit: ctx.bsiUnit,
    kategori: kategori,
    dompet_sumber: domSumber,
    dompet_tujuan: domTujuan,
    nominal: nominal,
    penerima: penerima,
    keterangan: keterangan
  };
}

function parseBsiMutation() {
  var rawText = document.getElementById("bsiImportText") ? document.getElementById("bsiImportText").value : "";
  if (!rawText.trim()) {
    showToast("Upload PDF atau tempel teks mutasi rekening BSI terlebih dahulu.");
    return;
  }

  var ctx = {
    bsiDompet: document.getElementById("bsiDompet") ? document.getElementById("bsiDompet").value : "Rekening Kesehatan",
    bsiUnit: document.getElementById("bsiUnit") ? document.getElementById("bsiUnit").value : "Ambulance",
    mutasiTarget: document.getElementById("bsiMutasiTarget") ? document.getElementById("bsiMutasiTarget").value : "Rekening Yayasan",
    skipAdminRev: document.getElementById("bsiSkipAdminReversal") && document.getElementById("bsiSkipAdminReversal").checked,
    includeBonus: !document.getElementById("bsiIncludeBonus") || document.getElementById("bsiIncludeBonus").checked
  };

  var parsed = [];

  // Mode 1: Format baris terstruktur hasil ekstraksi kolom PDF
  var lines = rawText.split(/\r?\n/);
  var isStructured = lines.some(function(l) {
    return /^\d{2}-\d{2}-\d{4}\s*\|\s*(?:DEBET|KREDIT)\s+/i.test(l.trim());
  });

  var parseParty = function(str) {
    var t = String(str || "").trim();
    if (!t) return { name: "", bank: "" };
    var bm = t.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
    if (bm) return { name: bm[1].trim(), bank: bm[2].trim() };
    return { name: t, bank: "" };
  };

  if (isStructured) {
    lines.forEach(function(l) {
      var m = l.trim().match(/^(\d{2})-(\d{2})-(\d{4})\s*\|\s*(DEBET|KREDIT)\s+([\d.,]+)\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*\[?(\d{0,3})\]?/i);
      if (!m) return;
      var isoDate = m[3] + "-" + m[2] + "-" + m[1];
      var isDebit = m[4].toUpperCase() === "DEBET";
      var nominal = parseBankDecimalAmount(m[5]);
      if (!nominal || nominal <= 0) return;
      var parties = m[6].split("->");
      var srcP = parseParty(parties[0] || "");
      var dstP = parseParty(parties[1] || "");
      var rowObj = classifyBsiRow(isoDate, isDebit, nominal, srcP.name, srcP.bank, dstP.name, dstP.bank, m[7].trim(), m[8] || "", ctx);
      if (rowObj) parsed.push(rowObj);
    });
  } else {
    // Mode 2: Teks mentah / copy-paste PDF / OCR
    var normalized = rawText.replace(/\r?\n/g, " ").replace(/\s+/g, " ");
    var chunks = normalized.split(/(?=\b\d{2}-\d{2}-\d{4}\b)/);

    chunks.forEach(function(chunk) {
      chunk = chunk.trim();
      var dm = chunk.match(/^(\d{2})-(\d{2})-(\d{4})\b([\s\S]*)$/);
      if (!dm) return;

      var isoDate = dm[3] + "-" + dm[2] + "-" + dm[1];
      var rest = dm[4].replace(/\b(?:[01]\d|2[0-3])\.\d{2}\b/g, " ").replace(/\s+/g, " ").trim();

      var numMatches = rest.match(/\d[\d.,]*\.\d{2}-?|\d[\d.,]*,\d{2}-?/g);
      if (!numMatches || numMatches.length < 2) return;

      var amtToken = numMatches[0];
      if (numMatches.length > 2) {
        amtToken = numMatches[numMatches.length - 2];
      }
      var isDebit = /-$/.test(amtToken);
      var nominal = parseBankDecimalAmount(amtToken);
      if (!nominal || nominal <= 0) return;

      var tailCodeMatch = rest.match(/\b(\d{3})\b(?:\s|$)/);
      var txCode = tailCodeMatch ? tailCodeMatch[1] : "";
      var bodyDesc = rest.replace(numMatches[0], " ").replace(numMatches[1] || "", " ").replace(/\b\d{3}\b/g, " ").replace(/\s+/g, " ").trim();

      var rowObj = classifyBsiRow(isoDate, isDebit, nominal, "", "", "", "", bodyDesc, txCode, ctx);
      if (rowObj) parsed.push(rowObj);
    });
  }

  state.importMode = "bsi";
  state.waParsedRows = parsed;
  if (!parsed.length) {
    document.getElementById("waPreviewCard").classList.add("hidden");
    showToast("Tidak ada mutasi BSI yang terbaca. Pastikan file atau teks benar.");
    return;
  }

  document.getElementById("waPreviewCard").classList.remove("hidden");
  renderWaPreview();
  showToast("Berhasil membaca " + parsed.length + " mutasi rekening BSI.");
}

// =========================
// GENERATOR GAMBAR PNG REKAP FEEDBACK (WA)
// =========================
function wrapCanvasTextLines(ctx, text, maxW) {
  var words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return ["-"];
  var lines = [];
  var line = words[0];
  for (var i = 1; i < words.length; i++) {
    var test = line + " " + words[i];
    if (ctx.measureText(test).width <= maxW) {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
    }
  }
  lines.push(line);
  return lines;
}

function generateAccountingRecapPng(opts) {
  var rows = opts.rows || [];
  var hasAwal = opts.saldoAwal !== null && opts.saldoAwal !== undefined && !isNaN(opts.saldoAwal);
  var saldoAwal = hasAwal ? Number(opts.saldoAwal) : 0;

  var totIn = 0;
  var totOut = 0;
  rows.forEach(function(r) {
    var nom = Number(r.nominal || 0);
    if (r.jenis === "Pemasukan") totIn += nom;
    else totOut += nom;
  });
  var saldoAkhir = saldoAwal + totIn - totOut;

  var W = 1080;
  var pad = 42;
  var innerW = W - pad * 2;
  var measureCanvas = document.createElement("canvas");
  var mCtx = measureCanvas.getContext("2d");
  mCtx.font = "500 18px Inter, Arial, sans-serif";

  var colNoW = 46;
  var colTglW = 112;
  var colInW = 165;
  var colOutW = 165;
  var colKetW = innerW - colNoW - colTglW - colInW - colOutW - 18;

  var prepared = rows.map(function(r, idx) {
    var labelKet = (r.penerima ? r.penerima + " - " : "") + (r.keterangan || r.kategori || "-");
    if (r.jenis === "Mutasi") {
      labelKet += r.dompet_tujuan ? (" [Mutasi ke " + r.dompet_tujuan + "]") : " [Mutasi]";
    }
    var lines = wrapCanvasTextLines(mCtx, labelKet, colKetW);
    var rowH = Math.max(42, 16 + lines.length * 24);
    return {
      no: idx + 1,
      tgl: r.tanggal ? formatTanggalIndo(r.tanggal).slice(0, 5) : "-",
      tglFull: r.tanggal ? formatTanggalIndo(r.tanggal) : "-",
      lines: lines,
      masuk: r.jenis === "Pemasukan" ? Number(r.nominal || 0) : 0,
      keluar: r.jenis !== "Pemasukan" ? Number(r.nominal || 0) : 0,
      isMutasi: r.jenis === "Mutasi",
      rowH: rowH
    };
  });

  var rowsHeight = prepared.reduce(function(acc, it) { return acc + it.rowH; }, 0);
  if (!prepared.length) rowsHeight = 52;

  var headerH = 118;
  var kpiH = 98;
  var tblHeadH = 44;
  var tblFootH = 48;
  var footerH = 26;
  var H = pad + headerH + kpiH + tblHeadH + rowsHeight + tblFootH + 16 + footerH + pad;

  var canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  var ctx = canvas.getContext("2d");

  // Latar putih bersih
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Garis aksen atas
  var grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, "#0284c7");
  grad.addColorStop(1, "#059669");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 8);

  var y = pad + 8;
  ctx.fillStyle = "#64748b";
  ctx.font = "700 14px Inter, Arial, sans-serif";
  ctx.fillText("YAYASAN ASH SHOLIHIN", pad, y + 14);

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 28px Inter, Arial, sans-serif";
  ctx.fillText(opts.title || "REKAP BUKU KAS", pad, y + 48);

  ctx.fillStyle = "#475569";
  ctx.font = "500 17px Inter, Arial, sans-serif";
  ctx.fillText("Periode: " + (opts.periodLabel || "-") + "   •   " + rows.length + " Transaksi", pad, y + 76);

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(pad, y + 92);
  ctx.lineTo(W - pad, y + 92);
  ctx.stroke();

  y += headerH - 8;

  // Kotak KPI
  var cards = hasAwal
    ? [
        { label: "SALDO AWAL", val: formatRp(saldoAwal), fg: "#0f172a", bg: "#f8fafc", bd: "#cbd5e1" },
        { label: "TOTAL MASUK", val: formatRp(totIn), fg: "#059669", bg: "#ecfdf5", bd: "#a7f3d0" },
        { label: "TOTAL KELUAR", val: formatRp(totOut), fg: "#dc2626", bg: "#fef2f2", bd: "#fecaca" },
        { label: "SALDO AKHIR", val: formatRp(saldoAkhir), fg: "#0369a1", bg: "#eff6ff", bd: "#93c5fd" }
      ]
    : [
        { label: "TOTAL MASUK", val: formatRp(totIn), fg: "#059669", bg: "#ecfdf5", bd: "#a7f3d0" },
        { label: "TOTAL KELUAR", val: formatRp(totOut), fg: "#dc2626", bg: "#fef2f2", bd: "#fecaca" },
        { label: "SELISIH PERIODE", val: formatRp(totIn - totOut), fg: "#0369a1", bg: "#eff6ff", bd: "#93c5fd" }
      ];

  var cardGap = 12;
  var cardW = (innerW - cardGap * (cards.length - 1)) / cards.length;
  cards.forEach(function(c, ci) {
    var cx = pad + ci * (cardW + cardGap);
    ctx.fillStyle = c.bg;
    ctx.strokeStyle = c.bd;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cx, y, cardW, 78, 10);
    else ctx.rect(cx, y, cardW, 78);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#475569";
    ctx.font = "700 12px Inter, Arial, sans-serif";
    ctx.fillText(c.label, cx + 14, y + 24);

    ctx.fillStyle = c.fg;
    ctx.font = "700 22px Inter, Arial, sans-serif";
    ctx.fillText(c.val, cx + 14, y + 58);
  });

  y += kpiH;

  // Header Tabel
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(pad, y, innerW, tblHeadH);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 15px Inter, Arial, sans-serif";
  var xNo = pad + 10;
  var xTgl = pad + colNoW + 8;
  var xKet = pad + colNoW + colTglW + 12;
  var xInRight = pad + innerW - colOutW - 18;
  var xOutRight = pad + innerW - 12;

  ctx.fillText("NO", xNo, y + 27);
  ctx.fillText("TANGGAL", xTgl, y + 27);
  ctx.fillText("URAIAN / KETERANGAN", xKet, y + 27);
  ctx.textAlign = "right";
  ctx.fillText("MASUK (Rp)", xInRight, y + 27);
  ctx.fillText("KELUAR (Rp)", xOutRight, y + 27);
  ctx.textAlign = "left";

  y += tblHeadH;

  if (!prepared.length) {
    ctx.fillStyle = "#64748b";
    ctx.font = "500 16px Inter, Arial, sans-serif";
    ctx.fillText("Belum ada transaksi pada periode ini.", xKet, y + 32);
    y += 52;
  } else {
    prepared.forEach(function(item, ri) {
      if (ri % 2 === 1) {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(pad, y, innerW, item.rowH);
      }
      ctx.fillStyle = "#475569";
      ctx.font = "600 16px Inter, Arial, sans-serif";
      ctx.fillText(String(item.no), xNo + 2, y + 27);
      ctx.fillText(item.tglFull, xTgl, y + 27);

      ctx.fillStyle = "#0f172a";
      ctx.font = "500 17px Inter, Arial, sans-serif";
      item.lines.forEach(function(ln, li) {
        ctx.fillText(ln, xKet, y + 26 + li * 24);
      });

      ctx.textAlign = "right";
      ctx.font = "700 17px Inter, Arial, sans-serif";
      if (item.masuk > 0) {
        ctx.fillStyle = "#059669";
        ctx.fillText(item.masuk.toLocaleString("id-ID"), xInRight, y + 27);
      } else {
        ctx.fillStyle = "#cbd5e1";
        ctx.fillText("-", xInRight, y + 27);
      }
      if (item.keluar > 0) {
        ctx.fillStyle = item.isMutasi ? "#1d4ed8" : "#dc2626";
        ctx.fillText(item.keluar.toLocaleString("id-ID"), xOutRight, y + 27);
      } else {
        ctx.fillStyle = "#cbd5e1";
        ctx.fillText("-", xOutRight, y + 27);
      }
      ctx.textAlign = "left";

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, y + item.rowH);
      ctx.lineTo(pad + innerW, y + item.rowH);
      ctx.stroke();

      y += item.rowH;
    });
  }

  // Baris Total
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(pad, y, innerW, tblFootH);
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(pad, y);
  ctx.lineTo(pad + innerW, y);
  ctx.moveTo(pad, y + tblFootH);
  ctx.lineTo(pad + innerW, y + tblFootH);
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = "700 17px Inter, Arial, sans-serif";
  ctx.fillText("TOTAL", xNo, y + 30);
  if (hasAwal) {
    ctx.fillStyle = "#0369a1";
    ctx.fillText("Saldo Akhir: " + formatRp(saldoAkhir), xKet, y + 30);
  }
  ctx.textAlign = "right";
  ctx.fillStyle = "#059669";
  ctx.fillText(totIn.toLocaleString("id-ID"), xInRight, y + 30);
  ctx.fillStyle = "#dc2626";
  ctx.fillText(totOut.toLocaleString("id-ID"), xOutRight, y + 30);
  ctx.textAlign = "left";

  y += tblFootH + 16;

  ctx.fillStyle = "#64748b";
  ctx.font = "500 14px Inter, Arial, sans-serif";
  ctx.fillText("Dicetak dari Sistem Keuangan Yayasan • " + formatTanggalIndo(todayISO()), pad, y + 16);

  return canvas.toDataURL("image/png");
}

function exportLaporanFeedbackImage() {
  var isBendahara = state.user && state.user.role === "bendahara";
  var month = document.getElementById("filterTrxMonth") ? document.getElementById("filterTrxMonth").value : "";
  var filterUnit = document.getElementById("filterTrxUnit") ? document.getElementById("filterTrxUnit").value : "";
  var targetUnit = filterUnit || (isBendahara ? "Semua Unit" : state.user.unit);
  var rows = getFilteredTransaksi()
    .filter(function(t) { return t.status !== "Ditolak"; })
    .sort(function(a, b) {
      if (a.tanggal < b.tanggal) return -1;
      if (a.tanggal > b.tanggal) return 1;
      return String(a.id).localeCompare(String(b.id));
    });

  if (!rows.length) {
    showToast("Tidak ada transaksi pada filter/bulan ini untuk dibuat gambar.");
    return;
  }
  var saldoAwal = month ? computeOpeningBalance(month, targetUnit) : null;
  var labelPeriode = month ? formatMonthLabelIndo(month) : "Semua Periode";
  var isSabUnit = /pdam|sab|air bersih/i.test(targetUnit);
  var title = isSabUnit
    ? "REKAP BUKU KAS SAB ASH SHOLIHIN"
    : ("REKAP KAS UNIT: " + targetUnit.toUpperCase());

  var pngUrl = generateAccountingRecapPng({
    title: title,
    periodLabel: labelPeriode,
    saldoAwal: saldoAwal,
    rows: rows
  });
  var safeSlug = targetUnit.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  var fname = "Rekap-" + safeSlug + "-" + (month || "semua") + ".png";
  openMediaPreviewModal(pngUrl, "Gambar Rekap (" + targetUnit + ")", labelPeriode + " • Siap dikirim atau disimpan", {
    isGenerated: true,
    filename: fname
  });
}

async function shareGeneratedFeedbackImage() {
  var dataUrl = state._lastGeneratedImgUrl;
  var fname = state._lastGeneratedImgName || "rekap-kas.png";
  var title = state._lastGeneratedImgTitle || "Rekap Buku Kas";
  if (!dataUrl) return;
  try {
    var blob = await (await fetch(dataUrl)).blob();
    var file = new File([blob], fname, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: title,
        files: [file]
      });
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  // Fallback download jika browser desktop tidak mendukung Web Share file
  var a = document.createElement("a");
  a.href = dataUrl;
  a.download = fname;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showToast("Gambar disimpan (" + fname + "). Silakan kirim lewat WhatsApp.");
}

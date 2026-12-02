var state = {
  auth: null,
  user: null,
  dompet: [],
  allDompetNames: [],
  transaksi: [],
  penerima: [],
  users: [],
  units: [],
  currentJenis: "Pemasukan",
  buktiBase64: "",
  waParsedRows: [],
  depotCart: {},
  depotExpBuktiBase64: "",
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

async function apiCall(action, extraBody) {
  var url = getGasUrl();
  if (!url) {
    throw new Error("URL Google Apps Script belum diatur.");
  }
  var payload = Object.assign({ action: action }, extraBody || {});
  if (state.auth) {
    payload.auth = state.auth;
  }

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
}

// INIT
document.addEventListener("DOMContentLoaded", function() {
  if (window.YAYASAN_CONFIG && window.YAYASAN_CONFIG.NAMA_YAYASAN) {
    document.getElementById("appTitle").textContent = window.YAYASAN_CONFIG.NAMA_YAYASAN;
  }

  if (!getGasUrl()) {
    document.getElementById("configWarning").classList.remove("hidden");
  }

  document.getElementById("trxTanggal").value = todayISO();
  document.getElementById("filterMonthRingkasan").value = currentMonthISO();
  document.getElementById("filterTrxMonth").value = currentMonthISO();

  var savedAuth = sessionStorage.getItem("yayasan_auth");
  if (savedAuth && getGasUrl()) {
    try {
      state.auth = JSON.parse(savedAuth);
      loadDashboard();
    } catch (e) {
      sessionStorage.removeItem("yayasan_auth");
    }
  }

  document.getElementById("loginForm").addEventListener("submit", handleLogin);
  document.getElementById("trxForm").addEventListener("submit", handleAddTransaksi);
  document.getElementById("penerimaForm").addEventListener("submit", handleAddPenerima);
  document.getElementById("userForm").addEventListener("submit", handleAddUser);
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
    state.auth = { username: username, pin: pin };
    sessionStorage.setItem("yayasan_auth", JSON.stringify(state.auth));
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
  sessionStorage.removeItem("yayasan_auth");
  state.auth = null;
  state.user = null;
  state.initialTabSelected = false;
  document.getElementById("appScreen").classList.add("hidden");
  document.getElementById("authScreen").classList.remove("hidden");
  document.getElementById("loginPin").value = "";
}

async function refreshData() {
  showToast("Memuat ulang data...");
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
    state.penerima = data.penerima || [];
    state.users = data.users || [];
    state.units = data.units || [];

    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appScreen").classList.remove("hidden");
    document.getElementById("userBadge").textContent =
      state.user.nama + " (" + (state.user.role === "bendahara" ? "Bendahara Umum" : "PJ " + state.user.unit) + ")";

    var isBendahara = state.user.role === "bendahara";
    var isDepotOrBendahara = isBendahara || state.user.unit === "Depot Air";
    document.querySelectorAll(".bendahara-only").forEach(function(el) {
      el.classList.toggle("hidden", !isBendahara);
    });
    document.querySelectorAll(".depot-only").forEach(function(el) {
      el.classList.toggle("hidden", !isDepotOrBendahara);
    });
    document.getElementById("pjPendingHint").classList.toggle("hidden", isBendahara);

    populateSelects();
    renderAll();

    if (!state.initialTabSelected) {
      state.initialTabSelected = true;
      if (state.user.unit === "Depot Air") {
        var depotTabBtn = document.querySelector('[data-tab="tabKasirDepot"]');
        switchTab("tabKasirDepot", depotTabBtn);
      } else {
        var sumTabBtn = document.querySelector('[data-tab="tabRingkasan"]');
        switchTab("tabRingkasan", sumTabBtn);
      }
    }
  } catch (err) {
    showToast(err.message);
    if (err.message.toLowerCase().indexOf("sesi") !== -1) {
      logout();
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
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function populateSelects() {
  var isBendahara = state.user.role === "bendahara";
  var unitSel = document.getElementById("trxUnit");
  var filterUnit = document.getElementById("filterTrxUnit");

  unitSel.innerHTML = "";
  filterUnit.innerHTML = '<option value="">Semua Unit</option>';

  var unitOptions = isBendahara ? state.units : [state.user.unit];
  unitOptions.forEach(function(u) {
    unitSel.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + '</option>');
    filterUnit.insertAdjacentHTML("beforeend", '<option value="' + escapeHtml(u) + '">' + escapeHtml(u) + '</option>');
  });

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

  setJenis(state.currentJenis);
}

function setJenis(jenis) {
  state.currentJenis = jenis;
  document.getElementById("optMasuk").className = "jenis-opt" + (jenis === "Pemasukan" ? " active-masuk" : "");
  document.getElementById("optKeluar").className = "jenis-opt" + (jenis === "Pengeluaran" ? " active-keluar" : "");
  document.getElementById("optMutasi").className = "jenis-opt" + (jenis === "Mutasi" ? " active-mutasi" : "");

  var wrapSumber = document.getElementById("wrapDompetSumber");
  var wrapTujuan = document.getElementById("wrapDompetTujuan");
  var isBendahara = state.user && state.user.role === "bendahara";

  if (jenis === "Pemasukan") {
    wrapSumber.classList.add("hidden");
    wrapTujuan.classList.remove("hidden");
    if (!isBendahara && state.dompet[0]) {
      document.getElementById("trxDompetTujuan").value = state.dompet[0].nama_dompet;
    } else if (isBendahara) {
      document.getElementById("trxDompetTujuan").value = "Rekening Yayasan";
    }
  } else if (jenis === "Pengeluaran") {
    wrapSumber.classList.remove("hidden");
    wrapTujuan.classList.add("hidden");
    if (isBendahara) {
      document.getElementById("trxDompetSumber").value = "Rekening Yayasan";
    }
  } else {
    // Mutasi / Setoran Kas
    wrapSumber.classList.remove("hidden");
    wrapTujuan.classList.remove("hidden");
    if (!isBendahara) {
      document.getElementById("trxDompetTujuan").value = "Rekening Yayasan";
    }
  }

  onUnitOrJenisChange();
}

function onUnitOrJenisChange() {
  var unit = document.getElementById("trxUnit").value;
  var wrapPen = document.getElementById("wrapPenerima");
  var selPen = document.getElementById("trxPenerimaSelect");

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

function renderAll() {
  var pendingCount = state.transaksi.filter(function(t) { return t.status === "Pending"; }).length;
  var badge = document.getElementById("pendingCountBadge");
  badge.textContent = pendingCount;
  badge.classList.toggle("hidden", pendingCount === 0);

  renderRingkasan();
  renderRiwayat();
  if (state.user.role === "bendahara" || state.user.unit === "Depot Air") {
    renderDepotSection();
  }
  if (state.user.role === "bendahara") {
    renderPenerima();
    renderSettings();
  }
}

function setRingkasanSemuaBulan() {
  document.getElementById("filterMonthRingkasan").value = "";
  renderRingkasan();
}

function renderRingkasan() {
  var month = document.getElementById("filterMonthRingkasan").value;
  var approvedAll = state.transaksi.filter(function(t) { return t.status === "Disetujui"; });
  var approvedPeriod = approvedAll.filter(function(t) {
    return !month || String(t.tanggal).slice(0, 7) === month;
  });

  // Hitung saldo tiap dompet (kumulatif semua waktu)
  var totalSaldoSemua = 0;
  var walletRowsHtml = "";
  state.dompet.forEach(function(d) {
    var awal = Number(d.saldo_awal || 0);
    var masuk = 0;
    var keluar = 0;
    approvedAll.forEach(function(t) {
      if (t.dompet_tujuan === d.nama_dompet) masuk += Number(t.nominal || 0);
      if (t.dompet_sumber === d.nama_dompet) keluar += Number(t.nominal || 0);
    });
    var akhir = awal + masuk - keluar;
    totalSaldoSemua += akhir;

    walletRowsHtml +=
      "<tr>" +
        '<td data-label="Nama Dompet"><strong>' + escapeHtml(d.nama_dompet) + "</strong></td>" +
        '<td data-label="Unit">' + escapeHtml(d.unit_terkait) + "</td>" +
        '<td data-label="Saldo Awal">' + formatRp(awal) + "</td>" +
        '<td data-label="Masuk" class="text-green">' + formatRp(masuk) + "</td>" +
        '<td data-label="Keluar" class="text-red">' + formatRp(keluar) + "</td>" +
        '<td data-label="Saldo Akhir"><strong>' + formatRp(akhir) + "</strong></td>" +
      "</tr>";
  });
  document.getElementById("walletTableBody").innerHTML = walletRowsHtml || '<tr><td colspan="6">Belum ada data dompet.</td></tr>';

  // Hitung Pemasukan & Pengeluaran periode terpilih (non-mutasi)
  var totalMasukPeriod = 0;
  var totalKeluarPeriod = 0;
  var unitMap = {};
  var unitList = state.user.role === "bendahara" ? state.units : [state.user.unit];
  unitList.forEach(function(u) { unitMap[u] = { masuk: 0, keluar: 0 }; });

  approvedPeriod.forEach(function(t) {
    var nom = Number(t.nominal || 0);
    if (!unitMap[t.unit]) unitMap[t.unit] = { masuk: 0, keluar: 0 };
    if (t.jenis === "Pemasukan") {
      totalMasukPeriod += nom;
      unitMap[t.unit].masuk += nom;
    } else if (t.jenis === "Pengeluaran") {
      totalKeluarPeriod += nom;
      unitMap[t.unit].keluar += nom;
    }
  });

  var surplus = totalMasukPeriod - totalKeluarPeriod;
  var pendingCount = state.transaksi.filter(function(t) { return t.status === "Pending"; }).length;
  var labelPeriode = month ? "Bulan " + month : "Semua Waktu";

  document.getElementById("summaryCards").innerHTML =
    '<div class="stat-card">' +
      '<div class="stat-label">Total Saldo Saat Ini</div>' +
      '<div class="stat-value text-blue">' + formatRp(totalSaldoSemua) + "</div>" +
      '<div class="stat-sub">Gabungan dompet yang tampil</div>' +
    "</div>" +
    '<div class="stat-card">' +
      '<div class="stat-label">Pemasukan (' + labelPeriode + ")</div>" +
      '<div class="stat-value text-green">' + formatRp(totalMasukPeriod) + "</div>" +
      '<div class="stat-sub">Tidak termasuk mutasi internal</div>' +
    "</div>" +
    '<div class="stat-card">' +
      '<div class="stat-label">Pengeluaran (' + labelPeriode + ")</div>" +
      '<div class="stat-value text-red">' + formatRp(totalKeluarPeriod) + "</div>" +
      '<div class="stat-sub">Tidak termasuk mutasi internal</div>' +
    "</div>" +
    '<div class="stat-card">' +
      '<div class="stat-label">Surplus / Menunggu Verifikasi</div>' +
      '<div class="stat-value ' + (surplus >= 0 ? "text-green" : "text-red") + '">' + formatRp(surplus) + "</div>" +
      '<div class="stat-sub">Pending verifikasi: <strong>' + pendingCount + " transaksi</strong></div>" +
    "</div>";

  var unitRowsHtml = "";
  Object.keys(unitMap).forEach(function(u) {
    var m = unitMap[u].masuk;
    var k = unitMap[u].keluar;
    var net = m - k;
    unitRowsHtml +=
      "<tr>" +
        '<td data-label="Unit / Program"><strong>' + escapeHtml(u) + "</strong></td>" +
        '<td data-label="Pemasukan" class="text-green">' + formatRp(m) + "</td>" +
        '<td data-label="Pengeluaran" class="text-red">' + formatRp(k) + "</td>" +
        '<td data-label="Selisih (Netto)" class="' + (net >= 0 ? "text-green" : "text-red") + '"><strong>' + formatRp(net) + "</strong></td>" +
      "</tr>";
  });
  document.getElementById("unitTableBody").innerHTML = unitRowsHtml;
}

function getFilteredTransaksi() {
  var month = document.getElementById("filterTrxMonth").value;
  var unit = document.getElementById("filterTrxUnit").value;
  var jenis = document.getElementById("filterTrxJenis").value;
  var status = document.getElementById("filterTrxStatus").value;
  var q = document.getElementById("filterTrxSearch").value.trim().toLowerCase();

  return state.transaksi.slice().reverse().filter(function(t) {
    if (month && String(t.tanggal).slice(0, 7) !== month) return false;
    if (unit && t.unit !== unit) return false;
    if (jenis && t.jenis !== jenis) return false;
    if (status && t.status !== status) return false;
    if (q) {
      var hay = (t.kategori + " " + t.keterangan + " " + t.penerima + " " + t.diinput_oleh).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function renderRiwayat() {
  var rows = getFilteredTransaksi();
  var isBendahara = state.user.role === "bendahara";
  var html = "";
  var sumMasuk = 0;
  var sumKeluar = 0;

  var printMeta = document.getElementById("printReportMeta");
  if (printMeta) {
    var mVal = document.getElementById("filterTrxMonth").value || "Semua Bulan";
    var uVal = document.getElementById("filterTrxUnit").value || (isBendahara ? "Semua Unit" : state.user.unit);
    printMeta.textContent = "Unit: " + uVal + " | Periode: " + mVal;
  }

  rows.forEach(function(t) {
    var jenisClass = t.jenis === "Pemasukan" ? "badge-masuk" : (t.jenis === "Pengeluaran" ? "badge-keluar" : "badge-mutasi");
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
    if (t.jenis === "Pemasukan") alur = "Ke: <strong>" + escapeHtml(t.dompet_tujuan) + "</strong>";
    else if (t.jenis === "Pengeluaran") alur = "Dari: <strong>" + escapeHtml(t.dompet_sumber) + "</strong>";
    else alur = "<strong>" + formatRp(nom) + "</strong><br>" + escapeHtml(t.dompet_sumber) + " &rarr; " + escapeHtml(t.dompet_tujuan);

    var aksiHtml = "";
    if (isBendahara && t.status === "Pending") {
      aksiHtml += '<button class="btn btn-success-soft btn-sm" onclick="verifyTrx(\'' + escapeHtml(t.id) + '\', \'Disetujui\')" title="Setujui"><i class="fa-solid fa-check"></i></button> ';
      aksiHtml += '<button class="btn btn-outline btn-sm" onclick="verifyTrx(\'' + escapeHtml(t.id) + '\', \'Ditolak\')" title="Tolak"><i class="fa-solid fa-xmark"></i></button> ';
    }
    if (isBendahara || (t.status === "Pending" && t.diinput_oleh === state.user.nama)) {
      aksiHtml += '<button class="btn btn-danger btn-sm" onclick="deleteTrx(\'' + escapeHtml(t.id) + '\')" title="Hapus"><i class="fa-solid fa-trash"></i></button>';
    }

    var buktiLink = t.bukti_url
      ? '<div class="no-print" style="margin-top:4px;"><a href="' + escapeHtml(t.bukti_url) + '" target="_blank" rel="noopener">Lihat Nota</a></div>'
      : "";

    html +=
      "<tr>" +
        '<td data-label="Tanggal"><div>' + escapeHtml(t.tanggal) + '<div class="no-print" style="font-size:11px; color:var(--muted);">Oleh: ' + escapeHtml(t.diinput_oleh) + "</div></div></td>" +
        '<td data-label="Unit & Kategori"><div><strong>' + escapeHtml(t.unit) + "</strong><div>" + escapeHtml(t.kategori) + "</div></div></td>" +
        '<td data-label="Alur Kas" class="no-print"><div><span class="badge ' + jenisClass + '">' + escapeHtml(t.jenis) + '</span><div style="margin-top:4px;">' + alur + "</div></div></td>" +
        '<td data-label="Pemasukan">' + masukHtml + "</td>" +
        '<td data-label="Pengeluaran">' + keluarHtml + "</td>" +
        '<td data-label="Keterangan / Bukti"><div>' + (t.penerima ? "<div><em>" + escapeHtml(t.penerima) + "</em></div>" : "") + escapeHtml(t.keterangan) + buktiLink + "</div></td>" +
        '<td data-label="Status" class="no-print"><span class="badge ' + statusClass + '">' + escapeHtml(t.status) + "</span></td>" +
        '<td data-label="Aksi" class="no-print" style="white-space:nowrap;"><div>' + (aksiHtml || "-") + "</div></td>" +
      "</tr>";
  });

  document.getElementById("trxTableBody").innerHTML =
    html || '<tr><td colspan="8" style="text-align:center; color:var(--muted); padding:24px;">Tidak ada transaksi pada filter ini.</td></tr>';

  var footEl = document.getElementById("trxTableFoot");
  if (footEl) {
    if (!rows.length) {
      footEl.innerHTML = "";
    } else {
      var selisih = sumMasuk - sumKeluar;
      footEl.innerHTML =
        '<tr style="background:#f8fafc; font-weight:700;">' +
          '<td data-label="Ringkasan">TOTAL</td>' +
          '<td data-label="Catatan">Non-Ditolak</td>' +
          '<td class="no-print"></td>' +
          '<td data-label="Total Pemasukan" class="text-green">' + formatRp(sumMasuk) + "</td>" +
          '<td data-label="Total Pengeluaran" class="text-red">' + formatRp(sumKeluar) + "</td>" +
          '<td data-label="Selisih (Netto)" class="' + (selisih >= 0 ? "text-green" : "text-red") + '">Selisih: ' + formatRp(selisih) + "</td>" +
          '<td class="no-print"></td>' +
          '<td class="no-print"></td>' +
        "</tr>";
    }
  }
}

async function verifyTrx(id, status) {
  try {
    await apiCall("verifyTransaksi", { id: id, status: status });
    showToast("Transaksi " + status.toLowerCase() + ".");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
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

async function saveSaldoAwal(id) {
  var input = document.getElementById("saldoAwal-" + id);
  try {
    await apiCall("updateSaldoAwal", { id: id, saldo_awal: Number(input.value || 0) });
    showToast("Saldo awal diperbarui.");
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
}

function renderSettings() {
  var dHtml = "";
  state.dompet.forEach(function(d) {
    dHtml +=
      "<tr>" +
        '<td data-label="Nama Dompet"><strong>' + escapeHtml(d.nama_dompet) + "</strong></td>" +
        '<td data-label="Unit Terkait">' + escapeHtml(d.unit_terkait) + "</td>" +
        '<td data-label="Saldo Awal (Rp)" class="cell-stack"><input type="number" inputmode="numeric" id="saldoAwal-' + escapeHtml(d.id) + '" value="' + Number(d.saldo_awal || 0) + '"></td>' +
        '<td data-label="Simpan"><button class="btn btn-dark btn-sm" onclick="saveSaldoAwal(\'' + escapeHtml(d.id) + '\')">Simpan</button></td>' +
      "</tr>";
  });
  document.getElementById("dompetSettingBody").innerHTML = dHtml;

  var uHtml = "";
  state.users.forEach(function(u) {
    uHtml +=
      "<tr>" +
        '<td data-label="Nama">' + escapeHtml(u.nama) + "</td>" +
        '<td data-label="Username"><code>' + escapeHtml(u.username) + "</code></td>" +
        '<td data-label="Role">' + escapeHtml(u.role) + "</td>" +
        '<td data-label="Unit">' + escapeHtml(u.unit) + "</td>" +
        '<td data-label="Aktif">' + escapeHtml(u.aktif) + "</td>" +
      "</tr>";
  });
  document.getElementById("usersTableBody").innerHTML = uHtml;
}

function exportCSV() {
  var rows = getFilteredTransaksi();
  var header = ["Tanggal", "Unit", "Kategori", "Keterangan", "Pemasukan", "Pengeluaran", "Status"];
  var lines = [header.join(",")];
  var totIn = 0, totOut = 0;

  rows.forEach(function(t) {
    if (t.jenis === "Mutasi") return;
    var nom = Number(t.nominal || 0);
    var pMasuk = t.jenis === "Pemasukan" ? nom : 0;
    var pKeluar = t.jenis === "Pengeluaran" ? nom : 0;
    if (t.status !== "Ditolak") {
      totIn += pMasuk;
      totOut += pKeluar;
    }

    var ketFull = (t.penerima ? t.penerima + " - " : "") + (t.keterangan || "");
    var vals = [
      t.tanggal, t.unit, t.kategori, ketFull, pMasuk, pKeluar, t.status
    ].map(function(v) {
      return '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"';
    });
    lines.push(vals.join(","));
  });

  lines.push(['""', '""', '"TOTAL"', '"Selisih: ' + (totIn - totOut) + '"', totIn, totOut, '""'].join(","));

  var blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "laporan-keuangan-yayasan-" + todayISO() + ".csv";
  a.click();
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
  if (d.indexOf("kajian") !== -1 || d.indexOf("ustadz") !== -1 || d.indexOf("dakwah") !== -1) return "Kajian / Dakwah";
  if (d.indexOf("bensin") !== -1 || d.indexOf("bbm") !== -1 || d.indexOf("solar") !== -1 || d.indexOf("pickup") !== -1) return "BBM & Transport";
  if (d.indexOf("segel") !== -1 || d.indexOf("tutup") !== -1 || d.indexOf("galon") !== -1) return "Perlengkapan Galon";
  if (d.indexOf("lab") !== -1 || d.indexOf("uji") !== -1) return "Uji Lab & Kualitas";
  if (d.indexOf("listrik") !== -1 || d.indexOf("token") !== -1 || d.indexOf("pam") !== -1 || d.indexOf("pdam") !== -1) return "Listrik & Air";
  if (d.indexOf("soklin") !== -1 || d.indexOf("sabun") !== -1 || d.indexOf("bersih") !== -1) return "Kebersihan & Perawatan";
  if (d.indexOf("snack") !== -1 || d.indexOf("minum") !== -1 || d.indexOf("makan") !== -1 || d.indexOf("konsumsi") !== -1) return "Konsumsi & Perawatan";
  return "Operasional Unit";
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
  document.getElementById("waPreviewCount").textContent = rows.length;

  var totIn = 0;
  var totOut = 0;
  var html = "";

  rows.forEach(function(r, idx) {
    if (r.jenis === "Pemasukan") totIn += Number(r.nominal || 0);
    else if (r.jenis === "Pengeluaran") totOut += Number(r.nominal || 0);

    html +=
      "<tr>" +
        '<td data-label="Tanggal" class="cell-stack"><input type="date" value="' + escapeHtml(r.tanggal) + '" onchange="updateWaRow(' + idx + ', \'tanggal\', this.value)"></td>' +
        '<td data-label="Jenis" class="cell-stack"><select onchange="updateWaRow(' + idx + ', \'jenis\', this.value)">' +
          '<option value="Pemasukan"' + (r.jenis === "Pemasukan" ? " selected" : "") + ">Pemasukan</option>" +
          '<option value="Pengeluaran"' + (r.jenis === "Pengeluaran" ? " selected" : "") + ">Pengeluaran</option>" +
        "</select></td>" +
        '<td data-label="Kategori" class="cell-stack"><input type="text" value="' + escapeHtml(r.kategori) + '" onchange="updateWaRow(' + idx + ', \'kategori\', this.value)"></td>' +
        '<td data-label="Nominal (Rp)" class="cell-stack"><input type="number" inputmode="numeric" min="1" value="' + Number(r.nominal || 0) + '" onchange="updateWaRow(' + idx + ', \'nominal\', Number(this.value))"></td>' +
        '<td data-label="Keterangan" class="cell-stack"><input type="text" value="' + escapeHtml(r.keterangan) + '" onchange="updateWaRow(' + idx + ', \'keterangan\', this.value)"></td>' +
        '<td data-label="Hapus"><button type="button" class="btn btn-danger btn-sm" onclick="removeWaRow(' + idx + ')"><i class="fa-solid fa-trash"></i> Hapus</button></td>' +
      "</tr>";
  });

  var netto = totIn - totOut;
  document.getElementById("waPreviewBody").innerHTML = html;
  document.getElementById("waNettoLabel").textContent = formatRp(Math.max(netto, 0));

  var autoMutasiWrap = document.getElementById("waAutoMutasi").parentElement;
  autoMutasiWrap.classList.toggle("hidden", netto <= 0 || document.getElementById("waDompet").value === "Rekening Yayasan");

  document.getElementById("waPreviewSummary").innerHTML =
    '<div class="stat-card"><div class="stat-label">Total Pemasukan</div><div class="stat-value text-green">' + formatRp(totIn) + "</div></div>" +
    '<div class="stat-card"><div class="stat-label">Total Pengeluaran</div><div class="stat-value text-red">' + formatRp(totOut) + "</div></div>" +
    '<div class="stat-card"><div class="stat-label">Selisih (Saldo Bersih)</div><div class="stat-value ' + (netto >= 0 ? "text-blue" : "text-red") + '">' + formatRp(netto) + "</div></div>";
}

function updateWaRow(idx, field, val) {
  if (!state.waParsedRows[idx]) return;
  state.waParsedRows[idx][field] = val;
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
  document.getElementById("waImportText").value = "";
  state.waParsedRows = [];
  document.getElementById("waPreviewCard").classList.add("hidden");
}

async function submitWaBatch() {
  if (!state.waParsedRows.length) return;
  var unit = document.getElementById("waUnit").value;
  var dompet = document.getElementById("waDompet").value;
  var autoMutasi = document.getElementById("waAutoMutasi").checked;

  var items = state.waParsedRows.map(function(r) {
    return {
      tanggal: r.tanggal,
      jenis: r.jenis,
      unit: unit,
      kategori: r.kategori,
      dompet_sumber: r.jenis === "Pengeluaran" ? dompet : "",
      dompet_tujuan: r.jenis === "Pemasukan" ? dompet : "",
      nominal: Number(r.nominal || 0),
      keterangan: r.keterangan,
      penerima: ""
    };
  });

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
    var res = await apiCall("addBatchTransaksi", { items: items });
    showToast("Berhasil menyimpan " + res.count + " transaksi (" + res.status + ").");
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

function setDepotMode(mode) {
  document.getElementById("posModeJual").classList.toggle("active", mode === "jual");
  document.getElementById("posModeKeluar").classList.toggle("active", mode === "keluar");
  document.getElementById("posModeSetor").classList.toggle("active", mode === "setor");
  document.getElementById("depotPaneJual").classList.toggle("hidden", mode !== "jual");
  document.getElementById("depotPaneKeluar").classList.toggle("hidden", mode !== "keluar");
  document.getElementById("depotPaneSetor").classList.toggle("hidden", mode !== "setor");
}

function renderDepotSection() {
  var today = todayISO();
  var expDateEl = document.getElementById("depotExpTanggal");
  if (expDateEl && !expDateEl.value) expDateEl.value = today;
  var waDateEl = document.getElementById("depotWaDate");
  if (waDateEl && !waDateEl.value) waDateEl.value = today;
  var waMonthEl = document.getElementById("depotWaMonth");
  if (waMonthEl && !waMonthEl.value) waMonthEl.value = currentMonthISO();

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
    '<div class="stat-card">' +
      '<div class="stat-label">Masuk Hari Ini</div>' +
      '<div class="stat-value text-green">' + formatRp(masukToday) + "</div>" +
      '<div class="stat-sub">' + (pendingToday ? pendingToday + " belum verifikasi" : "Hari " + today) + "</div>" +
    "</div>" +
    '<div class="stat-card">' +
      '<div class="stat-label">Keluar Hari Ini</div>' +
      '<div class="stat-value text-red">' + formatRp(keluarToday) + "</div>" +
      '<div class="stat-sub">Belanja operasional</div>' +
    "</div>" +
    '<div class="stat-card">' +
      '<div class="stat-label">Kas Tunai Depot</div>' +
      '<div class="stat-value text-blue">' + formatRp(saldoKasLaci) + "</div>" +
      '<div class="stat-sub">Sah: ' + formatRp(saldoKasResmi) + "</div>" +
    "</div>";

  var setorInput = document.getElementById("depotSetorNominal");
  if (setorInput && (!setorInput.value || Number(setorInput.value) === 0) && saldoKasLaci > 0) {
    setorInput.value = saldoKasLaci;
  }

  renderDepotProducts();
  renderDepotCart();
}

function renderDepotProducts() {
  var html = "";
  DEPOT_PRODUCTS.forEach(function(p) {
    var qty = state.depotCart[p.id] ? state.depotCart[p.id].qty : 0;
    html +=
      '<button type="button" class="pos-item' + (qty > 0 ? " has-qty" : "") + '" onclick="addDepotItem(\'' + p.id + '\')">' +
        (qty > 0 ? '<span class="pos-item-badge">' + qty + "x</span>" : "") +
        '<div class="pos-item-icon"><i class="fa-solid ' + p.icon + '"></i></div>' +
        '<div class="pos-item-name">' + escapeHtml(p.name) + "</div>" +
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

function updateDepotItemPrice(prodId, newPrice) {
  if (!state.depotCart[prodId]) return;
  state.depotCart[prodId].price = Math.max(0, Number(newPrice || 0));
  renderDepotCart();
}

function clearDepotCart() {
  state.depotCart = {};
  document.getElementById("depotTip").value = 0;
  document.getElementById("depotBuyer").value = "";
  renderDepotProducts();
  renderDepotCart();
}

function renderDepotCart() {
  var keys = Object.keys(state.depotCart);
  var listEl = document.getElementById("depotCartList");
  var tip = Math.max(0, Number(document.getElementById("depotTip").value || 0));

  if (!keys.length) {
    listEl.innerHTML = '<div style="color:var(--muted);">Ketuk produk air di atas untuk mulai mencatat penjualan.</div>';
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
          '<strong>' + escapeHtml(prod.name) + "</strong>" +
          '<div style="font-size:12px; color:var(--muted);">' + formatRp(item.price) + " &times; " + item.qty + " = <strong>" + formatRp(lineSum) + "</strong></div>" +
        "</div>" +
        '<div class="pos-qty-ctrl">' +
          '<button type="button" class="pos-qty-btn" onclick="changeDepotQty(\'' + k + '\', -1)">-</button>' +
          '<span style="min-width:24px; text-align:center; font-weight:700;">' + item.qty + "</span>" +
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
    btn.innerHTML = '<i class="fa-solid fa-check-circle"></i> Simpan Penjualan';
  }
}

function pickDepotExpenseCat(btnEl, cat, defaultKet) {
  document.querySelectorAll("#depotExpenseChips .pos-chip").forEach(function(c) {
    c.classList.remove("active");
  });
  btnEl.classList.add("active");
  document.getElementById("depotExpKategori").value = cat;
  if (defaultKet) {
    document.getElementById("depotExpKet").value = defaultKet;
  }
}

function previewDepotBukti(input) {
  var file = input.files && input.files[0];
  if (!file) {
    state.depotExpBuktiBase64 = "";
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
      canvas.getContext("2d").drawImage(tempImg, 0, 0, canvas.width, canvas.height);
      state.depotExpBuktiBase64 = canvas.toDataURL("image/jpeg", 0.72);
    };
    tempImg.src = ev.target.result;
  };
  reader.readAsDataURL(file);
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
        dompet_sumber: "Kas Tunai Depot",
        dompet_tujuan: "",
        nominal: Number(document.getElementById("depotExpNominal").value),
        keterangan: document.getElementById("depotExpKet").value.trim(),
        penerima: "",
        bukti_base64: state.depotExpBuktiBase64
      }
    });
    showToast("Pengeluaran Depot tersimpan!");
    document.getElementById("depotExpNominal").value = "";
    document.getElementById("depotExpBukti").value = "";
    state.depotExpBuktiBase64 = "";
    await loadDashboard();
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-save"></i> Simpan Pengeluaran Depot';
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

  var inPersonal = 0, inAgen = 0, inJerigen = 0, inLain = 0;
  var outList = [];
  var totalOut = 0;

  trx.forEach(function(t) {
    var nom = Number(t.nominal || 0);
    if (t.jenis === "Pemasukan") {
      var kat = String(t.kategori || "").toLowerCase();
      if (kat.indexOf("personal") !== -1) inPersonal += nom;
      else if (kat.indexOf("agen") !== -1) inAgen += nom;
      else if (kat.indexOf("jerigen") !== -1) inJerigen += nom;
      else inLain += nom;
    } else if (t.jenis === "Pengeluaran") {
      totalOut += nom;
      var dParts = String(t.tanggal).split("-");
      var tglShort = dParts.length === 3 ? Number(dParts[2]) + "/" + Number(dParts[1]) + "/" + dParts[0].slice(2) : t.tanggal;
      outList.push("- *" + tglShort + "* " + t.keterangan + " Rp." + nom.toLocaleString("id-ID"));
    }
  });

  var totalIn = inPersonal + inAgen + inJerigen + inLain;
  var saldo = totalIn - totalOut;

  var lines = [
    "*Monthly Report*",
    "*_Ash Shalihin Water_*",
    "Bulan: " + labelBulan,
    "",
    "💰 *Cash In :*",
    "*Personal : Rp." + inPersonal.toLocaleString("id-ID") + ",00*",
    "*Agen : Rp." + inAgen.toLocaleString("id-ID") + ",00*",
    "*Jerigen : Rp." + inJerigen.toLocaleString("id-ID") + ",00*"
  ];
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
    lines.push("- Belum ada pengeluaran bulan ini");
  }

  var outText = lines.join("\n");
  var outArea = document.getElementById("depotWaOutput");
  outArea.value = outText;
  outArea.classList.remove("hidden");

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(outText).then(function() {
      showToast("Laporan WA berhasil disalin! Tinggal paste ke grup WA.");
    }).catch(function() {
      showToast("Laporan siap disalin di kotak bawah.");
    });
  } else {
    showToast("Laporan siap disalin di kotak bawah.");
  }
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

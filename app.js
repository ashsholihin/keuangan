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
  buktiBase64: ""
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
    state.transaksi = data.transaksi || [];
    state.penerima = data.penerima || [];
    state.users = data.users || [];
    state.units = data.units || [];

    document.getElementById("authScreen").classList.add("hidden");
    document.getElementById("appScreen").classList.remove("hidden");
    document.getElementById("userBadge").textContent =
      state.user.nama + " (" + (state.user.role === "bendahara" ? "Bendahara Umum" : "PJ " + state.user.unit) + ")";

    var isBendahara = state.user.role === "bendahara";
    document.querySelectorAll(".bendahara-only").forEach(function(el) {
      el.classList.toggle("hidden", !isBendahara);
    });
    document.getElementById("pjPendingHint").classList.toggle("hidden", isBendahara);

    populateSelects();
    renderAll();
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
        "<td><strong>" + escapeHtml(d.nama_dompet) + "</strong></td>" +
        "<td>" + escapeHtml(d.unit_terkait) + "</td>" +
        "<td>" + formatRp(awal) + "</td>" +
        '<td class="text-green">' + formatRp(masuk) + "</td>" +
        '<td class="text-red">' + formatRp(keluar) + "</td>" +
        "<td><strong>" + formatRp(akhir) + "</strong></td>" +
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
        "<td><strong>" + escapeHtml(u) + "</strong></td>" +
        '<td class="text-green">' + formatRp(m) + "</td>" +
        '<td class="text-red">' + formatRp(k) + "</td>" +
        '<td class="' + (net >= 0 ? "text-green" : "text-red") + '"><strong>' + formatRp(net) + "</strong></td>" +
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

  rows.forEach(function(t) {
    var jenisClass = t.jenis === "Pemasukan" ? "badge-masuk" : (t.jenis === "Pengeluaran" ? "badge-keluar" : "badge-mutasi");
    var statusClass = t.status === "Disetujui" ? "badge-ok" : (t.status === "Pending" ? "badge-pending" : "badge-tolak");

    var alur = "";
    if (t.jenis === "Pemasukan") alur = "Ke: <strong>" + escapeHtml(t.dompet_tujuan) + "</strong>";
    else if (t.jenis === "Pengeluaran") alur = "Dari: <strong>" + escapeHtml(t.dompet_sumber) + "</strong>";
    else alur = escapeHtml(t.dompet_sumber) + " &rarr; " + escapeHtml(t.dompet_tujuan);

    var aksiHtml = "";
    if (isBendahara && t.status === "Pending") {
      aksiHtml += '<button class="btn btn-success-soft btn-sm" onclick="verifyTrx(\'' + escapeHtml(t.id) + '\', \'Disetujui\')" title="Setujui"><i class="fa-solid fa-check"></i></button> ';
      aksiHtml += '<button class="btn btn-outline btn-sm" onclick="verifyTrx(\'' + escapeHtml(t.id) + '\', \'Ditolak\')" title="Tolak"><i class="fa-solid fa-xmark"></i></button> ';
    }
    if (isBendahara || (t.status === "Pending" && t.diinput_oleh === state.user.nama)) {
      aksiHtml += '<button class="btn btn-danger btn-sm" onclick="deleteTrx(\'' + escapeHtml(t.id) + '\')" title="Hapus"><i class="fa-solid fa-trash"></i></button>';
    }

    var buktiLink = t.bukti_url
      ? '<div style="margin-top:4px;"><a href="' + escapeHtml(t.bukti_url) + '" target="_blank" rel="noopener">Lihat Nota</a></div>'
      : "";

    html +=
      "<tr>" +
        "<td>" + escapeHtml(t.tanggal) + '<div style="font-size:11px; color:var(--muted);">Oleh: ' + escapeHtml(t.diinput_oleh) + "</div></td>" +
        "<td><strong>" + escapeHtml(t.unit) + "</strong><div>" + escapeHtml(t.kategori) + "</div></td>" +
        '<td><span class="badge ' + jenisClass + '">' + escapeHtml(t.jenis) + '</span><div style="margin-top:4px;">' + alur + "</div></td>" +
        "<td><strong>" + formatRp(t.nominal) + "</strong></td>" +
        "<td>" + (t.penerima ? "<div><em>" + escapeHtml(t.penerima) + "</em></div>" : "") + escapeHtml(t.keterangan) + buktiLink + "</td>" +
        '<td><span class="badge ' + statusClass + '">' + escapeHtml(t.status) + "</span></td>" +
        '<td class="no-print" style="white-space:nowrap;">' + (aksiHtml || "-") + "</td>" +
      "</tr>";
  });

  document.getElementById("trxTableBody").innerHTML =
    html || '<tr><td colspan="7" style="text-align:center; color:var(--muted); padding:24px;">Tidak ada transaksi pada filter ini.</td></tr>';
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
        "<td>" + escapeHtml(p.program) + "</td>" +
        "<td><strong>" + escapeHtml(p.nama) + "</strong></td>" +
        "<td>" + escapeHtml(p.keterangan) + "</td>" +
        "<td>" + formatRp(p.nominal_rutin) + "</td>" +
        '<td>' + (sudahSalur ? '<span class="badge badge-ok">Sudah Disalurkan</span>' : '<span class="badge badge-pending">Belum Bulan Ini</span>') + "</td>" +
        "<td>" + escapeHtml(p.aktif) + "</td>" +
        '<td><button class="btn btn-outline btn-sm" onclick="togglePenerima(\'' + escapeHtml(p.id) + '\')">Ubah Aktif</button></td>' +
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
        "<td><strong>" + escapeHtml(d.nama_dompet) + "</strong></td>" +
        "<td>" + escapeHtml(d.unit_terkait) + "</td>" +
        '<td><input type="number" id="saldoAwal-' + escapeHtml(d.id) + '" value="' + Number(d.saldo_awal || 0) + '"></td>' +
        '<td><button class="btn btn-dark btn-sm" onclick="saveSaldoAwal(\'' + escapeHtml(d.id) + '\')">Simpan</button></td>' +
      "</tr>";
  });
  document.getElementById("dompetSettingBody").innerHTML = dHtml;

  var uHtml = "";
  state.users.forEach(function(u) {
    uHtml +=
      "<tr>" +
        "<td>" + escapeHtml(u.nama) + "</td>" +
        "<td><code>" + escapeHtml(u.username) + "</code></td>" +
        "<td>" + escapeHtml(u.role) + "</td>" +
        "<td>" + escapeHtml(u.unit) + "</td>" +
        "<td>" + escapeHtml(u.aktif) + "</td>" +
      "</tr>";
  });
  document.getElementById("usersTableBody").innerHTML = uHtml;
}

function exportCSV() {
  var rows = getFilteredTransaksi();
  var header = ["ID", "Tanggal", "Jenis", "Unit", "Kategori", "Dompet Sumber", "Dompet Tujuan", "Nominal", "Penerima", "Keterangan", "Status", "Diinput Oleh", "Bukti URL"];
  var lines = [header.join(",")];

  rows.forEach(function(t) {
    var vals = [
      t.id, t.tanggal, t.jenis, t.unit, t.kategori,
      t.dompet_sumber, t.dompet_tujuan, t.nominal,
      t.penerima, t.keterangan, t.status, t.diinput_oleh, t.bukti_url
    ].map(function(v) {
      return '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"';
    });
    lines.push(vals.join(","));
  });

  var blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "rekap-keuangan-yayasan-" + todayISO() + ".csv";
  a.click();
}

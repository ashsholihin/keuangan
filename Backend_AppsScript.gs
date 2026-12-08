/**
 * Backend Sistem Keuangan Yayasan (Google Apps Script + Google Sheets + Google Drive)
 *
 * Cara pakai:
 * 1. Buat Google Sheets baru.
 * 2. Buka menu Extensions > Apps Script, tempel seluruh kode ini.
 * 3. Jalankan fungsi `setupSpreadsheet()` satu kali untuk membuat semua tab & rumus awal.
 * 4. Klik Deploy > New deployment > Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Salin Web App URL ke file `config.js`.
 */

var SHEET_USERS = "Users";
var SHEET_DOMPET = "Dompet";
var SHEET_TRANSAKSI = "Transaksi";
var SHEET_PENERIMA = "Penerima_Bantuan";
var SHEET_REKAP = "Rekap_Otomatis";
var SHEET_AMBULANCE = "Log_Ambulance";
var SHEET_KM_AMBULANCE = "Km_Ambulance";
var SHEET_LOG_AKTIVITAS = "Log_Aktivitas";
var DRIVE_FOLDER_NAME = "Bukti_Keuangan_Yayasan";

var DEFAULT_UNITS = [
  "Donasi Umum",
  "PDAM Masjid",
  "Depot Air",
  "PAUD",
  "TPQ",
  "Rumah Tahfidz",
  "Ambulance",
  "Fakir Miskin",
  "Beasiswa Mahasiswa"
];

var DEFAULT_CATEGORIES = [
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

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Inisialisasi seluruh sheet, data awal, dan tab rekap otomatis.
 * Boleh dijalankan manual dari editor Apps Script maupun otomatis saat request pertama.
 */
function setupSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. Sheet Users
  var sUsers = ss.getSheetByName(SHEET_USERS);
  if (!sUsers) {
    sUsers = ss.insertSheet(SHEET_USERS);
    sUsers.appendRow(["id", "nama", "username", "pin", "role", "unit", "aktif"]);
    sUsers.appendRow(["USR-01", "Bendahara Umum", "bendahara", "123456", "bendahara", "SEMUA", "YA"]);
    sUsers.appendRow(["USR-02", "PJ PAUD", "paud", "123456", "pj", "PAUD", "YA"]);
    sUsers.appendRow(["USR-03", "PJ TPQ", "tpq", "123456", "pj", "TPQ", "YA"]);
    sUsers.appendRow(["USR-04", "PJ Depot Air", "depot", "123456", "pj", "Depot Air", "YA"]);
    sUsers.appendRow(["USR-05", "PJ PDAM Masjid", "pdam", "123456", "pj", "PDAM Masjid", "YA"]);
    sUsers.appendRow(["USR-06", "PJ Ambulance", "ambulance", "123456", "pj", "Ambulance", "YA"]);
    sUsers.appendRow(["USR-07", "PJ Rumah Tahfidz", "tahfidz", "123456", "pj", "Rumah Tahfidz", "YA"]);
    formatHeader(sUsers, 7);
  }

  // 2. Sheet Dompet
  var sDompet = ss.getSheetByName(SHEET_DOMPET);
  if (!sDompet) {
    sDompet = ss.insertSheet(SHEET_DOMPET);
    sDompet.appendRow(["id", "nama_dompet", "unit_terkait", "saldo_awal"]);
    sDompet.appendRow(["DOM-01", "Rekening Yayasan", "Pusat", 0]);
    sDompet.appendRow(["DOM-02", "Rekening Kesehatan", "Ambulance", 0]);
    sDompet.appendRow(["DOM-03", "Kas Tunai PAUD", "PAUD", 0]);
    sDompet.appendRow(["DOM-04", "Kas Tunai TPQ", "TPQ", 0]);
    sDompet.appendRow(["DOM-05", "Kas Tunai Depot", "Depot Air", 0]);
    sDompet.appendRow(["DOM-06", "Kas Tunai PDAM", "PDAM Masjid", 0]);
    sDompet.appendRow(["DOM-07", "Kas Tunai Ambulance", "Ambulance", 0]);
    sDompet.appendRow(["DOM-08", "Kas Tunai Rumah Tahfidz", "Rumah Tahfidz", 0]);
    formatHeader(sDompet, 4);
  }

  // 3. Sheet Transaksi
  var sTrx = ss.getSheetByName(SHEET_TRANSAKSI);
  if (!sTrx) {
    sTrx = ss.insertSheet(SHEET_TRANSAKSI);
    sTrx.appendRow([
      "id",
      "waktu_input",
      "tanggal",
      "jenis",
      "unit",
      "kategori",
      "dompet_sumber",
      "dompet_tujuan",
      "nominal",
      "keterangan",
      "penerima",
      "bukti_url",
      "status",
      "diinput_oleh",
      "diverifikasi_oleh"
    ]);
    formatHeader(sTrx, 15);
  }

  // 4. Sheet Penerima_Bantuan (Beasiswa & Fakir Miskin)
  var sPen = ss.getSheetByName(SHEET_PENERIMA);
  if (!sPen) {
    sPen = ss.insertSheet(SHEET_PENERIMA);
    sPen.appendRow(["id", "program", "nama", "keterangan", "nominal_rutin", "aktif"]);
    sPen.appendRow(["PEN-01", "Beasiswa Mahasiswa", "Contoh: Ahmad Fauzi", "Semester 4 - Teknik", 500000, "YA"]);
    sPen.appendRow(["PEN-02", "Fakir Miskin", "Contoh: Ibu Siti", "Warga RT 02", 300000, "YA"]);
    formatHeader(sPen, 6);
  }

  // 5. Sheet Log_Ambulance, Km_Ambulance, & Log_Aktivitas
  ensureAmbulanceSheet(ss);
  ensureKmAmbulanceSheet(ss);
  ensureLogAktivitasSheet(ss);

  // 6. Sheet Rekap_Otomatis (dinamis mengikuti jumlah dompet)
  rebuildRekapSheet(ss);

  // 7. Sheet/Tab terpisah untuk masing-masing Unit (sinkron otomatis dari tab Transaksi)
  for (var idx = 0; idx < DEFAULT_UNITS.length; idx++) {
    ensureUnitSheet(ss, DEFAULT_UNITS[idx]);
  }
}

/**
 * Jalankan fungsi ini 1x dari editor Apps Script lalu klik Review Permissions -> Allow
 * agar Web App mendapat izin UrlFetchApp (akses Gemini AI). Setelah sukses, wajib Deploy New Version.
 */
function izinkanAksesAi() {
  var res = UrlFetchApp.fetch("https://generativelanguage.googleapis.com/", { muteHttpExceptions: true });
  Logger.log("Izin eksternal aktif. Status HTTP: " + res.getResponseCode());
}

function ensureAmbulanceSheet(ss) {
  var sAmb = ss.getSheetByName(SHEET_AMBULANCE);
  if (!sAmb) {
    sAmb = ss.insertSheet(SHEET_AMBULANCE);
    sAmb.appendRow([
      "id",
      "waktu_input",
      "tanggal",
      "jenis_giat",
      "asal",
      "tujuan",
      "pasien",
      "alamat",
      "keterangan",
      "diinput_oleh",
      "foto_url"
    ]);
    formatHeader(sAmb, 11);
  } else if (sAmb.getLastColumn() < 11 || String(sAmb.getRange(1, 11).getValue()).trim() !== "foto_url") {
    sAmb.getRange(1, 11).setValue("foto_url").setBackground("#0f172a").setFontColor("#ffffff").setFontWeight("bold");
  }
  return sAmb;
}

function ensureKmAmbulanceSheet(ss) {
  var sKm = ss.getSheetByName(SHEET_KM_AMBULANCE);
  if (!sKm) {
    sKm = ss.insertSheet(SHEET_KM_AMBULANCE);
    sKm.appendRow([
      "id",
      "waktu_input",
      "bulan",
      "km_awal",
      "km_akhir",
      "total_km",
      "catatan",
      "diinput_oleh"
    ]);
    formatHeader(sKm, 8);
  }
  return sKm;
}

function ensureLogAktivitasSheet(ss) {
  var sLog = ss.getSheetByName(SHEET_LOG_AKTIVITAS);
  if (!sLog) {
    sLog = ss.insertSheet(SHEET_LOG_AKTIVITAS);
    sLog.appendRow([
      "id",
      "waktu",
      "username",
      "nama_user",
      "role",
      "unit",
      "aksi",
      "target_id",
      "ringkasan",
      "detail"
    ]);
    formatHeader(sLog, 10);
  }
  return sLog;
}

function formatRupiahAudit(val) {
  var n = Math.round(Number(val || 0));
  return "Rp " + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function formatTrxAuditText(t) {
  var domInfo = t.jenis === "Mutasi"
    ? ((t.dompet_sumber || "-") + " -> " + (t.dompet_tujuan || "-"))
    : (t.jenis === "Pemasukan" ? (t.dompet_tujuan || "-") : (t.dompet_sumber || "-"));
  return [
    t.tanggal || "-",
    t.jenis || "-",
    t.unit || "-",
    formatRupiahAudit(t.nominal),
    t.kategori || "-",
    domInfo,
    t.keterangan || "-"
  ].join(" | ");
}

function appendActivityLog(ss, authUser, aksi, unit, targetId, ringkasan, detail) {
  try {
    var sheetSs = ss || SpreadsheetApp.getActiveSpreadsheet();
    var sLog = ensureLogAktivitasSheet(sheetSs);
    var tz = sheetSs.getSpreadsheetTimeZone();
    var now = new Date();
    var waktu = Utilities.formatDate(now, tz, "yyyy-MM-dd HH:mm:ss");
    var logId = "LOG-" + Utilities.formatDate(now, tz, "yyyyMMddHHmmss") + "-" + Math.floor(100 + Math.random() * 900);
    var nextRow = sLog.getLastRow() + 1;
    sLog.getRange(nextRow, 2).setNumberFormat("@");
    sLog.getRange(nextRow, 1, 1, 10).setValues([[
      logId,
      waktu,
      authUser ? (authUser.username || "") : "",
      authUser ? (authUser.nama || "") : "",
      authUser ? (authUser.role || "") : "",
      unit || (authUser ? (authUser.unit || "") : ""),
      aksi || "",
      targetId || "",
      ringkasan || "",
      detail || ""
    ]]);
  } catch (err) {
    Logger.log("Log aktivitas gagal: " + err.message);
  }
}

function rebuildRekapSheet(ss) {
  var sDompet = ss.getSheetByName(SHEET_DOMPET);
  var domCount = sDompet ? Math.max(sDompet.getLastRow() - 1, 1) : 6;
  var sRekap = ss.getSheetByName(SHEET_REKAP);
  if (!sRekap) {
    sRekap = ss.insertSheet(SHEET_REKAP);
  } else {
    sRekap.clear();
  }

  sRekap.getRange("A1").setValue("REKAP SALDO DOMPET / KAS (TRANSAKSI DISETUJUI)");
  sRekap.getRange("A1").setFontWeight("bold").setFontSize(12);
  sRekap.getRange("A3:F3").setValues([[
    "Nama Dompet", "Unit Terkait", "Saldo Awal", "Total Masuk", "Total Keluar", "Saldo Akhir"
  ]]);
  formatHeaderRow(sRekap, 3, 6);

  for (var i = 0; i < domCount; i++) {
    var r = 4 + i;
    var domRow = 2 + i;
    sRekap.getRange(r, 1).setFormula("=Dompet!B" + domRow);
    sRekap.getRange(r, 2).setFormula("=Dompet!C" + domRow);
    sRekap.getRange(r, 3).setFormula("=Dompet!D" + domRow);
    sRekap.getRange(r, 4).setFormula('=SUMIFS(Transaksi!$I:$I, Transaksi!$H:$H, A' + r + ', Transaksi!$M:$M, "Disetujui")');
    sRekap.getRange(r, 5).setFormula('=SUMIFS(Transaksi!$I:$I, Transaksi!$G:$G, A' + r + ', Transaksi!$M:$M, "Disetujui")');
    sRekap.getRange(r, 6).setFormula("=C" + r + "+D" + r + "-E" + r);
  }
  var totalDomRow = 4 + domCount;
  sRekap.getRange(totalDomRow, 1).setValue("TOTAL SALDO YAYASAN").setFontWeight("bold");
  sRekap.getRange(totalDomRow, 6).setFormula("=SUM(F4:F" + (totalDomRow - 1) + ")").setFontWeight("bold");
  sRekap.getRange(4, 3, domCount + 1, 4).setNumberFormat("#,##0");

  // Rekap per Unit / Program
  var unitStart = totalDomRow + 3;
  sRekap.getRange(unitStart, 1).setValue("REKAP ARUS KAS PER UNIT / PROGRAM (NON-MUTASI, DISETUJUI)");
  sRekap.getRange(unitStart, 1).setFontWeight("bold").setFontSize(12);
  var unitHdrRow = unitStart + 2;
  sRekap.getRange(unitHdrRow, 1, 1, 4).setValues([[
    "Unit / Program", "Pemasukan", "Pengeluaran", "Selisih (Netto)"
  ]]);
  formatHeaderRow(sRekap, unitHdrRow, 4);

  for (var u = 0; u < DEFAULT_UNITS.length; u++) {
    var ur = unitHdrRow + 1 + u;
    sRekap.getRange(ur, 1).setValue(DEFAULT_UNITS[u]);
    sRekap.getRange(ur, 2).setFormula('=SUMIFS(Transaksi!$I:$I, Transaksi!$E:$E, A' + ur + ', Transaksi!$D:$D, "Pemasukan", Transaksi!$M:$M, "Disetujui")');
    sRekap.getRange(ur, 3).setFormula('=SUMIFS(Transaksi!$I:$I, Transaksi!$E:$E, A' + ur + ', Transaksi!$D:$D, "Pengeluaran", Transaksi!$M:$M, "Disetujui")');
    sRekap.getRange(ur, 4).setFormula("=B" + ur + "-C" + ur);
  }
  var totalUnitRow = unitHdrRow + 1 + DEFAULT_UNITS.length;
  sRekap.getRange(totalUnitRow, 1).setValue("TOTAL").setFontWeight("bold");
  sRekap.getRange(totalUnitRow, 2).setFormula("=SUM(B" + (unitHdrRow + 1) + ":B" + (totalUnitRow - 1) + ")").setFontWeight("bold");
  sRekap.getRange(totalUnitRow, 3).setFormula("=SUM(C" + (unitHdrRow + 1) + ":C" + (totalUnitRow - 1) + ")").setFontWeight("bold");
  sRekap.getRange(totalUnitRow, 4).setFormula("=SUM(D" + (unitHdrRow + 1) + ":D" + (totalUnitRow - 1) + ")").setFontWeight("bold");
  sRekap.getRange(unitHdrRow + 1, 2, DEFAULT_UNITS.length + 1, 3).setNumberFormat("#,##0");

  // Rekap Pengeluaran per Kategori Baku
  var catStart = totalUnitRow + 3;
  sRekap.getRange(catStart, 1).setValue("REKAP PENGELUARAN PER KATEGORI (DISETUJUI)");
  sRekap.getRange(catStart, 1).setFontWeight("bold").setFontSize(12);
  var catHdrRow = catStart + 2;
  sRekap.getRange(catHdrRow, 1, 1, 2).setValues([["Kategori Biaya", "Total Pengeluaran"]]);
  formatHeaderRow(sRekap, catHdrRow, 2);

  for (var c = 0; c < DEFAULT_CATEGORIES.length; c++) {
    var cr = catHdrRow + 1 + c;
    sRekap.getRange(cr, 1).setValue(DEFAULT_CATEGORIES[c]);
    sRekap.getRange(cr, 2).setFormula('=SUMIFS(Transaksi!$I:$I, Transaksi!$F:$F, A' + cr + ', Transaksi!$D:$D, "Pengeluaran", Transaksi!$M:$M, "Disetujui")');
  }
  var totalCatRow = catHdrRow + 1 + DEFAULT_CATEGORIES.length;
  sRekap.getRange(totalCatRow, 1).setValue("TOTAL PENGELUARAN TERKATEGORI").setFontWeight("bold");
  sRekap.getRange(totalCatRow, 2).setFormula("=SUM(B" + (catHdrRow + 1) + ":B" + (totalCatRow - 1) + ")").setFontWeight("bold");
  sRekap.getRange(catHdrRow + 1, 2, DEFAULT_CATEGORIES.length + 1, 1).setNumberFormat("#,##0");

  sRekap.autoResizeColumns(1, 6);
}

function ensureUnitSheet(ss, unitName) {
  if (!unitName) return;
  var sUnit = ss.getSheetByName(unitName);
  if (!sUnit) {
    sUnit = ss.insertSheet(unitName);
  } else {
    sUnit.clear();
  }

  sUnit.getRange("A1").setValue("LAPORAN KEUANGAN UNIT: " + String(unitName).toUpperCase());
  sUnit.getRange("A1").setFontWeight("bold").setFontSize(12);

  sUnit.getRange("A2").setValue("Pemasukan (Disetujui)").setFontWeight("bold");
  sUnit.getRange("B2").setFormula('=SUMIFS(Transaksi!$I:$I, Transaksi!$E:$E, "' + unitName + '", Transaksi!$D:$D, "Pemasukan", Transaksi!$M:$M, "Disetujui")');
  sUnit.getRange("C2").setValue("Pengeluaran (Disetujui)").setFontWeight("bold");
  sUnit.getRange("D2").setFormula('=SUMIFS(Transaksi!$I:$I, Transaksi!$E:$E, "' + unitName + '", Transaksi!$D:$D, "Pengeluaran", Transaksi!$M:$M, "Disetujui")');
  sUnit.getRange("E2").setValue("Selisih (Netto)").setFontWeight("bold");
  sUnit.getRange("F2").setFormula("=B2-D2").setFontWeight("bold");
  sUnit.getRange("B2").setNumberFormat("#,##0");
  sUnit.getRange("D2").setNumberFormat("#,##0");
  sUnit.getRange("F2").setNumberFormat("#,##0");

  sUnit.getRange("A4:E4").setValues([[
    "Tanggal",
    "Kategori",
    "Keterangan",
    "Pemasukan",
    "Pengeluaran"
  ]]);
  formatHeaderRow(sUnit, 4, 5);
  sUnit.setFrozenRows(4);

  sUnit.getRange("A5").setFormula(
    '=IFERROR(FILTER({Transaksi!C2:C, Transaksi!F2:F, Transaksi!J2:J, ARRAYFORMULA(IF(Transaksi!D2:D="Pemasukan", Transaksi!I2:I, 0)), ARRAYFORMULA(IF(Transaksi!D2:D="Pengeluaran", Transaksi!I2:I, 0))}, Transaksi!E2:E="' + unitName + '", Transaksi!D2:D<>"Mutasi"), "Belum ada transaksi")'
  );
  sUnit.getRange("D5:E").setNumberFormat("#,##0");
}

function formatHeader(sheet, colCount) {
  formatHeaderRow(sheet, 1, colCount);
  sheet.setFrozenRows(1);
}

function formatHeaderRow(sheet, row, colCount) {
  var range = sheet.getRange(row, 1, 1, colCount);
  range.setBackground("#0f172a");
  range.setFontColor("#ffffff");
  range.setFontWeight("bold");
}

function generateUniqueRowId(rows, prefix, preferredId) {
  var used = {};
  for (var i = 0; i < rows.length; i++) {
    var rid = String(rows[i].id || "").trim();
    if (rid) used[rid] = true;
  }
  if (preferredId && !used[preferredId]) return preferredId;
  var num = rows.length + 1;
  while (true) {
    var cand = prefix + "-" + ("0" + num).slice(-2);
    if (!used[cand]) return cand;
    num++;
  }
}

function ensureUniqueIdsInRows(sheetName, prefix, rows) {
  var seen = {};
  var s = null;
  for (var i = 0; i < rows.length; i++) {
    var curId = String(rows[i].id || "").trim();
    if (!curId || seen[curId]) {
      if (!s) s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
      var newId = generateUniqueRowId(rows, prefix, "");
      rows[i].id = newId;
      seen[newId] = true;
      if (s && rows[i]._row) {
        s.getRange(rows[i]._row, 1).setValue(newId);
      }
    } else {
      seen[curId] = true;
    }
  }
}

function ensureRumahTahfidzSetup(ss) {
  var sDom = ss.getSheetByName(SHEET_DOMPET);
  if (sDom) {
    var domList = sheetToObjects(SHEET_DOMPET);
    var hasDom = domList.some(function(d) {
      return String(d.unit_terkait || "").trim() === "Rumah Tahfidz" ||
        String(d.nama_dompet || "").trim().toLowerCase() === "kas tunai rumah tahfidz";
    });
    if (!hasDom) {
      var domId = generateUniqueRowId(domList, "DOM", "DOM-08");
      sDom.appendRow([domId, "Kas Tunai Rumah Tahfidz", "Rumah Tahfidz", 0]);
    }
  }

  var sUsers = ss.getSheetByName(SHEET_USERS);
  if (sUsers) {
    var userList = sheetToObjects(SHEET_USERS);
    var hasUser = userList.some(function(u) {
      return String(u.unit || "").trim() === "Rumah Tahfidz" ||
        String(u.username || "").trim().toLowerCase() === "tahfidz";
    });
    if (!hasUser) {
      var usrId = generateUniqueRowId(userList, "USR", "USR-07");
      sUsers.appendRow([usrId, "PJ Rumah Tahfidz", "tahfidz", "123456", "pj", "Rumah Tahfidz", "YA"]);
    }
  }

  ensureUnitSheet(ss, "Rumah Tahfidz");
  rebuildRekapSheet(ss);
}

function ensureReady() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SHEET_USERS) || !ss.getSheetByName(SHEET_TRANSAKSI)) {
    setupSpreadsheet();
  } else {
    if (!ss.getSheetByName(SHEET_AMBULANCE)) ensureAmbulanceSheet(ss);
    if (!ss.getSheetByName(SHEET_KM_AMBULANCE)) ensureKmAmbulanceSheet(ss);
    if (!ss.getSheetByName(SHEET_LOG_AKTIVITAS)) ensureLogAktivitasSheet(ss);
    if (!ss.getSheetByName("Rumah Tahfidz")) ensureRumahTahfidzSetup(ss);
  }
}

function sheetToObjects(sheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0];
  var rows = [];
  var tz = ss.getSpreadsheetTimeZone();
  for (var i = 1; i < values.length; i++) {
    if (values[i][0] === "" && values[i][1] === "") continue;
    var obj = { _row: i + 1 };
    for (var j = 0; j < headers.length; j++) {
      var val = values[i][j];
      if (val instanceof Date || Object.prototype.toString.call(val) === "[object Date]") {
        val = Utilities.formatDate(val, tz, "yyyy-MM-dd");
      }
      obj[headers[j]] = val;
    }
    rows.push(obj);
  }
  return rows;
}

function authenticate(username, pin) {
  var users = sheetToObjects(SHEET_USERS);
  var uname = String(username || "").trim().toLowerCase();
  var upin = String(pin || "").trim();
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (
      String(u.username).trim().toLowerCase() === uname &&
      String(u.pin).trim() === upin &&
      String(u.aktif).trim().toUpperCase() === "YA"
    ) {
      return {
        id: u.id,
        nama: u.nama,
        username: u.username,
        role: String(u.role).trim().toLowerCase(),
        unit: u.unit
      };
    }
  }
  return null;
}

function getOrCreateSubFolder(parentFolder, folderName) {
  var it = parentFolder.getFoldersByName(folderName);
  return it.hasNext() ? it.next() : parentFolder.createFolder(folderName);
}

function saveReceiptToDrive(base64Data, fileName, subFolders) {
  if (!base64Data) return "";
  try {
    var parts = base64Data.split(",");
    var meta = parts.length > 1 ? parts[0] : "";
    var raw = parts.length > 1 ? parts[1] : parts[0];
    var mimeType = "image/jpeg";
    var match = meta.match(/data:(.*?);base64/);
    if (match && match[1]) mimeType = match[1];

    var folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
    var targetFolder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
    if (subFolders && subFolders.length) {
      for (var i = 0; i < subFolders.length; i++) {
        var subName = String(subFolders[i] || "").trim();
        if (subName) targetFolder = getOrCreateSubFolder(targetFolder, subName);
      }
    }

    var blob = Utilities.newBlob(Utilities.base64Decode(raw), mimeType, fileName || ("bukti-" + Date.now() + ".jpg"));
    var file = targetFolder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return "https://drive.google.com/file/d/" + file.getId() + "/view";
  } catch (err) {
    return "";
  }
}

function doGet() {
  ensureReady();
  return jsonResponse({ ok: true, message: "API Keuangan Yayasan aktif" });
}

function buildTransactionRow(item, authUser, rowId, waktu, buktiUrl) {
  var nominal = Number(item.nominal);
  var isGratis = item.jenis === "Pemasukan" && String(item.kategori || "").toLowerCase().indexOf("gratis") !== -1;
  if (!item.tanggal || !item.jenis || isNaN(nominal) || (!isGratis && nominal <= 0) || (isGratis && nominal < 0)) {
    return { error: "Tanggal, jenis, dan nominal (> 0) wajib diisi." };
  }

  var unit = authUser.role === "bendahara" ? (item.unit || "Donasi Umum") : authUser.unit;
  var dompetSumber = item.dompet_sumber || "";
  var dompetTujuan = item.dompet_tujuan || "";

  if (item.jenis === "Pemasukan" && !dompetTujuan) {
    return { error: "Dompet tujuan wajib dipilih." };
  }
  if (item.jenis === "Pengeluaran" && !dompetSumber) {
    return { error: "Dompet sumber wajib dipilih." };
  }
  if (item.jenis === "Mutasi" && (!dompetSumber || !dompetTujuan || dompetSumber === dompetTujuan)) {
    return { error: "Dompet asal dan tujuan mutasi harus berbeda." };
  }

  var status = authUser.role === "bendahara" ? "Disetujui" : "Pending";
  var verifikator = authUser.role === "bendahara" ? authUser.nama : "";

  return {
    unit: unit,
    status: status,
    row: [
      rowId,
      waktu,
      item.tanggal,
      item.jenis,
      unit,
      item.kategori || "",
      dompetSumber,
      dompetTujuan,
      nominal,
      item.keterangan || "",
      item.penerima || "",
      buktiUrl || "",
      status,
      authUser.nama,
      verifikator
    ]
  };
}

function doPost(e) {
  ensureReady();
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var body = JSON.parse(e.postData.contents || "{}");
    var action = body.action || "";

    // Login
    if (action === "login") {
      var user = authenticate(body.username, body.pin);
      if (!user) {
        return jsonResponse({ ok: false, error: "Username atau PIN salah / akun nonaktif." });
      }
      return jsonResponse({ ok: true, user: user });
    }

    // Semua endpoint setelah ini wajib terautentikasi
    var authUser = authenticate(body.auth && body.auth.username, body.auth && body.auth.pin);
    if (!authUser) {
      return jsonResponse({ ok: false, error: "Sesi tidak valid. Silakan login ulang." });
    }

    if (action === "getDashboard") {
      var dompet = sheetToObjects(SHEET_DOMPET);
      ensureUniqueIdsInRows(SHEET_DOMPET, "DOM", dompet);
      var transaksi = sheetToObjects(SHEET_TRANSAKSI);
      var penerima = sheetToObjects(SHEET_PENERIMA);
      var users = [];

      var allDompetNames = dompet.map(function(d) { return d.nama_dompet; });

      if (authUser.role !== "bendahara") {
        // Filter dompet & transaksi sesuai unit PJ
        dompet = dompet.filter(function(d) {
          return d.unit_terkait === authUser.unit;
        });
        var pjDompetNames = dompet.map(function(d) { return d.nama_dompet; });
        transaksi = transaksi.filter(function(t) {
          return t.unit === authUser.unit ||
            pjDompetNames.indexOf(t.dompet_sumber) !== -1 ||
            pjDompetNames.indexOf(t.dompet_tujuan) !== -1 ||
            t.diinput_oleh === authUser.nama;
        });
        penerima = [];
      } else {
        // Bendahara mendapat daftar user (tanpa menampilkan PIN secara gamblang kecuali untuk edit)
        var rawUsers = sheetToObjects(SHEET_USERS);
        ensureUniqueIdsInRows(SHEET_USERS, "USR", rawUsers);
        users = rawUsers.map(function(u) {
          return {
            id: u.id,
            nama: u.nama,
            username: u.username,
            role: u.role,
            unit: u.unit,
            aktif: u.aktif
          };
        });
      }

      var canSeeAmb = authUser.role === "bendahara" || authUser.unit === "Ambulance";
      var logAmbulance = canSeeAmb ? sheetToObjects(SHEET_AMBULANCE) : [];
      var kmAmbulance = canSeeAmb ? sheetToObjects(SHEET_KM_AMBULANCE) : [];
      var hasGeminiKey = authUser.role === "bendahara"
        ? !!PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY")
        : false;
      var logAktivitas = sheetToObjects(SHEET_LOG_AKTIVITAS);
      if (authUser.role !== "bendahara") {
        logAktivitas = logAktivitas.filter(function(l) {
          return l.unit === authUser.unit || l.username === authUser.username;
        });
      }
      logAktivitas = logAktivitas.slice().reverse().slice(0, 500);

      return jsonResponse({
        ok: true,
        user: authUser,
        dompet: dompet,
        allDompetNames: allDompetNames,
        transaksi: transaksi,
        log_ambulance: logAmbulance,
        km_ambulance: kmAmbulance,
        log_aktivitas: logAktivitas,
        penerima: penerima,
        users: users,
        units: DEFAULT_UNITS,
        has_gemini_key: hasGeminiKey
      });
    }

    if (action === "addTransaksi") {
      var p = body.payload || {};
      var ssTrx = SpreadsheetApp.getActiveSpreadsheet();
      var tzTrx = ssTrx.getSpreadsheetTimeZone();
      var nowTrx = new Date();
      var id = "TRX-" + Utilities.formatDate(nowTrx, tzTrx, "yyyyMMddHHmmss") + "-" + Math.floor(100 + Math.random() * 900);
      var waktu = Utilities.formatDate(nowTrx, tzTrx, "yyyy-MM-dd HH:mm:ss");

      var built = buildTransactionRow(p, authUser, id, waktu, "");
      if (built.error) {
        return jsonResponse({ ok: false, error: built.error });
      }
      if (p.bukti_base64) {
        var driveFolders = built.unit === "Ambulance" ? ["Ambulance", "Nota Kas"] : [built.unit || "Umum"];
        built.row[11] = saveReceiptToDrive(p.bukti_base64, "bukti-" + built.unit + "-" + p.tanggal + ".jpg", driveFolders);
      }

      ssTrx.getSheetByName(SHEET_TRANSAKSI).appendRow(built.row);
      appendActivityLog(
        ssTrx,
        authUser,
        "Tambah Transaksi",
        built.unit,
        id,
        (built.row[3] || "") + " " + built.unit + " " + formatRupiahAudit(built.row[8]) + " (" + (built.row[9] || "-") + ")",
        formatTrxAuditText({
          tanggal: built.row[2],
          jenis: built.row[3],
          unit: built.row[4],
          kategori: built.row[5],
          dompet_sumber: built.row[6],
          dompet_tujuan: built.row[7],
          nominal: built.row[8],
          keterangan: built.row[9]
        }) + " | Status: " + built.status
      );
      return jsonResponse({ ok: true, id: id, status: built.status });
    }

    if (action === "addBatchTransaksi") {
      var items = body.items || [];
      if (!items.length) {
        return jsonResponse({ ok: false, error: "Daftar transaksi kosong." });
      }
      var ssBatch = SpreadsheetApp.getActiveSpreadsheet();
      var tzBatch = ssBatch.getSpreadsheetTimeZone();
      var nowBatch = new Date();
      var waktuBatch = Utilities.formatDate(nowBatch, tzBatch, "yyyy-MM-dd HH:mm:ss");
      var baseStamp = Utilities.formatDate(nowBatch, tzBatch, "yyyyMMddHHmmss");
      var rowsToInsert = [];
      var lastStatus = "";
      var batchUnits = {};
      var batchIn = 0;
      var batchOut = 0;

      for (var b = 0; b < items.length; b++) {
        var rowId = "TRX-" + baseStamp + "-" + ("0" + (b + 1)).slice(-2) + "-" + Math.floor(10 + Math.random() * 90);
        var resBuilt = buildTransactionRow(items[b], authUser, rowId, waktuBatch, "");
        if (resBuilt.error) continue;
        rowsToInsert.push(resBuilt.row);
        lastStatus = resBuilt.status;
        batchUnits[resBuilt.unit] = true;
        if (resBuilt.row[3] === "Pemasukan") batchIn += Number(resBuilt.row[8] || 0);
        else if (resBuilt.row[3] === "Pengeluaran") batchOut += Number(resBuilt.row[8] || 0);
      }

      if (!rowsToInsert.length) {
        return jsonResponse({ ok: false, error: "Tidak ada baris valid untuk disimpan." });
      }

      var sTrxBatch = ssBatch.getSheetByName(SHEET_TRANSAKSI);
      sTrxBatch.getRange(sTrxBatch.getLastRow() + 1, 1, rowsToInsert.length, 15).setValues(rowsToInsert);
      var unitKeys = Object.keys(batchUnits);
      var batchUnitLabel = unitKeys.length === 1 ? unitKeys[0] : (unitKeys.join(", ") || authUser.unit);
      appendActivityLog(
        ssBatch,
        authUser,
        "Import Batch",
        unitKeys.length === 1 ? unitKeys[0] : "SEMUA",
        rowsToInsert[0][0] + " (+" + (rowsToInsert.length - 1) + ")",
        "Import " + rowsToInsert.length + " transaksi (" + batchUnitLabel + ")",
        "Masuk: " + formatRupiahAudit(batchIn) + " | Keluar: " + formatRupiahAudit(batchOut) + " | Status: " + lastStatus
      );
      return jsonResponse({ ok: true, count: rowsToInsert.length, status: lastStatus });
    }

    if (action === "verifyTransaksi") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat memverifikasi transaksi." });
      }
      var trxId = body.id;
      var newStatus = body.status; // Disetujui / Ditolak / Pending (Buka Kunci)
      if (newStatus !== "Disetujui" && newStatus !== "Ditolak" && newStatus !== "Pending") {
        return jsonResponse({ ok: false, error: "Status tidak valid." });
      }
      var rows = sheetToObjects(SHEET_TRANSAKSI);
      var ssVer = SpreadsheetApp.getActiveSpreadsheet();
      var sTrx = ssVer.getSheetByName(SHEET_TRANSAKSI);
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].id === trxId) {
          var prevSt = rows[i].status || "Pending";
          sTrx.getRange(rows[i]._row, 13).setValue(newStatus);
          sTrx.getRange(rows[i]._row, 15).setValue(newStatus === "Pending" ? "" : authUser.nama);
          appendActivityLog(
            ssVer,
            authUser,
            "Verifikasi Transaksi",
            rows[i].unit,
            trxId,
            "Status " + trxId + ": " + prevSt + " -> " + newStatus,
            formatTrxAuditText(rows[i])
          );
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Transaksi tidak ditemukan." });
    }

    if (action === "approveBatchTransaksi") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat approve massal." });
      }
      var targetIds = body.ids || [];
      if (!targetIds.length) {
        return jsonResponse({ ok: false, error: "Tidak ada transaksi Pending untuk disetujui." });
      }
      var idMap = {};
      for (var ti = 0; ti < targetIds.length; ti++) {
        idMap[String(targetIds[ti])] = true;
      }
      var ssApr = SpreadsheetApp.getActiveSpreadsheet();
      var sTrxAll = ssApr.getSheetByName(SHEET_TRANSAKSI);
      var allVals = sTrxAll.getDataRange().getValues();
      var approvedCount = 0;
      var aprUnits = {};
      for (var rIdx = 1; rIdx < allVals.length; rIdx++) {
        var rId = String(allVals[rIdx][0] || "");
        var rStatus = String(allVals[rIdx][12] || "");
        if (idMap[rId] && rStatus === "Pending") {
          allVals[rIdx][12] = "Disetujui";
          allVals[rIdx][14] = authUser.nama;
          approvedCount++;
          aprUnits[String(allVals[rIdx][4] || "")] = true;
        }
      }
      if (approvedCount > 0) {
        sTrxAll.getRange(1, 1, allVals.length, allVals[0].length).setValues(allVals);
        var aprUnitList = Object.keys(aprUnits).filter(Boolean);
        appendActivityLog(
          ssApr,
          authUser,
          "Approve Massal",
          aprUnitList.length === 1 ? aprUnitList[0] : "SEMUA",
          "BATCH-" + approvedCount,
          "Menyetujui massal " + approvedCount + " transaksi Pending",
          "Unit: " + (aprUnitList.join(", ") || "-")
        );
      }
      return jsonResponse({ ok: true, count: approvedCount });
    }

    if (action === "updateTransaksi") {
      var updId = body.id;
      var pUpd = body.payload || {};
      var trxUpdRows = sheetToObjects(SHEET_TRANSAKSI);
      var sTrxUpd = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TRANSAKSI);
      for (var ui = 0; ui < trxUpdRows.length; ui++) {
        var cur = trxUpdRows[ui];
        if (cur.id === updId) {
          if (String(cur.status) === "Disetujui") {
            return jsonResponse({ ok: false, error: "Transaksi sudah disetujui & terkunci. Bendahara harus Buka Kunci dulu sebelum diedit." });
          }
          var canEdit = authUser.role === "bendahara" ||
            cur.unit === authUser.unit ||
            cur.diinput_oleh === authUser.nama;
          if (!canEdit) {
            return jsonResponse({ ok: false, error: "Anda tidak berhak mengedit transaksi ini." });
          }
          var existingBukti = cur.bukti_url || "";
          var mergedItem = {
            tanggal: pUpd.tanggal || cur.tanggal,
            jenis: pUpd.jenis || cur.jenis,
            unit: authUser.role === "bendahara" ? (pUpd.unit || cur.unit) : cur.unit,
            kategori: pUpd.kategori !== undefined ? pUpd.kategori : cur.kategori,
            dompet_sumber: pUpd.dompet_sumber !== undefined ? pUpd.dompet_sumber : cur.dompet_sumber,
            dompet_tujuan: pUpd.dompet_tujuan !== undefined ? pUpd.dompet_tujuan : cur.dompet_tujuan,
            nominal: pUpd.nominal !== undefined ? pUpd.nominal : cur.nominal,
            keterangan: pUpd.keterangan !== undefined ? pUpd.keterangan : cur.keterangan,
            penerima: pUpd.penerima !== undefined ? pUpd.penerima : cur.penerima
          };
          var builtUpd = buildTransactionRow(mergedItem, authUser, cur.id, cur.waktu_input, existingBukti);
          if (builtUpd.error) {
            return jsonResponse({ ok: false, error: builtUpd.error });
          }
          if (pUpd.bukti_base64) {
            var updFolders = builtUpd.unit === "Ambulance" ? ["Ambulance", "Nota Kas"] : [builtUpd.unit || "Umum"];
            builtUpd.row[11] = saveReceiptToDrive(pUpd.bukti_base64, "bukti-" + builtUpd.unit + "-" + mergedItem.tanggal + ".jpg", updFolders);
          }
          // Pastikan setelah edit oleh PJ (atau dari Ditolak), status menjadi Pending agar diverifikasi ulang
          if (authUser.role !== "bendahara") {
            builtUpd.row[12] = "Pending";
            builtUpd.row[14] = "";
          } else {
            builtUpd.row[12] = "Pending";
            builtUpd.row[14] = "";
          }
          sTrxUpd.getRange(cur._row, 3, 1, 11).setValues([builtUpd.row.slice(2, 13)]);
          sTrxUpd.getRange(cur._row, 15).setValue(builtUpd.row[14]);
          appendActivityLog(
            SpreadsheetApp.getActiveSpreadsheet(),
            authUser,
            "Edit Transaksi",
            builtUpd.unit,
            cur.id,
            "Edit " + cur.id + ": " + formatRupiahAudit(cur.nominal) + " -> " + formatRupiahAudit(builtUpd.row[8]) + " (" + (builtUpd.row[9] || "-") + ")",
            "Sebelum: " + formatTrxAuditText(cur) + "\nSesudah: " + formatTrxAuditText({
              tanggal: builtUpd.row[2],
              jenis: builtUpd.row[3],
              unit: builtUpd.row[4],
              kategori: builtUpd.row[5],
              dompet_sumber: builtUpd.row[6],
              dompet_tujuan: builtUpd.row[7],
              nominal: builtUpd.row[8],
              keterangan: builtUpd.row[9]
            })
          );
          return jsonResponse({ ok: true, id: cur.id });
        }
      }
      return jsonResponse({ ok: false, error: "Transaksi tidak ditemukan." });
    }

    if (action === "deleteTransaksi") {
      var delId = body.id;
      var trxRows = sheetToObjects(SHEET_TRANSAKSI);
      var ssDel = SpreadsheetApp.getActiveSpreadsheet();
      var sTrxDel = ssDel.getSheetByName(SHEET_TRANSAKSI);
      for (var d = 0; d < trxRows.length; d++) {
        if (trxRows[d].id === delId) {
          if (String(trxRows[d].status) === "Disetujui") {
            return jsonResponse({ ok: false, error: "Transaksi sudah disetujui & terkunci. Bendahara harus Buka Kunci terlebih dahulu." });
          }
          var canDelete = authUser.role === "bendahara" ||
            trxRows[d].unit === authUser.unit ||
            trxRows[d].diinput_oleh === authUser.nama;
          if (!canDelete) {
            return jsonResponse({ ok: false, error: "Anda tidak berhak menghapus transaksi ini." });
          }
          var delTarget = trxRows[d];
          sTrxDel.deleteRow(delTarget._row);
          appendActivityLog(
            ssDel,
            authUser,
            "Hapus Transaksi",
            delTarget.unit,
            delId,
            "Hapus " + delTarget.jenis + " " + delTarget.unit + " " + formatRupiahAudit(delTarget.nominal) + " (" + (delTarget.keterangan || "-") + ")",
            "Data terhapus: " + formatTrxAuditText(delTarget) + " | Status: " + (delTarget.status || "-")
          );
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Transaksi tidak ditemukan." });
    }

    if (action === "savePenerima") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat mengelola data penerima." });
      }
      var pen = body.payload || {};
      if (!pen.nama || !pen.program) {
        return jsonResponse({ ok: false, error: "Program dan nama penerima wajib diisi." });
      }
      var sPen = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_PENERIMA);
      var penId = "PEN-" + Math.floor(1000 + Math.random() * 9000);
      sPen.appendRow([
        penId,
        pen.program,
        pen.nama,
        pen.keterangan || "",
        Number(pen.nominal_rutin || 0),
        "YA"
      ]);
      appendActivityLog(
        SpreadsheetApp.getActiveSpreadsheet(),
        authUser,
        "Tambah Penerima",
        pen.program,
        penId,
        "Tambah penerima " + pen.program + ": " + pen.nama + " (" + formatRupiahAudit(pen.nominal_rutin || 0) + ")",
        pen.keterangan || ""
      );
      return jsonResponse({ ok: true, id: penId });
    }

    if (action === "togglePenerima") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Akses ditolak." });
      }
      var pRows = sheetToObjects(SHEET_PENERIMA);
      var ssPenT = SpreadsheetApp.getActiveSpreadsheet();
      var sPenToggle = ssPenT.getSheetByName(SHEET_PENERIMA);
      for (var k = 0; k < pRows.length; k++) {
        if (pRows[k].id === body.id) {
          var nextVal = String(pRows[k].aktif).toUpperCase() === "YA" ? "TIDAK" : "YA";
          sPenToggle.getRange(pRows[k]._row, 6).setValue(nextVal);
          appendActivityLog(
            ssPenT,
            authUser,
            "Ubah Status Penerima",
            pRows[k].program,
            body.id,
            pRows[k].nama + ": " + (pRows[k].aktif || "YA") + " -> " + nextVal,
            "Program: " + pRows[k].program
          );
          return jsonResponse({ ok: true, aktif: nextVal });
        }
      }
      return jsonResponse({ ok: false, error: "Data tidak ditemukan." });
    }

    if (action === "saveUser") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat menambah akun." });
      }
      var usr = body.payload || {};
      if (!usr.nama || !usr.username || !usr.pin) {
        return jsonResponse({ ok: false, error: "Nama, username, dan PIN wajib diisi." });
      }
      var existing = sheetToObjects(SHEET_USERS);
      for (var u = 0; u < existing.length; u++) {
        if (String(existing[u].username).toLowerCase() === String(usr.username).toLowerCase()) {
          return jsonResponse({ ok: false, error: "Username sudah digunakan." });
        }
      }
      var ssUsrAdd = SpreadsheetApp.getActiveSpreadsheet();
      var sUsers = ssUsrAdd.getSheetByName(SHEET_USERS);
      var newUid = "USR-" + Math.floor(100 + Math.random() * 900);
      var newUsrUnit = usr.role === "bendahara" ? "SEMUA" : (usr.unit || "PAUD");
      var newUsrName = String(usr.username).trim().toLowerCase();
      sUsers.appendRow([
        newUid,
        usr.nama,
        newUsrName,
        String(usr.pin).trim(),
        usr.role === "bendahara" ? "bendahara" : "pj",
        newUsrUnit,
        "YA"
      ]);
      appendActivityLog(
        ssUsrAdd,
        authUser,
        "Tambah Akun",
        newUsrUnit,
        newUid,
        "Akun baru: " + usr.nama + " (@" + newUsrName + ", " + newUsrUnit + ")",
        "Role: " + (usr.role === "bendahara" ? "bendahara" : "pj")
      );
      return jsonResponse({ ok: true, id: newUid });
    }

    if (action === "updateUser") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat mengubah akun." });
      }
      var uRows = sheetToObjects(SHEET_USERS);
      var ssUsrEdit = SpreadsheetApp.getActiveSpreadsheet();
      var sUsersEdit = ssUsrEdit.getSheetByName(SHEET_USERS);
      for (var eu = 0; eu < uRows.length; eu++) {
        if (uRows[eu].id === body.id) {
          var changes = [];
          if (body.pin !== undefined && String(body.pin).trim() !== "") {
            var newPin = String(body.pin).trim();
            if (newPin.length < 4) {
              return jsonResponse({ ok: false, error: "PIN/Password minimal 4 karakter." });
            }
            sUsersEdit.getRange(uRows[eu]._row, 4).setValue(newPin);
            changes.push("PIN/Password diperbarui");
          }
          if (body.toggleAktif) {
            var nextAktif = String(uRows[eu].aktif).toUpperCase() === "YA" ? "TIDAK" : "YA";
            sUsersEdit.getRange(uRows[eu]._row, 7).setValue(nextAktif);
            changes.push("Status: " + (uRows[eu].aktif || "YA") + " -> " + nextAktif);
          }
          appendActivityLog(
            ssUsrEdit,
            authUser,
            "Ubah Akun",
            uRows[eu].unit,
            body.id,
            "Ubah akun @" + uRows[eu].username + " (" + uRows[eu].nama + ")",
            changes.join(" | ")
          );
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Akun tidak ditemukan." });
    }

    if (action === "updateSaldoAwal") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Akses ditolak." });
      }
      var dRows = sheetToObjects(SHEET_DOMPET);
      var ssDomUpd = SpreadsheetApp.getActiveSpreadsheet();
      var sDom = ssDomUpd.getSheetByName(SHEET_DOMPET);
      var targetDomId = String(body.id || "").trim();
      var targetDomNama = String(body.nama_dompet || "").trim();
      var matchedDom = null;
      for (var m = 0; m < dRows.length; m++) {
        var rowIdMatch = String(dRows[m].id || "").trim() === targetDomId;
        var rowNamaMatch = targetDomNama && String(dRows[m].nama_dompet || "").trim() === targetDomNama;
        if (targetDomNama ? (rowIdMatch && rowNamaMatch) : rowIdMatch) {
          matchedDom = dRows[m];
          break;
        }
      }
      if (!matchedDom && targetDomNama) {
        for (var m2 = 0; m2 < dRows.length; m2++) {
          if (String(dRows[m2].nama_dompet || "").trim() === targetDomNama) {
            matchedDom = dRows[m2];
            break;
          }
        }
      }
      if (matchedDom) {
        var oldSaldo = Number(matchedDom.saldo_awal || 0);
        var newSaldo = Number(body.saldo_awal || 0);
        sDom.getRange(matchedDom._row, 4).setValue(newSaldo);
        appendActivityLog(
          ssDomUpd,
          authUser,
          "Ubah Saldo Awal",
          matchedDom.unit_terkait,
          matchedDom.id,
          "Saldo Awal " + matchedDom.nama_dompet + ": " + formatRupiahAudit(oldSaldo) + " -> " + formatRupiahAudit(newSaldo),
          "Dompet: " + matchedDom.nama_dompet + " | Unit Terkait: " + matchedDom.unit_terkait
        );
        return jsonResponse({ ok: true, saldo_awal: newSaldo });
      }
      return jsonResponse({ ok: false, error: "Dompet tidak ditemukan." });
    }

    if (action === "saveDompet") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat menambah rekening/kas." });
      }
      var dom = body.payload || {};
      var domNama = String(dom.nama_dompet || "").trim();
      var domUnit = String(dom.unit_terkait || "Pusat").trim();
      if (!domNama) {
        return jsonResponse({ ok: false, error: "Nama rekening/dompet wajib diisi." });
      }
      var curDom = sheetToObjects(SHEET_DOMPET);
      for (var c = 0; c < curDom.length; c++) {
        if (String(curDom[c].nama_dompet).trim().toLowerCase() === domNama.toLowerCase()) {
          return jsonResponse({ ok: false, error: "Nama rekening/dompet sudah ada." });
        }
      }
      var ssDom = SpreadsheetApp.getActiveSpreadsheet();
      var sDomAdd = ssDom.getSheetByName(SHEET_DOMPET);
      var newDid = "DOM-" + ("0" + (curDom.length + 1)).slice(-2) + "-" + Math.floor(10 + Math.random() * 90);
      var domSaldo = Number(dom.saldo_awal || 0);
      sDomAdd.appendRow([newDid, domNama, domUnit, domSaldo]);
      rebuildRekapSheet(ssDom);
      appendActivityLog(
        ssDom,
        authUser,
        "Tambah Dompet",
        domUnit,
        newDid,
        "Dompet baru: " + domNama + " (" + domUnit + ") Saldo Awal " + formatRupiahAudit(domSaldo),
        ""
      );
      return jsonResponse({ ok: true, id: newDid });
    }

    if (action === "addLogAmbulance") {
      if (authUser.role !== "bendahara" && authUser.unit !== "Ambulance") {
        return jsonResponse({ ok: false, error: "Akses khusus PJ Ambulance / Bendahara." });
      }
      var gp = body.payload || {};
      if (!gp.tanggal || !gp.jenis_giat) {
        return jsonResponse({ ok: false, error: "Tanggal dan jenis giat wajib diisi." });
      }
      var ssAmb = SpreadsheetApp.getActiveSpreadsheet();
      var tzAmb = ssAmb.getSpreadsheetTimeZone();
      var nowAmb = new Date();
      var ambId = "AMB-" + Utilities.formatDate(nowAmb, tzAmb, "yyyyMMddHHmmss") + "-" + Math.floor(100 + Math.random() * 900);
      var waktuAmb = Utilities.formatDate(nowAmb, tzAmb, "yyyy-MM-dd HH:mm:ss");
      var sAmbAdd = ensureAmbulanceSheet(ssAmb);
      var fotoUrl = gp.foto_base64
        ? saveReceiptToDrive(gp.foto_base64, "giat-ambulance-" + gp.tanggal + ".jpg", ["Ambulance", "Foto Giat"])
        : "";
      sAmbAdd.appendRow([
        ambId,
        waktuAmb,
        gp.tanggal,
        gp.jenis_giat || "",
        gp.asal || "",
        gp.tujuan || "",
        gp.pasien || "",
        gp.alamat || "",
        gp.keterangan || "",
        authUser.nama,
        fotoUrl
      ]);
      appendActivityLog(
        ssAmb,
        authUser,
        "Tambah Giat Ambulance",
        "Ambulance",
        ambId,
        gp.tanggal + " | " + (gp.jenis_giat || "") + " (" + (gp.asal || "-") + " -> " + (gp.tujuan || "-") + ")",
        gp.pasien ? ("Pasien: " + gp.pasien) : (gp.keterangan || "")
      );
      return jsonResponse({ ok: true, id: ambId });
    }

    if (action === "addBatchLogAmbulance") {
      if (authUser.role !== "bendahara" && authUser.unit !== "Ambulance") {
        return jsonResponse({ ok: false, error: "Akses khusus PJ Ambulance / Bendahara." });
      }
      var ambItems = body.items || [];
      if (!ambItems.length) {
        return jsonResponse({ ok: false, error: "Daftar giat kosong." });
      }
      var ssAmbB = SpreadsheetApp.getActiveSpreadsheet();
      var tzAmbB = ssAmbB.getSpreadsheetTimeZone();
      var nowAmbB = new Date();
      var waktuAmbB = Utilities.formatDate(nowAmbB, tzAmbB, "yyyy-MM-dd HH:mm:ss");
      var stampAmbB = Utilities.formatDate(nowAmbB, tzAmbB, "yyyyMMddHHmmss");
      var ambRows = [];
      for (var ai = 0; ai < ambItems.length; ai++) {
        var itA = ambItems[ai];
        if (!itA.tanggal || !itA.jenis_giat) continue;
        var aId = "AMB-" + stampAmbB + "-" + ("0" + (ai + 1)).slice(-2) + "-" + Math.floor(10 + Math.random() * 90);
        ambRows.push([
          aId,
          waktuAmbB,
          itA.tanggal,
          itA.jenis_giat || "",
          itA.asal || "",
          itA.tujuan || "",
          itA.pasien || "",
          itA.alamat || "",
          itA.keterangan || "",
          authUser.nama,
          ""
        ]);
      }
      if (!ambRows.length) {
        return jsonResponse({ ok: false, error: "Tidak ada baris giat valid untuk disimpan." });
      }
      var sAmbBatch = ensureAmbulanceSheet(ssAmbB);
      sAmbBatch.getRange(sAmbBatch.getLastRow() + 1, 1, ambRows.length, 11).setValues(ambRows);
      appendActivityLog(
        ssAmbB,
        authUser,
        "Import Giat Ambulance",
        "Ambulance",
        ambRows[0][0] + " (+" + (ambRows.length - 1) + ")",
        "Import " + ambRows.length + " giat Ambulance",
        ""
      );
      return jsonResponse({ ok: true, count: ambRows.length });
    }

    if (action === "updateLogAmbulance") {
      if (authUser.role !== "bendahara" && authUser.unit !== "Ambulance") {
        return jsonResponse({ ok: false, error: "Akses khusus PJ Ambulance / Bendahara." });
      }
      var updAmbId = body.id;
      var ug = body.payload || {};
      if (!ug.tanggal || !ug.jenis_giat) {
        return jsonResponse({ ok: false, error: "Tanggal dan jenis giat wajib diisi." });
      }
      var ambUpdRows = sheetToObjects(SHEET_AMBULANCE);
      var ssAmbUpd = SpreadsheetApp.getActiveSpreadsheet();
      var sAmbUpd = ensureAmbulanceSheet(ssAmbUpd);
      for (var au = 0; au < ambUpdRows.length; au++) {
        if (ambUpdRows[au].id === updAmbId) {
          if (authUser.role !== "bendahara" && authUser.unit !== "Ambulance") {
            return jsonResponse({ ok: false, error: "Akses ditolak." });
          }
          var newFotoUrl = ug.foto_base64
            ? saveReceiptToDrive(ug.foto_base64, "giat-ambulance-" + ug.tanggal + ".jpg", ["Ambulance", "Foto Giat"])
            : (ambUpdRows[au].foto_url || "");
          sAmbUpd.getRange(ambUpdRows[au]._row, 3, 1, 7).setValues([[
            ug.tanggal,
            ug.jenis_giat || "",
            ug.asal || "",
            ug.tujuan || "",
            ug.pasien || "",
            ug.alamat || "",
            ug.keterangan || ""
          ]]);
          sAmbUpd.getRange(ambUpdRows[au]._row, 11).setValue(newFotoUrl);
          appendActivityLog(
            ssAmbUpd,
            authUser,
            "Edit Giat Ambulance",
            "Ambulance",
            updAmbId,
            "Edit giat " + updAmbId + ": " + ug.tanggal + " | " + ug.jenis_giat,
            "Sebelum: " + ambUpdRows[au].tanggal + " | " + ambUpdRows[au].jenis_giat + " (" + (ambUpdRows[au].asal || "-") + " -> " + (ambUpdRows[au].tujuan || "-") + ")\n" +
            "Sesudah: " + ug.tanggal + " | " + ug.jenis_giat + " (" + (ug.asal || "-") + " -> " + (ug.tujuan || "-") + ")"
          );
          return jsonResponse({ ok: true, id: updAmbId });
        }
      }
      return jsonResponse({ ok: false, error: "Data giat tidak ditemukan." });
    }

    if (action === "deleteLogAmbulance") {
      if (authUser.role !== "bendahara" && authUser.unit !== "Ambulance") {
        return jsonResponse({ ok: false, error: "Akses ditolak." });
      }
      var delAmbId = body.id;
      var ambList = sheetToObjects(SHEET_AMBULANCE);
      var ssAmbDel = SpreadsheetApp.getActiveSpreadsheet();
      var sAmbDel = ssAmbDel.getSheetByName(SHEET_AMBULANCE);
      for (var da = 0; da < ambList.length; da++) {
        if (ambList[da].id === delAmbId) {
          if (authUser.role !== "bendahara" && ambList[da].diinput_oleh !== authUser.nama) {
            return jsonResponse({ ok: false, error: "Anda tidak berhak menghapus log giat ini." });
          }
          var ambDelItem = ambList[da];
          sAmbDel.deleteRow(ambDelItem._row);
          appendActivityLog(
            ssAmbDel,
            authUser,
            "Hapus Giat Ambulance",
            "Ambulance",
            delAmbId,
            "Hapus giat " + (ambDelItem.tanggal || "-") + " | " + (ambDelItem.jenis_giat || "-"),
            (ambDelItem.asal || "-") + " -> " + (ambDelItem.tujuan || "-") + (ambDelItem.pasien ? (" | Pasien: " + ambDelItem.pasien) : "")
          );
          return jsonResponse({ ok: true });
        }
      }
      return jsonResponse({ ok: false, error: "Data giat tidak ditemukan." });
    }

    if (action === "saveKmAmbulance") {
      if (authUser.role !== "bendahara" && authUser.unit !== "Ambulance") {
        return jsonResponse({ ok: false, error: "Akses khusus PJ Ambulance / Bendahara." });
      }
      var kmP = body.payload || {};
      var bulanKm = String(kmP.bulan || "").trim().slice(0, 7);
      var kmAwal = Number(kmP.km_awal || 0);
      var kmAkhir = Number(kmP.km_akhir || 0);
      var totalKm = Number(kmP.total_km || 0);
      if (!/^\d{4}-\d{2}$/.test(bulanKm)) {
        return jsonResponse({ ok: false, error: "Format bulan KM wajib YYYY-MM." });
      }
      if (totalKm <= 0 && kmAkhir > kmAwal && kmAwal >= 0) {
        totalKm = kmAkhir - kmAwal;
      }
      if (isNaN(totalKm) || totalKm < 0) {
        return jsonResponse({ ok: false, error: "Total KM tidak valid." });
      }

      var ssKm = SpreadsheetApp.getActiveSpreadsheet();
      var tzKm = ssKm.getSpreadsheetTimeZone();
      var waktuKm = Utilities.formatDate(new Date(), tzKm, "yyyy-MM-dd HH:mm:ss");
      var sKm = ensureKmAmbulanceSheet(ssKm);
      var kmRows = sheetToObjects(SHEET_KM_AMBULANCE);

      for (var kr = 0; kr < kmRows.length; kr++) {
        if (String(kmRows[kr].bulan || "").slice(0, 7) === bulanKm) {
          var rowIdx = kmRows[kr]._row;
          sKm.getRange(rowIdx, 2).setValue(waktuKm);
          sKm.getRange(rowIdx, 3).setNumberFormat("@").setValue(bulanKm);
          sKm.getRange(rowIdx, 4, 1, 5).setValues([[kmAwal, kmAkhir, totalKm, kmP.catatan || "", authUser.nama]]);
          appendActivityLog(
            ssKm,
            authUser,
            "Simpan KM Ambulance",
            "Ambulance",
            kmRows[kr].id,
            "Update KM " + bulanKm + ": " + totalKm + " km",
            "KM Awal: " + kmAwal + " | KM Akhir: " + kmAkhir
          );
          return jsonResponse({ ok: true, id: kmRows[kr].id, updated: true });
        }
      }

      var newKmId = "KM-" + bulanKm.replace("-", "") + "-" + Math.floor(100 + Math.random() * 900);
      var targetRow = sKm.getLastRow() + 1;
      sKm.getRange(targetRow, 3).setNumberFormat("@");
      sKm.getRange(targetRow, 1, 1, 8).setValues([[
        newKmId,
        waktuKm,
        bulanKm,
        kmAwal,
        kmAkhir,
        totalKm,
        kmP.catatan || "",
        authUser.nama
      ]]);
      appendActivityLog(
        ssKm,
        authUser,
        "Simpan KM Ambulance",
        "Ambulance",
        newKmId,
        "Input KM " + bulanKm + ": " + totalKm + " km",
        "KM Awal: " + kmAwal + " | KM Akhir: " + kmAkhir
      );
      return jsonResponse({ ok: true, id: newKmId, updated: false });
    }

    if (action === "setGeminiKey") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat mengatur API Key OCR." });
      }
      var newKey = String(body.api_key || "").trim();
      var props = PropertiesService.getScriptProperties();
      var ssGem = SpreadsheetApp.getActiveSpreadsheet();
      if (!newKey) {
        props.deleteProperty("GEMINI_API_KEY");
        appendActivityLog(ssGem, authUser, "Pengaturan OCR", "SEMUA", "GEMINI_API_KEY", "Menghapus Gemini API Key OCR", "");
        return jsonResponse({ ok: true, has_gemini_key: false });
      }
      props.setProperty("GEMINI_API_KEY", newKey);
      appendActivityLog(ssGem, authUser, "Pengaturan OCR", "SEMUA", "GEMINI_API_KEY", "Memperbarui Gemini API Key OCR", "");
      return jsonResponse({ ok: true, has_gemini_key: true });
    }

    if (action === "ocrSabBook") {
      if (authUser.role !== "bendahara") {
        return jsonResponse({ ok: false, error: "Hanya Bendahara Umum yang dapat menjalankan OCR buku kas." });
      }
      var apiKey = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
      if (!apiKey) {
        return jsonResponse({
          ok: false,
          need_key: true,
          error: "Gemini API Key belum diatur. Buka tab Pengaturan -> OCR Foto Otomatis untuk memasangnya."
        });
      }
      var imgB64 = String(body.image_base64 || "");
      var mImg = imgB64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!mImg) {
        return jsonResponse({ ok: false, error: "Format gambar tidak valid untuk dibaca OCR." });
      }
      var ocrData = callGeminiSabOcr(apiKey, mImg[1], mImg[2], String(body.month || ""));
      return jsonResponse({ ok: true, data: ocrData });
    }

    return jsonResponse({ ok: false, error: "Aksi tidak dikenali: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}

function callGeminiSabOcr(apiKey, mimeType, base64Data, hintMonth) {
  var prompt =
    "Baca foto halaman BUKU KAS tulisan tangan berbahasa Indonesia (Saluran Air Bersih / SAB Ash Shalihin). " +
    "Ekstrak seluruh baris transaksi dan ringkasan kas akhir bulan ke JSON valid dengan struktur PERSIS:\n" +
    '{\n' +
    '  "bulan_ym": "YYYY-MM atau kosong",\n' +
    '  "saldo_awal": 0,\n' +
    '  "total_masuk": 0,\n' +
    '  "total_keluar": 0,\n' +
    '  "saldo_akhir": 0,\n' +
    '  "rows": [\n' +
    '    { "tanggal": "YYYY-MM-DD atau DD", "keperluan": "...", "masuk": 0, "keluar": 0, "keterangan": "..." }\n' +
    '  ]\n' +
    '}\n' +
    "Aturan penting:\n" +
    "1. Semua angka Rupiah harus integer murni tanpa titik/koma (contoh: 1.738.000 -> 1738000, 205.000 -> 205000).\n" +
    "2. Hati-hati terhadap angka nol di akhir: pada buku kas ini nominal hampir selalu kelipatan ribuan (.000). Jika nol paling kanan agak tipis/kabur (misal pulsa 205.000 terlihat seperti 20.500 padahal baris pulsa lain 205.000), baca sebagai 205000.\n" +
    "3. Hati-hati terhadap baris yang memiliki angka dicoret lalu ditulis ulang di samping/atas/bawahnya atau bertanda panah (misal 1.738.000 yang ada coretan di atasnya) — WAJIB tetap masukkan baris tersebut ke `rows` dengan angka finalnya!\n" +
    "4. Jangan lewatkan baris berulang dengan nominal sama (misal beberapa kali Pulsa Air di tanggal berbeda).\n" +
    "5. Jika tanggal hanya tertulis DD-MM-YY (misal 05-10-26), konversi ke YYYY-MM-DD (2026-10-05). Jika baris tidak ada tanggal, kosongkan \"\". Bulan referensi: " + (hintMonth || "sesuai judul foto") + ".\n" +
    "6. Pastikan kolom MASUK masuk ke field masuk (keluar=0), dan kolom KELUAR masuk ke field keluar (masuk=0).\n" +
    "7. PENGECEKAN MATEMATIKA WAJIB sebelum menulis JSON: hitung jumlah `masuk` seluruh baris harus SAMA DENGAN `total_masuk` di footer, dan jumlah `keluar` seluruh baris harus SAMA DENGAN `total_keluar` di footer (serta `saldo_awal + total_masuk - total_keluar == saldo_akhir`). Jika berbeda, periksa ulang setiap baris (baris yang terlewat atau kurang 0) sampai totalnya tepat!\n" +
    "8. Jangan gabungkan total footer menjadi baris transaksi di rows.";

  var reqBody = {
    contents: [
      {
        parts: [
          { text: prompt },
          { inlineData: { mimeType: mimeType, data: base64Data } }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.05,
      maxOutputTokens: 4096,
      responseMimeType: "application/json"
    }
  };

  var models = [
    "gemini-2.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-2.5-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest",
    "gemini-2.5-pro"
  ];
  var tryResult = tryCallGeminiModels(apiKey, models, reqBody);
  if (tryResult.data) return tryResult.data;

  // Fallback otomatis: ambil seluruh model Gemini aktif dari API (flash / lite / pro)
  var liveModels = listActiveGeminiModels(apiKey, models);
  if (liveModels.length) {
    var retryResult = tryCallGeminiModels(apiKey, liveModels, reqBody);
    if (retryResult.data) return retryResult.data;
    throw new Error("OCR gagal: " + (retryResult.error || tryResult.error) + " (dicoba: " + models.concat(liveModels).join(", ") + ")");
  }
  throw new Error("OCR gagal: " + tryResult.error + " (dicoba: " + models.join(", ") + ")");
}

function tryCallGeminiModels(apiKey, models, reqBody) {
  var lastErr = "Gagal menghubungi Gemini API.";
  for (var i = 0; i < models.length; i++) {
    var mName = String(models[i]).replace(/^models\//, "");
    var endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + mName + ":generateContent";
    var res = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json",
      headers: {
        "x-goog-api-key": apiKey
      },
      payload: JSON.stringify(reqBody),
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    var txt = res.getContentText() || "";
    if (code >= 200 && code < 300) {
      var parsed = JSON.parse(txt);
      var candText = parsed && parsed.candidates && parsed.candidates[0] &&
        parsed.candidates[0].content && parsed.candidates[0].content.parts &&
        parsed.candidates[0].content.parts[0] && parsed.candidates[0].content.parts[0].text;
      if (!candText) {
        lastErr = "Respons OCR kosong dari Gemini.";
        continue;
      }
      var cleanJson = String(candText).replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      return { data: JSON.parse(cleanJson) };
    }
    try {
      var errObj = JSON.parse(txt);
      lastErr = (errObj && errObj.error && errObj.error.message) ? errObj.error.message : ("HTTP " + code);
    } catch (e) {
      lastErr = "HTTP " + code;
    }
    if (code === 401 || code === 403 || (code === 400 && /api\s*key/i.test(lastErr))) {
      throw new Error("Gemini API Key bermasalah (" + lastErr + ").");
    }
    if (code === 503 || code === 429) {
      Utilities.sleep(600);
    }
  }
  return { error: lastErr };
}

function listActiveGeminiModels(apiKey, excludeList) {
  try {
    var skip = {};
    (excludeList || []).forEach(function(x) { skip[String(x).replace(/^models\//, "")] = true; });
    var res = UrlFetchApp.fetch("https://generativelanguage.googleapis.com/v1beta/models", {
      method: "get",
      headers: { "x-goog-api-key": apiKey },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) return [];
    var json = JSON.parse(res.getContentText() || "{}");
    var list = (json.models || []).filter(function(m) {
      var methods = m.supportedGenerationMethods || [];
      var nm = String(m.name || "").replace(/^models\//, "");
      if (methods.indexOf("generateContent") === -1) return false;
      if (!/^gemini-/i.test(nm) || skip[nm]) return false;
      if (/tts|image|embedding|audio|robotics|computer-use|live|nano/i.test(nm)) return false;
      return true;
    }).map(function(m) {
      return String(m.name || "").replace(/^models\//, "");
    });
    return list.reverse().slice(0, 6);
  } catch (e) {
    return [];
  }
}

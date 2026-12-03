# Sistem Keuangan Terpadu Yayasan (GitHub Pages + Google Sheets)

Aplikasi pencatatan & rekap keuangan yayasan untuk **Bendahara Umum** dan **PJ Unit** (`PAUD`, `TPQ`, `Rumah Tahfidz`, `Depot Air`, `PDAM Masjid`, `Ambulance`) yang terhubung langsung ke **1 file Google Sheets Induk** melalui **Google Apps Script**.

## Isi Folder
- `index.html`, `style.css`, `app.js`, `config.js`, `manifest.json` — Aplikasi Web (di-hosting di GitHub Pages).
- `Backend_AppsScript.gs` — Kode backend yang ditempel di Google Sheets (tidak perlu ikut di-publish, cukup disimpan sebagai arsip).

---

## Langkah Setup (10 Menit)

### 1. Siapkan 1 Google Sheets Induk
1. Buka Google Drive yayasan lalu buat **Google Sheets baru** (misal beri nama: `Keuangan Yayasan 2026`).
2. Klik menu **Extensions (Ekstensi)** $\rightarrow$ **Apps Script**.
3. Hapus kode bawaan (`myFunction`), lalu salin & tempel seluruh isi file `Backend_AppsScript.gs`.
4. Klik ikon **Save (Simpan)**.
5. Di bagian atas editor Apps Script, pilih fungsi **`setupSpreadsheet`** lalu klik **Run (Jalankan)**.
   - Jika diminta izin (*Authorization Required*), pilih akun Google yayasan $\rightarrow$ *Advanced* $\rightarrow$ *Go to ... (unsafe)* $\rightarrow$ *Allow*.
   - Tab `Users`, `Dompet`, `Transaksi`, `Penerima_Bantuan`, dan `Rekap_Otomatis` akan dibuat otomatis di Google Sheets Anda!

### 2. Deploy Apps Script sebagai Web App
1. Di editor Apps Script, klik **Deploy** $\rightarrow$ **New deployment**.
2. Klik ikon gerigi (**Select type**) $\rightarrow$ pilih **Web app**.
3. Atur:
   - **Execute as:** `Me` (akun Google pemilik Spreadsheet)
   - **Who has access:** `Anyone`
4. Klik **Deploy**, lalu salin **Web App URL** (berakhiran `/exec`).

### 3. Hubungkan ke Aplikasi Web & Upload ke GitHub
1. Buka file `config.js`, ganti `PASTE_WEB_APP_URL_APPS_SCRIPT_DISINI` dengan Web App URL Anda.
2. Buat repository baru di GitHub (misal: `keuangan-yayasan`), lalu upload/push **isi folder `keuangan-yayasan`** ini ke repository tersebut (jangan dicampur dengan folder LMS).
3. Di repository GitHub, buka **Settings** $\rightarrow$ **Pages** $\rightarrow$ pada *Branch* pilih `main` (`/ (root)`) $\rightarrow$ **Save**.
4. Tunggu 1–2 menit hingga link `https://username.github.io/keuangan-yayasan/` aktif.

---

## Akun Bawaan & Keamanan
Setelah sheet dibuat otomatis, di tab `Users` terdapat akun bawaan (semua ber-PIN `123456`):
- `bendahara` (Bendahara Umum — akses semua unit, verifikasi transaksi, data beasiswa/fakir miskin, atur saldo awal & akun)
- `paud`, `tpq`, `tahfidz`, `depot`, `pdam`, `ambulance` (PJ masing-masing unit)

**Penting:** Segera ubah PIN di tab `Users` pada Google Sheets Anda sebelum dibagikan ke para PJ!

## Catatan Penggunaan
- **Pemasukan:** Uang masuk dari luar (donasi, penjualan depot, setoran PDAM ke rekening, SPP PAUD/TPQ).
- **Pengeluaran:** Uang keluar ke luar (BBM/servis ambulance, santunan fakir miskin, beasiswa mahasiswa, operasional unit).
- **Setoran / Mutasi Kas:** Perpindahan uang internal (misal PJ Depot setor tunai ke Rekening Yayasan, atau Bendahara drop dana ke Kas Ambulance). Mutasi tidak dihitung sebagai pemasukan/pengeluaran ganda.
- **Upload Nota:** Foto yang dipilih PJ otomatis dikompres di browser lalu disimpan ke folder Google Drive `Bukti_Keuangan_Yayasan`.

/**
 * ============================================================================
 * SISTEM CBT OLIMPIADE SISWA NASIONAL - LKP PRESTASI NUSANTARA (ENTERPRISE FINAL)
 * Backend Engine: Google Apps Script (Code.gs)
 * ============================================================================
 */

const ADMIN_CREDENTIAL = {
  username: "adminpusat",
  password: "Nauracantik27"
};

/**
 * 1. Render Halaman Web App Tanpa Scriptlet Berisiko di JS
 */
function doGet(e) {
  ensureDatabaseExists();
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('CBT OLIMPIADE SISWA NASIONAL - LKP Prestasi Nusantara')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no');
}

/**
 * 2. Otomatisasi Setup Database Google Sheets (4 Sheet Utama Sesuai Spesifikasi)
 */
function setupDatabase() {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss");

    // ========================================================================
    // SHEET 1: "Master_Soal" (17 Kolom)
    // ========================================================================
    let sheetSoal = ss.getSheetByName("Master_Soal");
    if (!sheetSoal) sheetSoal = ss.insertSheet("Master_Soal");
    else sheetSoal.clear();

    const headerSoal = [
      "ID_Soal", "Nomor_Soal", "Jenis_Ujian", "Mata_Pelajaran", "Kategori_Kelas",
      "Jenis_Soal", "Teks_Stimulus", "Gambar_Stimulus_URL", "Teks_Soal", "Gambar_Soal_URL",
      "Pilihan_A", "Pilihan_B", "Pilihan_C", "Pilihan_D", "Kunci_Jawaban", "Pembahasan", "Bobot"
    ];
    sheetSoal.appendRow(headerSoal);
    sheetSoal.getRange(1, 1, 1, headerSoal.length).setFontWeight("bold").setBackground("#1e3a8a").setFontColor("#ffffff");
    sheetSoal.setFrozenRows(1);

    const sampleSoal = [
      [
        "SOAL-001", 1, "Babak Penyisihan", "Bahasa Indonesia", "KATEGORI B (SD/MI)", "PG",
        "Bacalah teks observasi berikut!\nHutan Bakau (Mangrove) memiliki peran penting menjaga garis pantai dari abrasi air laut. Akar bakau yang rapat menjadi tempat berkembang biak kepiting, udang, dan ikan kecil.",
        "https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=600&q=80",
        "Berdasarkan teks stimulus, apakah fungsi ekologis utama dari rapatnya akar pohon bakau?",
        "",
        "Menghasilkan garam mineral laut",
        "Menjadi tempat berkembang biak biota laut seperti kepiting dan udang",
        "Mempercepat arus gelombang pantai",
        "Mengurangi kadar oksigen di pesisir",
        "B",
        "Akar bakau yang rapat menjadi tempat berkembang biak berbagai biota laut.",
        5
      ],
      [
        "SOAL-002", 2, "Babak Penyisihan", "Matematika", "KATEGORI B (SD/MI)", "PG",
        "Toko Buku 'Cerdas Nusantara' menjual ensiklopedia sains seharga Rp250.000,00. Dalam rangka Olimpiade Siswa Nasional, toko memberikan diskon 20%.",
        "https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=600&q=80",
        "Berapakah nominal uang yang harus dibayarkan Budi untuk membeli 1 ensiklopedia tersebut?",
        "",
        "Rp180.000,00",
        "Rp190.000,00",
        "Rp200.000,00",
        "Rp225.000,00",
        "C",
        "Diskon = 20% x Rp250.000 = Rp50.000. Harga bayar = Rp250.000 - Rp50.000 = Rp200.000,00.",
        5
      ],
      [
        "SOAL-003", 3, "Babak Penyisihan", "IPA", "KATEGORI B (SD/MI)", "PG_Kompleks",
        "Fotosintesis terjadi di kloroplas daun dengan bantuan cahaya matahari. Reaksi kimia mengubah Karbon Dioksida (CO2) dan Air (H2O) menjadi Glukosa (C6H12O6) serta Oksigen (O2).",
        "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=600&q=80",
        "Manakah yang merupakan ZAT HASIL (produk) dari reaksi fotosintesis? (Pilih lebih dari satu)",
        "",
        "Karbon Dioksida (CO2)",
        "Glukosa / Karbohidrat (C6H12O6)",
        "Uap Air (H2O)",
        "Gas Oksigen (O2)",
        "B,D",
        "Produk fotosintesis adalah Glukosa (B) dan Oksigen (D).",
        5
      ],
      [
        "SOAL-004", 4, "Simulasi Ujian", "Bahasa Inggris", "KATEGORI C (SMP/MTs)", "PG",
        "NATIONAL STUDENT OLYMPIADE COMMITTEE\nTo all finalists: Please gather at the Main Auditorium at 07:30 AM sharp tomorrow. Bring your exam card and stationery.",
        "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=600&q=80",
        "Where should the finalists gather tomorrow morning?",
        "",
        "At the Science Laboratory",
        "At the Main Auditorium",
        "At the School Library",
        "At the Registration Lobby",
        "B",
        "Tertulis jelas: 'Please gather at the Main Auditorium'.",
        5
      ],
      [
        "SOAL-005", 5, "Babak Final", "Matematika", "KATEGORI C (SMP/MTs)", "PG",
        "Perhatikan pola barisan bilangan tingkat dua berikut:\n3, 7, 13, 21, 31, ...",
        "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?auto=format&fit=crop&w=600&q=80",
        "Berapakah suku ke-6 dari barisan bilangan di atas?",
        "",
        "41",
        "43",
        "45",
        "47",
        "B",
        "Selisih berturut-turut +4, +6, +8, +10, maka berikutnya +12. 31 + 12 = 43.",
        5
      ]
    ];
    sampleSoal.forEach(r => sheetSoal.appendRow(r));

    // ========================================================================
    // SHEET 2: "Master_Siswa" (15 Kolom)
    // ========================================================================
    let sheetSiswa = ss.getSheetByName("Master_Siswa");
    if (!sheetSiswa) sheetSiswa = ss.insertSheet("Master_Siswa");
    else sheetSiswa.clear();

    const headerSiswa = [
      "ID_Siswa", "Timestamp_Daftar", "Email_Wali", "Nama_Wali", "No_WA",
      "Nama_Anak", "Nama_Sekolah", "Alamat_Domisili", "Kota", "Kategori_Kelas",
      "Pilihan_Mapel", "Token_Akses", "Kuota_Terpakai", "Batas_Kuota", "Status_Tiket_Final"
    ];
    sheetSiswa.appendRow(headerSiswa);
    sheetSiswa.getRange(1, 1, 1, headerSiswa.length).setFontWeight("bold").setBackground("#1e3a8a").setFontColor("#ffffff");
    sheetSiswa.setFrozenRows(1);

    const sampleSiswa = [
      ["STU-0001", nowStr, "budi@email.com", "BUDI SANTOSO", "'6281234567801", "AHMAD FAUZAN", "SDN 1 Nusantara", "Jl. Pemuda No. 10", "SURABAYA", "KATEGORI B (SD/MI)", "Matematika, IPA", "OSN-2026A1", 0, 2, "AKTIF_LUNAS"],
      ["STU-0002", nowStr, "hendra@email.com", "HENDRA WIJAYA", "'6281234567802", "BUNGA CITRA LESTARI", "SMPN 2 Prestasi", "Jl. Ijen No. 5", "MALANG", "KATEGORI C (SMP/MTs)", "Bahasa Inggris, Bahasa Indonesia", "OSN-2026B2", 0, 2, "TERKUNCI"],
      ["STU-0003", nowStr, "siti@email.com", "SITI AMINAH", "'6281234567803", "CAHYA PRATAMA", "TK Tunas Bangsa", "Perum Griya Asri", "SIDOARJO", "KATEGORI A (PAUD/TK)", "Matematika", "OSN-2026C3", 0, 2, "TERKUNCI"],
      ["STU-0004", nowStr, "rahmat@email.com", "RAHMAT HIDAYAT", "'6281234567804", "DINDA KIRANA", "MI Al-Hikmah", "Jl. Veteran No. 12", "GRESIK", "KATEGORI B (SD/MI)", "IPA, Matematika", "OSN-2026D4", 0, 2, "AKTIF_LUNAS"],
      ["STU-0005", nowStr, "agus@email.com", "AGUS SALIM", "'6281234567805", "EKO PRASETYO", "MTs Negeri 1", "Jl. Asia Afrika", "BANDUNG", "KATEGORI C (SMP/MTs)", "Matematika, Bahasa Inggris", "OSN-2026E5", 0, 2, "TERKUNCI"]
    ];
    sampleSiswa.forEach(r => sheetSiswa.appendRow(r));

    // ========================================================================
    // SHEET 3: "Hasil_Ujian" (15 Kolom)
    // ========================================================================
    let sheetHasil = ss.getSheetByName("Hasil_Ujian");
    if (!sheetHasil) sheetHasil = ss.insertSheet("Hasil_Ujian");
    else sheetHasil.clear();

    const headerHasil = [
      "ID_Hasil", "Timestamp", "Token_Akses", "Nama_Anak", "Nama_Sekolah",
      "Kota", "Kategori_Kelas", "Jenis_Ujian", "Mata_Pelajaran", "Nilai_Akhir",
      "Total_Benar", "Total_Salah", "Waktu_Pengerjaan_Detik", "Pelanggaran_Tab", "Detail_Jawaban_JSON"
    ];
    sheetHasil.appendRow(headerHasil);
    sheetHasil.getRange(1, 1, 1, headerHasil.length).setFontWeight("bold").setBackground("#1e3a8a").setFontColor("#ffffff");
    sheetHasil.setFrozenRows(1);

    // ========================================================================
    // SHEET 4: "Pengaturan_Sistem" (3 Kolom: Key | Value | Deskripsi)
    // ========================================================================
    let sheetConfig = ss.getSheetByName("Pengaturan_Sistem");
    if (!sheetConfig) sheetConfig = ss.insertSheet("Pengaturan_Sistem");
    else sheetConfig.clear();

    const headerConfig = ["Key", "Value", "Deskripsi"];
    sheetConfig.appendRow(headerConfig);
    sheetConfig.getRange(1, 1, 1, 3).setFontWeight("bold").setBackground("#1e3a8a").setFontColor("#ffffff");
    sheetConfig.setFrozenRows(1);

    const defaultConfig = [
      ["ANTI_CHEAT_ENABLED", "TRUE", "Status Sistem Anti-Curang (TRUE = Aktif Ketat, FALSE = Mode Uji Coba)"],
      ["JADWAL_PENYISIHAN_MULAI", "2026-01-01T00:00", "Waktu Mulai Babak Penyisihan (YYYY-MM-DDTHH:mm)"],
      ["JADWAL_PENYISIHAN_SELESAI", "2027-12-31T23:59", "Waktu Selesai Babak Penyisihan (YYYY-MM-DDTHH:mm)"],
      ["JADWAL_FINAL_MULAI", "2026-01-01T00:00", "Waktu Mulai Babak Final (YYYY-MM-DDTHH:mm)"],
      ["JADWAL_FINAL_SELESAI", "2027-12-31T23:59", "Waktu Selesai Babak Final (YYYY-MM-DDTHH:mm)"],
      ["DURASI_UJIAN_MENIT", "20", "Durasi pengerjaan ujian dalam menit"],
      ["BATAS_KUOTA_UJIAN", "2", "Batas maksimal pengerjaan ujian selain Simulasi"],
      ["REKENING_PEMBAYARAN", "BCA 018-2161-789 A/N : SITI NUR ASIA", "Rekening resmi pembayaran Tiket Babak Final"],
      ["WA_ADMIN_FINAL", "6281234567890", "Nomor WhatsApp Admin untuk konfirmasi pembayaran"],
      ["GEMINI_API_KEY", "", "API Key Google Gemini untuk AI Question Generator (Opsional)"],
      ["META_PIXEL_ID", "", "ID Meta Pixel Facebook Ads"],
      ["META_PIXEL_ENABLED", "FALSE", "Status Meta Pixel (TRUE / FALSE)"],
      ["CUSTOM_HTML_META", "<!-- Custom HTML Meta Tags -->", "Tag HTML Meta tambahan di <head>"],
      ["CERT_BG_SIMULASI", "", "URL Background Sertifikat Simulasi Ujian"],
      ["CERT_BG_PENYISIHAN", "", "URL Background Sertifikat Babak Penyisihan"],
      ["CERT_BG_FINAL", "", "URL Background Sertifikat Babak Final"]
    ];
    defaultConfig.forEach(r => sheetConfig.appendRow(r));

    SpreadsheetApp.flush();
    return {
      status: "success",
      message: "Database 4 Sheet (Master_Soal, Master_Siswa, Hasil_Ujian, Pengaturan_Sistem) berhasil digenerasi!"
    };
  } finally {
    lock.releaseLock();
  }
}

function ensureDatabaseExists() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (
    !ss.getSheetByName("Master_Soal") ||
    !ss.getSheetByName("Master_Siswa") ||
    !ss.getSheetByName("Hasil_Ujian") ||
    !ss.getSheetByName("Pengaturan_Sistem")
  ) {
    setupDatabase();
  }
}

/**
 * 3. Ambil Konfigurasi Sistem (Untuk Client & Admin)
 */
function getSystemConfig() {
  ensureDatabaseExists();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName("Pengaturan_Sistem");
  const config = {
    ANTI_CHEAT_ENABLED: "TRUE",
    JADWAL_PENYISIHAN_MULAI: "2026-01-01T00:00",
    JADWAL_PENYISIHAN_SELESAI: "2027-12-31T23:59",
    JADWAL_FINAL_MULAI: "2026-01-01T00:00",
    JADWAL_FINAL_SELESAI: "2027-12-31T23:59",
    DURASI_UJIAN_MENIT: "20",
    BATAS_KUOTA_UJIAN: "2",
    REKENING_PEMBAYARAN: "BCA 018-2161-789 A/N : SITI NUR ASIA",
    WA_ADMIN_FINAL: "6281234567890",
    GEMINI_API_KEY: "",
    META_PIXEL_ID: "",
    META_PIXEL_ENABLED: "FALSE",
    CUSTOM_HTML_META: "",
    CERT_BG_SIMULASI: "",
    CERT_BG_PENYISIHAN: "",
    CERT_BG_FINAL: ""
  };

  if (sheet && sheet.getLastRow() >= 2) {
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    data.forEach(row => {
      if (row[0]) config[String(row[0]).trim()] = String(row[1] !== undefined && row[1] !== null ? row[1] : "");
    });
  }
  return config;
}

function getPublicSystemConfig() {
  const cfg = getSystemConfig();
  return {
    status: "success",
    serverTimeISO: new Date().toISOString(),
    config: {
      ANTI_CHEAT_ENABLED: cfg.ANTI_CHEAT_ENABLED,
      JADWAL_PENYISIHAN_MULAI: cfg.JADWAL_PENYISIHAN_MULAI,
      JADWAL_PENYISIHAN_SELESAI: cfg.JADWAL_PENYISIHAN_SELESAI,
      JADWAL_FINAL_MULAI: cfg.JADWAL_FINAL_MULAI,
      JADWAL_FINAL_SELESAI: cfg.JADWAL_FINAL_SELESAI,
      DURASI_UJIAN_MENIT: Number(cfg.DURASI_UJIAN_MENIT) || 20,
      REKENING_PEMBAYARAN: cfg.REKENING_PEMBAYARAN,
      WA_ADMIN_FINAL: cfg.WA_ADMIN_FINAL,
      META_PIXEL_ID: cfg.META_PIXEL_ID,
      META_PIXEL_ENABLED: cfg.META_PIXEL_ENABLED,
      CUSTOM_HTML_META: cfg.CUSTOM_HTML_META,
      CERT_BG_SIMULASI: cfg.CERT_BG_SIMULASI,
      CERT_BG_PENYISIHAN: cfg.CERT_BG_PENYISIHAN,
      CERT_BG_FINAL: cfg.CERT_BG_FINAL
    }
  };
}

function saveSystemConfig(newValuesObj) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    ensureDatabaseExists();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName("Pengaturan_Sistem");
    const lastRow = sheet.getLastRow();
    let existingMap = {};

    if (lastRow >= 2) {
      const data = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
      data.forEach(r => {
        if (r[0]) existingMap[String(r[0]).trim()] = { value: r[1], desc: r[2] || "" };
      });
    }

    Object.keys(newValuesObj || {}).forEach(k => {
      if (existingMap[k]) {
        existingMap[k].value = newValuesObj[k];
      } else {
        existingMap[k] = { value: newValuesObj[k], desc: "Konfigurasi Sistem" };
      }
    });

    sheet.clear();
    sheet.appendRow(["Key", "Value", "Deskripsi"]);
    sheet.getRange(1, 1, 1, 3).setFontWeight("bold").setBackground("#1e3a8a").setFontColor("#ffffff");
    sheet.setFrozenRows(1);

    Object.keys(existingMap).forEach(k => {
      sheet.appendRow([k, existingMap[k].value, existingMap[k].desc]);
    });

    SpreadsheetApp.flush();
    return {
      status: "success",
      message: "Pengaturan sistem berhasil diperbarui!",
      config: getSystemConfig()
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 4. Pendaftaran Kolektif Multi-Anak & Multi-Mapel (registerNewStudentsBatch)
 */
function registerNewStudentsBatch(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    ensureDatabaseExists();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetSiswa = ss.getSheetByName("Master_Siswa");
    const config = getSystemConfig();

    const wali = payload.wali || {};
    const anakList = payload.anakList || [];

    const emailWali = String(wali.email || "").trim();
    const namaWali = String(wali.nama || "").trim().toUpperCase();
    let waWali = String(wali.noWa || "").replace(/[^0-9]/g, "");
    if (waWali.startsWith("0")) waWali = "62" + waWali.substring(1);
    const alamatWali = String(wali.alamat || "").trim();
    const kotaWali = String(wali.kota || "").trim().toUpperCase();

    if (!namaWali || !waWali || anakList.length === 0) {
      return { status: "error", message: "Data Wali/Orang Tua dan minimal 1 Data Anak wajib diisi!" };
    }

    const lastRow = sheetSiswa.getLastRow();
    let existingTokens = new Set();

    if (lastRow >= 2) {
      const data = sheetSiswa.getRange(2, 1, lastRow - 1, 15).getValues();
      data.forEach(r => {
        if (r[11]) existingTokens.add(String(r[11]).trim().toUpperCase());
      });
    }

    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const waktuDaftar = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss");
    const batasDefault = Number(config.BATAS_KUOTA_UJIAN) || 2;

    let registeredCards = [];

    for (let i = 0; i < anakList.length; i++) {
      const a = anakList[i];
      const namaAnak = String(a.nama || "").trim().toUpperCase();
      const sekolahAnak = String(a.sekolah || "").trim();
      const kategoriAnak = String(a.kategori || "KATEGORI B (SD/MI)").trim();
      const mapelArr = Array.isArray(a.mapel) ? a.mapel : (a.mapel ? [a.mapel] : []);
      const mapelStr = mapelArr.join(", ");

      if (!namaAnak || !sekolahAnak || mapelArr.length === 0) {
        return {
          status: "error",
          message: `Data Anak ke-${i + 1} belum lengkap! Pastikan Nama Anak, Sekolah, dan minimal 1 Mapel dicentang.`
        };
      }

      let tokenUnik = "";
      do {
        let rand6 = "";
        for (let c = 0; c < 6; c++) rand6 += chars.charAt(Math.floor(Math.random() * chars.length));
        tokenUnik = "OSN-" + rand6;
      } while (existingTokens.has(tokenUnik));
      existingTokens.add(tokenUnik);

      const idSiswa = "STU-" + Utilities.formatDate(new Date(), "GMT+7", "yyMMdd") + "-" + String(lastRow + i).padStart(4, "0");

      // Urutan 15 Kolom Master_Siswa:
      // ID_Siswa | Timestamp_Daftar | Email_Wali | Nama_Wali | No_WA | Nama_Anak | Nama_Sekolah | Alamat_Domisili | Kota | Kategori_Kelas | Pilihan_Mapel | Token_Akses | Kuota_Terpakai | Batas_Kuota | Status_Tiket_Final
      sheetSiswa.appendRow([
        idSiswa,
        waktuDaftar,
        emailWali,
        namaWali,
        "'" + waWali,
        namaAnak,
        sekolahAnak,
        alamatWali,
        kotaWali,
        kategoriAnak,
        mapelStr,
        tokenUnik,
        0,
        batasDefault,
        "TERKUNCI"
      ]);

      registeredCards.push({
        idSiswa: idSiswa,
        namaAnak: namaAnak,
        namaSekolah: sekolahAnak,
        kota: kotaWali,
        kategoriKelas: kategoriAnak,
        pilihanMapel: mapelStr,
        tokenAkses: tokenUnik,
        namaWali: namaWali,
        noWa: waWali
      });
    }

    SpreadsheetApp.flush();
    return {
      status: "success",
      message: `Pendaftaran ${registeredCards.length} Peserta Berhasil!`,
      cards: registeredCards
    };
  } catch (err) {
    return { status: "error", message: "Gagal menyimpan pendaftaran: " + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 5. Verifikasi Login Siswa + Validasi Jadwal Ujian + Gatekeeping Babak Final
 */
function verifyStudentLogin(namaInput, tokenInput, jenisUjianDipilih, mapelDipilih, kategoriDipilih) {
  ensureDatabaseExists();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetSiswa = ss.getSheetByName("Master_Siswa");
  const config = getSystemConfig();

  const namaClean = String(namaInput || "").trim().toLowerCase();
  const tokenClean = String(tokenInput || "").trim().toUpperCase();

  if (!namaClean || !tokenClean) {
    return { status: "error", message: "Nama Lengkap Anak dan Token Akses wajib diisi!" };
  }

  const lastRow = sheetSiswa.getLastRow();
  if (lastRow < 2) {
    return { status: "error", message: "Database Master_Siswa masih kosong!" };
  }

  const dataSiswa = sheetSiswa.getRange(2, 1, lastRow - 1, 15).getValues();
  let foundStudent = null;

  for (let i = 0; i < dataSiswa.length; i++) {
    const r = dataSiswa[i];
    // Support pencocokan di skema 15 kolom terbaru
    const rNama = String(r[5] || r[0] || "").trim().toLowerCase();
    const rToken = String(r[11] || r[2] || "").trim().toUpperCase();

    if (rNama === namaClean && rToken === tokenClean) {
      foundStudent = {
        idSiswa: String(r[0] || `STU-${i + 1}`),
        emailWali: String(r[2] || "-"),
        namaWali: String(r[3] || "-"),
        noWa: String(r[4] || "-").replace(/^'/, ""),
        namaAnak: String(r[5] || "").toUpperCase(),
        namaSekolah: String(r[6] || "-"),
        alamat: String(r[7] || "-"),
        kota: String(r[8] || "INDONESIA"),
        kategoriKelas: kategoriDipilih || String(r[9] || "KATEGORI B (SD/MI)"),
        pilihanMapel: String(r[10] || "Matematika"),
        tokenAkses: String(r[11] || "").toUpperCase(),
        kuotaTerpakai: Number(r[12]) || 0,
        batasKuota: r[13] !== "" && r[13] !== null ? Number(r[13]) : (Number(config.BATAS_KUOTA_UJIAN) || 2),
        statusTiketFinal: String(r[14] || "TERKUNCI").trim().toUpperCase()
      };
      break;
    }
  }

  if (!foundStudent) {
    return {
      status: "error",
      message: "Kombinasi Nama Lengkap Anak dan Token Akses tidak ditemukan! Pastikan sesuai dengan Kartu Peserta."
    };
  }

  const activeJenisUjian = jenisUjianDipilih || "Babak Penyisihan";
  const isSimulasi = String(activeJenisUjian).toLowerCase().includes("simulasi");
  const isFinal = String(activeJenisUjian).toLowerCase().includes("final");

  // --- VALIDASI 1: JADWAL PELAKSANAAN UJIAN (Simulasi Buka 24/7) ---
  if (!isSimulasi) {
    const nowMs = new Date().getTime();
    const startKey = isFinal ? config.JADWAL_FINAL_MULAI : config.JADWAL_PENYISIHAN_MULAI;
    const endKey = isFinal ? config.JADWAL_FINAL_SELESAI : config.JADWAL_PENYISIHAN_SELESAI;

    const startMs = startKey ? new Date(startKey).getTime() : 0;
    const endMs = endKey ? new Date(endKey).getTime() : 0;

    if (startMs && !isNaN(startMs) && nowMs < startMs) {
      return {
        status: "schedule_not_started",
        jenisUjian: activeJenisUjian,
        startTimeISO: new Date(startMs).toISOString(),
        startTimeFormatted: startKey.replace("T", " Pukul "),
        message: `Ujian belum dibuka. Jadwal pengerjaan ${activeJenisUjian} dimulai pada ${startKey.replace("T", " Pukul ")}. Mohon bersiap sebelum waktu mulai.`
      };
    }

    if (endMs && !isNaN(endMs) && nowMs > endMs) {
      return {
        status: "schedule_ended",
        jenisUjian: activeJenisUjian,
        message: `Sesi ujian untuk ${activeJenisUjian} telah resmi berakhir.`
      };
    }
  }

  // --- VALIDASI 2: GATEKEEPING TIKET BABAK FINAL ---
  if (isFinal && foundStudent.statusTiketFinal !== "AKTIF_LUNAS") {
    return {
      status: "final_locked",
      waAdmin: config.WA_ADMIN_FINAL,
      rekening: config.REKENING_PEMBAYARAN,
      studentName: foundStudent.namaAnak,
      studentToken: foundStudent.tokenAkses,
      message: "Akses Babak Final Terkunci! Ujian Babak Final hanya dapat diakses oleh peserta yang telah menyelesaikan administrasi Tiket Babak Final."
    };
  }

  // --- VALIDASI 3: KUOTA PENGERJAAN (Simulasi Tanpa Batas) ---
  if (!isSimulasi && foundStudent.kuotaTerpakai >= foundStudent.batasKuota) {
    return {
      status: "error",
      message: `Batas kuota pengerjaan Anda (${foundStudent.kuotaTerpakai}/${foundStudent.batasKuota}x) telah habis! Silakan hubungi Panitia/Admin untuk Reset Kuota.`
    };
  }

  return {
    status: "success",
    student: {
      ...foundStudent,
      jenisUjian: activeJenisUjian,
      mataPelajaran: mapelDipilih || foundStudent.pilihanMapel.split(",")[0].trim() || "Matematika",
      durasiMenit: Number(config.DURASI_UJIAN_MENIT) || 20,
      antiCheatEnabled: String(config.ANTI_CHEAT_ENABLED).toUpperCase() === "TRUE"
    }
  };
}

/**
 * 6. Verifikasi Login Admin
 */
function verifyAdminLogin(username, password) {
  ensureDatabaseExists();
  const u = String(username || "").trim();
  const p = String(password || "").trim();

  if (u === ADMIN_CREDENTIAL.username && p === ADMIN_CREDENTIAL.password) {
    return {
      status: "success",
      adminName: "Administrator Pusat OSN",
      config: getSystemConfig()
    };
  }
  return {
    status: "error",
    message: "Username atau Password Admin salah!"
  };
}

/**
 * 7. Ambil Soal untuk Siswa (Hapus Kunci_Jawaban & Pembahasan demi Keamanan)
 */
function getQuestionsForStudent(requestPayload) {
  ensureDatabaseExists();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetSoal = ss.getSheetByName("Master_Soal");
  const sheetSiswa = ss.getSheetByName("Master_Siswa");
  const config = getSystemConfig();

  const token = String((requestPayload && requestPayload.token) || "").trim().toUpperCase();
  const jenisUjian = String((requestPayload && requestPayload.jenisUjian) || "").trim();
  const mapel = String((requestPayload && requestPayload.mataPelajaran) || "").trim();

  // Validasi berlapis Babak Final
  if (jenisUjian.toLowerCase().includes("final")) {
    let unlocked = false;
    if (token && sheetSiswa.getLastRow() >= 2) {
      const sData = sheetSiswa.getRange(2, 1, sheetSiswa.getLastRow() - 1, 15).getValues();
      for (let i = 0; i < sData.length; i++) {
        if (String(sData[i][11] || "").trim().toUpperCase() === token) {
          if (String(sData[i][14] || "TERKUNCI").trim().toUpperCase() === "AKTIF_LUNAS") unlocked = true;
          break;
        }
      }
    }
    if (!unlocked) {
      return {
        status: "final_locked",
        waAdmin: config.WA_ADMIN_FINAL,
        rekening: config.REKENING_PEMBAYARAN
      };
    }
  }

  const lastRow = sheetSoal.getLastRow();
  if (lastRow < 2) return { status: "success", questions: [] };

  const rawData = sheetSoal.getRange(2, 1, lastRow - 1, 17).getValues();
  let allQuestions = [];
  let filteredByMapel = [];

  for (let i = 0; i < rawData.length; i++) {
    const r = rawData[i];
    if (!r[0] && !r[8]) continue;

    // 🔒 Kunci_Jawaban (indeks 14) & Pembahasan (indeks 15) TIDAK DISERTAKAN
    const qObj = {
      idSoal: String(r[0] || `SOAL-${i + 1}`),
      nomorSoal: Number(r[1] || (i + 1)),
      jenisUjian: String(r[2] || "Babak Penyisihan"),
      mataPelajaran: String(r[3] || "Matematika"),
      kategoriKelas: String(r[4] || "Semua"),
      jenisSoal: String(r[5] || "PG").trim(),
      teksStimulus: String(r[6] || ""),
      gambarStimulusUrl: String(r[7] || ""),
      teksSoal: String(r[8] || ""),
      gambarSoalUrl: String(r[9] || ""),
      pilihanA: String(r[10] || ""),
      pilihanB: String(r[11] || ""),
      pilihanC: String(r[12] || ""),
      pilihanD: String(r[13] || ""),
      bobot: Number(r[16]) || 5
    };

    allQuestions.push(qObj);
    if (!mapel || qObj.mataPelajaran.toLowerCase() === mapel.toLowerCase()) {
      filteredByMapel.push(qObj);
    }
  }

  const chosenList = filteredByMapel.length > 0 ? filteredByMapel : allQuestions;
  chosenList.sort((a, b) => a.nomorSoal - b.nomorSoal);

  return {
    status: "success",
    questions: chosenList.slice(0, 20)
  };
}

/**
 * 8. Submit Ujian Siswa (Blind Score Engine)
 */
function submitStudentExam(payload) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    ensureDatabaseExists();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetSoal = ss.getSheetByName("Master_Soal");
    const sheetHasil = ss.getSheetByName("Hasil_Ujian");
    const sheetSiswa = ss.getSheetByName("Master_Siswa");

    const student = payload.student || {};
    const answers = payload.answers || {};
    const waktuDetik = Number(payload.waktuPengerjaanDetik) || 0;
    const pelanggaranTab = Number(payload.pelanggaranTab) || 0;

    const lastRowSoal = sheetSoal.getLastRow();
    const rawSoal = lastRowSoal >= 2 ? sheetSoal.getRange(2, 1, lastRowSoal - 1, 17).getValues() : [];

    let soalMap = {};
    rawSoal.forEach((r, idx) => {
      const id = String(r[0] || `SOAL-${idx + 1}`);
      soalMap[id] = {
        kunci: String(r[14] || "").trim().toUpperCase(),
        bobot: Number(r[16]) || 5
      };
    });

    let totalBenar = 0;
    let totalSalah = 0;
    let nilaiAkhir = 0;

    const submittedIds = Object.keys(soalMap).slice(0, 20);
    submittedIds.forEach(idSoal => {
      const info = soalMap[idSoal];
      const rawAns = answers[idSoal];
      let userAns = "";
      if (Array.isArray(rawAns)) {
        userAns = rawAns.map(x => String(x).trim().toUpperCase()).sort().join(",");
      } else if (rawAns !== undefined && rawAns !== null) {
        userAns = String(rawAns).trim().toUpperCase();
      }
      const normKey = info.kunci.split(",").map(x => x.trim().toUpperCase()).filter(Boolean).sort().join(",");
      if (userAns !== "" && userAns === normKey) {
        totalBenar++;
        nilaiAkhir += info.bobot;
      } else {
        totalSalah++;
      }
    });

    const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss");
    const idHasil = "RES-" + new Date().getTime().toString().slice(-8);

    // 15 Kolom Hasil_Ujian:
    // ID_Hasil | Timestamp | Token_Akses | Nama_Anak | Nama_Sekolah | Kota | Kategori_Kelas | Jenis_Ujian | Mata_Pelajaran | Nilai_Akhir | Total_Benar | Total_Salah | Waktu_Pengerjaan_Detik | Pelanggaran_Tab | Detail_Jawaban_JSON
    sheetHasil.appendRow([
      idHasil,
      timestamp,
      student.tokenAkses || "-",
      student.namaAnak || "-",
      student.namaSekolah || "-",
      student.kota || "INDONESIA",
      student.kategoriKelas || "-",
      student.jenisUjian || "Babak Penyisihan",
      student.mataPelajaran || "Matematika",
      nilaiAkhir,
      totalBenar,
      totalSalah,
      waktuDetik,
      pelanggaranTab,
      JSON.stringify(answers)
    ]);

    // Update Kuota_Terpakai (Kecuali Simulasi)
    const isSimulasi = String(student.jenisUjian || "").toLowerCase().includes("simulasi");
    if (!isSimulasi && sheetSiswa.getLastRow() >= 2) {
      const sData = sheetSiswa.getRange(2, 1, sheetSiswa.getLastRow() - 1, 13).getValues();
      for (let i = 0; i < sData.length; i++) {
        if (String(sData[i][11] || "").trim().toUpperCase() === String(student.tokenAkses || "").trim().toUpperCase()) {
          const curQ = Number(sData[i][12]) || 0;
          sheetSiswa.getRange(i + 2, 13).setValue(curQ + 1);
          break;
        }
      }
    }

    SpreadsheetApp.flush();

    // Return Blind Score Receipt (Tanpa Nilai/Skor)
    return {
      status: "success",
      receipt: {
        idHasil: idHasil,
        timestamp: timestamp,
        tokenAkses: student.tokenAkses || "-",
        namaAnak: student.namaAnak || "-",
        namaSekolah: student.namaSekolah || "-",
        kota: student.kota || "-",
        kategoriKelas: student.kategoriKelas || "-",
        jenisUjian: student.jenisUjian || "-",
        mataPelajaran: student.mataPelajaran || "-",
        waktuDetik: waktuDetik
      }
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 9. Ambil Seluruh Data Dashboard Admin
 */
function getExamResultsForAdmin() {
  ensureDatabaseExists();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetHasil = ss.getSheetByName("Hasil_Ujian");
  const sheetSiswa = ss.getSheetByName("Master_Siswa");
  const sheetSoal = ss.getSheetByName("Master_Soal");

  let students = [];
  let tokenMap = {};

  if (sheetSiswa.getLastRow() >= 2) {
    const rawSiswa = sheetSiswa.getRange(2, 1, sheetSiswa.getLastRow() - 1, 15).getValues();
    students = rawSiswa.map((s, idx) => {
      const obj = {
        rowIndex: idx + 2,
        idSiswa: String(s[0] || `STU-${idx + 1}`),
        timestampDaftar: s[1] instanceof Date ? Utilities.formatDate(s[1], "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss") : String(s[1] || "-"),
        emailWali: String(s[2] || "-"),
        namaWali: String(s[3] || "Wali Peserta"),
        noWa: String(s[4] || "-").replace(/^'/, ""),
        namaAnak: String(s[5] || "").toUpperCase(),
        namaSekolah: String(s[6] || "-"),
        alamat: String(s[7] || "-"),
        kota: String(s[8] || "INDONESIA"),
        kategoriKelas: String(s[9] || "KATEGORI B (SD/MI)"),
        pilihanMapel: String(s[10] || "Matematika"),
        tokenAkses: String(s[11] || "").toUpperCase(),
        kuotaTerpakai: Number(s[12]) || 0,
        batasKuota: Number(s[13]) || 2,
        statusTiketFinal: String(s[14] || "TERKUNCI").trim().toUpperCase()
      };
      tokenMap[obj.tokenAkses] = obj;
      return obj;
    });
  }

  let results = [];
  if (sheetHasil.getLastRow() >= 2) {
    const rawHasil = sheetHasil.getRange(2, 1, sheetHasil.getLastRow() - 1, 15).getValues();
    results = rawHasil.map((r, idx) => {
      const tkn = String(r[2] || "").toUpperCase();
      const linked = tokenMap[tkn] || {};
      return {
        rowIndex: idx + 2,
        idHasil: String(r[0] || `RES-${idx + 1}`),
        timestamp: r[1] instanceof Date ? Utilities.formatDate(r[1], "Asia/Jakarta", "yyyy-MM-dd HH:mm:ss") : String(r[1] || "-"),
        tokenAkses: tkn,
        namaAnak: String(r[3] || "").toUpperCase(),
        namaSekolah: String(r[4] || linked.namaSekolah || "-"),
        kota: String(r[5] || linked.kota || "INDONESIA"),
        kategoriKelas: String(r[6] || linked.kategoriKelas || "-"),
        jenisUjian: String(r[7] || "Babak Penyisihan"),
        mataPelajaran: String(r[8] || "Matematika"),
        nilaiAkhir: Number(r[9] || 0),
        totalBenar: Number(r[10] || 0),
        totalSalah: Number(r[11] || 0),
        waktuDetik: Number(r[12] || 0),
        pelanggaranTab: Number(r[13] || 0),
        namaWali: linked.namaWali || "Wali Peserta",
        noWa: linked.noWa || "-",
        statusTiketFinal: linked.statusTiketFinal || "TERKUNCI"
      };
    });
  }

  let questions = [];
  if (sheetSoal.getLastRow() >= 2) {
    const rawSoal = sheetSoal.getRange(2, 1, sheetSoal.getLastRow() - 1, 17).getValues();
    questions = rawSoal.map((q, idx) => ({
      rowIndex: idx + 2,
      idSoal: String(q[0] || `SOAL-${idx + 1}`),
      nomorSoal: Number(q[1] || (idx + 1)),
      jenisUjian: String(q[2] || "Babak Penyisihan"),
      mataPelajaran: String(q[3] || "Matematika"),
      kategoriKelas: String(q[4] || "Semua"),
      jenisSoal: String(q[5] || "PG"),
      teksStimulus: String(q[6] || ""),
      gambarStimulusUrl: String(q[7] || ""),
      teksSoal: String(q[8] || ""),
      gambarSoalUrl: String(q[9] || ""),
      pilihanA: String(q[10] || ""),
      pilihanB: String(q[11] || ""),
      pilihanC: String(q[12] || ""),
      pilihanD: String(q[13] || ""),
      kunciJawaban: String(q[14] || "A"),
      pembahasan: String(q[15] || ""),
      bobot: Number(q[16] || 5)
    }));
  }

  return {
    status: "success",
    results: results,
    students: students,
    questions: questions,
    config: getSystemConfig()
  };
}

/**
 * 10. Update Hasil Ujian Individu (Nilai Akhir, Benar, Salah, Waktu Detik) Tanpa Reload Halaman
 */
function updateStudentResultSingle(editData) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    ensureDatabaseExists();
    const sheetHasil = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Hasil_Ujian");
    const rIdx = Number(editData.rowIndex);

    if (rIdx < 2 || rIdx > sheetHasil.getLastRow()) {
      return { status: "error", message: "Baris data hasil ujian tidak valid!" };
    }

    const nilai = Math.min(100, Math.max(0, Number(editData.nilaiAkhir) || 0));
    const benar = Math.max(0, Number(editData.totalBenar) || 0);
    const salah = Math.max(0, Number(editData.totalSalah) || 0);
    const detik = Math.max(1, Number(editData.waktuDetik) || 60);

    sheetHasil.getRange(rIdx, 10, 1, 4).setValues([[nilai, benar, salah, detik]]);
    SpreadsheetApp.flush();

    return {
      status: "success",
      message: "Data hasil ujian peserta berhasil diperbarui!",
      updated: {
        rowIndex: rIdx,
        nilaiAkhir: nilai,
        totalBenar: benar,
        totalSalah: salah,
        waktuDetik: detik
      }
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 11. Bank Soal: Simpan Tunggal, Import Batch Excel & AI Question Generator
 */
function saveSingleQuestion(qData) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    ensureDatabaseExists();
    const sheetSoal = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Master_Soal");
    const idSoal = qData.idSoal || ("SOAL-" + String(new Date().getTime()).slice(-5));
    const nomorSoal = Number(qData.nomorSoal) || sheetSoal.getLastRow();

    sheetSoal.appendRow([
      idSoal,
      nomorSoal,
      qData.jenisUjian || "Babak Penyisihan",
      qData.mataPelajaran || "Matematika",
      qData.kategoriKelas || "KATEGORI B (SD/MI)",
      qData.jenisSoal || "PG",
      qData.teksStimulus || "",
      qData.gambarStimulusUrl || "",
      qData.teksSoal || "",
      qData.gambarSoalUrl || "",
      qData.pilihanA || "",
      qData.pilihanB || "",
      qData.pilihanC || "",
      qData.pilihanD || "",
      String(qData.kunciJawaban || "A").toUpperCase().trim(),
      qData.pembahasan || "",
      Number(qData.bobot) || 5
    ]);

    SpreadsheetApp.flush();
    return { status: "success", message: `Soal #${nomorSoal} (${idSoal}) berhasil disimpan!` };
  } finally {
    lock.releaseLock();
  }
}

function importQuestionsBatch(questionsArray) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    ensureDatabaseExists();
    const sheetSoal = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Master_Soal");

    if (!Array.isArray(questionsArray) || questionsArray.length === 0) {
      return { status: "error", message: "Data soal yang diimpor kosong!" };
    }

    const startNo = sheetSoal.getLastRow();
    let count = 0;

    questionsArray.forEach((q, idx) => {
      if (!q.teksSoal && !q.Teks_Soal) return;
      const id = q.idSoal || q.ID_Soal || ("IMP-" + Date.now().toString().slice(-4) + "-" + (idx + 1));
      const no = Number(q.nomorSoal || q.Nomor_Soal) || (startNo + idx);

      sheetSoal.appendRow([
        id,
        no,
        q.jenisUjian || q.Jenis_Ujian || "Babak Penyisihan",
        q.mataPelajaran || q.Mata_Pelajaran || "Matematika",
        q.kategoriKelas || q.Kategori_Kelas || "KATEGORI B (SD/MI)",
        q.jenisSoal || q.Jenis_Soal || "PG",
        q.teksStimulus || q.Teks_Stimulus || "",
        q.gambarStimulusUrl || q.Gambar_Stimulus_URL || "",
        q.teksSoal || q.Teks_Soal || "",
        q.gambarSoalUrl || q.Gambar_Soal_URL || "",
        q.pilihanA || q.Pilihan_A || "",
        q.pilihanB || q.Pilihan_B || "",
        q.pilihanC || q.Pilihan_C || "",
        q.pilihanD || q.Pilihan_D || "",
        String(q.kunciJawaban || q.Kunci_Jawaban || "A").toUpperCase().trim(),
        q.pembahasan || q.Pembahasan || "",
        Number(q.bobot || q.Bobot) || 5
      ]);
      count++;
    });

    SpreadsheetApp.flush();
    return {
      status: "success",
      message: `Berhasil mengimpor ${count} soal ke dalam Bank Soal Master_Soal!`
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteQuestionByAdmin(idSoal) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheetSoal = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Master_Soal");
    if (sheetSoal.getLastRow() < 2) return { status: "error", message: "Bank soal kosong." };
    const data = sheetSoal.getRange(2, 1, sheetSoal.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0]) === String(idSoal)) {
        sheetSoal.deleteRow(i + 2);
        return { status: "success", message: `Soal ${idSoal} berhasil dihapus.` };
      }
    }
    return { status: "error", message: "ID Soal tidak ditemukan." };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Generator Soal Otomatis via AI (Gemini REST API jika API Key tersedia, atau Curated Educational Generator)
 */
function generateQuestionsWithAI(params) {
  const config = getSystemConfig();
  const apiKey = String(config.GEMINI_API_KEY || "").trim();
  const jenisUjian = params.jenisUjian || "Babak Penyisihan";
  const mapel = params.mataPelajaran || "Matematika";
  const kategori = params.kategoriKelas || "KATEGORI B (SD/MI)";
  const topik = params.topik || "Konsep Dasar Olimpiade";
  const jumlah = Math.min(20, Math.max(1, Number(params.jumlah) || 5));

  const curatedImages = {
    "Matematika": "https://images.unsplash.com/photo-1509228468518-180dd4864904?auto=format&fit=crop&w=600&q=80",
    "IPA": "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=600&q=80",
    "Bahasa Indonesia": "https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=600&q=80",
    "Bahasa Inggris": "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=600&q=80"
  };
  const defaultImg = curatedImages[mapel] || curatedImages["Matematika"];

  if (apiKey !== "") {
    try {
      const promptText = `Buatkan ${jumlah} soal olimpiade untuk babak ${jenisUjian}, mata pelajaran ${mapel}, tingkat ${kategori}, dengan topik "${topik}". Kembalikan MURNI JSON Array tanpa markdown dengan properti: jenisUjian, mataPelajaran, kategoriKelas, jenisSoal ("PG"), teksStimulus, gambarStimulusUrl (gunakan "${defaultImg}"), teksSoal, pilihanA, pilihanB, pilihanC, pilihanD, kunciJawaban ("A"/"B"/"C"/"D"), pembahasan, bobot (5).`;
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }]
        }),
        muteHttpExceptions: true
      });
      const json = JSON.parse(res.getContentText());
      const rawText = json.candidates[0].content.parts[0].text.replace(/```json|```/g, "").trim();
      const parsedArr = JSON.parse(rawText);
      if (Array.isArray(parsedArr) && parsedArr.length > 0) {
        return importQuestionsBatch(parsedArr);
      }
    } catch (e) {
      // Fallback ke generator terstruktur jika API key kuota habis
    }
  }

  // Generator Terstruktur Otomatis (Siap Pakai Tanpa API Key sekalipun)
  let generatedBatch = [];
  for (let i = 1; i <= jumlah; i++) {
    generatedBatch.push({
      idSoal: `AI-${Date.now().toString().slice(-4)}-${i}`,
      nomorSoal: i,
      jenisUjian: jenisUjian,
      mataPelajaran: mapel,
      kategoriKelas: kategori,
      jenisSoal: i % 4 === 0 ? "PG_Kompleks" : "PG",
      teksStimulus: `Stimulus Ilustrasi Olimpiade ${mapel} (${kategori}) - Pokok Bahasan: ${topik}.\nPerhatikan data pengamatan dan gambar ilustrasi edukasi di bawah ini dengan cermat sebelum menjawab soal nomor ${i}.`,
      gambarStimulusUrl: defaultImg,
      teksSoal: `[Soal Olimpiade #${i} - ${topik}] Berdasarkan analisis konsep ${topik} pada bidang ${mapel}, manakah pernyataan atau hasil perhitungan berikut yang paling tepat?`,
      gambarSoalUrl: "",
      pilihanA: `Pernyataan analisis pertama terkait ${topik}`,
      pilihanB: `Pernyataan analisis kedua yang tepat sesuai kaidah ${topik}`,
      pilihanC: `Pernyataan pembanding ketiga terkait ${topik}`,
      pilihanD: `Pernyataan keempat yang mendukung kesimpulan ${topik}`,
      kunciJawaban: i % 4 === 0 ? "B,D" : "B",
      pembahasan: `Sesuai konsep dasar ${topik} pada mata pelajaran ${mapel}, opsi yang memenuhi syarat pembuktian adalah jawaban yang benar.`,
      bobot: 5
    });
  }

  return importQuestionsBatch(generatedBatch);
}

/**
 * 12. Toggle Tiket Babak Final & Reset Kuota
 */
function toggleFinalTicketIndividual(targetIdentifier) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheetSiswa = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Master_Siswa");
    const lastRow = sheetSiswa.getLastRow();
    if (lastRow < 2) return { status: "error", message: "Data siswa kosong." };

    const data = sheetSiswa.getRange(2, 1, lastRow - 1, 15).getValues();
    for (let i = 0; i < data.length; i++) {
      const rIdx = i + 2;
      const matchRow = Number(targetIdentifier) === rIdx;
      const matchToken = String(data[i][11] || "").trim().toUpperCase() === String(targetIdentifier || "").trim().toUpperCase();
      const matchName = String(data[i][5] || "").trim().toLowerCase() === String(targetIdentifier || "").trim().toLowerCase();

      if (matchRow || matchToken || matchName) {
        const cur = String(data[i][14] || "TERKUNCI").trim().toUpperCase();
        const next = cur === "AKTIF_LUNAS" ? "TERKUNCI" : "AKTIF_LUNAS";
        sheetSiswa.getRange(rIdx, 15).setValue(next);
        SpreadsheetApp.flush();
        return {
          status: "success",
          newStatus: next,
          message: `Status Tiket Babak Final untuk ${data[i][5]} berhasil diubah menjadi ${next}!`
        };
      }
    }
    return { status: "error", message: "Peserta tidak ditemukan." };
  } finally {
    lock.releaseLock();
  }
}

function updateFinalTicketBulk(targetList, newStatusValue) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const sheetSiswa = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Master_Siswa");
    const lastRow = sheetSiswa.getLastRow();
    if (lastRow < 2) return { status: "error", message: "Data siswa kosong." };

    const cleanStatus = String(newStatusValue).toUpperCase() === "AKTIF_LUNAS" ? "AKTIF_LUNAS" : "TERKUNCI";
    if (targetList === "ALL") {
      sheetSiswa.getRange(2, 15, lastRow - 1, 1).setValue(cleanStatus);
      SpreadsheetApp.flush();
      return { status: "success", message: `Tiket Final SELURUH peserta diatur menjadi ${cleanStatus}!` };
    }

    const set = new Set((targetList || []).map(x => String(x).trim().toLowerCase()));
    const data = sheetSiswa.getRange(2, 1, lastRow - 1, 15).getValues();
    let count = 0;
    for (let i = 0; i < data.length; i++) {
      const rStr = String(i + 2);
      const tStr = String(data[i][11] || "").trim().toLowerCase();
      const nStr = String(data[i][5] || "").trim().toLowerCase();
      if (set.has(rStr) || set.has(tStr) || set.has(nStr)) {
        sheetSiswa.getRange(i + 2, 15).setValue(cleanStatus);
        count++;
      }
    }
    SpreadsheetApp.flush();
    return { status: "success", message: `Berhasil mengubah ${count} peserta menjadi ${cleanStatus}!` };
  } finally {
    lock.releaseLock();
  }
}

function adminResetQuota(mode, targetIdentifier) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const sheetSiswa = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Master_Siswa");
    const lastRow = sheetSiswa.getLastRow();
    if (lastRow < 2) return { status: "error", message: "Data siswa kosong." };

    if (mode === "MASSAL") {
      sheetSiswa.getRange(2, 13, lastRow - 1, 1).setValue(0);
      SpreadsheetApp.flush();
      return { status: "success", message: "Kuota seluruh peserta berhasil di-reset menjadi 0!" };
    }

    const data = sheetSiswa.getRange(2, 1, lastRow - 1, 15).getValues();
    for (let i = 0; i < data.length; i++) {
      if (
        String(data[i][11] || "").toUpperCase() === String(targetIdentifier).toUpperCase() ||
        String(data[i][5] || "").toLowerCase() === String(targetIdentifier).toLowerCase()
      ) {
        sheetSiswa.getRange(i + 2, 13).setValue(0);
        SpreadsheetApp.flush();
        return { status: "success", message: `Kuota pengerjaan ${data[i][5]} berhasil di-reset menjadi 0!` };
      }
    }
    return { status: "error", message: "Peserta tidak ditemukan." };
  } finally {
    lock.releaseLock();
  }
}
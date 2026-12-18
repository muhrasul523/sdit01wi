/**
 * ============================================================================
 * BTHQ SMART GRADE — GOOGLE APPS SCRIPT (Code.gs)
 * ============================================================================
 * Struktur Minimalis Hanya 3 Sheet:
 *   1. PENGATURAN   -> Identitas sekolah, layout rapor, folder Drive, rubrik, predikat
 *   2. DATA_SEKOLAH -> Guru, Kelas/Kelompok, dan Siswa (digabung rapi dalam 1 sheet)
 *   3. NILAI_BTHQ   -> Rekap & detail nilai BTHQ per siswa & per semester (Ganjil/Genap)
 *
 * Fitur Keamanan, Integritas & Auto-Backup:
 * - Pemetaan kolom DINAMIS berdasarkan nama header (bukan nomor kolom statis).
 * - Seluruh operasi tulis dilindungi LockService.getScriptLock().
 * - Nomor WA, NIS, dan ID disimpan sebagai teks agar angka 0 di depan tidak hilang.
 * - Mendukung POST text/plain;charset=utf-8 (bebas kendala CORS).
 * - Auto-Backup Spreadsheet ke Google Drive secara otomatis tepat 1 jam setelah
 *   perubahan/edit terakhir (debounced), format nama: "BACK UP - yyyy MM dd HH.mm",
 *   maksimal 100 file backup tersimpan (file terlama otomatis dibersihkan).
 * ============================================================================
 */

var CONFIG = {
  // Kosongkan jika script dibuat dari Ekstensi > Apps Script di dalam Google Sheet.
  // Isi dengan ID Spreadsheet jika dibuat sebagai Standalone Script.
  SPREADSHEET_ID: '',
  // Opsional: ID atau URL Folder induk Google Drive untuk arsip rapor PDF.
  DEFAULT_ROOT_DRIVE_FOLDER_ID: '',
  // Folder Google Drive tujuan Auto-Backup Spreadsheet.
  DEFAULT_BACKUP_FOLDER_ID: '13QF694Gt62UZhUKMt5dVn7AFM-w20GkD',
  // Batas maksimal jumlah file backup di dalam folder Drive.
  DEFAULT_BACKUP_MAX_FILES: 100,
  // Jeda 1 jam (3.600.000 ms) setelah perubahan terakhir sebelum backup dijalankan.
  BACKUP_DEBOUNCE_MS: 60 * 60 * 1000,
  // Zona waktu format nama file backup (WITA / Makassar).
  BACKUP_TIMEZONE: 'Asia/Makassar'
};

var BACKUP_PROPS = {
  LAST_EDIT_TS: 'BTHQ_LAST_EDIT_TS',
  PENDING: 'BTHQ_BACKUP_PENDING',
  LAST_BACKUP_AT: 'BTHQ_LAST_BACKUP_AT'
};

var SHEETS = {
  PENGATURAN: {
    name: 'PENGATURAN',
    headers: ['kunci', 'nilaiJson', 'diperbarui']
  },
  DATA_SEKOLAH: {
    name: 'DATA_SEKOLAH',
    headers: [
      'jenis',
      'id',
      'indukId',
      'kode',
      'nama',
      'wa',
      'peran',
      'kelas',
      'mapel',
      'gender',
      'aktif',
      'extraJson',
      'diperbarui'
    ]
  },
  NILAI_BTHQ: {
    name: 'NILAI_BTHQ',
    headers: [
      'id',
      'studentId',
      'nis',
      'namaSiswa',
      'kelasSiswa',
      'groupId',
      'namaKelompok',
      'teacherId',
      'mapel',
      'semester',
      'tahunAjaran',
      'jenjangTilawah',
      'rataTilawah',
      'rataTahfidz',
      'rataAspek',
      'nilaiAkhir',
      'predikat',
      'detailJson',
      'diperbaruiOleh',
      'diperbarui',
      'linkArsipPdf'
    ]
  }
};

/**
 * Cek status layanan (GET)
 */
function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'BTHQ Smart Grade (3-Sheet Compact + Auto-Backup Edition)',
    timestamp: new Date().toISOString()
  });
}

/**
 * Router utama (POST text/plain;charset=utf-8)
 */
function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var action = String(body.action || '');
    var payload = body.payload || {};

    switch (action) {
      case 'initDatabase':
        return jsonResponse_(handleInitDatabase_());
      case 'getBootstrapData':
        return jsonResponse_(handleGetBootstrapData_());
      case 'loginByWa':
        return jsonResponse_(handleLoginByWa_(payload));
      case 'saveTeacher':
        return jsonResponse_(handleSaveTeacher_(payload));
      case 'deleteTeacher':
        return jsonResponse_(handleDeleteEntity_('GURU', String(payload.teacherId || ''), 'Guru'));
      case 'saveGroup':
        return jsonResponse_(handleSaveGroup_(payload));
      case 'deleteGroup':
        return jsonResponse_(handleDeleteEntity_('KELOMPOK', String(payload.groupId || ''), 'Kelas/Kelompok'));
      case 'saveStudent':
        return jsonResponse_(handleSaveStudent_(payload));
      case 'deleteStudent':
        return jsonResponse_(handleDeleteEntity_('SISWA', String(payload.studentId || ''), 'Siswa'));
      case 'saveAssessment':
        return jsonResponse_(handleSaveAssessment_(payload));
      case 'saveRubric':
        return jsonResponse_(handleSaveRubric_(payload));
      case 'saveSettings':
        return jsonResponse_(handleSaveSettings_(payload));
      case 'syncDriveFolders':
        return jsonResponse_(handleSyncDriveFolders_(payload));
      case 'archiveReportPdf':
        return jsonResponse_(handleArchiveReportPdf_(payload));
      case 'syncAllData':
        return jsonResponse_(handleSyncAllData_(payload));
      case 'runManualBackup':
        return jsonResponse_(handleRunManualBackup_(payload));
      default:
        return jsonResponse_({ ok: false, message: 'Perintah tidak dikenali.' });
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      message: 'Terjadi kendala saat memproses data: ' + (err && err.message ? err.message : String(err))
    });
  }
}

/**
 * Jalankan fungsi ini 1 kali dari editor Apps Script untuk:
 * 1. Membuat 3 sheet utama (PENGATURAN, DATA_SEKOLAH, NILAI_BTHQ)
 * 2. Mengaktifkan izin Google Drive & Trigger Auto-Backup 1 jam
 * Aman dijalankan ulang — tidak menghapus data yang sudah ada.
 */
function setupDatabase() {
  var result = handleInitDatabase_();
  try {
    setupAutoBackupTrigger();
  } catch (err) {
    Logger.log('Info trigger backup: ' + String(err));
  }
  Logger.log(JSON.stringify(result));
  return result;
}

/**
 * Mengaktifkan pemicu (trigger) edit manual Spreadsheet agar pengeditan langsung di Sheet
 * juga memicu Auto-Backup 1 jam setelah edit terakhir.
 */
function setupAutoBackupTrigger() {
  var ss = getSpreadsheet_();
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'onSpreadsheetEditTrigger') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('onSpreadsheetEditTrigger')
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  // Sekaligus uji akses folder backup agar izin Drive terkonfirmasi
  var folderId = resolveBackupConfig_(ss).folderId;
  if (folderId) {
    DriveApp.getFolderById(folderId).getName();
  }
  Logger.log('Auto-backup trigger aktif untuk folder: ' + folderId);
  return { ok: true, message: 'Trigger Auto-Backup berhasil diaktifkan.' };
}

/**
 * Fungsi bantu untuk tes backup langsung dari editor Apps Script.
 */
function testBackupNow() {
  var res = createSpreadsheetBackup_('', 0);
  Logger.log(JSON.stringify(res));
  return res;
}

/**
 * Dipanggil otomatis saat ada pengeditan langsung di Google Sheet.
 */
function onSpreadsheetEditTrigger() {
  scheduleDebouncedBackup_();
}

/**
 * Dipanggil otomatis oleh Time-Based Trigger tepat 1 jam setelah perubahan terakhir.
 */
function runScheduledBackup() {
  var props = PropertiesService.getScriptProperties();
  var pending = props.getProperty(BACKUP_PROPS.PENDING);
  var lastEditRaw = props.getProperty(BACKUP_PROPS.LAST_EDIT_TS);
  var lastEditTs = Number(lastEditRaw || '0');

  // Bersihkan trigger jadwal yang sudah berjalan
  clearScheduledBackupTriggers_();

  if (pending !== 'true') {
    return;
  }

  var now = Date.now();
  var elapsed = now - lastEditTs;
  var minWait = CONFIG.BACKUP_DEBOUNCE_MS - 60000; // toleransi 1 menit

  if (lastEditTs > 0 && elapsed < minWait) {
    var remainingMs = Math.max(60000, CONFIG.BACKUP_DEBOUNCE_MS - elapsed);
    ScriptApp.newTrigger('runScheduledBackup')
      .timeBased()
      .after(remainingMs)
      .create();
    return;
  }

  var res = createSpreadsheetBackup_('', 0);
  if (res && res.ok) {
    props.setProperty(BACKUP_PROPS.PENDING, 'false');
    props.setProperty(BACKUP_PROPS.LAST_BACKUP_AT, new Date().toISOString());
  }
}

/* ============================================================================
 * HANDLERS
 * ========================================================================== */

function handleInitDatabase_() {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    ensureSheet_(ss, SHEETS.PENGATURAN);
    ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
    ensureSheet_(ss, SHEETS.NILAI_BTHQ);

    return {
      ok: true,
      message: '3 sheet utama (PENGATURAN, DATA_SEKOLAH, NILAI_BTHQ) berhasil disiapkan.',
      data: readFullDatabase_(ss)
    };
  });
}

function handleGetBootstrapData_() {
  var ss = getSpreadsheet_();
  ensureSheet_(ss, SHEETS.PENGATURAN);
  ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
  ensureSheet_(ss, SHEETS.NILAI_BTHQ);

  return {
    ok: true,
    message: 'Data berhasil dimuat.',
    data: readFullDatabase_(ss)
  };
}

function handleLoginByWa_(payload) {
  var waDigits = sanitizeDigits_(payload.waNumber);
  if (!waDigits || waDigits.length < 9) {
    return { ok: false, message: 'Nomor WhatsApp minimal 9 digit angka.' };
  }
  var targetKey = normalizePhoneKey_(waDigits);

  var ss = getSpreadsheet_();
  var sheet = ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
  var rows = readRowsAsObjects_(sheet);

  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].jenis) === 'GURU' && normalizePhoneKey_(rows[i].wa) === targetKey) {
      var user = rowToTeacher_(rows[i]);
      if (!user.active) {
        return { ok: false, message: 'Akun Anda sedang nonaktif. Silakan hubungi admin sekolah.' };
      }
      return { ok: true, message: 'Berhasil masuk.', data: user };
    }
  }

  return { ok: false, message: 'Nomor WhatsApp belum terdaftar. Silakan hubungi admin sekolah.' };
}

function handleSaveTeacher_(payload) {
  return withLock_(function () {
    var teacher = payload.teacher;
    if (!teacher || !teacher.id) {
      return { ok: false, message: 'Data guru tidak lengkap.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
    var cleanWa = sanitizeDigits_(teacher.waNumber);
    if (teacher.role !== 'superadmin' && cleanWa.length < 9) {
      return { ok: false, message: 'Nomor WhatsApp guru minimal 9 digit angka.' };
    }

    // Cegah duplikasi nomor WA guru lain (mendukung 08... maupun 628...)
    if (cleanWa) {
      var cleanKey = normalizePhoneKey_(cleanWa);
      var existing = readRowsAsObjects_(sheet);
      for (var i = 0; i < existing.length; i++) {
        if (
          String(existing[i].jenis) === 'GURU' &&
          String(existing[i].id) !== String(teacher.id) &&
          normalizePhoneKey_(existing[i].wa) === cleanKey
        ) {
          return { ok: false, message: 'Nomor WA ' + cleanWa + ' sudah dipakai guru lain.' };
        }
      }
    }

    var rowObj = {
      jenis: 'GURU',
      id: String(teacher.id),
      indukId: '',
      kode: '',
      nama: String(teacher.name || '').trim(),
      wa: cleanWa,
      peran: teacher.role === 'superadmin' ? 'superadmin' : 'guru',
      kelas: String(teacher.halaqah || ''),
      mapel: 'BTHQ',
      gender: teacher.gender === 'P' ? 'P' : 'L',
      aktif: Boolean(teacher.active),
      extraJson: JSON.stringify({
        createdAt: teacher.createdAt || new Date().toISOString(),
        signatureUrl: String(teacher.signatureUrl || ''),
        reportDate: String(teacher.reportDate || '')
      }),
      diperbarui: new Date().toISOString()
    };

    upsertRowByCompositeKey_(sheet, ['jenis', 'id'], rowObj);
    scheduleDebouncedBackup_();
    return { ok: true, message: 'Data guru berhasil disimpan.', data: teacher };
  });
}

function handleSaveGroup_(payload) {
  return withLock_(function () {
    var group = payload.group;
    if (!group || !group.id) {
      return { ok: false, message: 'Data kelompok tidak lengkap.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
    var rowObj = {
      jenis: 'KELOMPOK',
      id: String(group.id),
      indukId: String(group.teacherId || ''),
      kode: String(group.gradeLevel || ''),
      nama: String(group.name || '').trim(),
      wa: '',
      peran: '',
      kelas: String(group.gradeLevel || ''),
      mapel: String(group.subject || 'BTHQ'),
      gender: '',
      aktif: Boolean(group.active),
      extraJson: JSON.stringify({ createdAt: group.createdAt || new Date().toISOString() }),
      diperbarui: new Date().toISOString()
    };

    upsertRowByCompositeKey_(sheet, ['jenis', 'id'], rowObj);
    scheduleDebouncedBackup_();
    return { ok: true, message: 'Data kelompok berhasil disimpan.', data: group };
  });
}

function handleSaveStudent_(payload) {
  return withLock_(function () {
    var student = payload.student;
    if (!student || !student.id || !student.groupId) {
      return { ok: false, message: 'Data siswa wajib memilih kelompok terlebih dahulu.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
    var rowObj = {
      jenis: 'SISWA',
      id: String(student.id),
      indukId: String(student.groupId),
      kode: String(student.nis || '').trim(),
      nama: String(student.name || '').trim(),
      wa: sanitizeDigits_(student.parentWa),
      peran: String(student.teacherId || ''),
      kelas: String(student.className || '').trim(),
      mapel: 'BTHQ',
      gender: student.gender === 'P' ? 'P' : 'L',
      aktif: Boolean(student.active),
      extraJson: JSON.stringify({
        halaqah: student.halaqah || '',
        createdAt: student.createdAt || new Date().toISOString()
      }),
      diperbarui: new Date().toISOString()
    };

    upsertRowByCompositeKey_(sheet, ['jenis', 'id'], rowObj);
    scheduleDebouncedBackup_();
    return { ok: true, message: 'Data siswa berhasil disimpan.', data: student };
  });
}

function handleDeleteEntity_(jenis, targetId, label) {
  return withLock_(function () {
    if (!targetId) return { ok: false, message: 'ID ' + label + ' tidak ditemukan.' };
    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
    var headerMap = getHeaderMap_(sheet);
    var jenisCol = headerMap['jenis'];
    var idCol = headerMap['id'];
    var lastRow = sheet.getLastRow();

    if (lastRow >= 2 && jenisCol && idCol) {
      var data = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
      for (var i = data.length - 1; i >= 0; i--) {
        if (String(data[i][jenisCol - 1]) === jenis && String(data[i][idCol - 1]) === targetId) {
          sheet.deleteRow(i + 2);
        }
      }
    }

    scheduleDebouncedBackup_();
    return { ok: true, message: 'Data ' + label + ' berhasil dihapus.' };
  });
}

function handleSaveAssessment_(payload) {
  return withLock_(function () {
    var asm = payload.assessment;
    var meta = payload.summaryMeta || {};
    if (!asm || !asm.studentId) {
      return { ok: false, message: 'Data nilai siswa tidak lengkap.' };
    }

    var sem = normalizeSemester_(asm.semester);
    asm.semester = sem;

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.NILAI_BTHQ);
    var record = {
      id: String(asm.id || 'asm-' + asm.studentId + '-' + sem),
      studentId: String(asm.studentId),
      nis: String(meta.nis || ''),
      namaSiswa: String(meta.studentName || ''),
      kelasSiswa: String(meta.className || ''),
      groupId: String(asm.groupId || ''),
      namaKelompok: String(meta.groupName || ''),
      teacherId: String(meta.teacherId || ''),
      mapel: String(asm.subject || 'BTHQ'),
      semester: sem,
      tahunAjaran: String(asm.academicYear || ''),
      jenjangTilawah: String(asm.tilawahLevel || ''),
      rataTilawah: Number(meta.tilawahAvg || 0),
      rataTahfidz: Number(meta.tahfidzAvg || 0),
      rataAspek: Number(meta.aspekAvg || 0),
      nilaiAkhir: Number(meta.overallAvg || 0),
      predikat: String(meta.predicateLetter || ''),
      detailJson: JSON.stringify(asm),
      diperbaruiOleh: String(asm.updatedBy || ''),
      diperbarui: new Date().toISOString(),
      linkArsipPdf: String(asm.driveArchiveUrl || '')
    };

    upsertRowByCompositeKey_(sheet, ['studentId', 'semester'], record);
    scheduleDebouncedBackup_();
    return { ok: true, message: 'Nilai BTHQ berhasil disimpan.', data: asm };
  });
}

function handleSaveRubric_(payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.PENGATURAN);
    var now = new Date().toISOString();

    upsertRowByCompositeKey_(sheet, ['kunci'], {
      kunci: 'RUBRIC_ITEMS',
      nilaiJson: JSON.stringify(payload.rubricItems || []),
      diperbarui: now
    });
    upsertRowByCompositeKey_(sheet, ['kunci'], {
      kunci: 'PREDICATE_RULES',
      nilaiJson: JSON.stringify(payload.predicateRules || []),
      diperbarui: now
    });

    scheduleDebouncedBackup_();
    return { ok: true, message: 'Aturan rubrik & predikat berhasil disimpan.' };
  });
}

function handleSaveSettings_(payload) {
  return withLock_(function () {
    var settings = payload.settings || {};
    var cleanSettings = {};
    var keys = Object.keys(settings);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] !== 'gasWebAppUrlOverride') {
        cleanSettings[keys[i]] = settings[keys[i]];
      }
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.PENGATURAN);
    upsertRowByCompositeKey_(sheet, ['kunci'], {
      kunci: 'SCHOOL_SETTINGS',
      nilaiJson: JSON.stringify(cleanSettings),
      diperbarui: new Date().toISOString()
    });

    scheduleDebouncedBackup_();
    return { ok: true, message: 'Pengaturan sekolah berhasil disimpan.', data: settings };
  });
}

function handleSyncDriveFolders_(payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.PENGATURAN);
    var rootId = extractDriveFolderId_(payload.rootFolderId || CONFIG.DEFAULT_ROOT_DRIVE_FOLDER_ID);
    var parentFolder = rootId
      ? DriveApp.getFolderById(rootId)
      : getOrCreateFolder_(DriveApp.getRootFolder(), 'BTHQ_Smart_Grade');
    var list = Array.isArray(payload.folders) ? payload.folders : [];
    var synced = [];

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var targetFolder = null;

      if (item.folderId) {
        try {
          targetFolder = DriveApp.getFolderById(item.folderId);
          if (item.folderName && targetFolder.getName() !== item.folderName) {
            targetFolder.setName(item.folderName);
          }
        } catch (e) {
          targetFolder = null;
        }
      }

      if (!targetFolder && item.active) {
        targetFolder = getOrCreateFolder_(parentFolder, item.folderName || item.key || 'Folder_BTHQ');
      }

      synced.push({
        id: String(item.id || 'drv-' + (i + 1)),
        key: String(item.key || ''),
        label: String(item.label || ''),
        folderName: String(item.folderName || ''),
        namingPattern: String(item.namingPattern || ''),
        folderId: targetFolder ? targetFolder.getId() : String(item.folderId || ''),
        folderUrl: targetFolder ? targetFolder.getUrl() : String(item.folderUrl || ''),
        active: Boolean(item.active)
      });
    }

    var existingMap = readConfigMap_(sheet);
    var currentSettings = existingMap['SCHOOL_SETTINGS'] || {};
    currentSettings.rootDriveFolderId = rootId || parentFolder.getId();
    currentSettings.driveFolders = synced;

    upsertRowByCompositeKey_(sheet, ['kunci'], {
      kunci: 'SCHOOL_SETTINGS',
      nilaiJson: JSON.stringify(currentSettings),
      diperbarui: new Date().toISOString()
    });

    scheduleDebouncedBackup_();
    return {
      ok: true,
      message: 'Folder Google Drive berhasil dibuat & disimpan (' + synced.length + ' folder).',
      data: synced
    };
  });
}

function handleArchiveReportPdf_(payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var cfgSheet = ensureSheet_(ss, SHEETS.PENGATURAN);
    var nilaiSheet = ensureSheet_(ss, SHEETS.NILAI_BTHQ);
    var cfgMap = readConfigMap_(cfgSheet);
    var settings = cfgMap['SCHOOL_SETTINGS'] || {};
    var folders = Array.isArray(settings.driveFolders) ? settings.driveFolders : [];

    var targetFolder = null;
    var folderKey = String(payload.folderKey || 'RAPOR_PDF');
    for (var i = 0; i < folders.length; i++) {
      if (String(folders[i].key) === folderKey && folders[i].folderId) {
        try {
          targetFolder = DriveApp.getFolderById(String(folders[i].folderId));
        } catch (e) {
          targetFolder = null;
        }
        break;
      }
    }

    if (!targetFolder) {
      var rootId = extractDriveFolderId_(settings.rootDriveFolderId || CONFIG.DEFAULT_ROOT_DRIVE_FOLDER_ID);
      var root = rootId
        ? DriveApp.getFolderById(rootId)
        : getOrCreateFolder_(DriveApp.getRootFolder(), 'BTHQ_Smart_Grade');
      targetFolder = getOrCreateFolder_(root, '01_Arsip_Rapor_BTHQ');
    }

    var safeFileName = String(payload.fileName || 'Rapor_BTHQ.pdf').replace(/[^\w.\-() ]+/g, '_');
    if (safeFileName.toLowerCase().indexOf('.pdf') === -1) {
      safeFileName += '.pdf';
    }

    var wrappedHtml =
      '<!doctype html><html><head><meta charset="utf-8"><style>' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#000000;font-size:11px;line-height:1.4;}' +
      'table{width:100%;border-collapse:collapse;margin:6px 0;}' +
      'th,td{border:1px solid #000000;padding:4px 6px;}' +
      'th{background:#a5f3fc;color:#000000;text-align:center;font-weight:bold;}' +
      'img{max-height:64px;object-fit:contain;}' +
      '</style></head><body>' +
      String(payload.htmlContent || '<p>Rapor BTHQ</p>') +
      '</body></html>';

    var htmlBlob = Utilities.newBlob(wrappedHtml, 'text/html', safeFileName.replace(/\.pdf$/i, '.html'));
    var pdfBlob = htmlBlob.getAs('application/pdf').setName(safeFileName);
    var createdFile = targetFolder.createFile(pdfBlob);

    if (payload.studentId) {
      var sem = normalizeSemester_(payload.semester);
      upsertRowByCompositeKey_(nilaiSheet, ['studentId', 'semester'], {
        studentId: String(payload.studentId),
        semester: sem,
        linkArsipPdf: createdFile.getUrl(),
        diperbarui: new Date().toISOString()
      });
    }

    return {
      ok: true,
      message: 'Salinan PDF Rapor berhasil disimpan.',
      data: { fileId: createdFile.getId(), fileUrl: createdFile.getUrl() }
    };
  });
}

function handleRunManualBackup_(payload) {
  return withLock_(function () {
    var folderId = extractDriveFolderId_(payload.backupFolderId || '');
    var maxFiles = Number(payload.maxFiles || 0);
    return createSpreadsheetBackup_(folderId, maxFiles);
  });
}

/**
 * Mengunggah seluruh data lokal perangkat (guru, kelompok, siswa, nilai, rubrik, pengaturan)
 * ke 3 sheet utama sekaligus tanpa menghapus data lain yang sudah ada di Spreadsheet.
 */
function handleSyncAllData_(payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var cfgSheet = ensureSheet_(ss, SHEETS.PENGATURAN);
    var dataSheet = ensureSheet_(ss, SHEETS.DATA_SEKOLAH);
    var nilaiSheet = ensureSheet_(ss, SHEETS.NILAI_BTHQ);
    var now = new Date().toISOString();

    if (payload.settings && typeof payload.settings === 'object') {
      var cleanSettings = {};
      var keys = Object.keys(payload.settings);
      for (var k = 0; k < keys.length; k++) {
        if (keys[k] !== 'gasWebAppUrlOverride') {
          cleanSettings[keys[k]] = payload.settings[keys[k]];
        }
      }
      upsertRowByCompositeKey_(cfgSheet, ['kunci'], {
        kunci: 'SCHOOL_SETTINGS',
        nilaiJson: JSON.stringify(cleanSettings),
        diperbarui: now
      });
    }

    if (Array.isArray(payload.rubricItems) && payload.rubricItems.length > 0) {
      upsertRowByCompositeKey_(cfgSheet, ['kunci'], {
        kunci: 'RUBRIC_ITEMS',
        nilaiJson: JSON.stringify(payload.rubricItems),
        diperbarui: now
      });
    }

    if (Array.isArray(payload.predicateRules) && payload.predicateRules.length > 0) {
      upsertRowByCompositeKey_(cfgSheet, ['kunci'], {
        kunci: 'PREDICATE_RULES',
        nilaiJson: JSON.stringify(payload.predicateRules),
        diperbarui: now
      });
    }

    var teachers = Array.isArray(payload.teachers) ? payload.teachers : [];
    for (var t = 0; t < teachers.length; t++) {
      var tc = teachers[t];
      if (!tc || !tc.id) continue;
      upsertRowByCompositeKey_(dataSheet, ['jenis', 'id'], {
        jenis: 'GURU',
        id: String(tc.id),
        indukId: '',
        kode: '',
        nama: String(tc.name || '').trim(),
        wa: sanitizeDigits_(tc.waNumber),
        peran: tc.role === 'superadmin' ? 'superadmin' : 'guru',
        kelas: String(tc.halaqah || ''),
        mapel: 'BTHQ',
        gender: tc.gender === 'P' ? 'P' : 'L',
        aktif: Boolean(tc.active),
        extraJson: JSON.stringify({
          createdAt: tc.createdAt || now,
          signatureUrl: String(tc.signatureUrl || ''),
          reportDate: String(tc.reportDate || '')
        }),
        diperbarui: now
      });
    }

    var groups = Array.isArray(payload.groups) ? payload.groups : [];
    for (var g = 0; g < groups.length; g++) {
      var grp = groups[g];
      if (!grp || !grp.id) continue;
      upsertRowByCompositeKey_(dataSheet, ['jenis', 'id'], {
        jenis: 'KELOMPOK',
        id: String(grp.id),
        indukId: String(grp.teacherId || ''),
        kode: String(grp.gradeLevel || ''),
        nama: String(grp.name || '').trim(),
        wa: '',
        peran: '',
        kelas: String(grp.gradeLevel || ''),
        mapel: String(grp.subject || 'BTHQ'),
        gender: '',
        aktif: Boolean(grp.active),
        extraJson: JSON.stringify({ createdAt: grp.createdAt || now }),
        diperbarui: now
      });
    }

    var students = Array.isArray(payload.students) ? payload.students : [];
    for (var s = 0; s < students.length; s++) {
      var st = students[s];
      if (!st || !st.id || !st.groupId) continue;
      upsertRowByCompositeKey_(dataSheet, ['jenis', 'id'], {
        jenis: 'SISWA',
        id: String(st.id),
        indukId: String(st.groupId),
        kode: String(st.nis || '').trim(),
        nama: String(st.name || '').trim(),
        wa: sanitizeDigits_(st.parentWa),
        peran: String(st.teacherId || ''),
        kelas: String(st.className || ''),
        mapel: 'BTHQ',
        gender: st.gender === 'P' ? 'P' : 'L',
        aktif: Boolean(st.active),
        extraJson: JSON.stringify({
          halaqah: st.halaqah || '',
          createdAt: st.createdAt || now
        }),
        diperbarui: now
      });
    }

    var assessments = Array.isArray(payload.assessments) ? payload.assessments : [];
    for (var a = 0; a < assessments.length; a++) {
      var entry = assessments[a];
      if (!entry || !entry.assessment || !entry.assessment.studentId) continue;
      var asm = entry.assessment;
      var meta = entry.summaryMeta || {};
      var sem = normalizeSemester_(asm.semester);
      asm.semester = sem;
      upsertRowByCompositeKey_(nilaiSheet, ['studentId', 'semester'], {
        id: String(asm.id || 'asm-' + asm.studentId + '-' + sem),
        studentId: String(asm.studentId),
        nis: String(meta.nis || ''),
        namaSiswa: String(meta.studentName || ''),
        kelasSiswa: String(meta.className || ''),
        groupId: String(asm.groupId || ''),
        namaKelompok: String(meta.groupName || ''),
        teacherId: String(meta.teacherId || ''),
        mapel: String(asm.subject || 'BTHQ'),
        semester: sem,
        tahunAjaran: String(asm.academicYear || ''),
        jenjangTilawah: String(asm.tilawahLevel || ''),
        rataTilawah: Number(meta.tilawahAvg || 0),
        rataTahfidz: Number(meta.tahfidzAvg || 0),
        rataAspek: Number(meta.aspekAvg || 0),
        nilaiAkhir: Number(meta.overallAvg || 0),
        predikat: String(meta.predicateLetter || ''),
        detailJson: JSON.stringify(asm),
        diperbaruiOleh: String(asm.updatedBy || ''),
        diperbarui: now,
        linkArsipPdf: String(asm.driveArchiveUrl || '')
      });
    }

    scheduleDebouncedBackup_();
    return {
      ok: true,
      message:
        'Berhasil mengirim ' +
        teachers.length +
        ' guru, ' +
        groups.length +
        ' kelompok, ' +
        students.length +
        ' siswa, dan ' +
        assessments.length +
        ' nilai ke Google Sheets.',
      data: readFullDatabase_(ss)
    };
  });
}

/* ============================================================================
 * AUTO-BACKUP SPREADSHEET DEBOUNCED (1 JAM SETELAH EDIT TERAKHIR, MAKS 100 FILE)
 * ========================================================================== */

function scheduleDebouncedBackup_() {
  try {
    var props = PropertiesService.getScriptProperties();
    props.setProperty(BACKUP_PROPS.LAST_EDIT_TS, String(Date.now()));
    props.setProperty(BACKUP_PROPS.PENDING, 'true');

    // Hapus jadwal backup lama lalu buat jadwal baru tepat 1 jam dari sekarang
    clearScheduledBackupTriggers_();
    ScriptApp.newTrigger('runScheduledBackup')
      .timeBased()
      .after(CONFIG.BACKUP_DEBOUNCE_MS)
      .create();
  } catch (err) {
    // Jangan gagalkan penyimpanan utama jika izin trigger belum diotorisasi
    Logger.log('scheduleDebouncedBackup_ info: ' + String(err));
  }
}

function clearScheduledBackupTriggers_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runScheduledBackup') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
}

function resolveBackupConfig_(ss) {
  var folderId = extractDriveFolderId_(CONFIG.DEFAULT_BACKUP_FOLDER_ID);
  var maxFiles = CONFIG.DEFAULT_BACKUP_MAX_FILES || 100;

  try {
    var cfgSheet = ss.getSheetByName(SHEETS.PENGATURAN.name);
    if (cfgSheet) {
      var cfgMap = readConfigMap_(cfgSheet);
      var settings = cfgMap['SCHOOL_SETTINGS'] || {};
      if (settings.backupFolderId) {
        var customId = extractDriveFolderId_(settings.backupFolderId);
        if (customId) folderId = customId;
      }
      if (settings.backupMaxFiles && Number(settings.backupMaxFiles) >= 10) {
        maxFiles = Math.min(200, Math.round(Number(settings.backupMaxFiles)));
      }
    }
  } catch (e) {
    // Gunakan nilai default CONFIG
  }

  return { folderId: folderId, maxFiles: maxFiles };
}

function createSpreadsheetBackup_(overrideFolderId, overrideMaxFiles) {
  try {
    var ss = getSpreadsheet_();
    var cfg = resolveBackupConfig_(ss);
    var folderId = extractDriveFolderId_(overrideFolderId || cfg.folderId);
    var maxFiles = overrideMaxFiles && overrideMaxFiles >= 10 ? overrideMaxFiles : cfg.maxFiles;

    if (!folderId) {
      return { ok: false, message: 'ID folder Google Drive untuk backup belum diatur.' };
    }

    var targetFolder = DriveApp.getFolderById(folderId);
    var tz = CONFIG.BACKUP_TIMEZONE || 'Asia/Makassar';
    var stamp = Utilities.formatDate(new Date(), tz, 'yyyy MM dd HH.mm');
    var fileName = 'BACK UP - ' + stamp;

    // Pastikan seluruh perubahan sheet sudah ditulis ke disk sebelum disalin
    SpreadsheetApp.flush();

    var sourceFile = DriveApp.getFileById(ss.getId());
    var copiedFile = sourceFile.makeCopy(fileName, targetFolder);

    // Batasi maksimal 100 file backup di folder Drive (buang file terlama ke Trash)
    var prunedCount = pruneOldBackups_(targetFolder, maxFiles);

    return {
      ok: true,
      message:
        'Backup berhasil dibuat: ' +
        fileName +
        (prunedCount > 0 ? ' (' + prunedCount + ' backup lama dibersihkan).' : '.'),
      data: {
        fileId: copiedFile.getId(),
        fileName: copiedFile.getName(),
        fileUrl: copiedFile.getUrl(),
        prunedCount: prunedCount
      }
    };
  } catch (err) {
    return {
      ok: false,
      message: 'Gagal membuat backup Drive: ' + (err && err.message ? err.message : String(err))
    };
  }
}

function pruneOldBackups_(folder, maxFiles) {
  var limit = Math.max(10, Number(maxFiles || 100));
  var iter = folder.getFiles();
  var backupFiles = [];

  while (iter.hasNext()) {
    var f = iter.next();
    if (f.isTrashed()) continue;
    var name = String(f.getName() || '');
    if (name.indexOf('BACK UP -') === 0) {
      backupFiles.push({
        file: f,
        createdAt: f.getDateCreated().getTime()
      });
    }
  }

  if (backupFiles.length <= limit) {
    return 0;
  }

  // Urutkan dari paling lama ke paling baru
  backupFiles.sort(function (a, b) {
    return a.createdAt - b.createdAt;
  });

  var excess = backupFiles.length - limit;
  var trashed = 0;
  for (var i = 0; i < excess; i++) {
    try {
      backupFiles[i].file.setTrashed(true);
      trashed++;
    } catch (e) {
      Logger.log('Gagal menghapus backup lama: ' + String(e));
    }
  }
  return trashed;
}

/* ============================================================================
 * PEMETAAN KOLOM DINAMIS & UTILITAS
 * ========================================================================== */

function getSpreadsheet_() {
  if (CONFIG.SPREADSHEET_ID) {
    return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return { ok: false, message: 'Layanan sedang sibuk. Mohon tunggu sebentar lalu coba lagi.' };
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function normalizeSemester_(val) {
  var s = String(val || '').trim().toLowerCase();
  if (s === 'genap' || s === '2' || s === 'semester 2') return 'Genap';
  return 'Ganjil';
}

function ensureSheet_(ss, def) {
  var sheet = ss.getSheetByName(def.name);
  if (!sheet) {
    sheet = ss.insertSheet(def.name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, def.headers.length).setFontWeight('bold');
  } else {
    var currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var map = {};
    for (var i = 0; i < currentHeaders.length; i++) {
      map[String(currentHeaders[i]).trim()] = true;
    }
    var missing = [];
    for (var j = 0; j < def.headers.length; j++) {
      if (!map[def.headers[j]]) missing.push(def.headers[j]);
    }
    if (missing.length > 0) {
      sheet
        .getRange(1, currentHeaders.length + 1, 1, missing.length)
        .setValues([missing])
        .setFontWeight('bold');
    }
  }
  return sheet;
}

function getHeaderMap_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) return {};
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var name = String(headers[i]).trim();
    if (name) map[name] = i + 1;
  }
  return map;
}

function readRowsAsObjects_(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol === 0) return [];

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var data = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var result = [];

  for (var r = 0; r < data.length; r++) {
    var obj = {};
    var hasValue = false;
    for (var c = 0; c < headers.length; c++) {
      var key = String(headers[c]).trim();
      if (!key) continue;
      obj[key] = data[r][c];
      if (data[r][c] !== '' && data[r][c] !== null) hasValue = true;
    }
    if (hasValue) result.push(obj);
  }
  return result;
}

function upsertRowByCompositeKey_(sheet, keyFields, obj) {
  var headerMap = getHeaderMap_(sheet);
  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();
  var targetRow = -1;

  if (lastRow >= 2) {
    var existing = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (var r = 0; r < existing.length; r++) {
      var allMatch = true;
      for (var k = 0; k < keyFields.length; k++) {
        var col = headerMap[keyFields[k]];
        if (!col || String(existing[r][col - 1]) !== String(obj[keyFields[k]])) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        targetRow = r + 2;
        break;
      }
    }
  }

  var rowValues = [];
  if (targetRow > 0) {
    rowValues = sheet.getRange(targetRow, 1, 1, lastCol).getValues()[0];
  } else {
    targetRow = lastRow + 1;
    for (var c = 1; c <= lastCol; c++) rowValues.push('');
  }

  var headers = Object.keys(headerMap);
  var textCols = { wa: true, kode: true, nis: true, id: true, studentId: true, indukId: true, groupId: true };

  for (var h = 0; h < headers.length; h++) {
    var colName = headers[h];
    if (Object.prototype.hasOwnProperty.call(obj, colName)) {
      var colIdx = headerMap[colName] - 1;
      var val = obj[colName];
      rowValues[colIdx] = textCols[colName] ? "'" + String(val == null ? '' : val) : val;
    }
  }

  sheet.getRange(targetRow, 1, 1, lastCol).setValues([rowValues]);
}

function readConfigMap_(cfgSheet) {
  var rows = readRowsAsObjects_(cfgSheet);
  var out = {};
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i].kunci || '').trim();
    if (!k) continue;
    out[k] = safeJsonParse_(rows[i].nilaiJson, null);
  }
  return out;
}

function readFullDatabase_(ss) {
  var out = {};
  var cfgSheet = ss.getSheetByName(SHEETS.PENGATURAN.name);
  var dataSheet = ss.getSheetByName(SHEETS.DATA_SEKOLAH.name);
  var nilaiSheet = ss.getSheetByName(SHEETS.NILAI_BTHQ.name);

  if (cfgSheet) {
    var cfgMap = readConfigMap_(cfgSheet);
    if (cfgMap['SCHOOL_SETTINGS']) out.settings = cfgMap['SCHOOL_SETTINGS'];
    if (Array.isArray(cfgMap['RUBRIC_ITEMS'])) out.rubricItems = cfgMap['RUBRIC_ITEMS'];
    if (Array.isArray(cfgMap['PREDICATE_RULES'])) out.predicateRules = cfgMap['PREDICATE_RULES'];
  }

  if (dataSheet) {
    var rows = readRowsAsObjects_(dataSheet);
    var teachers = [];
    var groups = [];
    var students = [];

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var jenis = String(r.jenis || '').trim();
      if (jenis === 'GURU') {
        teachers.push(rowToTeacher_(r));
      } else if (jenis === 'KELOMPOK') {
        var gExtra = safeJsonParse_(r.extraJson, {});
        groups.push({
          id: String(r.id || ''),
          name: String(r.nama || ''),
          gradeLevel: String(r.kelas || r.kode || ''),
          teacherId: String(r.indukId || ''),
          subject: String(r.mapel || 'BTHQ'),
          active: toBool_(r.aktif),
          createdAt: String(gExtra.createdAt || '')
        });
      } else if (jenis === 'SISWA') {
        var sExtra = safeJsonParse_(r.extraJson, {});
        students.push({
          id: String(r.id || ''),
          nis: String(r.kode || ''),
          name: String(r.nama || ''),
          groupId: String(r.indukId || ''),
          className: String(r.kelas || ''),
          halaqah: String(sExtra.halaqah || ''),
          teacherId: String(r.peran || ''),
          gender: r.gender === 'P' ? 'P' : 'L',
          parentWa: sanitizeDigits_(r.wa),
          active: toBool_(r.aktif),
          createdAt: String(sExtra.createdAt || '')
        });
      }
    }

    out.teachers = teachers;
    out.groups = groups;
    out.students = students;
  }

  if (nilaiSheet) {
    var nRows = readRowsAsObjects_(nilaiSheet);
    var asmMap = {};
    for (var n = 0; n < nRows.length; n++) {
      var nr = nRows[n];
      var sid = String(nr.studentId || '');
      if (!sid) continue;
      var parsed = safeJsonParse_(nr.detailJson, null);
      if (parsed) {
        var sem = normalizeSemester_(nr.semester || parsed.semester);
        parsed.semester = sem;
        if (nr.linkArsipPdf) parsed.driveArchiveUrl = String(nr.linkArsipPdf);
        asmMap[sid + '__' + sem] = parsed;
      }
    }
    out.assessments = asmMap;
  }

  return out;
}

function rowToTeacher_(r) {
  var extra = safeJsonParse_(r.extraJson, {});
  return {
    id: String(r.id || ''),
    name: String(r.nama || ''),
    gender: r.gender === 'P' ? 'P' : 'L',
    waNumber: sanitizeDigits_(r.wa),
    role: String(r.peran) === 'superadmin' ? 'superadmin' : 'guru',
    halaqah: String(r.kelas || ''),
    active: toBool_(r.aktif),
    signatureUrl: String(extra.signatureUrl || ''),
    reportDate: String(extra.reportDate || ''),
    createdAt: String(extra.createdAt || '')
  };
}

function sanitizeDigits_(val) {
  return String(val == null ? '' : val).replace(/\D+/g, '');
}

function normalizePhoneKey_(val) {
  var digits = sanitizeDigits_(val);
  if (digits.indexOf('62') === 0 && digits.length >= 10) {
    return '0' + digits.substring(2);
  }
  return digits;
}

function toBool_(val) {
  if (typeof val === 'boolean') return val;
  var s = String(val).toLowerCase().trim();
  return s === 'true' || s === '1' || s === 'yes' || s === 'aktif';
}

function safeJsonParse_(raw, fallback) {
  try {
    return raw ? JSON.parse(String(raw)) : fallback;
  } catch (e) {
    return fallback;
  }
}

function extractDriveFolderId_(input) {
  var str = String(input || '').trim();
  if (!str) return '';
  var match = str.match(/[-\w]{25,}/);
  return match ? match[0] : str;
}

function getOrCreateFolder_(parent, folderName) {
  var iter = parent.getFoldersByName(folderName);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(folderName);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

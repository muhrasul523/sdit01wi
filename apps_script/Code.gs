/**
 * ============================================================================
 * BTHQ SMART GRADE — GOOGLE APPS SCRIPT (Code.gs)
 * ============================================================================
 * Struktur Minimalis Hanya 3 Sheet:
 *   1. PENGATURAN   -> Identitas sekolah, folder Drive, rubrik nilai, predikat, log arsip
 *   2. DATA_SEKOLAH -> Guru, Kelas/Kelompok, dan Siswa (digabung rapi dalam 1 sheet)
 *   3. NILAI_BTHQ   -> Rekap & detail nilai BTHQ per siswa (siap baca & olah)
 *
 * Fitur Keamanan & Integritas:
 * - Pemetaan kolom DINAMIS berdasarkan nama header (bukan nomor kolom statis).
 * - Seluruh operasi tulis dilindungi LockService.getScriptLock().
 * - Nomor WA, NIS, dan ID disimpan sebagai teks agar angka 0 di depan tidak hilang.
 * - Mendukung POST text/plain;charset=utf-8 (bebas kendala CORS).
 * ============================================================================
 */

var CONFIG = {
  // Kosongkan jika script dibuat dari Ekstensi > Apps Script di dalam Google Sheet.
  // Isi dengan ID Spreadsheet jika dibuat sebagai Standalone Script.
  SPREADSHEET_ID: '',
  // Opsional: ID atau URL Folder induk Google Drive untuk arsip rapor.
  DEFAULT_ROOT_DRIVE_FOLDER_ID: ''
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
    service: 'BTHQ Smart Grade (3-Sheet Compact Edition)',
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
 * Jalankan fungsi ini 1 kali dari editor Apps Script untuk membuat 3 sheet awal
 * (PENGATURAN, DATA_SEKOLAH, NILAI_BTHQ). Aman dijalankan ulang — tidak menghapus data yang sudah ada.
 */
function setupDatabase() {
  var result = handleInitDatabase_();
  Logger.log(JSON.stringify(result));
  return result;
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
        signatureUrl: String(teacher.signatureUrl || '')
      }),
      diperbarui: new Date().toISOString()
    };

    upsertRowByCompositeKey_(sheet, ['jenis', 'id'], rowObj);
    return { ok: true, message: 'Data guru berhasil disimpan.', data: teacher };
  });
}

function handleSaveGroup_(payload) {
  return withLock_(function () {
    var group = payload.group;
    if (!group || !group.id) {
      return { ok: false, message: 'Data kelas/kelompok tidak lengkap.' };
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
    return { ok: true, message: 'Data kelas/kelompok berhasil disimpan.', data: group };
  });
}

function handleSaveStudent_(payload) {
  return withLock_(function () {
    var student = payload.student;
    if (!student || !student.id || !student.groupId) {
      return { ok: false, message: 'Data siswa wajib memilih kelas/kelompok terlebih dahulu.' };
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
      kelas: String(student.className || ''),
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

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.NILAI_BTHQ);
    var record = {
      id: String(asm.id || 'asm-' + asm.studentId),
      studentId: String(asm.studentId),
      nis: String(meta.nis || ''),
      namaSiswa: String(meta.studentName || ''),
      groupId: String(asm.groupId || ''),
      namaKelompok: String(meta.groupName || ''),
      teacherId: String(meta.teacherId || ''),
      mapel: String(asm.subject || 'BTHQ'),
      semester: String(asm.semester || ''),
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

    upsertRowByCompositeKey_(sheet, ['studentId'], record);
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

    // Simpan ke dalam SCHOOL_SETTINGS di sheet PENGATURAN
    var existingMap = readConfigMap_(sheet);
    var currentSettings = existingMap['SCHOOL_SETTINGS'] || {};
    currentSettings.rootDriveFolderId = rootId || parentFolder.getId();
    currentSettings.driveFolders = synced;

    upsertRowByCompositeKey_(sheet, ['kunci'], {
      kunci: 'SCHOOL_SETTINGS',
      nilaiJson: JSON.stringify(currentSettings),
      diperbarui: new Date().toISOString()
    });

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

    // Perbarui kolom linkArsipPdf pada baris nilai siswa terkait
    if (payload.studentId) {
      upsertRowByCompositeKey_(nilaiSheet, ['studentId'], {
        studentId: String(payload.studentId),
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
          signatureUrl: String(tc.signatureUrl || '')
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
      upsertRowByCompositeKey_(nilaiSheet, ['studentId'], {
        id: String(asm.id || 'asm-' + asm.studentId),
        studentId: String(asm.studentId),
        nis: String(meta.nis || ''),
        namaSiswa: String(meta.studentName || ''),
        groupId: String(asm.groupId || ''),
        namaKelompok: String(meta.groupName || ''),
        teacherId: String(meta.teacherId || ''),
        mapel: String(asm.subject || 'BTHQ'),
        semester: String(asm.semester || ''),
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
      sheet.getRange(1, currentHeaders.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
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
        if (nr.linkArsipPdf) parsed.driveArchiveUrl = String(nr.linkArsipPdf);
        asmMap[sid] = parsed;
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

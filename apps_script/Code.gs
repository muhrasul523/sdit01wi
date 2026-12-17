/**
 * ============================================================================
 * BTHQ SMART GRADE — GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * Arsitektur:
 * - Database terikat pada Google Sheets aktif (SpreadsheetApp.getActiveSpreadsheet())
 *   atau masukkan SPREADSHEET_ID jika menggunakan standalone script.
 * - Arsip file & folder terkelola otomatis di Google Drive.
 * - Pemetaan kolom DINAMIS berdasarkan nama header (bukan indeks statis).
 * - Operasi tulis dilindungi LockService.getScriptLock().
 * - Nomor WA & ID unik disimpan sebagai teks murni agar angka 0 di depan tidak hilang.
 * - Menerima POST dengan Content-Type: text/plain;charset=utf-8 (anti CORS preflight).
 * ============================================================================
 */

var CONFIG = {
  // Kosongkan jika script dibuat lewat Ekstensi > Apps Script dari dalam Google Sheet.
  // Isi dengan ID Spreadsheet jika dibuat sebagai Standalone Apps Script.
  SPREADSHEET_ID: '',
  // ID atau URL folder induk default Google Drive (dapat diubah lewat menu Pengaturan Superadmin).
  DEFAULT_ROOT_DRIVE_FOLDER_ID: '',
  // Nomor WA Superadmin awal (otomatis dibuat saat initDatabase jika sheet USERS masih kosong).
  DEFAULT_SUPERADMIN_WA: '081234567890',
  DEFAULT_SUPERADMIN_NAME: 'USTADZ AHMAD FAUZI'
};

var SHEETS = {
  USERS: {
    name: 'USERS',
    headers: ['id', 'name', 'waNumber', 'role', 'halaqah', 'active', 'createdAt', 'updatedAt']
  },
  STUDENTS: {
    name: 'STUDENTS',
    headers: ['id', 'nis', 'name', 'className', 'halaqah', 'teacherId', 'gender', 'parentWa', 'active', 'createdAt', 'updatedAt']
  },
  RUBRIC_ITEMS: {
    name: 'RUBRIC_ITEMS',
    headers: ['id', 'category', 'code', 'name', 'weight', 'order', 'active', 'defaultNote']
  },
  PREDICATE_RULES: {
    name: 'PREDICATE_RULES',
    headers: ['id', 'letter', 'minScore', 'maxScore', 'label', 'description']
  },
  ASSESSMENTS: {
    name: 'ASSESSMENTS',
    headers: [
      'id',
      'studentId',
      'semester',
      'academicYear',
      'tilawahLevel',
      'tilawahScoresJson',
      'tahfidzSurahsJson',
      'aspekScoresJson',
      'notesJson',
      'updatedBy',
      'updatedAt',
      'driveArchiveUrl'
    ]
  },
  SETTINGS: {
    name: 'SETTINGS',
    headers: ['key', 'value', 'updatedAt']
  },
  DRIVE_FOLDERS: {
    name: 'DRIVE_FOLDERS',
    headers: ['id', 'key', 'label', 'folderName', 'namingPattern', 'folderId', 'folderUrl', 'active', 'updatedAt']
  },
  ARCHIVE_LOGS: {
    name: 'ARCHIVE_LOGS',
    headers: ['id', 'studentId', 'studentName', 'className', 'semester', 'academicYear', 'fileName', 'fileId', 'fileUrl', 'createdAt']
  }
};

/**
 * Health check endpoint (GET)
 */
function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'BTHQ Smart Grade Apps Script Backend',
    timestamp: new Date().toISOString()
  });
}

/**
 * Main API router (POST text/plain;charset=utf-8)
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
        return jsonResponse_(handleDeleteRow_(SHEETS.USERS, String(payload.teacherId || ''), 'Guru'));
      case 'saveStudent':
        return jsonResponse_(handleSaveStudent_(payload));
      case 'deleteStudent':
        return jsonResponse_(handleDeleteRow_(SHEETS.STUDENTS, String(payload.studentId || ''), 'Siswa'));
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
      default:
        return jsonResponse_({ ok: false, message: 'Aksi tidak dikenal: ' + action });
    }
  } catch (err) {
    return jsonResponse_({
      ok: false,
      message: 'Kesalahan server Apps Script: ' + (err && err.message ? err.message : String(err))
    });
  }
}

/**
 * Helper: Jalankan fungsi ini sekali dari editor Apps Script untuk inisialisasi awal.
 */
function setupDatabaseManual() {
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
    var keys = Object.keys(SHEETS);
    for (var i = 0; i < keys.length; i++) {
      ensureSheet_(ss, SHEETS[keys[i]]);
    }

    // Seed initial Superadmin if USERS sheet has no data rows
    var userSheet = ss.getSheetByName(SHEETS.USERS.name);
    if (userSheet.getLastRow() < 2) {
      upsertRowByHeader_(userSheet, SHEETS.USERS.headers, 'id', {
        id: 'usr-super-1',
        name: CONFIG.DEFAULT_SUPERADMIN_NAME,
        waNumber: sanitizeDigits_(CONFIG.DEFAULT_SUPERADMIN_WA),
        role: 'superadmin',
        halaqah: 'Koordinator BTHQ',
        active: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }

    return {
      ok: true,
      message: 'Struktur Google Sheets BTHQ Smart Grade berhasil diinisialisasi.',
      data: readFullDatabase_(ss)
    };
  });
}

function handleGetBootstrapData_() {
  var ss = getSpreadsheet_();
  var keys = Object.keys(SHEETS);
  for (var i = 0; i < keys.length; i++) {
    ensureSheet_(ss, SHEETS[keys[i]]);
  }
  return {
    ok: true,
    message: 'Data BTHQ berhasil dimuat dari Google Sheets.',
    data: readFullDatabase_(ss)
  };
}

function handleLoginByWa_(payload) {
  var waDigits = sanitizeDigits_(payload.waNumber);
  if (!waDigits || waDigits.length < 9) {
    return { ok: false, message: 'Nomor WhatsApp minimal 9 digit angka.' };
  }

  var ss = getSpreadsheet_();
  var sheet = ensureSheet_(ss, SHEETS.USERS);
  var rows = readRowsAsObjects_(sheet);

  for (var i = 0; i < rows.length; i++) {
    if (sanitizeDigits_(rows[i].waNumber) === waDigits) {
      var user = normalizeTeacher_(rows[i]);
      if (!user.active) {
        return { ok: false, message: 'Akun Anda sedang dinonaktifkan oleh Superadmin.' };
      }
      return { ok: true, message: 'Login berhasil.', data: user };
    }
  }

  return { ok: false, message: 'Nomor WhatsApp tidak terdaftar di sheet USERS.' };
}

function handleSaveTeacher_(payload) {
  return withLock_(function () {
    var teacher = payload.teacher;
    if (!teacher || !teacher.id) {
      return { ok: false, message: 'Data guru tidak lengkap.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.USERS);
    var cleanWa = sanitizeDigits_(teacher.waNumber);
    if (cleanWa.length < 9) {
      return { ok: false, message: 'Nomor WA guru minimal 9 digit angka.' };
    }

    // Prevent duplicate WA across different teacher IDs
    var existing = readRowsAsObjects_(sheet);
    for (var i = 0; i < existing.length; i++) {
      if (
        String(existing[i].id) !== String(teacher.id) &&
        sanitizeDigits_(existing[i].waNumber) === cleanWa
      ) {
        return { ok: false, message: 'Nomor WA ' + cleanWa + ' sudah digunakan akun lain.' };
      }
    }

    var record = {
      id: String(teacher.id),
      name: String(teacher.name || '').trim(),
      waNumber: cleanWa,
      role: teacher.role === 'superadmin' ? 'superadmin' : 'guru',
      halaqah: String(teacher.halaqah || ''),
      active: Boolean(teacher.active),
      createdAt: String(teacher.createdAt || new Date().toISOString()),
      updatedAt: new Date().toISOString()
    };

    upsertRowByHeader_(sheet, SHEETS.USERS.headers, 'id', record);
    return { ok: true, message: 'Data guru tersimpan ke Google Sheets.', data: record };
  });
}

function handleSaveStudent_(payload) {
  return withLock_(function () {
    var student = payload.student;
    if (!student || !student.id) {
      return { ok: false, message: 'Data siswa tidak lengkap.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.STUDENTS);

    var record = {
      id: String(student.id),
      nis: String(student.nis || '').trim(),
      name: String(student.name || '').trim(),
      className: String(student.className || '').trim(),
      halaqah: String(student.halaqah || '').trim(),
      teacherId: String(student.teacherId || ''),
      gender: student.gender === 'P' ? 'P' : 'L',
      parentWa: sanitizeDigits_(student.parentWa),
      active: Boolean(student.active),
      createdAt: String(student.createdAt || new Date().toISOString()),
      updatedAt: new Date().toISOString()
    };

    upsertRowByHeader_(sheet, SHEETS.STUDENTS.headers, 'id', record);
    return { ok: true, message: 'Data siswa tersimpan ke Google Sheets.', data: record };
  });
}

function handleDeleteRow_(sheetDef, targetId, label) {
  return withLock_(function () {
    if (!targetId) {
      return { ok: false, message: 'ID ' + label + ' kosong.' };
    }
    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, sheetDef);
    var headerMap = getHeaderMap_(sheet);
    var idCol = headerMap['id'];
    if (!idCol) {
      return { ok: false, message: 'Kolom header id tidak ditemukan.' };
    }

    var lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return { ok: true, message: label + ' sudah tidak ada.' };
    }

    var values = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
    for (var i = values.length - 1; i >= 0; i--) {
      if (String(values[i][0]) === targetId) {
        sheet.deleteRow(i + 2);
      }
    }

    return { ok: true, message: 'Data ' + label + ' dihapus dari Google Sheets.' };
  });
}

function handleSaveAssessment_(payload) {
  return withLock_(function () {
    var asm = payload.assessment;
    if (!asm || !asm.studentId) {
      return { ok: false, message: 'Data penilaian siswa tidak valid.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheet_(ss, SHEETS.ASSESSMENTS);
    var record = {
      id: String(asm.id || 'asm-' + asm.studentId),
      studentId: String(asm.studentId),
      semester: String(asm.semester || ''),
      academicYear: String(asm.academicYear || ''),
      tilawahLevel: String(asm.tilawahLevel || ''),
      tilawahScoresJson: JSON.stringify(asm.tilawahScores || []),
      tahfidzSurahsJson: JSON.stringify(asm.tahfidzSurahs || []),
      aspekScoresJson: JSON.stringify(asm.aspekScores || []),
      notesJson: JSON.stringify(asm.notes || {}),
      updatedBy: String(asm.updatedBy || ''),
      updatedAt: new Date().toISOString(),
      driveArchiveUrl: String(asm.driveArchiveUrl || '')
    };

    upsertRowByHeader_(sheet, SHEETS.ASSESSMENTS.headers, 'studentId', record);
    return { ok: true, message: 'Nilai BTHQ berhasil disimpan ke Google Sheets.', data: asm };
  });
}

function handleSaveRubric_(payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var rubricSheet = ensureSheet_(ss, SHEETS.RUBRIC_ITEMS);
    var predSheet = ensureSheet_(ss, SHEETS.PREDICATE_RULES);

    replaceAllRowsByHeader_(rubricSheet, SHEETS.RUBRIC_ITEMS.headers, payload.rubricItems || []);
    replaceAllRowsByHeader_(predSheet, SHEETS.PREDICATE_RULES.headers, payload.predicateRules || []);

    return { ok: true, message: 'Rubrik penilaian & skala predikat tersimpan ke Google Sheets.' };
  });
}

function handleSaveSettings_(payload) {
  return withLock_(function () {
    var settings = payload.settings || {};
    var ss = getSpreadsheet_();
    var settingsSheet = ensureSheet_(ss, SHEETS.SETTINGS);
    var foldersSheet = ensureSheet_(ss, SHEETS.DRIVE_FOLDERS);
    var now = new Date().toISOString();

    var keys = Object.keys(settings);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (key === 'driveFolders' || key === 'gasWebAppUrlOverride') continue;
      upsertRowByHeader_(settingsSheet, SHEETS.SETTINGS.headers, 'key', {
        key: key,
        value: typeof settings[key] === 'object' ? JSON.stringify(settings[key]) : String(settings[key] == null ? '' : settings[key]),
        updatedAt: now
      });
    }

    if (Array.isArray(settings.driveFolders)) {
      var normalizedFolders = settings.driveFolders.map(function (f) {
        return {
          id: String(f.id || ''),
          key: String(f.key || ''),
          label: String(f.label || ''),
          folderName: String(f.folderName || ''),
          namingPattern: String(f.namingPattern || ''),
          folderId: String(f.folderId || ''),
          folderUrl: String(f.folderUrl || ''),
          active: Boolean(f.active),
          updatedAt: now
        };
      });
      replaceAllRowsByHeader_(foldersSheet, SHEETS.DRIVE_FOLDERS.headers, normalizedFolders);
    }

    return { ok: true, message: 'Pengaturan sekolah berhasil disimpan ke Google Sheets.', data: settings };
  });
}

function handleSyncDriveFolders_(payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var foldersSheet = ensureSheet_(ss, SHEETS.DRIVE_FOLDERS);
    var rootId = extractDriveFolderId_(payload.rootFolderId || CONFIG.DEFAULT_ROOT_DRIVE_FOLDER_ID);
    var parentFolder = rootId ? DriveApp.getFolderById(rootId) : getOrCreateFolder_(DriveApp.getRootFolder(), 'BTHQ_Smart_Grade');
    var list = Array.isArray(payload.folders) ? payload.folders : [];
    var now = new Date().toISOString();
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
        active: Boolean(item.active),
        updatedAt: now
      });
    }

    replaceAllRowsByHeader_(foldersSheet, SHEETS.DRIVE_FOLDERS.headers, synced);
    return {
      ok: true,
      message: 'Struktur folder Google Drive berhasil disinkronkan (' + synced.length + ' folder).',
      data: synced
    };
  });
}

function handleArchiveReportPdf_(payload) {
  return withLock_(function () {
    var ss = getSpreadsheet_();
    var foldersSheet = ensureSheet_(ss, SHEETS.DRIVE_FOLDERS);
    var logSheet = ensureSheet_(ss, SHEETS.ARCHIVE_LOGS);
    var folderRows = readRowsAsObjects_(foldersSheet);
    var targetFolder = null;
    var folderKey = String(payload.folderKey || 'RAPOR_PDF');

    for (var i = 0; i < folderRows.length; i++) {
      if (String(folderRows[i].key) === folderKey && folderRows[i].folderId) {
        try {
          targetFolder = DriveApp.getFolderById(String(folderRows[i].folderId));
        } catch (e) {
          targetFolder = null;
        }
        break;
      }
    }

    if (!targetFolder) {
      var root = CONFIG.DEFAULT_ROOT_DRIVE_FOLDER_ID
        ? DriveApp.getFolderById(extractDriveFolderId_(CONFIG.DEFAULT_ROOT_DRIVE_FOLDER_ID))
        : getOrCreateFolder_(DriveApp.getRootFolder(), 'BTHQ_Smart_Grade');
      targetFolder = getOrCreateFolder_(root, '01_Arsip_Rapor_BTHQ');
    }

    var safeFileName = String(payload.fileName || 'Rapor_BTHQ.pdf').replace(/[^\w.\-() ]+/g, '_');
    if (safeFileName.toLowerCase().indexOf('.pdf') === -1) {
      safeFileName += '.pdf';
    }

    var wrappedHtml =
      '<!doctype html><html><head><meta charset="utf-8"><style>' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;font-size:11px;line-height:1.45;}' +
      'table{width:100%;border-collapse:collapse;margin:8px 0;}' +
      'th,td{border:1px solid #94a3b8;padding:5px 7px;}' +
      'th{background:#0c4a6e;color:#ffffff;text-align:left;}' +
      '</style></head><body>' +
      String(payload.htmlContent || '<p>Rapor BTHQ</p>') +
      '</body></html>';

    var htmlBlob = Utilities.newBlob(wrappedHtml, 'text/html', safeFileName.replace(/\.pdf$/i, '.html'));
    var pdfBlob = htmlBlob.getAs('application/pdf').setName(safeFileName);
    var createdFile = targetFolder.createFile(pdfBlob);

    var logRow = {
      id: 'arc-' + new Date().getTime(),
      studentId: String(payload.studentId || ''),
      studentName: String(payload.studentName || ''),
      className: String(payload.className || ''),
      semester: String(payload.semester || ''),
      academicYear: String(payload.academicYear || ''),
      fileName: safeFileName,
      fileId: createdFile.getId(),
      fileUrl: createdFile.getUrl(),
      createdAt: new Date().toISOString()
    };

    upsertRowByHeader_(logSheet, SHEETS.ARCHIVE_LOGS.headers, 'id', logRow);

    return {
      ok: true,
      message: 'Rapor PDF berhasil diarsipkan ke Google Drive.',
      data: { fileId: createdFile.getId(), fileUrl: createdFile.getUrl() }
    };
  });
}

/* ============================================================================
 * DYNAMIC HEADER MAPPING & UTILITY FUNCTIONS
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
    return { ok: false, message: 'Server sibuk memproses permintaan lain. Silakan coba beberapa detik lagi.' };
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
    // Ensure any newly introduced columns exist at the end dynamically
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
    if (name) map[name] = i + 1; // 1-indexed column number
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

function upsertRowByHeader_(sheet, expectedHeaders, keyField, obj) {
  var headerMap = getHeaderMap_(sheet);
  var lastCol = sheet.getLastColumn();
  var keyCol = headerMap[keyField];
  var targetRow = -1;

  if (keyCol && sheet.getLastRow() >= 2) {
    var keyVals = sheet.getRange(2, keyCol, sheet.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < keyVals.length; i++) {
      if (String(keyVals[i][0]) === String(obj[keyField])) {
        targetRow = i + 2;
        break;
      }
    }
  }

  var rowValues = [];
  for (var c = 1; c <= lastCol; c++) {
    rowValues.push('');
  }

  if (targetRow > 0) {
    rowValues = sheet.getRange(targetRow, 1, 1, lastCol).getValues()[0];
  } else {
    targetRow = sheet.getLastRow() + 1;
  }

  var headers = Object.keys(headerMap);
  for (var h = 0; h < headers.length; h++) {
    var colName = headers[h];
    if (Object.prototype.hasOwnProperty.call(obj, colName)) {
      var colIdx = headerMap[colName] - 1;
      var val = obj[colName];
      // Preserve leading zero for WA numbers, NIS, and IDs as plain text
      if (colName === 'waNumber' || colName === 'parentWa' || colName === 'nis' || colName === 'id') {
        rowValues[colIdx] = "'" + String(val == null ? '' : val);
      } else {
        rowValues[colIdx] = val;
      }
    }
  }

  var range = sheet.getRange(targetRow, 1, 1, lastCol);
  range.setValues([rowValues]);
}

function replaceAllRowsByHeader_(sheet, expectedHeaders, list) {
  var headerMap = getHeaderMap_(sheet);
  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();

  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
  }

  if (!list || list.length === 0) return;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var matrix = [];
  for (var i = 0; i < list.length; i++) {
    var item = list[i];
    var row = [];
    for (var c = 0; c < headers.length; c++) {
      var colName = String(headers[c]).trim();
      var val = Object.prototype.hasOwnProperty.call(item, colName) ? item[colName] : '';
      if (colName === 'id' || colName === 'waNumber' || colName === 'parentWa' || colName === 'nis') {
        row.push("'" + String(val == null ? '' : val));
      } else {
        row.push(val);
      }
    }
    matrix.push(row);
  }
  sheet.getRange(2, 1, matrix.length, lastCol).setValues(matrix);
}

function readFullDatabase_(ss) {
  var out = {};

  var userRows = readRowsAsObjects_(ss.getSheetByName(SHEETS.USERS.name));
  if (userRows.length > 0) {
    out.teachers = userRows.map(normalizeTeacher_);
  }

  var studentRows = readRowsAsObjects_(ss.getSheetByName(SHEETS.STUDENTS.name));
  if (studentRows.length > 0) {
    out.students = studentRows.map(function (r) {
      return {
        id: String(r.id || ''),
        nis: String(r.nis || ''),
        name: String(r.name || ''),
        className: String(r.className || ''),
        halaqah: String(r.halaqah || ''),
        teacherId: String(r.teacherId || ''),
        gender: r.gender === 'P' ? 'P' : 'L',
        parentWa: sanitizeDigits_(r.parentWa),
        active: toBool_(r.active),
        createdAt: String(r.createdAt || '')
      };
    });
  }

  var rubRows = readRowsAsObjects_(ss.getSheetByName(SHEETS.RUBRIC_ITEMS.name));
  if (rubRows.length > 0) {
    out.rubricItems = rubRows.map(function (r) {
      return {
        id: String(r.id || ''),
        category: String(r.category || 'aspek'),
        code: String(r.code || ''),
        name: String(r.name || ''),
        weight: Number(r.weight || 0),
        order: Number(r.order || 1),
        active: toBool_(r.active),
        defaultNote: String(r.defaultNote || '')
      };
    });
  }

  var predRows = readRowsAsObjects_(ss.getSheetByName(SHEETS.PREDICATE_RULES.name));
  if (predRows.length > 0) {
    out.predicateRules = predRows.map(function (r) {
      return {
        id: String(r.id || ''),
        letter: String(r.letter || ''),
        minScore: Number(r.minScore || 0),
        maxScore: Number(r.maxScore || 100),
        label: String(r.label || ''),
        description: String(r.description || '')
      };
    });
  }

  var asmRows = readRowsAsObjects_(ss.getSheetByName(SHEETS.ASSESSMENTS.name));
  if (asmRows.length > 0) {
    var map = {};
    for (var i = 0; i < asmRows.length; i++) {
      var a = asmRows[i];
      var sid = String(a.studentId || '');
      if (!sid) continue;
      map[sid] = {
        id: String(a.id || 'asm-' + sid),
        studentId: sid,
        semester: String(a.semester || ''),
        academicYear: String(a.academicYear || ''),
        tilawahLevel: String(a.tilawahLevel || ''),
        tilawahScores: safeJsonParse_(a.tilawahScoresJson, []),
        tahfidzSurahs: safeJsonParse_(a.tahfidzSurahsJson, []),
        aspekScores: safeJsonParse_(a.aspekScoresJson, []),
        notes: safeJsonParse_(a.notesJson, {
          wafaTarget: '',
          wafaAchievement: '',
          hafalanTarget: '',
          hafalanAchievement: '',
          closingNote: ''
        }),
        updatedBy: String(a.updatedBy || ''),
        updatedAt: String(a.updatedAt || ''),
        driveArchiveUrl: String(a.driveArchiveUrl || '')
      };
    }
    out.assessments = map;
  }

  var setRows = readRowsAsObjects_(ss.getSheetByName(SHEETS.SETTINGS.name));
  var folderRows = readRowsAsObjects_(ss.getSheetByName(SHEETS.DRIVE_FOLDERS.name));
  if (setRows.length > 0 || folderRows.length > 0) {
    var settingsObj = {};
    for (var s = 0; s < setRows.length; s++) {
      var k = String(setRows[s].key || '');
      var v = setRows[s].value;
      if (!k) continue;
      settingsObj[k] = k === 'kkm' ? Number(v) : String(v == null ? '' : v);
    }
    if (folderRows.length > 0) {
      settingsObj.driveFolders = folderRows.map(function (f) {
        return {
          id: String(f.id || ''),
          key: String(f.key || ''),
          label: String(f.label || ''),
          folderName: String(f.folderName || ''),
          namingPattern: String(f.namingPattern || ''),
          folderId: String(f.folderId || ''),
          folderUrl: String(f.folderUrl || ''),
          active: toBool_(f.active)
        };
      });
    }
    out.settings = settingsObj;
  }

  return out;
}

function normalizeTeacher_(r) {
  return {
    id: String(r.id || ''),
    name: String(r.name || ''),
    waNumber: sanitizeDigits_(r.waNumber),
    role: String(r.role) === 'superadmin' ? 'superadmin' : 'guru',
    halaqah: String(r.halaqah || ''),
    active: toBool_(r.active),
    createdAt: String(r.createdAt || '')
  };
}

function sanitizeDigits_(val) {
  return String(val == null ? '' : val).replace(/\D+/g, '');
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
  if (iter.hasNext()) {
    return iter.next();
  }
  return parent.createFolder(folderName);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

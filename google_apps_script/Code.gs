/**
 * =========================================================================
 * SCN [Shilok Cable Network] - ISP & Dish Cable Management System
 * Google Apps Script Backend (Code.gs)
 * স্লোগান: "সবার জন্য ইন্টারনেট"
 * Supports SEPARATE ledgers for:
 *   1. WiFi (Internet): Clients, Collections, EditRequests, Settings
 *   2. Dish (Cable TV): Dish_Clients, Dish_Collections, Dish_EditRequests, Dish_Settings
 *   3. Shared Complaints: Complaints
 * =========================================================================
 */

var COMPLAINTS_SHEET = 'Complaints';
var SYSTEM_STATE_SHEET = 'SCN_SystemState';

function getSheetNames(businessLine) {
  if (businessLine === 'dish') {
    return {
      CLIENTS: 'Dish_Clients',
      COLLECTIONS: 'Dish_Collections',
      EDIT_REQUESTS: 'Dish_EditRequests',
      SETTINGS: 'Dish_Settings'
    };
  }
  return {
    CLIENTS: 'Clients',
    COLLECTIONS: 'Collections',
    EDIT_REQUESTS: 'EditRequests',
    SETTINGS: 'Settings'
  };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : '';

  if (action === 'ping') {
    var wifiData = getLedgerData('wifi');
    var dishData = getLedgerData('dish');
    var wifiCount = wifiData.clients.length;
    var dishCount = dishData.clients.length;
    var colCount = wifiData.collections.length + dishData.collections.length;
    var fullSnap = loadFullStateFromSheet();
    var stateUpdatedAt = fullSnap && fullSnap.clientUpdatedAt ? Number(fullSnap.clientUpdatedAt) : 0;
    return jsonResponse({
      success: true,
      message: 'SCN Google Sheet সংযুক্ত হয়েছে (WiFi + Dish + Complaints)!',
      currentMonth: wifiData.currentMonth,
      clientsCount: wifiCount,
      dishClientsCount: dishCount,
      totalClientsCount: wifiCount + dishCount,
      collectionsCount: colCount,
      stateUpdatedAt: stateUpdatedAt
    });
  }

  if (action === 'getAllData') {
    var wifi = getLedgerData('wifi');
    var dish = getLedgerData('dish');
    var complaints = getComplaintsData();
    var fullState = loadFullStateFromSheet();
    return jsonResponse({
      success: true,
      wifi: wifi,
      dish: dish,
      complaints: complaints,
      fullState: fullState,
      // Backward compatibility fields
      clients: wifi.clients,
      collections: wifi.collections,
      editRequests: wifi.editRequests,
      currentMonth: wifi.currentMonth
    });
  }

  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('SCN - Shilok Cable Network | সবার জন্য ইন্টারনেট')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ success: false, message: 'Empty POST body' });
    }

    var req = JSON.parse(e.postData.contents);
    var action = req.action;
    var payload = req.payload || {};
    var businessLine = req.businessLine || payload.businessLine || 'wifi';

    if (action === 'saveOrUpdateClient') {
      return jsonResponse(saveOrUpdateClient(payload, businessLine));
    }
    if (action === 'deleteClient') {
      return jsonResponse(deleteClientById(payload.clientId, businessLine));
    }
    if (action === 'recordCollection') {
      return jsonResponse(recordCollection(payload, businessLine));
    }
    if (action === 'submitEditRequest') {
      return jsonResponse(submitEditRequest(payload, businessLine));
    }
    if (action === 'reviewEditRequest') {
      return jsonResponse(reviewEditRequest(payload.requestId, payload.status, payload.newAmount, businessLine));
    }
    if (action === 'advanceNextMonth') {
      return jsonResponse(advanceNextMonth(payload.newMonthName, businessLine));
    }
    if (action === 'saveComplaint') {
      return jsonResponse(saveOrUpdateComplaint(payload));
    }
    if (action === 'pushAllData') {
      return jsonResponse(pushAllData(payload));
    }

    return jsonResponse({ success: false, message: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse({ success: false, message: 'Server error: ' + err.message });
  }
}

function initDatabase() {
  initLedgerSheets('wifi');
  initLedgerSheets('dish');
  initComplaintsSheet();
  initSystemStateSheet();
  return 'WiFi, Dish, Complaints & SystemState Database Initialization Completed!';
}

function initSystemStateSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SYSTEM_STATE_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(SYSTEM_STATE_SHEET);
    sheet.appendRow(['ChunkIndex', 'Payload']);
    sheet.getRange(1, 1, 1, 2)
      .setBackground('#0f172a')
      .setFontColor('#ffffff')
      .setFontWeight('bold');
  }
  return sheet;
}

function saveFullStateToSheet(fullState) {
  if (!fullState || typeof fullState !== 'object') return;
  var sheet = initSystemStateSheet();
  var jsonStr = JSON.stringify(fullState);
  var chunkSize = 40000;
  var rows = [];
  for (var i = 0; i < jsonStr.length; i += chunkSize) {
    rows.push([Math.floor(i / chunkSize), jsonStr.substring(i, i + chunkSize)]);
  }
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, 2).setValues(rows);
  }
}

function loadFullStateFromSheet() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SYSTEM_STATE_SHEET);
    if (!sheet || sheet.getLastRow() <= 1) return null;
    var data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    var jsonStr = '';
    for (var i = 0; i < data.length; i++) {
      if (data[i][1]) {
        jsonStr += String(data[i][1]);
      }
    }
    if (!jsonStr) return null;
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  }
}

function patchFullStateInSheet(mutator) {
  try {
    var fullState = loadFullStateFromSheet();
    if (!fullState || typeof fullState !== 'object') return;
    var updated = mutator(fullState);
    if (updated) {
      updated.clientUpdatedAt = new Date().getTime();
      saveFullStateToSheet(updated);
    }
  } catch (e) {
    // non-fatal state sync error
  }
}

function initLedgerSheets(businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var SHEETS = getSheetNames(businessLine);
  var isDish = businessLine === 'dish';

  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);
  if (!clientSheet) {
    clientSheet = ss.insertSheet(SHEETS.CLIENTS);
    var headers = [
      'Serial', 'ClientID', 'Status', 'ConnectionDate', 'ClientName', 'FatherName',
      'Mobile', 'Area', 'Address', 'BoxNo', 'IPAddress', isDish ? 'STB_ID' : 'PPPoE',
      'Package', 'MonthlyFee', 'PreviousDue', 'CurrentBill', 'PaidThisMonth', 'TotalDue',
      'RouterModel', 'RouterIP', 'RouterUser', 'RouterPassword', 'WifiSSID', 'WifiPassword',
      'NID', 'EmergencyContact', 'Notes', 'PhotoURL', 'AssignedCollectorID', 'PaidUntilMonth',
      'MonthlyDiscount', 'DiscountNote', 'AdvanceBalance', 'OLTPort', 'ONUMac', 'LastPaymentDate', 'LastPaymentCollector'
    ];
    clientSheet.appendRow(headers);
    clientSheet.getRange(1, 1, 1, headers.length)
      .setBackground(isDish ? '#4c1d95' : '#0f172a')
      .setFontColor('#ffffff')
      .setFontWeight('bold');
  }

  var colSheet = ss.getSheetByName(SHEETS.COLLECTIONS);
  if (!colSheet) {
    colSheet = ss.insertSheet(SHEETS.COLLECTIONS);
    var colHeaders = [
      'ReceiptID', 'ClientID', 'ClientName', 'PPPoE', 'CollectorID', 'CollectorName',
      'Amount', 'Month', 'Timestamp', 'Method', 'TransactionID', 'PreviousDue', 'RemainingDue', 'Status', 'Notes', 'PaidUntilMonth'
    ];
    colSheet.appendRow(colHeaders);
    colSheet.getRange(1, 1, 1, colHeaders.length)
      .setBackground('#064e3b')
      .setFontColor('#a7f3d0')
      .setFontWeight('bold');
  }

  var reqSheet = ss.getSheetByName(SHEETS.EDIT_REQUESTS);
  if (!reqSheet) {
    reqSheet = ss.insertSheet(SHEETS.EDIT_REQUESTS);
    var reqHeaders = [
      'RequestID', 'ReceiptID', 'ClientID', 'ClientName', 'CollectorID', 'CollectorName',
      'OriginalAmount', 'RequestedAmount', 'Reason', 'Timestamp', 'Status', 'ReviewedAt'
    ];
    reqSheet.appendRow(reqHeaders);
    reqSheet.getRange(1, 1, 1, reqHeaders.length)
      .setBackground('#78350f')
      .setFontColor('#fde68a')
      .setFontWeight('bold');
  }

  var setSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (!setSheet) {
    setSheet = ss.insertSheet(SHEETS.SETTINGS);
    setSheet.appendRow(['Key', 'Value']);
    setSheet.appendRow(['CurrentMonth', 'নভেম্বর ২০২৬']);
    setSheet.appendRow(['BusinessLine', businessLine]);
  }
}

function initComplaintsSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(COMPLAINTS_SHEET);
  if (!sheet) {
    sheet = ss.insertSheet(COMPLAINTS_SHEET);
    var headers = [
      'ComplaintID', 'BusinessLine', 'ClientID', 'ClientName', 'PPPoE_STB', 'Mobile',
      'Area', 'Address', 'BoxNo', 'Title', 'Description', 'Priority',
      'SubmittedByRole', 'SubmittedByName', 'Status', 'CreatedAt', 'UpdatedAt',
      'SolvedAt', 'SolvedBy', 'ResolutionNote', 'CommentsJSON'
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground('#9f1239')
      .setFontColor('#ffffff')
      .setFontWeight('bold');
  }
  return sheet;
}

function getLedgerData(businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var SHEETS = getSheetNames(businessLine);

  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);
  if (!clientSheet) {
    initLedgerSheets(businessLine);
    clientSheet = ss.getSheetByName(SHEETS.CLIENTS);
  }

  var clientData = clientSheet.getDataRange().getValues();
  var clients = [];

  for (var i = 1; i < clientData.length; i++) {
    var row = clientData[i];
    if (!row[1]) continue;

    clients.push({
      serial: Number(row[0]) || i,
      id: String(row[1]),
      businessLine: businessLine,
      status: String(row[2] || 'active'),
      connectionDate: row[3] ? String(row[3]).slice(0, 10) : '',
      clientName: String(row[4] || ''),
      fatherName: String(row[5] || ''),
      mobile: String(row[6] || ''),
      area: String(row[7] || ''),
      address: String(row[8] || ''),
      boxNo: String(row[9] || ''),
      ipAddress: String(row[10] || ''),
      pppoeUsername: String(row[11] || ''),
      packageSpeed: String(row[12] || ''),
      monthlyFee: Number(row[13]) || 0,
      monthlyDiscount: row.length > 30 && row[30] !== '' ? Number(row[30]) || 0 : undefined,
      discountNote: row.length > 31 && row[31] ? String(row[31]) : undefined,
      previousDue: Number(row[14]) || 0,
      currentMonthBill: Number(row[15]) || 0,
      paidThisMonth: Number(row[16]) || 0,
      advanceBalance: row.length > 32 && row[32] !== '' ? Number(row[32]) || 0 : undefined,
      oltPort: row.length > 33 && row[33] ? String(row[33]) : undefined,
      onuMac: row.length > 34 && row[34] ? String(row[34]) : undefined,
      lastPaymentDate: row.length > 35 && row[35] ? String(row[35]) : undefined,
      lastPaymentCollector: row.length > 36 && row[36] ? String(row[36]) : undefined,
      paidUntilMonth: row[29] ? String(row[29]) : undefined,
      assignedCollectorId: row[28] ? String(row[28]) : 'C1',
      router: {
        model: String(row[18] || ''),
        ip: String(row[19] || '192.168.0.1'),
        username: String(row[20] || 'admin'),
        password: String(row[21] || ''),
        wifiSsid: String(row[22] || ''),
        wifiPassword: String(row[23] || '')
      },
      kyc: {
        nidNumber: String(row[24] || ''),
        photoUrl: String(row[27] || ''),
        emergencyContact: String(row[25] || ''),
        notes: String(row[26] || '')
      }
    });
  }

  var colSheet = ss.getSheetByName(SHEETS.COLLECTIONS);
  var colData = colSheet ? colSheet.getDataRange().getValues() : [];
  var collections = [];
  for (var j = 1; j < colData.length; j++) {
    var crow = colData[j];
    if (!crow[0]) continue;
    collections.push({
      id: String(crow[0]),
      businessLine: businessLine,
      clientId: String(crow[1]),
      clientName: String(crow[2]),
      pppoeUsername: String(crow[3]),
      collectorId: String(crow[4]),
      collectorName: String(crow[5]),
      amount: Number(crow[6]) || 0,
      month: String(crow[7]),
      date: String(crow[8]),
      method: String(crow[9]),
      transactionId: String(crow[10] || ''),
      previousDueAtPayment: Number(crow[11]) || 0,
      newDueRemaining: Number(crow[12]) || 0,
      status: String(crow[13] || 'completed'),
      notes: String(crow[14] || ''),
      paidUntilMonth: crow[15] ? String(crow[15]) : undefined
    });
  }

  var reqSheet = ss.getSheetByName(SHEETS.EDIT_REQUESTS);
  var reqData = reqSheet ? reqSheet.getDataRange().getValues() : [];
  var editRequests = [];
  for (var k = 1; k < reqData.length; k++) {
    var rrow = reqData[k];
    if (!rrow[0]) continue;
    editRequests.push({
      id: String(rrow[0]),
      businessLine: businessLine,
      receiptId: String(rrow[1]),
      clientId: String(rrow[2]),
      clientName: String(rrow[3]),
      collectorId: String(rrow[4]),
      collectorName: String(rrow[5]),
      originalAmount: Number(rrow[6]) || 0,
      requestedAmount: Number(rrow[7]) || 0,
      reason: String(rrow[8] || ''),
      requestedAt: String(rrow[9]),
      status: String(rrow[10] || 'pending'),
      reviewedAt: String(rrow[11] || '')
    });
  }

  var setSheet = ss.getSheetByName(SHEETS.SETTINGS);
  var currentMonth = 'নভেম্বর ২০২৬';
  if (setSheet) {
    var sData = setSheet.getDataRange().getValues();
    for (var s = 1; s < sData.length; s++) {
      if (sData[s][0] === 'CurrentMonth') {
        currentMonth = String(sData[s][1]);
      }
    }
  }

  return {
    clients: clients,
    collections: collections.reverse(),
    editRequests: editRequests.reverse(),
    currentMonth: currentMonth
  };
}

function getComplaintsData() {
  var sheet = initComplaintsSheet();
  var data = sheet.getDataRange().getValues();
  var list = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;
    var comments = [];
    try {
      comments = row[20] ? JSON.parse(String(row[20])) : [];
    } catch (e) {
      comments = [];
    }
    list.push({
      id: String(row[0]),
      businessLine: String(row[1] || 'wifi'),
      clientId: String(row[2] || ''),
      clientName: String(row[3] || ''),
      pppoeUsername: String(row[4] || ''),
      mobile: String(row[5] || ''),
      area: String(row[6] || ''),
      address: String(row[7] || ''),
      boxNo: String(row[8] || ''),
      title: String(row[9] || ''),
      description: String(row[10] || ''),
      priority: String(row[11] || 'normal'),
      submittedByRole: String(row[12] || 'client'),
      submittedByName: String(row[13] || ''),
      status: String(row[14] || 'pending'),
      createdAt: String(row[15] || ''),
      updatedAt: String(row[16] || ''),
      solvedAt: String(row[17] || '') || undefined,
      solvedBy: String(row[18] || '') || undefined,
      resolutionNote: String(row[19] || '') || undefined,
      comments: comments
    });
  }
  return list.reverse();
}

function saveOrUpdateComplaint(c) {
  var sheet = initComplaintsSheet();
  var data = sheet.getDataRange().getValues();
  var targetRow = -1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === c.id) {
      targetRow = i + 1;
      break;
    }
  }

  var rowValues = [
    c.id, c.businessLine || 'wifi', c.clientId || '', c.clientName || '', c.pppoeUsername || '',
    c.mobile || '', c.area || '', c.address || '', c.boxNo || '', c.title || '',
    c.description || '', c.priority || 'normal', c.submittedByRole || 'client',
    c.submittedByName || '', c.status || 'pending', c.createdAt || '', c.updatedAt || '',
    c.solvedAt || '', c.solvedBy || '', c.resolutionNote || '', JSON.stringify(c.comments || [])
  ];

  if (targetRow !== -1) {
    sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  patchFullStateInSheet(function (fs) {
    if (!Array.isArray(fs.complaints)) fs.complaints = [];
    var idx = -1;
    for (var j = 0; j < fs.complaints.length; j++) {
      if (String(fs.complaints[j].id) === String(c.id)) { idx = j; break; }
    }
    if (idx >= 0) fs.complaints[idx] = c;
    else fs.complaints.unshift(c);
    return fs;
  });
  return { success: true, message: 'অভিযোগ Google Sheet-এ সেভ হয়েছে!' };
}

function pushLedgerData(businessLine, ledger) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initLedgerSheets(businessLine);
  var SHEETS = getSheetNames(businessLine);

  var clients = ledger.clients || [];
  var collections = ledger.collections || [];
  var editRequests = ledger.editRequests || [];
  var currentMonth = ledger.currentMonth || 'নভেম্বর ২০২৬';

  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);
  if (clientSheet.getLastRow() > 1) {
    clientSheet.getRange(2, 1, clientSheet.getLastRow() - 1, clientSheet.getLastColumn()).clearContent();
  }
  if (clients.length > 0) {
    var clientRows = clients.map(function (c, idx) {
      var prevDue = Number(c.previousDue || 0);
      var currBill = c.currentMonthBill !== undefined ? Number(c.currentMonthBill) : (c.status === 'active' ? Number(c.monthlyFee) : 0);
      var paid = Number(c.paidThisMonth || 0);
      return [
        c.serial || (idx + 1), c.id, c.status, c.connectionDate || '', c.clientName || '', c.fatherName || '',
        c.mobile || '', c.area || '', c.address || '', c.boxNo || '', c.ipAddress || '', c.pppoeUsername || '',
        c.packageSpeed || '', Number(c.monthlyFee || 0), prevDue, currBill, paid, Math.max(0, prevDue + currBill - paid),
        c.router ? (c.router.model || '') : '', c.router ? (c.router.ip || '') : '',
        c.router ? (c.router.username || '') : '', c.router ? (c.router.password || '') : '',
        c.router ? (c.router.wifiSsid || '') : '', c.router ? (c.router.wifiPassword || '') : '',
        c.kyc ? (c.kyc.nidNumber || '') : '', c.kyc ? (c.kyc.emergencyContact || '') : '',
        c.kyc ? (c.kyc.notes || '') : '', c.kyc ? (c.kyc.photoUrl || '') : '', c.assignedCollectorId || 'C1', c.paidUntilMonth || '',
        Number(c.monthlyDiscount || 0), c.discountNote || '', Number(c.advanceBalance || 0),
        c.oltPort || '', c.onuMac || '', c.lastPaymentDate || '', c.lastPaymentCollector || ''
      ];
    });
    clientSheet.getRange(2, 1, clientRows.length, clientRows[0].length).setValues(clientRows);
  }

  var colSheet = ss.getSheetByName(SHEETS.COLLECTIONS);
  if (colSheet.getLastRow() > 1) {
    colSheet.getRange(2, 1, colSheet.getLastRow() - 1, colSheet.getLastColumn()).clearContent();
  }
  if (collections.length > 0) {
    var colRows = collections.slice().reverse().map(function (r) {
      return [
        r.id, r.clientId, r.clientName, r.pppoeUsername, r.collectorId, r.collectorName,
        Number(r.amount || 0), r.month, r.date, r.method || 'Cash', r.transactionId || '',
        Number(r.previousDueAtPayment || 0), Number(r.newDueRemaining || 0), r.status || 'completed', r.notes || '', r.paidUntilMonth || ''
      ];
    });
    colSheet.getRange(2, 1, colRows.length, colRows[0].length).setValues(colRows);
  }

  var reqSheet = ss.getSheetByName(SHEETS.EDIT_REQUESTS);
  if (reqSheet.getLastRow() > 1) {
    reqSheet.getRange(2, 1, reqSheet.getLastRow() - 1, reqSheet.getLastColumn()).clearContent();
  }
  if (editRequests.length > 0) {
    var reqRows = editRequests.slice().reverse().map(function (q) {
      return [
        q.id, q.receiptId, q.clientId, q.clientName, q.collectorId, q.collectorName,
        Number(q.originalAmount || 0), Number(q.requestedAmount || 0), q.reason || '',
        q.requestedAt || '', q.status || 'pending', q.reviewedAt || ''
      ];
    });
    reqSheet.getRange(2, 1, reqRows.length, reqRows[0].length).setValues(reqRows);
  }

  var setSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (setSheet) {
    var sData = setSheet.getDataRange().getValues();
    var updated = false;
    for (var s = 1; s < sData.length; s++) {
      if (sData[s][0] === 'CurrentMonth') {
        setSheet.getRange(s + 1, 2).setValue(currentMonth);
        updated = true;
        break;
      }
    }
    if (!updated) setSheet.appendRow(['CurrentMonth', currentMonth]);
  }
}

function pushAllData(payload) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var wifiSheet = ss.getSheetByName(getSheetNames('wifi').CLIENTS);
  var dishSheet = ss.getSheetByName(getSheetNames('dish').CLIENTS);
  var existingWifiCount = wifiSheet ? Math.max(0, wifiSheet.getLastRow() - 1) : 0;
  var existingDishCount = dishSheet ? Math.max(0, dishSheet.getLastRow() - 1) : 0;
  var existingTotal = existingWifiCount + existingDishCount;

  var incomingWifiCount = payload.wifi && payload.wifi.clients ? payload.wifi.clients.length : (payload.clients ? payload.clients.length : 0);
  var incomingDishCount = payload.dish && payload.dish.clients ? payload.dish.clients.length : 0;
  var incomingTotal = incomingWifiCount + incomingDishCount;

  if (!payload.allowShrink && existingTotal >= 5 && incomingTotal < Math.floor(existingTotal * 0.5)) {
    return {
      success: false,
      blockedShrink: true,
      existingCount: existingTotal,
      incomingCount: incomingTotal,
      message: 'সুরক্ষা সতর্কতা: Google Sheet-এ ' + existingTotal + ' জন গ্রাহক রয়েছে, কিন্তু ' + incomingTotal + ' জন দিয়ে ওভাররাইট করা ব্লক করা হয়েছে। আগে Sheet থেকে ডেটা Pull করুন।'
    };
  }

  var wifiColSheet = ss.getSheetByName(getSheetNames('wifi').COLLECTIONS);
  var dishColSheet = ss.getSheetByName(getSheetNames('dish').COLLECTIONS);
  var existingWifiCols = wifiColSheet ? Math.max(0, wifiColSheet.getLastRow() - 1) : 0;
  var existingDishCols = dishColSheet ? Math.max(0, dishColSheet.getLastRow() - 1) : 0;
  var existingColTotal = existingWifiCols + existingDishCols;

  var incomingWifiCols = payload.wifi && payload.wifi.collections ? payload.wifi.collections.length : (payload.collections ? payload.collections.length : 0);
  var incomingDishCols = payload.dish && payload.dish.collections ? payload.dish.collections.length : 0;
  var incomingColTotal = incomingWifiCols + incomingDishCols;
  var deletedColsCount =
    payload.fullState &&
    payload.fullState.deletedIds &&
    Array.isArray(payload.fullState.deletedIds.collections)
      ? payload.fullState.deletedIds.collections.length
      : 0;

  if (!payload.allowShrink && existingColTotal > 0 && incomingColTotal + deletedColsCount < existingColTotal) {
    return {
      success: false,
      blockedShrink: true,
      existingCollections: existingColTotal,
      incomingCollections: incomingColTotal,
      message: 'সুরক্ষা সতর্কতা: Google Sheet-এ ' + existingColTotal + ' টি কালেকশন রয়েছে, কিন্তু ' + incomingColTotal + ' টি দিয়ে ওভাররাইট করা ব্লক করা হয়েছে। আগে Sheet থেকে ডেটা Pull করুন।'
    };
  }

  if (payload.wifi) {
    pushLedgerData('wifi', payload.wifi);
  } else if (payload.clients) {
    pushLedgerData('wifi', payload);
  }

  if (payload.dish) {
    pushLedgerData('dish', payload.dish);
  }

  if (payload.complaints) {
    var sheet = initComplaintsSheet();
    if (sheet.getLastRow() > 1) {
      sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clearContent();
    }
    if (payload.complaints.length > 0) {
      var rows = payload.complaints.slice().reverse().map(function (c) {
        return [
          c.id, c.businessLine || 'wifi', c.clientId || '', c.clientName || '', c.pppoeUsername || '',
          c.mobile || '', c.area || '', c.address || '', c.boxNo || '', c.title || '',
          c.description || '', c.priority || 'normal', c.submittedByRole || 'client',
          c.submittedByName || '', c.status || 'pending', c.createdAt || '', c.updatedAt || '',
          c.solvedAt || '', c.solvedBy || '', c.resolutionNote || '', JSON.stringify(c.comments || [])
        ];
      });
      sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
    }
  }

  if (payload.fullState && typeof payload.fullState === 'object') {
    saveFullStateToSheet(payload.fullState);
  }

  return { success: true, message: 'WiFi, Dish, Complaints ও সব সেটিংস Google Sheet-এ আপলোড হয়েছে!' };
}

function recordCollection(data, businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initLedgerSheets(businessLine);
  var SHEETS = getSheetNames(businessLine);
  var colSheet = ss.getSheetByName(SHEETS.COLLECTIONS);
  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);

  var colData = colSheet.getDataRange().getValues();
  for (var i = 1; i < colData.length; i++) {
    var cId = String(colData[i][1]);
    var month = String(colData[i][7]);
    var status = String(colData[i][13]);
    if (cId === data.clientId && month === data.month && status !== 'cancelled') {
      return {
        success: false,
        message: 'সাবধান! এই গ্রাহকের এই মাসের বিল ইতিমধ্যে ' + colData[i][5] + ' সংগ্রহ করেছেন (রশিদ: ' + colData[i][0] + ')।'
      };
    }
  }

  var clientData = clientSheet.getDataRange().getValues();
  var clientRowIdx = -1;
  var clientRow = null;

  for (var k = 1; k < clientData.length; k++) {
    if (String(clientData[k][1]) === data.clientId) {
      clientRowIdx = k + 1;
      clientRow = clientData[k];
      break;
    }
  }

  if (clientRowIdx === -1) {
    return { success: false, message: 'ক্লায়েন্ট খুঁজে পাওয়া যায়নি!' };
  }

  var prevDue = Number(clientRow[14]) || 0;
  var currentBill = Number(clientRow[15]) || 0;
  var alreadyPaid = Number(clientRow[16]) || 0;
  var totalDueBefore = Math.max(0, prevDue + currentBill - alreadyPaid);
  var newDueRemaining = data.newDueRemaining !== undefined ? Number(data.newDueRemaining) : Math.max(0, totalDueBefore - Number(data.amount));

  var receiptId = data.id || ((businessLine === 'dish' ? 'DRCP-' : 'RCP-') + Utilities.formatDate(new Date(), 'GMT+6', 'yyyyMMdd-HHmmss'));
  var nowIso = data.date || new Date().toISOString();

  colSheet.appendRow([
    receiptId, data.clientId, data.clientName || String(clientRow[4]), data.pppoeUsername || String(clientRow[11]),
    data.collectorId, data.collectorName, Number(data.amount), data.month, nowIso,
    data.method || 'Cash', data.transactionId || '', totalDueBefore, newDueRemaining, 'completed', data.notes || '', data.paidUntilMonth || ''
  ]);

  var newPaidTotal = alreadyPaid + Number(data.amount);
  if (newDueRemaining === 0) {
    clientSheet.getRange(clientRowIdx, 15).setValue(0);
  }
  clientSheet.getRange(clientRowIdx, 17).setValue(newPaidTotal);
  clientSheet.getRange(clientRowIdx, 18).setValue(newDueRemaining);
  if (data.paidUntilMonth) {
    clientSheet.getRange(clientRowIdx, 30).setValue(data.paidUntilMonth);
  }

  patchFullStateInSheet(function (fs) {
    var lineKey = businessLine === 'dish' ? 'dish' : 'wifi';
    if (!fs[lineKey] || !Array.isArray(fs[lineKey].collections)) return null;
    var exists = fs[lineKey].collections.some(function (r) { return String(r.id) === String(receiptId); });
    if (!exists) {
      fs[lineKey].collections.unshift({
        id: receiptId,
        businessLine: lineKey,
        clientId: data.clientId,
        clientName: data.clientName || String(clientRow[4]),
        pppoeUsername: data.pppoeUsername || String(clientRow[11]),
        collectorId: data.collectorId,
        collectorName: data.collectorName,
        amount: Number(data.amount),
        month: data.month,
        date: nowIso,
        method: data.method || 'Cash',
        transactionId: data.transactionId || '',
        previousDueAtPayment: totalDueBefore,
        newDueRemaining: newDueRemaining,
        status: 'completed',
        paidUntilMonth: data.paidUntilMonth || undefined,
        notes: data.notes || undefined
      });
    }
    if (Array.isArray(fs[lineKey].clients)) {
      for (var cIdx = 0; cIdx < fs[lineKey].clients.length; cIdx++) {
        if (String(fs[lineKey].clients[cIdx].id) === String(data.clientId)) {
          fs[lineKey].clients[cIdx].paidThisMonth = newPaidTotal;
          if (newDueRemaining === 0) fs[lineKey].clients[cIdx].previousDue = 0;
          if (data.paidUntilMonth) fs[lineKey].clients[cIdx].paidUntilMonth = data.paidUntilMonth;
          fs[lineKey].clients[cIdx].lastPaymentDate = String(nowIso).slice(0, 10);
          fs[lineKey].clients[cIdx].lastPaymentCollector = data.collectorName;
          fs[lineKey].clients[cIdx].updatedAt = new Date().getTime();
          break;
        }
      }
    }
    return fs;
  });

  return { success: true, message: 'বিল সফলভাবে জমা হয়েছে!' };
}

function submitEditRequest(data, businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initLedgerSheets(businessLine);
  var SHEETS = getSheetNames(businessLine);
  var reqSheet = ss.getSheetByName(SHEETS.EDIT_REQUESTS);

  var reqId = data.id || ('REQ-' + Utilities.formatDate(new Date(), 'GMT+6', 'yyyyMMdd-HHmm'));
  var reqTs = data.requestedAt || new Date().toISOString();
  reqSheet.appendRow([
    reqId, data.receiptId, data.clientId, data.clientName, data.collectorId, data.collectorName,
    Number(data.originalAmount), Number(data.requestedAmount), data.reason,
    reqTs, 'pending', ''
  ]);

  patchFullStateInSheet(function (fs) {
    var lineKey = businessLine === 'dish' ? 'dish' : 'wifi';
    if (!fs[lineKey] || !Array.isArray(fs[lineKey].editRequests)) return null;
    fs[lineKey].editRequests.unshift({
      id: reqId,
      businessLine: lineKey,
      receiptId: data.receiptId,
      clientId: data.clientId,
      clientName: data.clientName,
      collectorId: data.collectorId,
      collectorName: data.collectorName,
      originalAmount: Number(data.originalAmount),
      requestedAmount: Number(data.requestedAmount),
      reason: data.reason,
      requestedAt: reqTs,
      status: 'pending'
    });
    return fs;
  });

  return { success: true, message: 'অ্যাডমিনের নিকট সফলভাবে এডিট রিকোয়েস্ট পাঠানো হয়েছে।' };
}

function reviewEditRequest(requestId, status, newAmount, businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var SHEETS = getSheetNames(businessLine);
  var reqSheet = ss.getSheetByName(SHEETS.EDIT_REQUESTS);
  var colSheet = ss.getSheetByName(SHEETS.COLLECTIONS);
  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);

  var reqData = reqSheet.getDataRange().getValues();
  var foundRow = -1;
  var targetReceiptId = '';
  var targetClientId = '';
  var originalAmount = 0;

  for (var i = 1; i < reqData.length; i++) {
    if (String(reqData[i][0]) === requestId) {
      foundRow = i + 1;
      targetReceiptId = String(reqData[i][1]);
      targetClientId = String(reqData[i][2]);
      originalAmount = Number(reqData[i][6]);
      break;
    }
  }

  if (foundRow === -1) return { success: false, message: 'রিকোয়েস্ট খুঁজে পাওয়া যায়নি!' };

  reqSheet.getRange(foundRow, 11).setValue(status);
  reqSheet.getRange(foundRow, 12).setValue(new Date().toISOString());

  if (status === 'approved' && newAmount !== undefined) {
    var diff = Number(newAmount) - originalAmount;

    var colData = colSheet.getDataRange().getValues();
    for (var j = 1; j < colData.length; j++) {
      if (String(colData[j][0]) === targetReceiptId) {
        colSheet.getRange(j + 1, 7).setValue(Number(newAmount));
        colSheet.getRange(j + 1, 14).setValue('edited');
        break;
      }
    }

    var clientData = clientSheet.getDataRange().getValues();
    for (var k = 1; k < clientData.length; k++) {
      if (String(clientData[k][1]) === targetClientId) {
        var curPaid = Number(clientData[k][16]) || 0;
        clientSheet.getRange(k + 1, 17).setValue(curPaid + diff);
        break;
      }
    }
  }

  return { success: true, message: 'আপডেট সম্পন্ন!' };
}

function advanceNextMonth(newMonthName, businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initLedgerSheets(businessLine);
  var SHEETS = getSheetNames(businessLine);
  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);
  var setSheet = ss.getSheetByName(SHEETS.SETTINGS);

  var clientData = clientSheet.getDataRange().getValues();
  for (var i = 1; i < clientData.length; i++) {
    var status = String(clientData[i][2]);
    var fee = Number(clientData[i][13]) || 0;
    var prevDue = Number(clientData[i][14]) || 0;
    var currentBill = Number(clientData[i][15]) || 0;
    var paid = Number(clientData[i][16]) || 0;

    var unpaidFromThisMonth = Math.max(0, currentBill - paid);
    var updatedPrevDue = prevDue + unpaidFromThisMonth;
    var updatedCurrentBill = status === 'active' ? fee : 0;

    clientSheet.getRange(i + 1, 15).setValue(updatedPrevDue);
    clientSheet.getRange(i + 1, 16).setValue(updatedCurrentBill);
    clientSheet.getRange(i + 1, 17).setValue(0);
    clientSheet.getRange(i + 1, 18).setValue(updatedPrevDue + updatedCurrentBill);
  }

  if (setSheet) {
    var sData = setSheet.getDataRange().getValues();
    for (var j = 1; j < sData.length; j++) {
      if (sData[j][0] === 'CurrentMonth') {
        setSheet.getRange(j + 1, 2).setValue(newMonthName);
        break;
      }
    }
  }

  return { success: true, message: 'সফলভাবে ' + newMonthName + ' মাসে রোলওভার সম্পন্ন!' };
}

function saveOrUpdateClient(c, businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  initLedgerSheets(businessLine);
  var SHEETS = getSheetNames(businessLine);
  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);
  var clientData = clientSheet.getDataRange().getValues();

  var targetRow = -1;
  for (var i = 1; i < clientData.length; i++) {
    if (String(clientData[i][1]) === c.id) {
      targetRow = i + 1;
      break;
    }
  }

  var prevDue = Number(c.previousDue || 0);
  var currBill = c.currentMonthBill !== undefined ? Number(c.currentMonthBill) : (c.status === 'active' ? Number(c.monthlyFee) : 0);
  var paid = Number(c.paidThisMonth || 0);

  var rowValues = [
    c.serial, c.id, c.status, c.connectionDate || '', c.clientName || '', c.fatherName || '',
    c.mobile || '', c.area || '', c.address || '', c.boxNo || '', c.ipAddress || '', c.pppoeUsername || '',
    c.packageSpeed || '', Number(c.monthlyFee || 0), prevDue, currBill, paid,
    Math.max(0, prevDue + currBill - paid),
    c.router ? (c.router.model || '') : '', c.router ? (c.router.ip || '') : '',
    c.router ? (c.router.username || '') : '', c.router ? (c.router.password || '') : '',
    c.router ? (c.router.wifiSsid || '') : '', c.router ? (c.router.wifiPassword || '') : '',
    c.kyc ? (c.kyc.nidNumber || '') : '', c.kyc ? (c.kyc.emergencyContact || '') : '',
    c.kyc ? (c.kyc.notes || '') : '', c.kyc ? (c.kyc.photoUrl || '') : '', c.assignedCollectorId || 'C1', c.paidUntilMonth || '',
    Number(c.monthlyDiscount || 0), c.discountNote || '', Number(c.advanceBalance || 0),
    c.oltPort || '', c.onuMac || '', c.lastPaymentDate || '', c.lastPaymentCollector || ''
  ];

  if (targetRow !== -1) {
    clientSheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    clientSheet.appendRow(rowValues);
  }

  patchFullStateInSheet(function (fs) {
    var lineKey = businessLine === 'dish' ? 'dish' : 'wifi';
    if (!fs[lineKey] || !Array.isArray(fs[lineKey].clients)) return null;
    var foundIdx = -1;
    for (var j = 0; j < fs[lineKey].clients.length; j++) {
      if (String(fs[lineKey].clients[j].id) === String(c.id)) {
        foundIdx = j;
        break;
      }
    }
    var stampedClient = c;
    stampedClient.updatedAt = new Date().getTime();
    if (foundIdx >= 0) fs[lineKey].clients[foundIdx] = stampedClient;
    else fs[lineKey].clients.unshift(stampedClient);
    return fs;
  });

  if (targetRow !== -1) {
    return { success: true, message: c.clientName + '-এর তথ্য হালনাগাদ হয়েছে!' };
  } else {
    return { success: true, message: 'নতুন ক্লায়েন্ট ' + c.clientName + ' যুক্ত হয়েছে!' };
  }
}

function deleteClientById(clientId, businessLine) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var SHEETS = getSheetNames(businessLine);
  var clientSheet = ss.getSheetByName(SHEETS.CLIENTS);
  if (!clientSheet) return { success: true, message: 'Sheet not initialized' };

  var data = clientSheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][1]) === String(clientId)) {
      clientSheet.deleteRow(i + 1);
      patchFullStateInSheet(function (fs) {
        var lineKey = businessLine === 'dish' ? 'dish' : 'wifi';
        if (!fs[lineKey] || !Array.isArray(fs[lineKey].clients)) return null;
        fs[lineKey].clients = fs[lineKey].clients.filter(function (item) {
          return String(item.id) !== String(clientId);
        });
        return fs;
      });
      return { success: true, message: 'গ্রাহক ' + clientId + ' Google Sheet থেকে মুছে ফেলা হয়েছে।' };
    }
  }
  return { success: true, message: 'গ্রাহক খুঁজে পাওয়া যায়নি।' };
}

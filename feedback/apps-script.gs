// Know-How Shortcuts: private read link for the feedback form responses.
// Paste this into the response spreadsheet (Extensions > Apps Script). See feedback/README.md, "One-time setup".
// It returns every tab as JSON to callers that know the secret key, and it never sends
// columns whose header mentions email, name, student ID, phone or address.

function doGet(e) {
  var key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || !e || !e.parameter || e.parameter.key !== key) return json({ error: 'not allowed' });
  var sheets = {};
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function (sh) {
    var rows = sh.getDataRange().getDisplayValues();
    if (rows.length < 2) return;
    var keep = [];
    rows[0].forEach(function (h, i) { if (!/e-?mail|name|student id|phone|address/i.test(h)) keep.push(i); });
    sheets[sh.getName()] = rows.map(function (r) { return keep.map(function (i) { return r[i]; }); });
  });
  return json({ sheets: sheets });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once (select makeKey, press Run). It prints the secret key in the log.
function makeKey() {
  var k = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('KEY', k);
  Logger.log('Secret key: ' + k);
}

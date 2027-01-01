// PSA loader v3 (adds permission to send password-reset emails): loads the app code from GitHub and caches it in pieces, so it works however big the code grows.
var PSA_CODE_URL = 'https://perpetualsuccessacademy.github.io/Code.gs';
function psaCode_() {
  var c = CacheService.getScriptCache(), n = Number(c.get('psa_n') || 0), code = null;
  if (n > 0) {
    var keys = [];
    for (var i = 0; i < n; i++) keys.push('psa_c' + i);
    var got = c.getAll(keys), parts = [];
    for (var j = 0; j < n; j++) { if (got['psa_c' + j] == null) { parts = null; break; } parts.push(got['psa_c' + j]); }
    if (parts) code = parts.join('');
  }
  if (!code) {
    code = UrlFetchApp.fetch(PSA_CODE_URL).getContentText();
    try {
      var obj = {}, k = 0;
      for (var p = 0; p < code.length; p += 40000) { obj['psa_c' + k] = code.substr(p, 40000); k++; }
      obj['psa_n'] = String(k);
      c.putAll(obj, 600);
    } catch (e) { }
  }
  return code;
}
function psa_() { return new Function(psaCode_() + '\nreturn {setup: setup, doGet: doGet, doPost: doPost, onEdit: onEdit};')(); }
function setup() { return psa_().setup(); }
function doGet(e) { return psa_().doGet(e); }
function doPost(e) { return psa_().doPost(e); }
function onEdit(e) { try { psa_().onEdit(e); } catch (err) { } }
function permissions_() { SpreadsheetApp.getActive(); DriveApp.getRootFolder(); UrlFetchApp.fetch(PSA_CODE_URL); }
function drivePermission_() { if (false) { DriveApp.createFolder('x').setTrashed(true); } }
function mailPermission_() { if (false) { MailApp.sendEmail("x@example.com", "x", "x"); } MailApp.getRemainingDailyQuota(); }

/**
 * EventAssets.gs · CODE_VERSION 78 · Event photos and files on the recap
 * (Stan, 10/29: "upload photos to that recap page so our vendors can have all
 * the event assets in one place").
 *
 * From the staff recap, the team uploads photos and files (or adds a link, like
 * a photographer's gallery). They're stored in an "Event Photos & Files" folder
 * inside the event's Drive folder, listed on an "Event Assets" tab of the Config
 * spreadsheet, and shown:
 *   - on the recap, in a Photos & files section (so they print in the PDF),
 *   - on every partner follow-up link, with view and download links.
 * Each item has a "Partners can see it" switch (on by default). Switched-off
 * items show only on the internal recap. The partner page offers the whole
 * folder only when everything in it is shared, so a private file never leaks
 * through the folder link.
 *
 * Uploaded files are shared "anyone with the link can view" so the partner page
 * can show them without a Google sign-in. If the Workspace blocks that, the
 * upload still works and the partner page shows a name card instead of a photo.
 * Removing an item moves its file to Drive's trash (recoverable for 30 days).
 */

var EVENT_ASSETS_SHEET_ = 'Event Assets';
var EVENT_ASSETS_HEADERS_ = ['Event', 'Asset ID', 'Kind', 'Name', 'File ID', 'URL', 'Partners Can See', 'Added By', 'Added At', 'Caption', 'MIME'];
var EVENT_ASSETS_FOLDER_PREFIX_ = 'EVENT_ASSETS_FOLDER_';
var EVENT_ASSETS_MAX_ = 200;

function eventAssetsSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(EVENT_ASSETS_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(EVENT_ASSETS_SHEET_);
    sh.getRange(1, 1, 1, EVENT_ASSETS_HEADERS_.length).setValues([EVENT_ASSETS_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** The event's "Event Photos & Files" folder, made the first time. */
function eventAssetFolder_(ev) {
  var slug = checkinSlug_(ev.eventName);
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(EVENT_ASSETS_FOLDER_PREFIX_ + slug);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var parent = null;
  if (ev.driveFolderId) { try { parent = DriveApp.getFolderById(ev.driveFolderId); } catch (e2) {} }
  var folder;
  if (parent) {
    var it = parent.getFoldersByName('Event Photos & Files');
    folder = it.hasNext() ? it.next() : parent.createFolder('Event Photos & Files');
  } else {
    folder = getOrCreatePhotoFolder_().createFolder((ev.externalEventName || ev.eventName) + ' · Photos & Files');
  }
  try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e3) { Logger.log('Asset folder sharing: ' + e3.message); }
  props.setProperty(EVENT_ASSETS_FOLDER_PREFIX_ + slug, folder.getId());
  return folder;
}

function assetFromRow_(r) {
  var fileId = String(r[4] || ''), mime = String(r[10] || ''), kind = String(r[2] || 'file');
  var isImage = kind === 'photo' || /^image\//.test(mime);
  return {
    id: String(r[1]), kind: kind, name: String(r[3] || ''), caption: String(r[9] || ''),
    share: String(r[6]).toLowerCase() !== 'no', by: String(r[7] || ''),
    added: r[8] instanceof Date ? Utilities.formatDate(r[8], Session.getScriptTimeZone(), 'MMM d') : String(r[8] || ''),
    isImage: isImage,
    thumb: fileId && isImage ? 'https://lh3.googleusercontent.com/d/' + fileId + '=w600' : '',
    full: fileId && isImage ? 'https://lh3.googleusercontent.com/d/' + fileId + '=w2000' : '',
    view: fileId ? 'https://drive.google.com/file/d/' + fileId + '/view' : String(r[5] || ''),
    download: fileId ? 'https://drive.google.com/uc?export=download&id=' + fileId : ''
  };
}

/** { items, folderUrl } for an event. partnerOnly: just the shared ones, folder link only if all are shared. */
function listEventAssets_(slug, partnerOnly) {
  var sh = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName(EVENT_ASSETS_SHEET_);
  var rows = (sh && sh.getLastRow() > 1) ? sh.getRange(2, 1, sh.getLastRow() - 1, EVENT_ASSETS_HEADERS_.length).getValues() : [];
  var all = rows.filter(function (r) { return String(r[0]) === slug && String(r[1]); }).map(assetFromRow_);
  var folderId = PropertiesService.getScriptProperties().getProperty(EVENT_ASSETS_FOLDER_PREFIX_ + slug) || '';
  var anyPrivateFile = all.some(function (a) { return !a.share && a.kind !== 'link'; });
  var folderUrl = folderId && (!partnerOnly || !anyPrivateFile) ? 'https://drive.google.com/drive/folders/' + folderId : '';
  var items = partnerOnly ? all.filter(function (a) { return a.share; }) : all;
  if (partnerOnly) items.forEach(function (a) { delete a.by; });
  return { items: items, folderUrl: items.some(function (a) { return a.kind !== 'link'; }) ? folderUrl : '' };
}

/** Staff: the recap's list. */
function getEventAssets(eventId) {
  requireStaff_();
  return { success: true, assets: listEventAssets_(eventId, false) };
}

/** Staff: upload one photo or file (base64). The page sends them one at a time. */
function uploadEventAsset(eventId, base64Data, fileName, mimeType, caption) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  if (!base64Data) return { success: false, error: 'No file.' };
  if (listEventAssets_(eventId, false).items.length >= EVENT_ASSETS_MAX_) return { success: false, error: 'This event already has ' + EVENT_ASSETS_MAX_ + ' items.' };
  var mime = String(mimeType || 'application/octet-stream');
  var name = String(fileName || ('event-file-' + Date.now())).replace(/[\\/]/g, '-').substring(0, 120);
  var bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > 30 * 1024 * 1024) return { success: false, error: name + ' is over 30 MB. Add it to the folder in Drive instead.' };
  var file = eventAssetFolder_(ev).createFile(Utilities.newBlob(bytes, mime, name));
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { Logger.log('Asset sharing: ' + e.message); }
  var kind = /^image\//.test(mime) ? 'photo' : 'file';
  eventAssetsSheet_().appendRow([eventId, Utilities.getUuid().substring(0, 8), kind, name, file.getId(), '', 'Yes',
    reviewerDisplayName_(getReviewerEmail_()), new Date(), String(caption || '').substring(0, 300), mime]);
  return getEventAssets(eventId);
}

/** Staff: add a link (photographer's gallery, a deck, a video). */
function addEventAssetLink(eventId, url, name) {
  requireStaff_();
  if (!getEventByIdLite_(eventId)) return { success: false, error: 'Event not found.' };
  url = String(url || '').trim();
  if (!/^https:\/\/\S+$/i.test(url)) return { success: false, error: 'Paste a full https:// link.' };
  eventAssetsSheet_().appendRow([eventId, Utilities.getUuid().substring(0, 8), 'link', String(name || '').trim().substring(0, 120) || url.replace(/^https:\/\/(www\.)?/, '').substring(0, 60),
    '', url, 'Yes', reviewerDisplayName_(getReviewerEmail_()), new Date(), '', '']);
  return getEventAssets(eventId);
}

function editEventAsset_(eventId, assetId, fn) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var sh = eventAssetsSheet_();
    var vals = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, EVENT_ASSETS_HEADERS_.length).getValues() : [];
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]) === eventId && String(vals[i][1]) === String(assetId)) { fn(sh, i + 2, vals[i]); return getEventAssets(eventId); }
    }
    return { success: false, error: 'That item was already removed.' };
  } finally { lock.releaseLock(); }
}

/** Staff: partners can see it on/off, or change the caption. */
function updateEventAsset(eventId, assetId, patch) {
  requireStaff_();
  patch = patch || {};
  return editEventAsset_(eventId, assetId, function (sh, rowNum, r) {
    if (typeof patch.share === 'boolean') r[6] = patch.share ? 'Yes' : 'No';
    if (patch.caption !== undefined) r[9] = String(patch.caption || '').substring(0, 300);
    sh.getRange(rowNum, 1, 1, EVENT_ASSETS_HEADERS_.length).setValues([r]);
  });
}

/** Staff: take it off the recap and move its file to Drive's trash (recoverable). */
function removeEventAsset(eventId, assetId) {
  requireStaff_();
  return editEventAsset_(eventId, assetId, function (sh, rowNum, r) {
    if (r[4]) { try { DriveApp.getFileById(String(r[4])).setTrashed(true); } catch (e) { Logger.log('Asset trash: ' + e.message); } }
    sh.deleteRow(rowNum);
  });
}

/**
 * Approvals.gs · RSVP Approval Flow (CV59)
 *
 * Splits the RSVP into two stages:
 *
 *   submit  →  Pending  →  (a human decides)  →  Approved  →  finalize
 *
 * "Finalize" is everything that used to happen inline inside submitRSVP:
 * calendar guest add + confirmation email with its calendar link. Nothing
 * downstream (Face Book, day-before reminder, dashboard counts) sees a guest
 * until their row reads Approved.
 *
 * KEY DESIGN POINT — approval itself does nothing.
 * setRsvpStatus() only writes the status. finalizeRsvpRow_() is what runs the
 * side effects, and it refuses to run twice (guarded by the Finalized At
 * stamp). processApprovals() sweeps for Approved-but-not-Finalized rows every
 * 10 minutes. That means the dashboard, a Slack-driven action, or someone
 * typing "Approved" straight into the response sheet all work identically and
 * can't double-invite anyone.
 *
 * BACKWARD COMPATIBILITY
 * Every status column is created lazily on the event's response sheet by
 * header name (same pattern as the CV58 "LP Variant" column). A blank status
 * is treated as Approved, so every event that already has RSVPs keeps working
 * with no migration. An event only enters the approval flow when Config Col AQ
 * says so (or its Event Type defaults to it via CONFIG.REQUIRES_APPROVAL).
 *
 * SIX STATUSES
 *   Pending      entry state, awaiting review
 *   Approved     in the room. The only status that triggers side effects.
 *   Waitlisted   we want them, holding for a seat. Guest is emailed.
 *   At Capacity  no room this time. Guest is emailed.
 *   Declined     not a fit for this room. Guest is NOT emailed (by decision).
 *   Cancelled    guest released their own seat via the cancel link.
 */


// ===========================================
// CONSTANTS
// ===========================================

var RSVP_STATUS = {
  PENDING:     'Pending',
  APPROVED:    'Approved',
  WAITLISTED:  'Waitlisted',
  AT_CAPACITY: 'At Capacity',
  DECLINED:    'Declined',
  CANCELLED:   'Cancelled'
};

/**
 * Response-sheet column headers created lazily by findOrCreateResponseCol_.
 * Matched case-insensitively, so hand-editing capitalization in the sheet
 * won't break the lookup.
 */
var RSVP_COLS = {
  STATUS:        'RSVP Status',
  REVIEWED_AT:   'Reviewed At',
  REVIEWED_BY:   'Reviewed By',
  FINALIZED_AT:  'Finalized At',
  DECISION_NOTE: 'Decision Note',
  TOKEN:         'Approval Token',
  CANCELLED_AT:  'Cancelled At',
  FINALIZE_ERROR: 'Finalize Error'
};

/**
 * Statuses a human is allowed to set from the dashboard. Cancelled is absent
 * on purpose — only the guest sets that, via their cancel link.
 */
var RSVP_SETTABLE_STATUSES = [
  RSVP_STATUS.PENDING,
  RSVP_STATUS.APPROVED,
  RSVP_STATUS.WAITLISTED,
  RSVP_STATUS.AT_CAPACITY,
  RSVP_STATUS.DECLINED
];


// ===========================================
// ONE-TIME SETUP
// ===========================================

/**
 * Add the two approval columns to the Config sheet.
 *   AQ (43)  Requires Approval    Yes / No / blank (blank = Event Type default)
 *   AR (44)  Auto-Approve         comma-separated emails and/or bare domains
 *
 * Idempotent, same contract as setupLpColumns: skips columns already holding
 * the expected header, warns and leaves alone if a different value is present.
 *
 * Run from the GAS editor:  Run > setupApprovalColumns
 */
function setupApprovalColumns() {
  var schema = [
    { col: 43, header: 'Requires Approval' }, // AQ
    { col: 44, header: 'Auto-Approve' }       // AR
  ];

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) {
    Logger.log('setupApprovalColumns: Config sheet not found');
    return;
  }

  var maxCol = 44;
  if (sheet.getMaxColumns() < maxCol) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), maxCol - sheet.getMaxColumns());
  }

  var headers = sheet.getRange(1, 1, 1, maxCol).getValues()[0];
  var added = 0, alreadyOk = 0, conflicts = 0;

  for (var i = 0; i < schema.length; i++) {
    var spec = schema[i];
    var current = (headers[spec.col - 1] || '').toString();
    if (current === spec.header) { alreadyOk++; continue; }
    if (current && current !== spec.header) {
      Logger.log('setupApprovalColumns: WARNING col ' + spec.col + ' already has header "' +
                 current + '" (expected "' + spec.header + '") — leaving as-is');
      conflicts++;
      continue;
    }
    sheet.getRange(1, spec.col).setValue(spec.header);
    added++;
  }

  // Yes/No validation on AQ so nobody types "TRUE-ish" nonsense into it.
  try {
    var rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(['Yes', 'No'])
      .setAllowInvalid(false)
      .build();
    sheet.getRange(2, 43, 200, 1).setDataValidation(rule);
  } catch (e) {
    Logger.log('setupApprovalColumns: could not set AQ validation: ' + e.message);
  }

  sheet.setColumnWidth(43, 140);
  sheet.setColumnWidth(44, 300);

  Logger.log('setupApprovalColumns: added=' + added + ' alreadyOk=' + alreadyOk + ' conflicts=' + conflicts);
}

/**
 * Symmetric rollback — clears the AQ/AR headers and validation. Does not
 * delete the columns or touch row data.
 */
function teardownApprovalColumns() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet || sheet.getMaxColumns() < 43) return;
  var endCol = Math.min(sheet.getMaxColumns(), 44);
  sheet.getRange(1, 43, 1, endCol - 42).clearContent();
  try { sheet.getRange(2, 43, 200, 1).clearDataValidations(); } catch (e) {}
  Logger.log('teardownApprovalColumns: cleared headers cols 43–' + endCol);
}

/**
 * Install the two approval triggers. Idempotent — deletes any existing
 * triggers for the same handlers first, so re-running never stacks duplicates.
 *
 *   processApprovals        every 10 minutes — finalizes Approved rows
 *   sendPendingRsvpDigest   weekdays at 8am ET — Slack summary of the queue
 *
 * Run from the GAS editor:  Run > installApprovalTriggers
 */
function installApprovalTriggers() {
  var handlers = ['processApprovals', 'sendPendingRsvpDigest'];
  var existing = ScriptApp.getProjectTriggers();
  var removed = 0;
  for (var i = 0; i < existing.length; i++) {
    if (handlers.indexOf(existing[i].getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(existing[i]);
      removed++;
    }
  }

  ScriptApp.newTrigger('processApprovals').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('sendPendingRsvpDigest').timeBased().atHour(8).everyDays(1).create();

  Logger.log('installApprovalTriggers: removed ' + removed + ' old trigger(s), installed 2 new.');
}


// ===========================================
// CONFIG RESOLUTION — does this event need approval?
// ===========================================

/**
 * Resolve whether an event runs the approval flow.
 *
 * Precedence: Config Col AQ (explicit Yes/No) beats the Event Type default in
 * CONFIG.REQUIRES_APPROVAL. A blank cell falls through to the type default,
 * and an unknown Event Type falls through to false — so an event nobody has
 * configured behaves exactly the way it did before CV59.
 *
 * @param {Object} event - projection from getEventsFromConfig_ / _lite_
 * @returns {boolean}
 */
function eventRequiresApproval_(event) {
  if (!event) return false;
  var raw = String(event.requiresApprovalRaw === undefined ? '' : event.requiresApprovalRaw).trim().toLowerCase();
  if (raw === 'yes' || raw === 'true' || raw === 'y') return true;
  if (raw === 'no'  || raw === 'false' || raw === 'n') return false;
  var defaults = CONFIG.REQUIRES_APPROVAL || {};
  return !!defaults[event.eventType || ''];
}

/**
 * Public wrapper so Dashboard.txt / LandingPageEditor.txt can read the
 * resolved value (including the type default) without duplicating the logic.
 */
function getEventRequiresApproval(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };
  return {
    success: true,
    requiresApproval: eventRequiresApproval_(event),
    explicit: String(event.requiresApprovalRaw || '').trim(),
    autoApprove: String(event.autoApproveList || '').trim()
  };
}

/**
 * Set Config Col AQ from the dashboard. Pass null to clear back to the
 * Event Type default.
 */
function updateEventRequiresApproval(eventRow, requiresApproval) {
  bustEventsCache_();  // CV78 (Perf.gs)
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  var val = (requiresApproval === null || requiresApproval === undefined || requiresApproval === '')
    ? '' : (requiresApproval ? 'Yes' : 'No');
  sheet.getRange(eventRow, 43).setValue(val);
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true, value: val };
}

/**
 * Set Config Col AR (the auto-approve list) from the dashboard.
 */
function updateEventAutoApprove(eventRow, listText) {
  bustEventsCache_();  // CV78 (Perf.gs)
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  sheet.getRange(eventRow, 44).setValue(String(listText || '').trim());
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true };
}

/**
 * Does this email skip the queue?
 *
 * Col AR holds a comma / semicolon / whitespace separated list. An entry
 * containing "@" is matched as a full address; an entry without one is
 * matched as a domain, so "channable.com" clears every address at Channable.
 * Sponsors and co-hosts go here so they aren't sitting in a queue behind
 * cold RSVPs.
 *
 * @param {Object} event
 * @param {string} email
 * @returns {boolean}
 */
function isAutoApproved_(event, email) {
  var addr = String(email || '').trim().toLowerCase();
  if (!addr || addr.indexOf('@') === -1) return false;

  var raw = String((event && event.autoApproveList) || '').trim();
  if (!raw) return false;

  var domain = addr.split('@')[1];
  var entries = raw.split(/[,;|\s]+/);
  for (var i = 0; i < entries.length; i++) {
    var entry = String(entries[i] || '').trim().toLowerCase().replace(/^@/, '');
    if (!entry) continue;
    if (entry.indexOf('@') !== -1) {
      if (entry === addr) return true;
    } else if (entry === domain) {
      return true;
    }
  }
  return false;
}


// ===========================================
// RESPONSE-SHEET COLUMN HELPERS
// ===========================================

/**
 * Find a column on the response sheet by header text (case-insensitive,
 * whitespace-tolerant). Returns a 1-indexed column, or -1 if absent.
 * Never creates anything — use this on read paths so we don't mutate a
 * sheet just by looking at it.
 */
function findResponseCol_(sheet, headerName) {
  if (!sheet) return -1;
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return -1;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var target = String(headerName).trim().toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || '').trim().toLowerCase() === target) return i + 1;
  }
  return -1;
}

/**
 * Same lookup, but appends the column at the right edge of the header row if
 * it isn't there yet. Mirrors writeLpVariantToResponseSheet_'s approach —
 * additive, so it never disturbs a legacy Google Form sheet's layout.
 */
function findOrCreateResponseCol_(sheet, headerName) {
  var existing = findResponseCol_(sheet, headerName);
  if (existing > 0) return existing;
  var col = Math.max(sheet.getLastColumn(), 1) + 1;
  sheet.getRange(1, col).setValue(headerName).setFontWeight('bold');
  return col;
}

/**
 * Write several status fields onto one response row.
 * @param {Sheet} sheet
 * @param {number} rowNum
 * @param {Object} fields - { 'RSVP Status': 'Approved', 'Reviewed At': date, ... }
 */
function setResponseFields_(sheet, rowNum, fields) {
  if (!sheet || !rowNum || !fields) return;
  var keys = Object.keys(fields);
  for (var i = 0; i < keys.length; i++) {
    var col = findOrCreateResponseCol_(sheet, keys[i]);
    sheet.getRange(rowNum, col).setValue(fields[keys[i]]);
  }
}

/**
 * Index (0-based, for use against a raw getValues() row) of the RSVP Status
 * column, or -1 when the sheet predates CV59. Used by the Face Book readers
 * so they can filter without a second sheet round trip.
 */
function statusColIndexFromHeaders_(headers) {
  if (!headers) return -1;
  var target = RSVP_COLS.STATUS.toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || '').trim().toLowerCase() === target) return i;
  }
  return -1;
}

/**
 * THE compatibility rule: blank counts as attending.
 *
 * Every RSVP recorded before CV59 has no status at all, and every event that
 * doesn't require approval writes "Approved" anyway. So blank-or-Approved is
 * "in the room" and everything else is not. Getting this backwards would hide
 * every historical guest from the Face Book, so it lives in one function.
 */
function isAttendingStatus_(status) {
  var s = String(status || '').trim().toLowerCase();
  return s === '' || s === 'approved';
}

/** Row-level version of the above, for loops over getValues() data. */
function rowIsAttending_(rowValues, statusIdx) {
  if (statusIdx < 0) return true;
  return isAttendingStatus_(rowValues[statusIdx]);
}

/** Read one row's status. Returns '' for legacy rows. */
function getRowStatus_(sheet, rowNum) {
  var col = findResponseCol_(sheet, RSVP_COLS.STATUS);
  if (col < 1) return '';
  return String(sheet.getRange(rowNum, col).getValue() || '').trim();
}

/**
 * Locate a response row by guest email. Returns a 1-indexed sheet row, or -1.
 * Scans the first column whose header mentions "email" — same detection the
 * pre-CV59 duplicate check used.
 */
function findRsvpRowByEmail_(sheet, email) {
  var addr = String(email || '').trim().toLowerCase();
  if (!addr) return -1;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return -1;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var emailIdx = -1;
  for (var h = 0; h < headers.length; h++) {
    if (String(headers[h] || '').toLowerCase().indexOf('email') > -1) { emailIdx = h; break; }
  }
  if (emailIdx < 0) return -1;

  var col = sheet.getRange(2, emailIdx + 1, lastRow - 1, 1).getValues();
  for (var r = 0; r < col.length; r++) {
    if (String(col[r][0] || '').trim().toLowerCase() === addr) return r + 2;
  }
  return -1;
}

/** Locate a response row by its per-submission Approval Token. */
function findRsvpRowByToken_(sheet, tokenValue) {
  var t = String(tokenValue || '').trim();
  if (!t) return -1;
  var col = findResponseCol_(sheet, RSVP_COLS.TOKEN);
  if (col < 1) return -1;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var vals = sheet.getRange(2, col, lastRow - 1, 1).getValues();
  for (var r = 0; r < vals.length; r++) {
    if (String(vals[r][0] || '').trim() === t) return r + 2;
  }
  return -1;
}

/**
 * Pull the guest's identity + status fields off one response row.
 *
 * Header detection has to tolerate three sheet layouts that all still exist in
 * production (see the comments in getFaceBookData): the current custom form
 * (First Name / Last Name / Email / Title / Organization), the hybrid Google
 * Form layout, and the legacy combined "Title & Company" layout.
 *
 * @returns {Object} { email, firstName, lastName, name, fullName, title, org,
 *                     titleOrg, status, token, finalizedAt, row }
 */
function readGuestFromRow_(sheet, rowNum) {
  var out = {
    email: '', firstName: '', lastName: '', name: '', fullName: '',
    title: '', org: '', titleOrg: '',
    status: '', token: '', finalizedAt: '', row: rowNum
  };
  if (!sheet || !rowNum || rowNum < 2) return out;

  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return out;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var values  = sheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];

  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '').trim().toLowerCase();
    if (!h) continue;
    var raw = values[i];
    var sv = (raw instanceof Date) ? raw : String(raw === null || raw === undefined ? '' : raw).trim();

    if (h === RSVP_COLS.STATUS.toLowerCase())            { out.status = String(sv); continue; }
    if (h === RSVP_COLS.TOKEN.toLowerCase())             { out.token = String(sv); continue; }
    if (h === RSVP_COLS.FINALIZED_AT.toLowerCase())      { out.finalizedAt = sv; continue; }
    if (h === RSVP_COLS.REVIEWED_AT.toLowerCase())       { continue; }
    if (h === RSVP_COLS.REVIEWED_BY.toLowerCase())       { continue; }
    if (h === RSVP_COLS.DECISION_NOTE.toLowerCase())     { continue; }
    if (h === RSVP_COLS.CANCELLED_AT.toLowerCase())      { continue; }

    // CV69: only the guest's own email column counts (short header, or one that
    // names the calendar, so the "share their name, company, email" referral
    // question never qualifies), and only a value that is an address. A shifted
    // row used to hand finalize "partner" as the email.
    if (h.indexOf('email') > -1 && (h.length <= 50 || h.indexOf('calendar') > -1)) {
      var emailCandidate = String(sv).trim().toLowerCase();
      if (!out.email && isValidEmail_(emailCandidate)) out.email = emailCandidate;
      continue;
    }
    if (h.indexOf('first') > -1 && h.indexOf('name') > -1) { out.firstName = String(sv); continue; }
    if (h.indexOf('last')  > -1 && h.indexOf('name') > -1) { out.lastName  = String(sv); continue; }
    if (h === 'name' && !out.name) { out.name = String(sv); continue; }
    if (!out.title && (h === 'title' || h === 'role' || h === 'job title')) { out.title = String(sv); continue; }
    if (!out.org && (h === 'organization' || h === 'company' || h === 'org' || h === 'company name')) {
      out.org = String(sv); continue;
    }
    // Legacy combined column — split on the last comma, same as the
    // pre-CV59 Slack-notification field matcher did.
    if (!out.title && !out.org &&
        (h === 'title & company' || h === 'title + organization' || h === 'title & organization')) {
      var combined = String(sv);
      var sepIdx = combined.lastIndexOf(',');
      if (sepIdx > -1) {
        out.title = combined.substring(0, sepIdx).trim();
        out.org = combined.substring(sepIdx + 1).trim();
      } else {
        out.title = combined;
      }
    }
  }

  out.fullName = (out.firstName + ' ' + out.lastName).trim() || out.name;
  out.titleOrg = (out.title && out.org) ? (out.title + ', ' + out.org) : (out.title || out.org);
  return out;
}

/**
 * Read every answer on a response row as {label, value} pairs, skipping the
 * bookkeeping columns. Used to render the approval queue so a reviewer can see
 * what the person actually wrote before deciding.
 */
function readAnswersFromRow_(sheet, rowNum) {
  var out = [];
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1 || rowNum < 2) return out;

  var skip = {};
  var keys = Object.keys(RSVP_COLS);
  for (var k = 0; k < keys.length; k++) skip[RSVP_COLS[keys[k]].toLowerCase()] = true;
  skip['timestamp'] = true;
  skip['lp variant'] = true;
  skip['referred by'] = true;    // CV74
  skip['checked in at'] = true;  // CV74
  skip['nudged at'] = true;      // CV75

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var values  = sheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    var label = String(headers[i] || '').trim();
    if (!label || skip[label.toLowerCase()]) continue;
    var v = values[i];
    if (v instanceof Date) v = Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
    v = String(v === null || v === undefined ? '' : v).trim();
    if (!v) continue;
    out.push({ label: label, value: v });
  }
  return out;
}

/**
 * Count a response sheet by status.
 *
 * A sheet with no status column reports every row as attending, which keeps
 * pre-CV59 events reading exactly as they did before. `total` counts every
 * submission ever received; `attending` is the number that belongs in the
 * room, and it's the one the dashboard's percent-to-goal should use.
 */
function countRsvpsByStatus_(sheet) {
  var out = { attending: 0, pending: 0, waitlisted: 0, atCapacity: 0, declined: 0, cancelled: 0, total: 0 };
  if (!sheet) return out;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return out;

  out.total = lastRow - 1;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idx = statusColIndexFromHeaders_(headers);
  if (idx < 0) { out.attending = out.total; return out; }

  var vals = sheet.getRange(2, idx + 1, lastRow - 1, 1).getValues();
  for (var r = 0; r < vals.length; r++) {
    var s = String(vals[r][0] || '').trim().toLowerCase();
    if (s === '' || s === 'approved')   { out.attending++; }
    else if (s === 'pending')           { out.pending++; }
    else if (s === 'waitlisted')        { out.waitlisted++; }
    else if (s === 'at capacity')       { out.atCapacity++; }
    else if (s === 'declined')          { out.declined++; }
    else if (s === 'cancelled')         { out.cancelled++; }
  }
  return out;
}

/** Open an event's response sheet. Returns null when it isn't published yet. */
function openResponseSheet_(event) {
  if (!event || !event.responseSheetUrl) return null;
  try {
    var sheetId = extractSheetId_(event.responseSheetUrl);
    if (!sheetId) return null;
    return SpreadsheetApp.openById(sheetId).getSheets()[0];
  } catch (e) {
    Logger.log('openResponseSheet_ failed for ' + (event.eventName || '') + ': ' + e.message);
    return null;
  }
}

/** Slug used in every public URL for an event. */
function eventSlug_(event) {
  if (typeof canonicalEventSlug_ === 'function') return canonicalEventSlug_(event);
  return String((event && event.eventName) || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
}

/** The guest-facing cancel URL for one submission. */
function buildCancelUrl_(event, approvalToken) {
  if (!approvalToken) return '';
  return getWebAppUrl() + '?view=cancel&event=' + eventSlug_(event) + '&t=' + encodeURIComponent(approvalToken);
}


// ===========================================
// FINALIZE — the only place side effects happen
// ===========================================

/**
 * Run everything a confirmed guest gets: calendar seat + confirmation email
 * with its calendar link and their cancel link. Then stamp Finalized At.
 *
 * Idempotent by design. Any surface can call it, twice, concurrently, and a
 * guest still gets exactly one invite — the Finalized At check is the guard,
 * and it's why approving from Slack, the dashboard, and the sheet can all
 * coexist safely.
 *
 * @param {Object} event
 * @param {Sheet} sheet - the event's response sheet
 * @param {number} rowNum
 * @param {Object=} opts - { force: true } re-runs even if already finalized
 * @returns {Object} { finalized: boolean, reason?: string, guest: Object }
 */
function finalizeRsvpRow_(event, sheet, rowNum, opts) {
  opts = opts || {};
  var guest = readGuestFromRow_(sheet, rowNum);

  if (guest.finalizedAt && !opts.force) {
    return { finalized: false, reason: 'already-finalized', guest: guest };
  }
  if (!isAttendingStatus_(guest.status) && !opts.force) {
    return { finalized: false, reason: 'not-approved', guest: guest };
  }

  // CV69: the address the guest typed into the form beats whatever the row
  // parses to. submitRSVP passes it in; the sweep and the dashboard don't have
  // it and use the row.
  var typedEmail = String(opts.email || '').trim().toLowerCase();
  if (isValidEmail_(typedEmail)) guest.email = typedEmail;

  // CV69: no address, no finalize. This used to fall through, stamp Finalized
  // At and report success with nothing sent, which is how eight 10/20 Miami
  // guests sat "approved" with no email and no calendar seat. The row now stays
  // unstamped with the reason beside it, and the next sweep finishes it once
  // someone fixes the email cell.
  if (!isValidEmail_(guest.email)) {
    var noEmailMsg = 'No valid email on this row, so nothing was sent. Check the answers line up with the headers ' +
      'and fix the email cell. The next sweep (every 10 minutes) finishes it.';
    recordFinalizeError_(sheet, rowNum, noEmailMsg);
    Logger.log('finalizeRsvpRow_: row ' + rowNum + ' for ' + event.eventName + ' has no valid email ("' +
      (guest.email || '') + '"). Not finalized.');
    return { finalized: false, reason: 'no-valid-email', error: noEmailMsg,
             calendarAdded: false, emailSent: false, guest: guest };
  }

  // Make sure the row has a token before we email a cancel link built from it.
  if (!guest.token) {
    guest.token = Utilities.getUuid();
    var tokenFields = {};
    tokenFields[RSVP_COLS.TOKEN] = guest.token;
    setResponseFields_(sheet, rowNum, tokenFields);
  }

  var calendarAdded = false, calendarError = '';
  try {
    calendarAdded = addGuestToEventCalendar_(event, guest.email) === true;
    if (!calendarAdded) calendarError = 'calendar event not found';
  } catch (calErr) {
    calendarError = calErr.message;
    Logger.log('finalizeRsvpRow_ calendar add failed for ' + guest.email + ': ' + calErr.message);
  }

  var emailSent = false, emailError = '';
  try {
    sendRsvpConfirmationEmail_(event, guest.email, guest.fullName, buildCancelUrl_(event, guest.token));
    emailSent = true;
  } catch (mailErr) {
    emailError = mailErr.message;
    Logger.log('finalizeRsvpRow_ confirmation email failed for ' + guest.email + ': ' + mailErr.message);
  }

  // Finalized At means "the guest has their confirmation". Without the email it
  // stays off so the sweep retries. A calendar miss on its own still stamps:
  // the email links to the event, and retrying would resend the email every 10
  // minutes. Either way the reason lands in Finalize Error where people look.
  if (!emailSent) {
    var mailMsg = 'Confirmation email failed: ' + emailError + (calendarError ? ' | Calendar: ' + calendarError : '');
    recordFinalizeError_(sheet, rowNum, mailMsg);
    return { finalized: false, reason: 'email-failed', error: mailMsg,
             calendarAdded: calendarAdded, emailSent: false, guest: guest };
  }

  var calMsg = calendarAdded ? '' : 'Confirmation sent, but the calendar add failed: ' + calendarError;
  var fields = {};
  fields[RSVP_COLS.FINALIZED_AT] = new Date();
  setResponseFields_(sheet, rowNum, fields);
  recordFinalizeError_(sheet, rowNum, calMsg);

  Logger.log('Finalized RSVP row ' + rowNum + ' (' + guest.email + ') for ' + event.eventName +
    (calendarAdded ? '' : ' [calendar add failed: ' + calendarError + ']'));
  return { finalized: true, calendarAdded: calendarAdded, emailSent: true, error: calMsg, guest: guest };
}

/**
 * CV69: write or clear a row's Finalize Error cell. The column is only created
 * when there is something to say, so healthy sheets never grow it.
 */
function recordFinalizeError_(sheet, rowNum, message) {
  var msg = String(message || '');
  var col = findResponseCol_(sheet, RSVP_COLS.FINALIZE_ERROR);
  if (col < 1) {
    if (!msg) return;
    col = findOrCreateResponseCol_(sheet, RSVP_COLS.FINALIZE_ERROR);
  }
  sheet.getRange(rowNum, col).setValue(msg);
}

/** CV69: one address check for the server, same pattern the RSVP forms use. */
function isValidEmail_(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
}

/**
 * CV69: lay a submission out against the response sheet's existing header row,
 * matching each answer to its column by label instead of by position.
 *
 * Positional writes broke the 10/20 Miami dinner. Its questions were edited to
 * one "First & Last Name" field and the two topic questions came out, but the
 * sheet kept its original headers, so every answer slid left and the email
 * column filled with job titles. Matching by label means editing questions
 * after responses arrive can't misfile anything:
 *   - a label that matches a header goes in that column
 *   - a combined name question ("First & Last Name", "Full Name", "Name")
 *     fills First Name / Last Name when the sheet has those columns
 *   - any other new question gets its own column at the right edge, so the
 *     answer is kept and nothing gets overwritten
 *
 * @param {Sheet} sheet - response sheet with its header row in place
 * @param {Array} answers - [{label, value}] from the form, in question order
 * @returns {Object} { row: Array, newHeaders: Array, firstNewCol: number }
 */
function buildResponseRowByHeader_(sheet, answers) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); };

  var idx = {};
  for (var i = 0; i < headers.length; i++) {
    var key = norm(headers[i]);
    if (key && idx[key] === undefined) idx[key] = i;
  }

  var row = [];
  for (var c = 0; c < headers.length; c++) row.push('');
  row[idx['timestamp'] !== undefined ? idx['timestamp'] : 0] = new Date();

  var put = function (col, value) {
    if (value === '' || value === null || value === undefined) return;
    row[col] = (row[col] === '') ? value : row[col] + ' | ' + value;
  };

  var newHeaders = [];
  for (var a = 0; a < (answers || []).length; a++) {
    var label = String(answers[a].label || '').trim();
    var value = (answers[a].value === undefined || answers[a].value === null) ? '' : answers[a].value;
    var k = norm(label);

    if (k && idx[k] !== undefined) { put(idx[k], value); continue; }

    // CV78: also the long name-tag label, in case a row is built without the submit-time split.
    var isCombinedName = /^(first\s*(&|and|\+|\/)\s*last name.*|full name|name)$/.test(k);
    if (isCombinedName && idx['first name'] !== undefined) {
      var parts = String(value).trim().split(/\s+/);
      var first = parts.shift() || '';
      if (idx['last name'] !== undefined) {
        put(idx['first name'], first);
        put(idx['last name'], parts.join(' '));
      } else {
        put(idx['first name'], String(value).trim());
      }
      continue;
    }

    var newCol = headers.length + newHeaders.length;
    newHeaders.push(label || ('Question ' + (a + 1)));
    row[newCol] = value;
    if (k) idx[k] = newCol;
  }

  return { row: row, newHeaders: newHeaders, firstNewCol: headers.length + 1 };
}

/**
 * Add a guest to the event's Google Calendar entry.
 *
 * Preserves the pre-CV62 fallback: try the Storm King Events calendar first,
 * then scan every accessible calendar, because some events were created on a
 * different calendar (external automation, or Evin's primary).
 *
 * THE SILENT ADD IS DELIBERATE. CalendarApp.addGuest sends the new guest no
 * email, which looks like something to fix, and on 2026-09-11 the plan was to
 * switch this to Calendar.Events.patch with sendUpdates 'all' so approval would
 * fire a real Google invitation. Do not. The API has no "new guests only"
 * option: 'all' notifies EVERY attendee, so approving the twelfth guest would
 * email an update to the eleven already seated, and a 15-person dinner would
 * spam the table once per approval.
 *
 * What the guest actually gets is fine. Being added as an attendee puts the
 * event on their Google Calendar on its own, verified 2026-09-11, and the
 * confirmation email carries a "Calendar Event" link straight to it (CV59). The
 * only thing missing is a Google-branded invitation email, which is not worth
 * the cost above.
 */
function addGuestToEventCalendar_(event, guestEmail) {
  if (typeof mdIsMultiDay_ === 'function' && mdIsMultiDay_(event)) return mdAddGuest_(event, guestEmail);  // CV94: one invite per day
  if (!guestEmail || !event || !event.calendarEventId) return false;
  var calEvent = findCalendarEvent_(event.calendarEventId);
  if (!calEvent) {
    Logger.log('addGuestToEventCalendar_: calendar event not found: ' + event.calendarEventId);
    return false;
  }
  calEvent.addGuest(guestEmail);
  Logger.log('Added ' + guestEmail + ' to calendar event for ' + event.eventName);
  return true;
}

/** Remove a guest from the event's calendar entry (used by the cancel flow). */
function removeGuestFromEventCalendar_(event, guestEmail) {
  if (typeof mdIsMultiDay_ === 'function' && mdIsMultiDay_(event)) return mdRemoveGuest_(event, guestEmail);  // CV94
  if (!guestEmail || !event || !event.calendarEventId) return false;
  var calEvent = findCalendarEvent_(event.calendarEventId);
  if (!calEvent) return false;
  try {
    calEvent.removeGuest(guestEmail);
    Logger.log('Removed ' + guestEmail + ' from calendar event for ' + event.eventName);
    return true;
  } catch (e) {
    Logger.log('removeGuestFromEventCalendar_ failed: ' + e.message);
    return false;
  }
}

/** Shared calendar-event lookup with the all-calendars fallback. */
function findCalendarEvent_(calendarEventId) {
  if (!calendarEventId) return null;
  var calEvent = null;
  try {
    var skCal = getOrCreateCalendar_();
    if (skCal) calEvent = skCal.getEventById(calendarEventId);
  } catch (e) {
    Logger.log('findCalendarEvent_: Storm King calendar lookup failed: ' + e.message);
  }
  if (calEvent) return calEvent;
  try {  // CV78: the calendar new invites come from, if it's been switched (Calendar.gs)
    var altId = PropertiesService.getScriptProperties().getProperty('NEW_EVENT_CALENDAR_ID');
    var alt = altId ? CalendarApp.getCalendarById(altId) : null;
    if (alt) calEvent = alt.getEventById(calendarEventId);
  } catch (eAlt) {}
  if (calEvent) return calEvent;
  try {
    var all = CalendarApp.getAllCalendars();
    for (var i = 0; i < all.length; i++) {
      calEvent = all[i].getEventById(calendarEventId);
      if (calEvent) return calEvent;
    }
  } catch (e2) {
    Logger.log('findCalendarEvent_: all-calendars scan failed: ' + e2.message);
  }
  return null;
}


// ===========================================
// DECISIONS — called from the dashboard
// ===========================================

/**
 * Who is making this decision.
 *
 * Session.getActiveUser() only returns an address when the web app required the
 * viewer to sign in. On a deployment set to "Anyone" it is always empty, which
 * is why this used to fall back to getEffectiveUser() — and that is the script
 * owner, Evin, no matter who is actually clicking. The result was every decision
 * in the sheet reading as Evin, including Kristen's and Stan's.
 *
 * The fallback is gone. An unidentified reviewer now records as unidentified,
 * which is honest and visible, rather than quietly misattributing the decision
 * to one person. Approvals still work either way: isApprover_ admits the
 * unidentified case while CONFIG.APPROVAL_ALLOW_UNIDENTIFIED stays true.
 *
 * To get real names, staff need to use a deployment whose access is restricted
 * to the company domain. Execute-as should stay "me", so the confirmation email
 * keeps sending from Stan's alias.
 *
 * @returns {string} lowercased address, or '' when the viewer is anonymous
 */
function getReviewerEmail_() {
  if (typeof ADMIN_ACTOR_EMAIL_ !== 'undefined' && ADMIN_ACTOR_EMAIL_) {
    return String(ADMIN_ACTOR_EMAIL_ || '').trim().toLowerCase();
  }
  var who = '';
  try { who = Session.getActiveUser().getEmail() || ''; } catch (e) {}
  return String(who || '').trim().toLowerCase();
}


/**
 * A human name for the audit columns and the Slack posts.
 *
 * Falls back to the capitalised local part of the address, so a new colleague
 * reads as "Hannah" without anyone editing a map first. CONFIG.TEAM_NAMES
 * overrides that with a full name where one is set.
 *
 * @param {string} email
 * @returns {string}
 */
function reviewerDisplayName_(email) {
  var addr = String(email || '').trim().toLowerCase();
  if (!addr) return 'unidentified';
  var map = CONFIG.TEAM_NAMES || {};
  if (map[addr]) return map[addr];
  var local = addr.split('@')[0].replace(/[._+-]+/g, ' ').trim();
  return local.replace(/\b\w/g, function(c) { return c.toUpperCase(); });
}

/**
 * Can this address action an approval?
 *
 * Domain first: anyone at CONFIG.APPROVER_DOMAIN qualifies, so the rule tracks
 * the team automatically instead of a list that goes stale on the next hire.
 * CONFIG.APPROVERS is the escape hatch for an address off that domain.
 *
 * The unidentified case is the one that matters. The dashboard is served from a
 * deployment set to "Anyone", so a viewer with no resolvable address is not
 * necessarily a colleague: they may be anyone holding the URL. Pre-CV62 this
 * returned true for empty, which meant the approver check gated only the people
 * it could identify. CONFIG.APPROVAL_ALLOW_UNIDENTIFIED now makes that an
 * explicit, loggable decision rather than a silent default.
 *
 * @param {string} email
 * @returns {boolean}
 */
function isApprover_(email) {
  var addr = String(email || '').trim().toLowerCase();

  if (!addr) {
    var allow = CONFIG.APPROVAL_ALLOW_UNIDENTIFIED !== false;
    Logger.log('isApprover_: UNIDENTIFIED reviewer on an anonymous deployment, ' +
      (allow ? 'ALLOWED by CONFIG.APPROVAL_ALLOW_UNIDENTIFIED. Restrict the ' +
               'dashboard deployment to the domain and set that to false.'
             : 'DENIED.'));
    return allow;
  }

  var domain = String(CONFIG.APPROVER_DOMAIN || '').trim().toLowerCase();
  if (domain && addr.slice(-(domain.length + 1)) === '@' + domain) return true;

  var list = CONFIG.APPROVERS || [];
  for (var i = 0; i < list.length; i++) {
    if (String(list[i]).trim().toLowerCase() === addr) return true;
  }
  return false;
}

/**
 * Set one RSVP's status, then run whatever that status implies.
 *
 * This is the single entry point for every decision. It writes the status and
 * the audit stamps, sends the guest-facing email for the statuses that get
 * one, hands Approved rows to the finalizer, and posts the decision to Slack.
 *
 * Declined sends nothing to the guest, by decision.
 *
 * @param {number} eventRow - Config row
 * @param {number} sheetRow - row on the response sheet
 * @param {string} status - one of RSVP_SETTABLE_STATUSES
 * @param {string=} note - optional internal decision note
 * @returns {Object} { success, status, finalized, guestName } or { success:false, error }
 */
function setRsvpStatus(eventRow, sheetRow, status, note) {
  var target = String(status || '').trim();
  var matched = '';
  for (var i = 0; i < RSVP_SETTABLE_STATUSES.length; i++) {
    if (RSVP_SETTABLE_STATUSES[i].toLowerCase() === target.toLowerCase()) {
      matched = RSVP_SETTABLE_STATUSES[i];
      break;
    }
  }
  if (!matched) return { success: false, error: 'Unknown status: ' + status };

  var reviewer = getReviewerEmail_();
  if (!isApprover_(reviewer)) {
    return { success: false, error: reviewer + ' is not on the approver list.' };
  }

  // CV86 (speed): a bulk decision looks the event and its sheet up once, not per row.
  var memo = (_aqBulkMemo && _aqBulkMemo.eventRow === String(eventRow)) ? _aqBulkMemo : null;
  var event = memo ? memo.event : getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var sheet = memo ? memo.sheet : openResponseSheet_(event);
  if (!sheet) return { success: false, error: 'Response sheet not found for this event.' };
  if (_aqBulkMemo && !memo) _aqBulkMemo = { eventRow: String(eventRow), event: event, sheet: sheet };

  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (e) {
    return { success: false, error: 'Server is busy. Try again in a moment.' };
  }

  try {
    var before = readGuestFromRow_(sheet, sheetRow);
    if (!before.fullName && !before.email) {
      return { success: false, error: 'No RSVP found on row ' + sheetRow + '.' };
    }
    if (String(before.status).trim().toLowerCase() === 'cancelled') {
      return { success: false, error: 'That guest cancelled their own seat. Leave it as Cancelled.' };
    }
    // CV92: the same decision twice (a double click, or two people at once) used
    // to post to Slack twice. Nothing changes, so nothing is posted or sent.
    if (String(before.status).trim().toLowerCase() === matched.toLowerCase()) {
      return { success: true, status: matched, finalized: false, unchanged: true, guestName: before.fullName || before.email, reviewedBy: reviewer || 'unidentified' };
    }

    var fields = {};
    fields[RSVP_COLS.STATUS] = matched;
    fields[RSVP_COLS.REVIEWED_AT] = new Date();
    fields[RSVP_COLS.REVIEWED_BY] = reviewerDisplayName_(reviewer);
    if (note !== undefined && note !== null) fields[RSVP_COLS.DECISION_NOTE] = String(note);
    setResponseFields_(sheet, sheetRow, fields);

    var finalized = false;
    if (matched === RSVP_STATUS.APPROVED) {
      var res = finalizeRsvpRow_(event, sheet, sheetRow);
      finalized = !!res.finalized;
    } else if (matched === RSVP_STATUS.WAITLISTED || matched === RSVP_STATUS.AT_CAPACITY) {
      try {
        sendRsvpStatusEmail_(event, before, matched);
      } catch (mailErr) {
        Logger.log('Status email failed for ' + before.email + ': ' + mailErr.message);
      }
    }
    // Declined: intentionally silent to the guest.

    try { notifySlackDecision_(event, before, matched, reviewer, sheet); } catch (slackErr) {
      Logger.log('Slack decision notification failed: ' + slackErr.message);
    }
    // CV86 (speed): the full Dash rebuild (every upcoming response sheet) used to
    // run here, inside the lock, on every click. It now runs a few seconds later
    // in the background; the queue panel updates itself straight away.
    try { queueDashboardRefresh_(); } catch (cacheErr) {}

    return {
      success: true,
      status: matched,
      finalized: finalized,
      guestName: before.fullName || before.email,
      reviewedBy: reviewer || 'unidentified'
    };
  } catch (e) {
    Logger.log('setRsvpStatus error: ' + e.message);
    return { success: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Apply one status to several rows at once — the "approve these six" path for
 * the dashboard's Pending tab. Each row is processed independently so one
 * failure doesn't abort the batch.
 *
 * @param {number} eventRow
 * @param {Array<number>} sheetRows
 * @param {string} status
 * @param {string=} note
 */
function bulkSetRsvpStatus(eventRow, sheetRows, status, note) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  if (!sheetRows || !sheetRows.length) return { success: false, error: 'No rows selected.' };
  var results = [];
  var okCount = 0;
  _aqBulkMemo = {};  // CV86: filled by the first row, reused by the rest
  try {
    for (var i = 0; i < sheetRows.length; i++) {
      var r = setRsvpStatus(eventRow, sheetRows[i], status, note);
      if (r.success) okCount++;
      results.push({ row: sheetRows[i], success: !!r.success, error: r.error || '', status: r.status || '' });
    }
  } finally {
    _aqBulkMemo = null;
  }
  // Surface a real reason when nothing landed. Without this the caller shows a
  // bare "nothing applied", because the per-row errors only live inside results
  // and the client reads res.error. That cost a debugging session on 2026-09-11,
  // when every row was failing the approver check and the UI would not say so.
  var out = { success: okCount > 0, applied: okCount, total: sheetRows.length, results: results };
  if (!okCount) {
    var reasons = [];
    for (var e = 0; e < results.length; e++) {
      var msg = results[e].error;
      if (msg && reasons.indexOf(msg) === -1) reasons.push(msg);
    }
    out.error = reasons.length ? reasons.join(' / ') : 'No rows could be updated.';
  }
  return out;
}

/** Convenience wrappers so the dashboard can bind buttons directly. */
function approveRSVP(eventRow, sheetRow, note)   { return setRsvpStatus(eventRow, sheetRow, RSVP_STATUS.APPROVED, note); }
function declineRSVP(eventRow, sheetRow, note)   { return setRsvpStatus(eventRow, sheetRow, RSVP_STATUS.DECLINED, note); }
function waitlistRSVP(eventRow, sheetRow, note)  { return setRsvpStatus(eventRow, sheetRow, RSVP_STATUS.WAITLISTED, note); }
function atCapacityRSVP(eventRow, sheetRow, note){ return setRsvpStatus(eventRow, sheetRow, RSVP_STATUS.AT_CAPACITY, note); }


// ===========================================
// SWEEPER — makes every approval surface equivalent
// ===========================================

/**
 * Time-driven handler (every 10 minutes). Finds rows that read Approved but
 * have no Finalized At stamp and finalizes them.
 *
 * This is what lets someone type "Approved" straight into the response sheet
 * and have the calendar invite go out anyway. It's also the safety net for a
 * dashboard action that half-failed: the status write landed, the email didn't,
 * and the next sweep picks it up.
 *
 * Only scans upcoming events with a published response sheet.
 */
function processApprovals() {
  var events = getEventsFromConfig_();
  var todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var finalized = 0, scanned = 0, calFixed = 0;

  for (var i = 0; i < events.length; i++) {
    var event = events[i];
    if (!event.eventDate || event.eventDate < todayStr) continue;
    if (!event.responseSheetUrl) continue;

    var sheet = openResponseSheet_(event);
    if (!sheet) continue;

    var statusCol = findResponseCol_(sheet, RSVP_COLS.STATUS);
    if (statusCol < 1) continue; // no approval flow on this sheet yet

    var lastRow = sheet.getLastRow();
    if (lastRow < 2) continue;

    var finalCol = findResponseCol_(sheet, RSVP_COLS.FINALIZED_AT);
    var statuses = sheet.getRange(2, statusCol, lastRow - 1, 1).getValues();
    var finals = (finalCol > 0) ? sheet.getRange(2, finalCol, lastRow - 1, 1).getValues() : null;
    // CV88: guests whose confirmation went out but whose calendar add failed (usually
    // because the event's calendar invite didn't exist yet) get the calendar add
    // retried here. No email is re-sent. Stops trying for this event if it still
    // can't find the calendar invite.
    var errCol = findResponseCol_(sheet, RSVP_COLS.FINALIZE_ERROR);
    var errs = (errCol > 0) ? sheet.getRange(2, errCol, lastRow - 1, 1).getValues() : null;
    var calGone = false;

    for (var r = 0; r < statuses.length; r++) {
      scanned++;
      var s = String(statuses[r][0] || '').trim().toLowerCase();
      if (s !== 'approved') continue;
      var alreadyFinal = finals ? String(finals[r][0] || '').trim() : '';
      if (alreadyFinal) {
        var ferr = errs ? String(errs[r][0] || '') : '';
        if (calGone || ferr.indexOf('calendar add failed') === -1 || !event.calendarEventId) continue;
        try {
          var g = readGuestFromRow_(sheet, r + 2);
          if (!isValidEmail_(g.email)) continue;
          if (addGuestToEventCalendar_(event, g.email) === true) {
            recordFinalizeError_(sheet, r + 2, '');
            calFixed++;
          } else {
            calGone = true;  // the invite still isn't there; try again next sweep
          }
        } catch (calErr) {
          Logger.log('processApprovals: calendar retry failed for ' + event.eventName + ' row ' + (r + 2) + ': ' + calErr.message);
          calGone = true;
        }
        continue;
      }

      try {
        var res = finalizeRsvpRow_(event, sheet, r + 2);
        if (res.finalized) finalized++;
      } catch (e) {
        Logger.log('processApprovals: finalize failed for ' + event.eventName + ' row ' + (r + 2) + ': ' + e.message);
      }
    }
  }

  if (finalized > 0) {
    try { refreshDashboardCache(); } catch (e) {}
  }
  // CV78: stop newly approved guests in each event's Apollo invite sequence
  // (EventAutomation.gs). Runs here, not inside the RSVP itself, so guests never
  // wait on Apollo. Only events with a sequence set and APOLLO_API_KEY saved.
  try { syncApolloForUpcoming_(); } catch (apErr) { Logger.log('processApprovals Apollo sync: ' + apErr.message); }
  // CV79: a new post-event survey answer that asks for an intro is queued within ~10 minutes (IntroContacts.gs).
  try { if (typeof checkNewSurveyAnswers_ === 'function') checkNewSurveyAnswers_(); } catch (svErr) { Logger.log('processApprovals survey intros: ' + svErr.message); }
  // CV79: intro drafts Stan has sent go into the Intro Tracker as Event Intros, so Spot records them (EventIntros.gs).
  try { if (typeof logSentEventIntros_ === 'function') logSentEventIntros_(); } catch (lgErr) { Logger.log('processApprovals intro log: ' + lgErr.message); }
  Logger.log('processApprovals: scanned ' + scanned + ' rows, finalized ' + finalized + ', calendar adds retried and fixed ' + calFixed + '.');
  return { scanned: scanned, finalized: finalized, calendarFixed: calFixed };
}


// ===========================================
// CANCEL — guest-initiated, via the link in their approval email
// ===========================================

/**
 * Render the cancel confirmation page.
 *
 * The link never acts on page load. Slack, Gmail, and LinkedIn all fetch link
 * previews, and a GET that cancels would let a crawler drop someone's seat.
 * So the page shows the event details and a button, and the button is what
 * calls cancelRSVP.
 *
 * URL: ?view=cancel&event={slug}&t={approvalToken}
 */
function renderCancelPage_(e, eventId) {
  var token = (e && e.parameter && e.parameter.t) || '';
  var shell = function (inner) {
    return HtmlService.createHtmlOutput(
      '<!doctype html><html><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>Storm King Consulting</title></head>' +
      '<body style="margin:0;background:#f7f5f0;font-family:Inter,Helvetica,Arial,sans-serif">' +
      '<div style="max-width:520px;margin:0 auto;padding:48px 20px">' +
      '<div style="background:#fff;border-radius:16px;box-shadow:0 4px 16px rgba(36,77,72,0.08);padding:36px 32px;text-align:center">' +
      inner +
      '</div></div></body></html>'
    ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  };

  var event = eventId ? getEventByIdLite_(eventId) : null;
  if (!event || !token) {
    return shell(
      '<h1 style="color:#244d48;font-family:Georgia,serif;font-weight:400;font-size:26px;margin:0 0 12px">Link not recognized</h1>' +
      '<p style="color:#3d5c57;font-size:14px;line-height:1.6;margin:0">This cancellation link is invalid or has expired. ' +
      'Email <a href="mailto:' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '" style="color:#244d48">' +
      CONFIG.CONFIRMATION_CONTACT_EMAIL + '</a> and we\'ll sort it out.</p>'
    );
  }

  var sheet = openResponseSheet_(event);
  var rowNum = sheet ? findRsvpRowByToken_(sheet, token) : -1;
  if (rowNum < 2) {
    return shell(
      '<h1 style="color:#244d48;font-family:Georgia,serif;font-weight:400;font-size:26px;margin:0 0 12px">RSVP not found</h1>' +
      '<p style="color:#3d5c57;font-size:14px;line-height:1.6;margin:0">We couldn\'t find that RSVP. ' +
      'Email <a href="mailto:' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '" style="color:#244d48">' +
      CONFIG.CONFIRMATION_CONTACT_EMAIL + '</a> and we\'ll take care of it.</p>'
    );
  }

  var guest = readGuestFromRow_(sheet, rowNum);
  var esc = function (s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  if (String(guest.status).trim().toLowerCase() === 'cancelled') {
    return shell(
      '<h1 style="color:#244d48;font-family:Georgia,serif;font-weight:400;font-size:26px;margin:0 0 12px">Already cancelled</h1>' +
      '<p style="color:#3d5c57;font-size:14px;line-height:1.6;margin:0">Your seat for ' +
      esc(event.externalEventName || event.eventName) + ' has been released. Nothing else to do.</p>'
    );
  }

  var displayName = esc(event.externalEventName || event.eventName);
  var detail = [];
  if (event.eventDate) detail.push(esc(event.eventDate));
  if (event.venue && event.venue.toLowerCase() !== 'virtual') detail.push(esc(event.venue));

  return shell(
    '<h1 style="color:#244d48;font-family:Georgia,serif;font-weight:400;font-size:26px;margin:0 0 8px">Release your seat?</h1>' +
    '<p style="color:#3d5c57;font-size:14px;line-height:1.6;margin:0 0 4px">' + displayName + '</p>' +
    (detail.length ? '<p style="color:#6b7f7b;font-size:13px;margin:0 0 24px">' + detail.join(' · ') + '</p>' : '<div style="height:24px"></div>') +
    '<p style="color:#3d5c57;font-size:14px;line-height:1.6;margin:0 0 24px">' +
    (guest.fullName ? esc(guest.fullName.split(' ')[0]) + ', this' : 'This') +
    ' will remove you from the guest list and the calendar invite. You can always ask us for a spot again if plans change back.</p>' +
    '<button id="btn" style="width:100%;padding:14px 24px;background:#244d48;color:#fff;border:none;' +
    'border-radius:12px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit">Yes, release my seat</button>' +
    '<div id="msg" style="margin-top:16px;font-size:13px;color:#3d5c57"></div>' +
    '<script>' +
    'document.getElementById("btn").onclick=function(){' +
    'var b=this;b.disabled=true;b.textContent="Cancelling...";' +
    'google.script.run.withSuccessHandler(function(r){' +
    'if(r&&r.success){document.getElementById("btn").style.display="none";' +
    'document.getElementById("msg").innerHTML="Your seat has been released. Thanks for letting us know.";}' +
    'else{b.disabled=false;b.textContent="Yes, release my seat";' +
    'document.getElementById("msg").textContent=(r&&r.error)||"Something went wrong. Please email us.";}})' +
    '.withFailureHandler(function(){b.disabled=false;b.textContent="Yes, release my seat";' +
    'document.getElementById("msg").textContent="Something went wrong. Please email us.";})' +
    '.cancelRSVP(' + JSON.stringify(eventId) + ',' + JSON.stringify(token) + ');};' +
    '</script>'
  );
}

/**
 * Release a guest's seat. Called from the cancel page's button.
 *
 * Removes them from the calendar, sets Cancelled, and tells the team. The
 * guest drops out of the Face Book and the day-before reminder automatically,
 * because both filter on status.
 *
 * Deliberately does NOT auto-promote anyone from the waitlist — per decision,
 * a human eyeballs the room before pulling someone in. The Slack post names
 * the freed seat so that decision actually gets made.
 */
function cancelRSVP(eventId, token) {
  var event = eventId ? getEventById_(eventId) : null;
  if (!event) return { success: false, error: 'Event not found.' };
  if (!token) return { success: false, error: 'Missing cancellation token.' };

  var sheet = openResponseSheet_(event);
  if (!sheet) return { success: false, error: 'Response sheet not found.' };

  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (e) {
    return { success: false, error: 'Server is busy. Please try again in a moment.' };
  }

  try {
    var rowNum = findRsvpRowByToken_(sheet, token);
    if (rowNum < 2) return { success: false, error: 'That RSVP could not be found.' };

    var guest = readGuestFromRow_(sheet, rowNum);
    if (String(guest.status).trim().toLowerCase() === 'cancelled') {
      return { success: true, alreadyCancelled: true };
    }

    if (guest.email) {
      try { removeGuestFromEventCalendar_(event, guest.email); } catch (calErr) {
        Logger.log('cancelRSVP calendar removal failed: ' + calErr.message);
      }
    }

    var fields = {};
    fields[RSVP_COLS.STATUS] = RSVP_STATUS.CANCELLED;
    fields[RSVP_COLS.CANCELLED_AT] = new Date();
    setResponseFields_(sheet, rowNum, fields);

    try { notifySlackCancellation_(event, guest, sheet); } catch (slackErr) {
      Logger.log('Slack cancellation notification failed: ' + slackErr.message);
    }
    try { queueDashboardRefresh_(); } catch (cacheErr) {}  // CV86: background, so the guest isn't kept waiting

    Logger.log('Cancelled RSVP row ' + rowNum + ' (' + guest.email + ') for ' + event.eventName);
    return { success: true };
  } catch (e) {
    Logger.log('cancelRSVP error: ' + e.message);
    return { success: false, error: 'Something went wrong. Please email ' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '.' };
  } finally {
    lock.releaseLock();
  }
}


// ===========================================
// APPROVAL QUEUE DATA — for the dashboard
// ===========================================

/**
 * Everything the dashboard's queue needs for one event: the counts, and the
 * rows still awaiting a decision (Pending first, then Waitlisted).
 *
 * REV 2 — one read, no answer text.
 *   Old version called readGuestFromRow_ + readAnswersFromRow_ + a timestamp
 *   getRange per row, so a 40-submission event was ~200 sheet reads and a
 *   payload carrying every textarea answer, most of which nobody opened. Now
 *   it does a single getDataRange().getValues() and derives identity, status,
 *   timestamp, and answerCount from memory. Answer TEXT is fetched per row on
 *   expand via getRsvpAnswers().
 *
 * @param {number} eventRow
 */
function getApprovalQueue(eventRow) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = liteEventByRow_(eventRow);  // CV86: cached event list (Perf.gs), not a full Config + calendar read
  if (!event) return { success: false, error: 'Event not found.' };

  var base = {
    success: true,
    eventRow: event.row,
    eventName: event.eventName,
    externalEventName: event.externalEventName || '',
    eventDate: event.eventDate,
    requiresApproval: eventRequiresApproval_(event),
    autoApprove: String(event.autoApproveList || '').trim(),
    targetAttendees: event.targetAttendees,
    rsvpGoal: event.rsvpGoal,
    responseSheetUrl: event.responseSheetUrl || '',
    statuses: RSVP_SETTABLE_STATUSES,
    counts: { attending: 0, pending: 0, waitlisted: 0, atCapacity: 0, declined: 0, cancelled: 0, total: 0 },
    rows: []
  };

  var sheet = openResponseSheet_(event);
  if (!sheet) return base;

  // THE one read.
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return base;

  var headers = values[0];
  var idx = buildResponseHeaderIndex_(headers);

  // Bookkeeping columns that are never guest answers.
  var skip = {};
  var ck = Object.keys(RSVP_COLS);
  for (var k = 0; k < ck.length; k++) skip[RSVP_COLS[ck[k]].toLowerCase()] = true;
  skip['timestamp'] = true;
  skip['lp variant'] = true;
  skip['referred by'] = true;    // CV74 (Referrals.gs)
  skip['checked in at'] = true;  // CV74 (CheckIn.gs)
  skip['nudged at'] = true;      // CV75 (CheckIn.gs)

  // CV74: partner-link tag, if the sheet has the column.
  var refCol = -1;
  for (var rc = 0; rc < headers.length; rc++) if (String(headers[rc] || '').trim().toLowerCase() === 'referred by') { refCol = rc; break; }

  var tz = Session.getScriptTimeZone();

  // CV75: likely duplicate RSVPs (Duplicates.gs). Flag only, nothing changes.
  var dups = { byRow: {}, pairs: [] };
  try { dups = findRsvpDuplicates_(values); } catch (dupErr) { Logger.log('findRsvpDuplicates_: ' + dupErr.message); }
  base.duplicatePairs = dups.pairs;

  // CV94: multi-day events (MultiDay.gs): per-day counts and each guest's days.
  var mdCol = -1;
  try {
    base.dayCounts = (typeof mdDayCountsFromValues_ === 'function') ? mdDayCountsFromValues_(event, values) : null;
    if (base.dayCounts) mdCol = mdColIndex_(headers, MD_DAYS_LABEL);
  } catch (mdErr) { Logger.log('mdDayCountsFromValues_: ' + mdErr.message); }

  // CV76: past attendance per email (Attendance.gs), for the row tags.
  var history = {};
  try { history = attendanceHistoryMap_(); } catch (hErr) { Logger.log('attendanceHistoryMap_: ' + hErr.message); }

  for (var r = 1; r < values.length; r++) {
    var row = values[r];

    var status = (idx.status >= 0) ? String(row[idx.status] || '').trim() : '';
    var effective = status || RSVP_STATUS.APPROVED; // blank = legacy = approved
    var lower = effective.toLowerCase();

    base.counts.total++;
    if (lower === 'approved')          base.counts.attending++;
    else if (lower === 'pending')      base.counts.pending++;
    else if (lower === 'waitlisted')   base.counts.waitlisted++;
    else if (lower === 'at capacity')  base.counts.atCapacity++;
    else if (lower === 'declined')     base.counts.declined++;
    else if (lower === 'cancelled')    base.counts.cancelled++;

    if (lower !== 'pending' && lower !== 'waitlisted') continue;

    // Count answers without shipping them.
    var answerCount = 0;
    for (var c = 0; c < headers.length; c++) {
      var label = String(headers[c] || '').trim();
      if (!label || skip[label.toLowerCase()]) continue;
      var v = row[c];
      if (v === null || v === undefined) continue;
      if (String(v).trim() !== '') answerCount++;
    }

    var first = (idx.first >= 0) ? String(row[idx.first] || '').trim() : '';
    var last  = (idx.last  >= 0) ? String(row[idx.last]  || '').trim() : '';
    var plain = (idx.name  >= 0) ? String(row[idx.name]  || '').trim() : '';
    var title = (idx.title >= 0) ? String(row[idx.title] || '').trim() : '';
    var org   = (idx.org   >= 0) ? String(row[idx.org]   || '').trim() : '';

    // Legacy combined "Title & Company" column — split on the last comma.
    if (!title && !org && idx.combined >= 0) {
      var combined = String(row[idx.combined] || '').trim();
      var sep = combined.lastIndexOf(',');
      if (sep > -1) { title = combined.substring(0, sep).trim(); org = combined.substring(sep + 1).trim(); }
      else { title = combined; }
    }

    var ts = row[0];
    var when = (ts instanceof Date) ? Utilities.formatDate(ts, tz, 'yyyy-MM-dd HH:mm') : String(ts || '');

    base.rows.push({
      row: r + 1,
      name: (first + ' ' + last).trim() || plain,
      email: (idx.email >= 0) ? String(row[idx.email] || '').trim().toLowerCase() : '',
      title: title,
      org: org,
      titleOrg: (title && org) ? (title + ', ' + org) : (title || org),
      referredBy: (refCol >= 0) ? String(row[refCol] || '').trim() : '',  // CV74
      days: (mdCol >= 0) ? (String(row[mdCol] || '').trim() || 'All days') : '',  // CV94
      duplicateOf: dups.byRow[r + 1] || null,                               // CV75
      history: (idx.email >= 0 && history[String(row[idx.email] || '').trim().toLowerCase()]) || null,  // CV76
      status: effective,
      submittedAt: when,
      answerCount: answerCount
    });
  }

  // Pending before Waitlisted, oldest first inside each group.
  base.rows.sort(function(a, b) {
    var aP = a.status.toLowerCase() === 'pending' ? 0 : 1;
    var bP = b.status.toLowerCase() === 'pending' ? 0 : 1;
    if (aP !== bP) return aP - bP;
    return a.row - b.row;
  });

  return base;
}

/**
 * One submission's answers, fetched when a reviewer expands that row.
 *
 * Split out of getApprovalQueue in rev 2 so opening the panel doesn't pay for
 * answer text nobody has asked to see. The client caches per (event, row), so
 * this is called at most once per row per panel session.
 *
 * @param {number} eventRow - Config row
 * @param {number} sheetRow - row on the response sheet
 * @returns {Object} { success, answers: [{label, value}] }
 */
function getRsvpAnswers(eventRow, sheetRow) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = liteEventByRow_(eventRow);  // CV86
  if (!event) return { success: false, error: 'Event not found.' };

  var sheet = openResponseSheet_(event);
  if (!sheet) return { success: false, error: 'Response sheet not found.' };
  if (!sheetRow || sheetRow < 2) return { success: false, error: 'Invalid row.' };

  try {
    return { success: true, answers: readAnswersFromRow_(sheet, sheetRow) };
  } catch (e) {
    Logger.log('getRsvpAnswers error: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Map the response sheet's header row to column indexes once, so callers can
 * read a bulk getValues() array without re-scanning headers per row.
 *
 * Tolerates the three layouts still in production: the current custom form
 * (First Name / Last Name / Email / Title / Organization), the hybrid Google
 * Form layout, and the legacy combined "Title & Company" column.
 *
 * @returns {Object} 0-based indexes; -1 for anything absent
 */
function buildResponseHeaderIndex_(headers) {
  var idx = {
    status: -1, token: -1, finalized: -1,
    email: -1, first: -1, last: -1, name: -1,
    title: -1, org: -1, combined: -1
  };
  if (!headers) return idx;

  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '').trim().toLowerCase();
    if (!h) continue;

    if (h === RSVP_COLS.STATUS.toLowerCase())       { idx.status = i; continue; }
    if (h === RSVP_COLS.TOKEN.toLowerCase())        { idx.token = i; continue; }
    if (h === RSVP_COLS.FINALIZED_AT.toLowerCase()) { idx.finalized = i; continue; }
    if (h === RSVP_COLS.REVIEWED_AT.toLowerCase())  { continue; }
    if (h === RSVP_COLS.REVIEWED_BY.toLowerCase())  { continue; }
    if (h === RSVP_COLS.DECISION_NOTE.toLowerCase()){ continue; }
    if (h === RSVP_COLS.CANCELLED_AT.toLowerCase()) { continue; }

    if (idx.email < 0 && h.indexOf('email') > -1) { idx.email = i; continue; }
    if (h.indexOf('first') > -1 && h.indexOf('name') > -1) { idx.first = i; continue; }
    if (h.indexOf('last')  > -1 && h.indexOf('name') > -1) { idx.last = i; continue; }
    if (h === 'name' && idx.name < 0) { idx.name = i; continue; }
    if (idx.title < 0 && (h === 'title' || h === 'role' || h === 'job title')) { idx.title = i; continue; }
    if (idx.org < 0 && (h === 'organization' || h === 'company' || h === 'org' || h === 'company name')) { idx.org = i; continue; }
    if (idx.combined < 0 &&
        (h === 'title & company' || h === 'title + organization' || h === 'title & organization')) {
      idx.combined = i;
    }
  }
  return idx;
}

/**
 * Pending counts across every upcoming event — drives the badge on the
 * dashboard nav so nobody has to remember to go look.
 */
function getApprovalQueueSummary() {
  // CV86 (speed): this opened every upcoming event's response sheet on each
  // Dash load and every 60 seconds. It's now kept for 5 minutes and thrown away
  // the moment anything changes (each RSVP, decision and Dash save bumps the
  // Perf.gs generation that's part of the key).
  var aqKey = 'aqSum_' + perfGen_();
  var aqHit = perfCacheGet_(aqKey);
  if (aqHit && aqHit.success) return aqHit;
  var aqOut = getApprovalQueueSummaryFresh_();
  perfCachePut_(aqKey, aqOut, PERF_AQ_SUMMARY_TTL_);
  return aqOut;
}

function getApprovalQueueSummaryFresh_() {
  var events = eventsLiteCached_();
  var todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var out = [];
  var totalPending = 0;

  for (var i = 0; i < events.length; i++) {
    var event = events[i];
    if (!event.eventDate || event.eventDate < todayStr) continue;
    if (!event.responseSheetUrl) continue;

    var sheet = openResponseSheet_(event);
    if (!sheet) continue;
    var counts = countRsvpsByStatus_(sheet);
    if (counts.pending === 0 && counts.waitlisted === 0) continue;

    totalPending += counts.pending;
    out.push({
      eventRow: event.row,
      eventName: event.eventName,
      eventDate: event.eventDate,
      datePrefix: event.datePrefix || '',
      pending: counts.pending,
      waitlisted: counts.waitlisted,
      attending: counts.attending,
      target: event.targetAttendees
    });
  }

  out.sort(function (a, b) { return String(a.eventDate).localeCompare(String(b.eventDate)); });
  return { success: true, totalPending: totalPending, events: out };
}


// ===========================================
// GUEST-FACING EMAILS
// ===========================================

/**
 * Send the "we got your request" email, immediately on submit.
 *
 * Says nothing about a calendar invite, because there isn't one yet — that was
 * the whole problem this flow fixes. Copy can be overridden per event by
 * adding a `pendingEmail: { subject, body }` key to the Event Content JSON.
 */
function sendRsvpPendingEmail_(event, guest) {
  if (!guest || !guest.email) return;

  var displayName = event.externalEventName || event.eventName;
  var firstName = guest.firstName || (guest.fullName ? guest.fullName.split(' ')[0] : '');

  var content = getEventContent_(event.eventName) || {};
  var subject, bodyText;

  if (content.pendingEmail && content.pendingEmail.subject && content.pendingEmail.body) {
    subject = content.pendingEmail.subject;
    bodyText = content.pendingEmail.body;
  } else {
    subject = 'Request received \u2014 ' + displayName;
    bodyText = 'Hi {{first_name}},\n\n' +
      'Thanks for your interest in ' + displayName + '. Your request is in.\n\n' +
      'We keep these rooms small and balanced, so one of us reviews every request personally. ' +
      'You\'ll hear back from us within a couple of business days, and if you\'re confirmed we\'ll send the calendar invite then.\n\n' +
      'Any questions in the meantime, just reply here or reach out to ' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '.';
  }

  bodyText = applyFirstName_(bodyText, firstName);
  sendStormKingEmail_(guest.email, subject, bodyText);
  Logger.log('Sent pending-request email to ' + guest.email + ' for ' + event.eventName);
}

/**
 * Send the Waitlisted or At Capacity email.
 *
 * Both exist because they say different things: Waitlisted means we want you
 * and are holding, At Capacity means there's no room and it isn't about you.
 * Declined never routes here — it's silent by decision.
 *
 * Overridable per event via Event Content keys `waitlistEmail` and
 * `atCapacityEmail`.
 */
function sendRsvpStatusEmail_(event, guest, status) {
  if (!guest || !guest.email) return;

  var displayName = event.externalEventName || event.eventName;
  var firstName = guest.firstName || (guest.fullName ? guest.fullName.split(' ')[0] : '');
  var content = getEventContent_(event.eventName) || {};
  var subject, bodyText;

  if (status === RSVP_STATUS.WAITLISTED) {
    if (content.waitlistEmail && content.waitlistEmail.subject && content.waitlistEmail.body) {
      subject = content.waitlistEmail.subject;
      bodyText = content.waitlistEmail.body;
    } else {
      subject = 'You\'re on the list \u2014 ' + displayName;
      bodyText = 'Hi {{first_name}},\n\n' +
        'Thanks for the request for ' + displayName + '. The table is full at the moment, ' +
        'but you\'re on the list and I\'ll reach out the moment a seat opens up. These do move around ' +
        'in the last couple of weeks, so it\'s worth keeping the date loosely held.\n\n' +
        'If anything changes on your end, just reply here.';
    }
  } else if (status === RSVP_STATUS.AT_CAPACITY) {
    if (content.atCapacityEmail && content.atCapacityEmail.subject && content.atCapacityEmail.body) {
      subject = content.atCapacityEmail.subject;
      bodyText = content.atCapacityEmail.body;
    } else {
      subject = 'We\'re full for ' + displayName;
      bodyText = 'Hi {{first_name}},\n\n' +
        'Thanks for the request for ' + displayName + '. We\'ve filled the room for this one, ' +
        'so I can\'t get you a seat this time.\n\n' +
        'I\'d like to have you at the next one. I\'ve flagged your name, and we run these regularly, ' +
        'so you should hear from us before the next round of invites goes out.';
    }
  } else {
    return; // Declined and everything else: no guest email.
  }

  bodyText = applyFirstName_(bodyText, firstName);
  sendStormKingEmail_(guest.email, subject, bodyText);
  Logger.log('Sent ' + status + ' email to ' + guest.email + ' for ' + event.eventName);
}

/**
 * Replace {{first_name}} the same way sendRsvpConfirmationEmail_ does, so
 * every template behaves identically when we don't have a first name.
 */
function applyFirstName_(bodyText, firstName) {
  var out = String(bodyText || '');
  if (firstName) return out.replace(/\{\{first_name\}\}/g, firstName);
  return out.replace(/Hi \{\{first_name\}\},/g, 'Hi,').replace(/\{\{first_name\}\}/g, 'there');
}

/**
 * Send as Stan via GmailApp (needs the "Send mail as" alias), falling back to
 * MailApp. Same two-step pattern as sendRsvpConfirmationEmail_.
 */
function sendStormKingEmail_(to, subject, bodyText, attachments) {
  var routed = testModeRoute_(to, subject); to = routed.to; subject = routed.subject;  // CV76
  try {
    GmailApp.sendEmail(to, subject, bodyText, {
      from: CONFIG.CONFIRMATION_FROM_EMAIL,
      name: 'Storm King Consulting',
      attachments: attachments || []
    });
    return true;
  } catch (e) {
    try {
      MailApp.sendEmail(to, subject, bodyText, {
        name: 'Storm King Consulting',
        attachments: attachments || []
      });
      return true;
    } catch (e2) {
      Logger.log('sendStormKingEmail_ failed for ' + to + ': ' + e2.message);
      return false;
    }
  }
}


// ===========================================
// SLACK — internal review channel only
// ===========================================

/** Post to the internal Slack channel. No-ops when the webhook isn't set. */
function postSlack_(message) {
  var webhookUrl = PropertiesService.getScriptProperties().getProperty('SLACK_WEBHOOK_URL');
  if (!webhookUrl) {
    Logger.log('No SLACK_WEBHOOK_URL in Script Properties — skipping Slack post');
    return false;
  }
  if (isTestMode_()) { Logger.log('TEST_MODE: Slack post skipped'); return false; }  // CV76
  var response = UrlFetchApp.fetch(webhookUrl, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(message),
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) {
    Logger.log('Slack API error: ' + response.getContentText());
    return false;
  }
  return true;
}

/** "8 approved · 4 pending · target 15" — the line that makes a decision easy. */
function buildCountsLine_(event, counts) {
  var target = event.targetAttendees || event.rsvpGoal || 15;
  var parts = [counts.attending + ' approved', counts.pending + ' pending'];
  if (counts.waitlisted) parts.push(counts.waitlisted + ' waitlisted');
  return parts.join(' · ') + ' · target ' + target;
}

/**
 * Base URL for team-facing approval queue links (CV68).
 *
 * Uses the domain-restricted deployment so Session.getActiveUser() resolves
 * the reviewer. Falls back to the public web app URL if the config is blank.
 */
function getInternalDashboardUrl_() {
  return CONFIG.INTERNAL_DASHBOARD_URL || getWebAppUrl();
}

/**
 * Post a new request to the internal review channel.
 *
 * No Approve/Decline buttons here on purpose: interactive Slack actions need a
 * signed request URL and a 3-second response, and the decision surface is the
 * domain-restricted dashboard. This is a heads-up with a link to the queue.
 */
function notifySlackNewRequest_(event, guest, counts, needsApproval, finalizeResult, waitlisted, referredBy, duplicateOf) {
  var slackEventName = (event.datePrefix ? event.datePrefix + ' ' : '') + event.eventName;
  // CV73: waitlist-mode requests read as their own status, not "Auto-approved".
  if (waitlisted) needsApproval = true;
  var header = needsApproval
    ? '\uD83D\uDCE9 RSVP request \u2014 ' + slackEventName
    : '\uD83C\uDF89 New RSVP for ' + slackEventName;

  var lines = [];
  lines.push('*' + (guest.fullName || 'Name not provided') + '*');
  if (guest.titleOrg) lines.push(guest.titleOrg);
  if (guest.email) lines.push(guest.email);
  if (referredBy) lines.push('_Referred by ' + referredBy + '_');  // CV74 partner link
  if (duplicateOf) lines.push(':warning: Possible duplicate of ' + describeDuplicate_(duplicateOf));  // CV75

  var queueUrl = getInternalDashboardUrl_() + '?view=dashboard';
  var blocks = [
    { type: 'header', text: { type: 'plain_text', text: header, emoji: true } },
    { type: 'section', text: { type: 'mrkdwn', text: lines.join('\n') } }
  ];

  if (needsApproval) {
    blocks.push({
      type: 'section',
      text: { type: 'mrkdwn', text: 'Status: *' + (waitlisted ? 'Waitlisted (registration is on waitlist)' : 'Pending review') + '* \u2014 <' + queueUrl + '|open the approval queue>' }
    });
  } else {
    blocks.push({
      type: 'section',
      text: { type: 'mrkdwn', text: describeFinalizeForSlack_(finalizeResult) }
    });
  }

  blocks.push({ type: 'section', text: { type: 'mrkdwn', text: buildCountsLine_(event, counts) } });
  blocks.push({ type: 'divider' });

  // CV79: the Alerts panel decides (Notify.gs): right away (default), morning post, or off.
  slackNow_(needsApproval ? 'approve' : 'decisions', { text: header, blocks: blocks },
    { line: 'New RSVP ' + (needsApproval ? 'request' : '(auto-approved)') + ' for ' + slackEventName + ': ' + (guest.fullName || guest.email || 'a guest') + (guest.titleOrg ? ' (' + guest.titleOrg + ')' : '') + '. ' + buildCountsLine_(event, counts) + '.' });
}

/**
 * CV69: say what finalize did. The old line read "Calendar invite sent." no
 * matter what, including for the 10/20 Miami guests who were sent nothing.
 */
function describeFinalizeForSlack_(res) {
  if (!res) return 'Auto-approved.';
  if (res.finalized && res.calendarAdded) {
    return 'Auto-approved. Added to the calendar event and confirmation email sent.';
  }
  if (res.finalized) {
    return ':warning: Auto-approved. ' + (res.error || 'Confirmation sent, but the calendar add failed.') +
      ' Add them to the calendar event by hand.';
  }
  return ':warning: Auto-approved, but *nothing was sent to the guest*. ' + (res.error || res.reason || 'Unknown error.') +
    ' Details are in the Finalize Error column on the response sheet.';
}

/** Post a decision so the team can see who decided what, and when. */
function notifySlackDecision_(event, guest, status, reviewer, sheet) {
  var counts = countRsvpsByStatus_(sheet);
  var slackEventName = (event.datePrefix ? event.datePrefix + ' ' : '') + event.eventName;
  var emoji = (status === RSVP_STATUS.APPROVED) ? '\u2705'
            : (status === RSVP_STATUS.WAITLISTED) ? '\u23F3'
            : (status === RSVP_STATUS.AT_CAPACITY) ? '\uD83D\uDEAB'
            : '\u2716\uFE0F';

  var text = emoji + ' *' + status + '* \u2014 ' + (guest.fullName || guest.email) +
    (guest.titleOrg ? ' (' + guest.titleOrg + ')' : '') +
    ' for ' + slackEventName +
    '\nby ' + reviewerDisplayName_(reviewer) + ' · ' + buildCountsLine_(event, counts);

  slackNow_('decisions', { text: text, blocks: [{ type: 'section', text: { type: 'mrkdwn', text: text } }] });
}

/** Post a cancellation. Names the freed seat so someone decides what to do with it. */
function notifySlackCancellation_(event, guest, sheet) {
  var counts = countRsvpsByStatus_(sheet);
  var slackEventName = (event.datePrefix ? event.datePrefix + ' ' : '') + event.eventName;
  var text = '\uD83D\uDD19 *Cancelled* \u2014 ' + (guest.fullName || guest.email) +
    (guest.titleOrg ? ' (' + guest.titleOrg + ')' : '') +
    ' released their seat for ' + slackEventName +
    '\n' + buildCountsLine_(event, counts) +
    (counts.waitlisted ? '\n' + counts.waitlisted + ' on the waitlist \u2014 promote someone?' : '');

  slackNow_('decisions', { text: text, blocks: [{ type: 'section', text: { type: 'mrkdwn', text: text } }] });
}

/**
 * Weekday 8am digest of everything still waiting. Silent when the queue is
 * empty, so it only ever appears when there's something to do.
 */
function sendPendingRsvpDigest() {
  var day = new Date().getDay();
  if (day === 0 || day === 6) return; // weekdays only

  try { if (notifyType_('approve').slack === 'off') return; } catch (e) {}  // CV79: Alerts panel
  var summary = getApprovalQueueSummary();
  if (!summary.events.length) {
    Logger.log('sendPendingRsvpDigest: queue empty, nothing posted.');
    return;
  }

  var lines = [];
  for (var i = 0; i < summary.events.length; i++) {
    var ev = summary.events[i];
    var bits = [];
    if (ev.pending) bits.push(ev.pending + ' pending');
    if (ev.waitlisted) bits.push(ev.waitlisted + ' waitlisted');
    lines.push('• *' + (ev.datePrefix ? ev.datePrefix + ' ' : '') + ev.eventName + '* — ' +
      bits.join(', ') + ' (' + ev.attending + '/' + ev.target + ' approved)');
  }

  var header = '\uD83D\uDCCB RSVP approvals waiting: ' + summary.totalPending;
  var text = header + '\n' + lines.join('\n') +
    '\n<' + getInternalDashboardUrl_() + '?view=dashboard|Open the approval queue>';

  postSlack_({ text: header, blocks: [{ type: 'section', text: { type: 'mrkdwn', text: text } }] });
  Logger.log('sendPendingRsvpDigest: posted ' + summary.totalPending + ' pending across ' + summary.events.length + ' events.');
}

/**
 * Optional email ping to the approvers on each new request. Off by default —
 * Slack is the review channel. Flip CONFIG.APPROVAL_EMAIL_NOTIFY to true if
 * the channel starts getting missed.
 */
function notifyApproversOfPending_(event, guest, counts) {
  if (!CONFIG.APPROVAL_EMAIL_NOTIFY) return;
  var list = CONFIG.APPROVERS || [];
  if (!list.length) return;

  var subject = 'RSVP to review: ' + (guest.fullName || guest.email) + ' \u2014 ' + event.eventName;
  var body = (guest.fullName || '(no name)') + '\n' +
    (guest.titleOrg ? guest.titleOrg + '\n' : '') +
    (guest.email ? guest.email + '\n' : '') +
    '\n' + buildCountsLine_(event, counts) +
    '\n\nApproval queue: ' + getInternalDashboardUrl_() + '?view=dashboard';

  try {
    var routedA = testModeRoute_(list.join(','), subject);  // CV76
    MailApp.sendEmail(routedA.to, routedA.subject, body);
  } catch (e) {
    Logger.log('notifyApproversOfPending_ failed: ' + e.message);
  }
}


// ===========================================
// FACE BOOK STALENESS (no hard approval cutoff)
// ===========================================

/**
 * How stale is the generated Face Book sheet?
 *
 * There's deliberately no cutoff date on approvals, so instead of blocking a
 * late approval we surface the drift: the dashboard shows "last generated X ·
 * N approvals since" with a Regenerate button. Nobody gets blocked, and
 * nothing silently diverges.
 *
 * Counts approved guests whose Finalized At is newer than the Face Book
 * sheet's last modified time.
 *
 * @param {number} eventRow
 * @returns {Object} { success, lastGenerated, approvalsSince, stale }
 */
function getFaceBookStaleness(eventRow) {
  var event = liteEventByRow_(eventRow);  // CV86
  if (!event) return { success: false, error: 'Event not found.' };

  var content = getEventContent_(event.eventName) || {};
  var fbUrl = content._faceBookSheetUrl || '';
  if (!fbUrl) {
    return { success: true, exists: false, lastGenerated: '', approvalsSince: 0, stale: false };
  }

  var lastGenerated = null;
  try {
    var m = fbUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (m) lastGenerated = DriveApp.getFileById(m[1]).getLastUpdated();
  } catch (e) {
    Logger.log('getFaceBookStaleness: could not read Face Book sheet: ' + e.message);
  }
  if (!lastGenerated) {
    return { success: true, exists: true, lastGenerated: '', approvalsSince: 0, stale: false, url: fbUrl };
  }

  var since = 0;
  var sheet = openResponseSheet_(event);
  if (sheet) {
    var finalCol = findResponseCol_(sheet, RSVP_COLS.FINALIZED_AT);
    var lastRow = sheet.getLastRow();
    if (finalCol > 0 && lastRow > 1) {
      var vals = sheet.getRange(2, finalCol, lastRow - 1, 1).getValues();
      for (var r = 0; r < vals.length; r++) {
        var d = vals[r][0];
        if (d instanceof Date && d > lastGenerated) since++;
      }
    }
  }

  return {
    success: true,
    exists: true,
    url: fbUrl,
    lastGenerated: Utilities.formatDate(lastGenerated, Session.getScriptTimeZone(), 'MMM d, h:mm a'),
    approvalsSince: since,
    stale: since > 0
  };
}


// ===========================================
// APOLLO SYNC TAB
// ===========================================

/**
 * Rebuild the "Apollo Sync" tab on the Config spreadsheet: one flat row per
 * person per event, across every event, so the whole decision log lives in one
 * place that can be pushed to Apollo.
 *
 * Match-key note. The form captures a *calendar* email, which for senior
 * people is often a personal Gmail — and personal Gmail addresses fail Apollo
 * bulk match. So the tab carries Company and the full name too, and the sync
 * resolves in three steps: email lookup, then a company-scoped search, then
 * flag as No Match for manual handling. Match Status is a column here so the
 * misses are visible instead of silently dropped.
 *
 * Status should be written into Apollo as a CUSTOM FIELD, not a label:
 * contact updates overwrite label membership rather than appending, so
 * pushing "At Capacity" as a label would strip an existing Exec Network
 * Members membership.
 *
 * Synced At is never overwritten by this function, so a rebuild doesn't make
 * already-synced rows look new.
 *
 * Run from the GAS editor or wire to a button:  Run > rebuildApolloSyncTab
 */
function rebuildApolloSyncTab() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Apollo Sync');
  var headers = ['Event Name', 'Event Date', 'Full Name', 'First Name', 'Last Name',
                 'Email', 'Title', 'Company', 'RSVP Status', 'Reviewed At', 'Reviewed By',
                 'Decision Note', 'Match Status', 'Apollo Contact ID', 'Synced At'];

  if (!sheet) {
    sheet = ss.insertSheet('Apollo Sync');
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f1f5f9');
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1, 260);
    sheet.setColumnWidth(6, 240);
    sheet.setColumnWidth(8, 200);
    sheet.setColumnWidth(12, 260);
  }

  // Preserve Synced At + Apollo Contact ID + Match Status, keyed on event|email.
  var preserved = {};
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var old = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (var o = 0; o < old.length; o++) {
      var key = String(old[o][0]).toLowerCase() + '|' + String(old[o][5]).toLowerCase();
      preserved[key] = { matchStatus: old[o][12], apolloId: old[o][13], syncedAt: old[o][14] };
    }
  }

  var events = getEventsFromConfig_lite_();
  var rows = [];

  for (var i = 0; i < events.length; i++) {
    var event = events[i];
    if (!event.responseSheetUrl) continue;
    var rsheet = openResponseSheet_(event);
    if (!rsheet) continue;

    var rLastRow = rsheet.getLastRow();
    if (rLastRow < 2) continue;

    var statusCol = findResponseCol_(rsheet, RSVP_COLS.STATUS);
    var reviewedAtCol = findResponseCol_(rsheet, RSVP_COLS.REVIEWED_AT);
    var reviewedByCol = findResponseCol_(rsheet, RSVP_COLS.REVIEWED_BY);
    var noteCol = findResponseCol_(rsheet, RSVP_COLS.DECISION_NOTE);

    for (var r = 2; r <= rLastRow; r++) {
      var guest = readGuestFromRow_(rsheet, r);
      if (!guest.fullName && !guest.email) continue;

      var status = statusCol > 0 ? String(rsheet.getRange(r, statusCol).getValue() || '').trim() : '';
      if (!status) status = RSVP_STATUS.APPROVED; // legacy row

      var key = String(event.eventName).toLowerCase() + '|' + String(guest.email).toLowerCase();
      var prev = preserved[key] || {};

      rows.push([
        event.eventName,
        event.eventDate || '',
        guest.fullName,
        guest.firstName,
        guest.lastName,
        guest.email,
        guest.title,
        guest.org,
        status,
        reviewedAtCol > 0 ? rsheet.getRange(r, reviewedAtCol).getValue() : '',
        reviewedByCol > 0 ? rsheet.getRange(r, reviewedByCol).getValue() : '',
        noteCol > 0 ? rsheet.getRange(r, noteCol).getValue() : '',
        prev.matchStatus || '',
        prev.apolloId || '',
        prev.syncedAt || ''
      ]);
    }
  }

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).clearContent();
  }
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }

  Logger.log('rebuildApolloSyncTab: wrote ' + rows.length + ' rows.');
  return { success: true, rows: rows.length };
}


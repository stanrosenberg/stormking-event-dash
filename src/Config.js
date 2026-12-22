/**
 * Storm King Event RSVP Dashboard
 * Configuration constants
 *
 * ╔══════════════════════════════════════════════════════════╗
 * ║  EDIT THE VALUES BELOW DURING INITIAL SETUP             ║
 * ╚══════════════════════════════════════════════════════════╝
 */

var CONFIG = {

  // ── The Google Sheet that holds the Config and Enrichment tabs ──
  // Create a new Google Sheet, copy its ID here.
  // The setup function will create the Config and Enrichment tabs.
  CONFIG_SHEET_ID: '1x4phsMc8cOWi_mdFdJZDy-4K2GliHIt-XZ9TAUzFz24',

  // ── Deployed web app URL ──
  // ScriptApp.getService().getUrl() returns the sandbox iframe URL when called
  // from inside a served page, so we hardcode the real exec URL here instead.
  // Update this if you ever create a new deployment.
  //
  // IMPORTANT: keep this on the workspace-free `/macros/s/{ID}/exec` form, NOT
  // the `/a/macros/stormkingconsulting.co/s/{ID}/exec` form that the GAS editor
  // copies by default. The workspace-prefixed URL forces Google's account
  // chooser to pop for visitors who are signed into multiple Google accounts
  // (work + personal Gmail), which looks like a login prompt and breaks cold
  // outreach to senior leaders. The clean form below skips the chooser. Both
  // URLs resolve to the same deployment; the deployment access setting must
  // remain "Anyone" (not "Anyone with Google account" / "Anyone in domain").
  // Discovered when Stan + Kristen got login prompts on the LP — see the
  // CODE_VERSION 29 change for context.
  WEB_APP_URL: 'https://script.google.com/macros/s/AKfycbwHM1Pf1_iQr3YeFFrM7cj64X6i4h7sVOSodv87k915NKFWLRsL1xJg5f0_6Ksr0tdJ/exec',

  // ── Internal dashboard URL (CV68) ──
  // The domain-restricted deployment ("Anyone within Storm King Consulting").
  // Every link that sends the team to the approval queue (Slack request posts,
  // the pending digest, the approver email) uses this, because only this
  // deployment tells the script who is clicking. The public WEB_APP_URL above
  // resolves every viewer to an empty address, and CV67 refuses unidentified
  // approvals, so a queue link on the public URL fails with "is not on the
  // approver list". Guest-facing links (RSVP, LP, cancel, share) stay on
  // WEB_APP_URL. Leave blank to fall back to WEB_APP_URL.
  INTERNAL_DASHBOARD_URL: 'https://script.google.com/a/macros/stormkingconsulting.co/s/AKfycbzfiQd3943osRZZcztPowIb_C-RB8g1YwTv8LtuE9i5yW6r2XPxQ2yKOcAyiXDgJl-Fhw/exec',

  // ── Shared Google Calendar for all Storm King events ──
  // Create a calendar called "Storm King Events" in Google Calendar,
  // then paste its calendar ID here (looks like: abc123@group.calendar.google.com).
  // Or leave blank and the setup script will create one for you.
  CALENDAR_ID: '',

  // ── Drive folder name for Face Book guest photos ──
  PHOTO_FOLDER_NAME: 'Storm King Face Book Photos',

  // ── Shared Drive root folder IDs for event folder creation ──
  // Partners folder: Storm King Consulting → Partners
  PARTNERS_FOLDER_ID: '',  // Set during setup
  // Events folder: Storm King Consulting → Events
  EVENTS_FOLDER_ID: '',    // Set during setup

  // ── Email sender for RSVP confirmation + reminder emails ──
  // Requires stan@ to be set up as a "Send mail as" alias in the script owner's Gmail
  CONFIRMATION_FROM_EMAIL: 'stan@stormkingconsulting.co',
  CONFIRMATION_CONTACT_EMAIL: 'kristen@stormkingconsulting.co',

  // ── Default targets by event type ──
  // When a new event is added to the Config sheet with an Event Type,
  // these defaults auto-fill Target Attendees and RSVP Goal.
  // Override them per-event by editing the Config sheet directly.
  DEFAULTS: {
    'Dinner': { target: 15, goal: 20 },
    'Roundtable': { target: 15, goal: 20 },
    'Lunch': { target: 6, goal: 10 },
    // Breakfast, Brunch and Happy Hour added 2026-09-11 (Stan's ask, extended by
    // Evin). Breakfast and Brunch mirror Dinner because they run the same shape:
    // one table, 12-15 senior leaders, a sponsor co-hosting. Happy Hour is set
    // higher because it is a stand-up format that holds more people.
    //
    // BOTH NUMBERS ARE AN OPENING GUESS, Happy Hour's especially. They only set
    // the default on a new event and drive the At Risk percentage; both are
    // editable inline on the event card, so correct them there on the first real
    // one of each and change these to match.
    'Breakfast': { target: 15, goal: 20 },
    'Brunch': { target: 15, goal: 20 },
    'Happy Hour': { target: 25, goal: 35 },
    'Summit': { target: 100, goal: 125 },
    'Experience': { target: 15, goal: 20 },
    // Suite Night is a format preset in the Add Event wizard. Targets are the
    // opening guess for a hosted suite (tighter than Happy Hour, larger than a dinner).
    'Suite Night': { target: 20, goal: 30 }
  },

  // ── Milestone thresholds for dashboard status badges ──
  // "We want to be 50% full 3 weeks before, 80% full 2 weeks before,
  //  and full 1 week before."
  // ── CV62: RSVP approval flow ──
  // Default per Event Type when Config Col AQ ("Requires Approval") is blank.
  // An explicit Yes/No in AQ always wins. An Event Type absent from this map
  // defaults to false, so nothing changes for an event nobody has configured.
  //
  // SHIPPED DORMANT ON PURPOSE. The patch notes default Dinner, Roundtable,
  // Lunch and Experience to true, which would switch approvals on for every
  // upcoming event the moment this deploys, five days before the 9/16 Chord &
  // RSU dinner. All four are false here instead. To test: set Col AQ to Yes on
  // one event by hand, run the loop end to end, then flip these to true.
  REQUIRES_APPROVAL: {
    'Dinner': false,
    'Roundtable': false,
    'Lunch': false,
    'Breakfast': false,
    'Brunch': false,
    'Happy Hour': false,
    'Experience': false,
    'Summit': false      // 100+ guests — screening every request isn't the job
  },

  // Who can approve. Recorded in the response sheet's "Reviewed By" column.
  // An empty array means "anyone who can reach the dashboard", which is the
  // current state of the public deployment — see the hardening note in the
  // patch doc.
  // Anyone on this domain can approve. Evin's ask, 2026-09-11: everyone who can
  // get into the dashboard should be able to action a request, rather than a
  // hand-maintained list that goes stale the moment someone joins.
  APPROVER_DOMAIN: 'stormkingconsulting.co',

  // Full names for the Reviewed By column and the Slack decision posts. Anyone
  // absent falls back to the capitalised local part of their address, so a new
  // colleague reads as a first name without this needing an edit.
  TEAM_NAMES: {
    'evin@stormkingconsulting.co': 'Evin Carr',
    'stan@stormkingconsulting.co': 'Stan Rosenberg',
    'kristen@stormkingconsulting.co': 'Kristen Grunskis'
  },

  // Extra addresses outside APPROVER_DOMAIN. Normally empty; the domain rule
  // above is what actually governs. Kept for a one-off contractor or a personal
  // address that needs to action requests.
  APPROVERS: [],

  // WHETHER AN UNIDENTIFIED VIEWER COUNTS AS AN APPROVER. False since CV67.
  //
  // ?view=dashboard is also served from the public deployment, which is set to
  // "Anyone", so a visitor from outside the company resolves to an empty address.
  // Treating empty as an approver let anyone holding that URL decide RSVPs.
  //
  // Off is safe for the team: the domain-restricted deployment exists (version
  // 194, 9/11) and the team uses it, and every approval posted to Slack since
  // 9/15 names its reviewer, so teammates are identified. An unidentified click
  // is now refused and logged. Set true again only if real teammates start
  // showing up as unidentified.
  APPROVAL_ALLOW_UNIDENTIFIED: false,


  // Slack is the review channel. Flip to true to also email the approvers on
  // every new pending request.
  APPROVAL_EMAIL_NOTIFY: false,

  MILESTONES: [
    { daysOut: 7,  targetPct: 100, label: '≤1 wk out — should be full' },
    { daysOut: 14, targetPct: 80,  label: '≤2 wks out — should be 80%' },
    { daysOut: 21, targetPct: 50,  label: '≤3 wks out — should be 50%' }
  ],
  MILESTONE_DEFAULT_TARGET: 30, // For events >3 weeks out

  // ── Claude prompt for bio summarization ──
  // Used in the Face Book editing view when generating bios from LinkedIn profiles.
  BIO_PROMPT: 'You are a concise professional bio writer for Storm King Consulting event programs. ' +
    'Given the following LinkedIn profile information, write a 2-3 sentence professional bio ' +
    'that highlights their current role, key experience, and areas of expertise. ' +
    'Keep it professional but warm. Do not include contact information.\n\n' +
    'Profile:\n{{PROFILE_TEXT}}\n\nBio:',

  // ── Existing sheet IDs for reference (READ-ONLY — dashboard never writes to these) ──
  EXISTING: {
    RSVP_DASHBOARD: '18L_h7g6RqTSHG-wrnnCSAk-wrlzlBz74XzwlVnshuCU',
    RSVP_TRACKER: '1XsZ3-flyFORbYUwBCgqiZAbd_3rj25USYlpyTNSKM5I',
    FACE_BOOK_TEMPLATE: '1J0sFhoZHklEAQ6Bufiv0kYui6a5DKbYupVVZNrVTN4I'
  }
};

// CV76: a test copy of this project points itself at a test Config sheet,
// deployment and calendar through Script Properties (set by setupTestCopy in
// TestMode.gs), so the same code runs live and in test with no edits. The live
// project never has these properties, so nothing changes there.
(function applyTestOverrides_() {
  try {
    var p = PropertiesService.getScriptProperties().getProperties();
    if (p.CONFIG_SHEET_ID_OVERRIDE) CONFIG.CONFIG_SHEET_ID = p.CONFIG_SHEET_ID_OVERRIDE;
    if (p.WEB_APP_URL_OVERRIDE) CONFIG.WEB_APP_URL = p.WEB_APP_URL_OVERRIDE;
    if (p.INTERNAL_DASHBOARD_URL_OVERRIDE) CONFIG.INTERNAL_DASHBOARD_URL = p.INTERNAL_DASHBOARD_URL_OVERRIDE;
    if (p.CALENDAR_ID_OVERRIDE) CONFIG.CALENDAR_ID = p.CALENDAR_ID_OVERRIDE;
    // Test mode without its own Config sheet would be editing live events: refuse.
    if (p.TEST_MODE === 'true' && !p.CONFIG_SHEET_ID_OVERRIDE) CONFIG.CONFIG_SHEET_ID = 'TEST_MODE_NEEDS_setupTestCopy';
  } catch (e) { /* properties unavailable in this context: keep the live values */ }
})();


/**
 * Auto-fill default targets when Event Type is set.
 * Install this as an onEdit trigger on the Config sheet.
 */
function onConfigEdit(e) {
  if (!e) return;
  var sheet = e.range.getSheet();
  if (sheet.getName() !== 'Config') return;

  var col = e.range.getColumn();
  var row = e.range.getRow();
  if (row < 2) return; // Skip header

  // Column B = Event Type → auto-fill G (Target) and H (Goal) if empty
  if (col === 2) {
    var eventType = e.value;
    var defaults = CONFIG.DEFAULTS[eventType];
    if (defaults) {
      var targetCell = sheet.getRange(row, 7);
      var goalCell = sheet.getRange(row, 8);

      if (!targetCell.getValue()) {
        targetCell.setValue(defaults.target);
      }
      if (!goalCell.getValue()) {
        goalCell.setValue(defaults.goal);
      }
    }

    // CV59: auto-fill Requires Approval (Col AQ) from the Event Type, if the
    // cell is empty. Writing the resolved value explicitly means the sheet
    // shows the answer instead of leaving it implied by CONFIG.
    var approvalDefaults = CONFIG.REQUIRES_APPROVAL || {};
    if (approvalDefaults.hasOwnProperty(eventType)) {
      var approvalCell = sheet.getRange(row, 43); // AQ
      if (!approvalCell.getValue()) {
        approvalCell.setValue(approvalDefaults[eventType] ? 'Yes' : 'No');
      }
    }
  }

  // Column A = Event Name → auto-generate share token and RSVP token if empty
  if (col === 1 && e.value) {
    var shareTokenCell = sheet.getRange(row, 10); // Column J
    if (!shareTokenCell.getValue()) {
      var shareToken = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
      shareTokenCell.setValue(shareToken);
    }
    var rsvpTokenCell = sheet.getRange(row, 11); // Column K
    if (!rsvpTokenCell.getValue()) {
      var rsvpToken = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
      rsvpTokenCell.setValue(rsvpToken);
    }
    try {
      if (typeof ensureEventSlugColumns_ === 'function' && typeof preserveLegacyAliasesOnChange_ === 'function') {
        var nameCells = readEventSlugCells_(sheet, row);
        var oldName = String(e.oldValue || '').trim();
        var newName = String(e.value || '').trim();
        var nextSlug = nameCells.slug || ((typeof generateEventSlug_ === 'function') ? generateEventSlug_(newName) : '');
        var nextAliases = nameCells.aliases;
        if (oldName && oldName !== newName) {
          nextAliases = preserveLegacyAliasesOnChange_({
            oldSlug: nameCells.slug,
            newSlug: nextSlug,
            oldName: oldName,
            newName: newName,
            aliases: nameCells.aliases
          });
        }
        writeEventSlugCells_(sheet, row, nextSlug, nextAliases);
      }
    } catch (slugEditErr) {}
  }

  // Header-matched Slug column: keep the previous slug in Legacy Aliases.
  try {
    if (typeof eventSlugColumnIndexes_ === 'function' && typeof preserveLegacyAliasesOnChange_ === 'function') {
      var headerRow = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
      var slugIdx = eventSlugColumnIndexes_(headerRow);
      if (slugIdx.slug >= 0 && col === slugIdx.slug + 1) {
        var slugCells = readEventSlugCells_(sheet, row);
        var prevSlug = String(e.oldValue || '').trim();
        var nowSlug = String(e.value || '').trim();
        if (typeof normalizeEventSlug_ === 'function' && nowSlug) nowSlug = normalizeEventSlug_(nowSlug);
        var eventNameNow = String(sheet.getRange(row, 1).getValue() || '').trim();
        var aliasesNow = preserveLegacyAliasesOnChange_({
          oldSlug: prevSlug,
          newSlug: nowSlug,
          oldName: eventNameNow,
          newName: eventNameNow,
          aliases: slugCells.aliases
        });
        writeEventSlugCells_(sheet, row, nowSlug, aliasesNow);
      }
    }
  } catch (slugColErr) {}

  // Column T (20) = Form Description (master RSVP copy) → sync to Event Content JSON
  if (col === 20) {
    var evName = String(sheet.getRange(row, 1).getValue() || '').trim();
    var newDesc = String(sheet.getRange(row, 20).getValue() || '');
    if (evName && typeof syncFormDescriptionToEventContent_ === 'function') {
      syncFormDescriptionToEventContent_(evName, newDesc);
    }
  }

  // Bust short-lived event caches after manual Config edits so live LP/RSVP pages stay fresh
  try {
    if (typeof bustEventsCache_ === 'function') bustEventsCache_();
  } catch (cacheErr) {}
}

/**
 * Spreadsheet menu. Stan or Kristen can refresh the Pre-Launch QA tab
 * without opening the script editor. Simple trigger: runs as the person
 * who opened the Config spreadsheet.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Event Dash')
    .addItem('Run Pre-Launch QA', 'writePreLaunchQATab')
    .addToUi();
}


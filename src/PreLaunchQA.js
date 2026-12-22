/**
 * PreLaunchQA.gs — Event Dash Pre-Launch QA Check
 *
 * Standalone module (paste as a new .gs file in the Storm King Dashboard Config
 * Apps Script project). Relies only on existing globals from Config.gs / Code.gs:
 *   CONFIG, getEventByRow_, getEventsFromConfig_, getEventContent_,
 *   formatDatePrefix_, splitSponsors_, syncFormDescriptionToEventContent_,
 *   bustEventsCache_.
 *
 * Public entry points:
 *   - runPreLaunchQA(eventNameOrRow, options)   -> structured JSON for one event
 *   - runPreLaunchQAAll(options)                -> structured JSON for all upcoming (or all) events
 *   - writePreLaunchQATab()                     -> editor/menu one-click run writing "Pre-Launch QA" tab
 *   - syncAllFormDescriptionsFromConfig(dryRun) -> audit or sync Config Col T -> Event Content formDescription
 */

var QA_DOC_URL_KEYS_ = [
  '_emailDocUrl',
  '_reminderDocUrl',
  '_postEventDocUrl',
  '_runOfShowDocUrl',
  '_introScriptDocUrl',
  '_outreachDocUrl',
  '_confirmationDocUrl',
  '_rsvpReminderDocUrl',
  '_landingDocUrl_a',
  '_landingDocUrl_b',
  '_faceBookSheetUrl'
];

var QA_STOP_SPONSORS_ = {
  'tbd': true,
  'tba': true,
  'n/a': true,
  'na': true,
  'pending': true,
  'none': true,
  'storm king': true,
  'storm king exec network': true,
  'storm king consulting': true,
  'sken': true,
  'virtual': true
};

var QA_KNOWN_TERMS_ = [
  'shoptalk', 'etail', 'roundtable', 'welcome', 'party', 'dinner',
  'cabana', 'summit', 'breakfast', 'lunch', 'brunch', 'happy', 'hour',
  'kickoff', 'meetup', 'experience', 'executive', 'leaders'
];

/**
 * Run all 7 Pre-Launch QA checks for a single event (by Config row number or Col A Event ID).
 *
 * @param {number|string} eventNameOrRow
 * @param {Object} [options] - { checkDocs?: boolean (default true) }
 * @returns {Object} Structured QA result
 */
function runPreLaunchQA(eventNameOrRow, options) {
  var opts = options || {};
  var checkDocs = opts.checkDocs !== false;

  var ctx = buildQaContext_();
  var target = null;
  if (typeof eventNameOrRow === 'number' || /^\d+$/.test(String(eventNameOrRow || '').trim())) {
    var rowNum = Number(eventNameOrRow);
    for (var i = 0; i < ctx.rows.length; i++) {
      if (ctx.rows[i].row === rowNum) { target = ctx.rows[i]; break; }
    }
  } else {
    var nameKey = String(eventNameOrRow || '').trim().toLowerCase();
    for (var j = 0; j < ctx.rows.length; j++) {
      if (ctx.rows[j].eventName.toLowerCase() === nameKey) { target = ctx.rows[j]; break; }
    }
    if (!target && typeof resolveEventFromList_ === 'function') {
      var hit = resolveEventFromList_(ctx.rows, eventNameOrRow);
      if (hit) target = hit.event;
    }
  }

  if (!target) {
    return { success: false, error: 'Event not found in Config: ' + eventNameOrRow };
  }

  var res = evaluateEventQa_(target, ctx, checkDocs);
  res.success = true;
  return res;
}

/**
 * Run Pre-Launch QA across all upcoming events (or all events when includePast: true).
 * Optionally writes/updates the "Pre-Launch QA" tab in the Config spreadsheet.
 *
 * @param {Object} [options] - { includePast?: boolean, checkDocs?: boolean, writeTab?: boolean }
 * @returns {Object} { success, checkedAt, total, passCount, warnCount, failCount, results }
 */
function runPreLaunchQAAll(options) {
  var opts = options || {};
  var includePast = !!opts.includePast;
  var checkDocs = opts.checkDocs !== false;
  var writeTab = opts.writeTab !== false;

  var ctx = buildQaContext_();
  var tz = Session.getScriptTimeZone();
  var todayStr = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');

  var results = [];
  var passCount = 0;
  var warnCount = 0;
  var failCount = 0;

  for (var i = 0; i < ctx.rows.length; i++) {
    var ev = ctx.rows[i];
    if (!ev.eventName) continue;
    if (!includePast && ev.eventDate && ev.eventDate < todayStr) continue;

    var r = evaluateEventQa_(ev, ctx, checkDocs);
    results.push(r);
    if (r.status === 'FAIL') failCount++;
    else if (r.status === 'WARN') warnCount++;
    else passCount++;
  }

  var checkedAt = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd h:mm a z');
  if (writeTab) {
    writePreLaunchQaResultsToSheet_(results, checkedAt);
  }

  return {
    success: true,
    checkedAt: checkedAt,
    total: results.length,
    passCount: passCount,
    warnCount: warnCount,
    failCount: failCount,
    results: results
  };
}

/**
 * One-click editor entry point: audits all upcoming events and writes the "Pre-Launch QA" tab.
 */
function writePreLaunchQATab() {
  return runPreLaunchQAAll({ includePast: false, checkDocs: true, writeTab: true });
}

/**
 * Audit or sync Config Col T (master) into Event Content JSON formDescription.
 * Pass dryRun = true (default) to preview drifted rows without modifying anything.
 * Pass dryRun = false to overwrite Event Content formDescription from Config Col T.
 */
function syncAllFormDescriptionsFromConfig(dryRun) {
  var isDryRun = dryRun !== false;
  var ctx = buildQaContext_();
  var drifted = [];
  var synced = 0;

  for (var i = 0; i < ctx.rows.length; i++) {
    var ev = ctx.rows[i];
    var ec = ctx.eventContentMap[ev.eventName];
    if (!ec || !ec.content) continue;

    var colT = normalizeQaWhitespace_(ev.formDescription);
    var jsonDesc = normalizeQaWhitespace_(ec.content.formDescription || '');
    if (colT && colT !== jsonDesc) {
      drifted.push({
        row: ev.row,
        eventName: ev.eventName,
        eventDate: ev.eventDate,
        colTPreview: colT.substring(0, 100),
        jsonPreview: jsonDesc.substring(0, 100)
      });
      if (!isDryRun && typeof syncFormDescriptionToEventContent_ === 'function') {
        if (syncFormDescriptionToEventContent_(ev.eventName, ev.formDescription)) {
          synced++;
        }
      }
    }
  }

  if (!isDryRun && synced > 0) {
    try { if (typeof bustEventsCache_ === 'function') bustEventsCache_(); } catch (e) {}
  }

  return {
    success: true,
    dryRun: isDryRun,
    driftedCount: drifted.length,
    syncedCount: synced,
    drifted: drifted
  };
}

// =========================================================================
// INTERNAL QA ENGINE
// =========================================================================

function buildQaContext_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var configSheet = ss.getSheetByName('Config');
  var tz = Session.getScriptTimeZone();
  var rows = [];
  var folderOwners = {};
  var briefOwners = {};
  var slugOwners = {};
  var allSponsors = {};
  var allCities = {};

  if (configSheet && configSheet.getLastRow() >= 2) {
    if (typeof ensureEventSlugColumns_ === 'function') {
      try { ensureEventSlugColumns_(configSheet); } catch (slugEnsureErr) {}
    }
    var maxCol = Math.max(configSheet.getLastColumn(), 1);
    var headers = configSheet.getRange(1, 1, 1, maxCol).getValues()[0];
    var slugIdx = (typeof eventSlugColumnIndexes_ === 'function') ? eventSlugColumnIndexes_(headers) : { slug: -1, aliases: -1 };
    var data = configSheet.getRange(2, 1, configSheet.getLastRow() - 1, maxCol).getValues();
    for (var i = 0; i < data.length; i++) {
      var r = data[i];
      var eventName = String(r[0] || '').trim();
      if (!eventName) continue;
      var formattedDate = '';
      if (r[4]) {
        try { formattedDate = Utilities.formatDate(new Date(r[4]), tz, 'yyyy-MM-dd'); } catch (e) {}
      }
      var configSlug = (slugIdx.slug >= 0) ? String(r[slugIdx.slug] || '').trim() : '';
      var legacyAliases = (slugIdx.aliases >= 0) ? String(r[slugIdx.aliases] || '').trim() : '';
      var slug = configSlug ? configSlug.toLowerCase() : eventName.toLowerCase().replace(/[^a-z0-9]/g, '-');
      var ev = {
        row: i + 2,
        eventName: eventName,
        eventType: String(r[1] || '').trim(),
        sponsors: String(r[2] || '').trim(),
        eventDate: formattedDate,
        targetAttendees: Number(r[6]) || 0,
        rsvpGoal: Number(r[7]) || 0,
        eventTopic: String(r[11] || '').trim(),
        venue: String(r[14] || '').trim(),
        driveFolderId: String(r[16] || '').trim(),
        briefingDocId: String(r[18] || '').trim(),
        formDescription: String(r[19] || '').trim(),
        city: String(r[20] || '').trim(),
        displayName: String(r[22] || '').trim(),
        lpDocIdA: String(r[36] || '').trim(),
        lpDocIdB: String(r[37] || '').trim(),
        websiteBlurb: String(r[49] || '').trim(),
        slug: slug,
        configSlug: configSlug,
        legacyAliases: legacyAliases
      };
      rows.push(ev);

      if (ev.driveFolderId) {
        if (!folderOwners[ev.driveFolderId]) folderOwners[ev.driveFolderId] = [];
        folderOwners[ev.driveFolderId].push(ev.row);
      }
      if (ev.briefingDocId) {
        if (!briefOwners[ev.briefingDocId]) briefOwners[ev.briefingDocId] = [];
        briefOwners[ev.briefingDocId].push(ev.row);
      }
      if (slug) {
        if (!slugOwners[slug]) slugOwners[slug] = [];
        slugOwners[slug].push(ev.row);
      }
      var aliasList = (typeof parseLegacyAliases_ === 'function') ? parseLegacyAliases_(legacyAliases) : String(legacyAliases || '').split(',').map(function(x) { return String(x || '').trim(); }).filter(Boolean);
      for (var al = 0; al < aliasList.length; al++) {
        var aliasKey = String(aliasList[al] || '').trim().toLowerCase();
        if (!aliasKey) continue;
        if (!slugOwners[aliasKey]) slugOwners[aliasKey] = [];
        if (slugOwners[aliasKey].indexOf(ev.row) === -1) slugOwners[aliasKey].push(ev.row);
      }

      var spList = qaSplitSponsors_(ev.sponsors);
      for (var s = 0; s < spList.length; s++) {
        var sp = String(spList[s] || '').trim();
        if (sp.length >= 3 && !QA_STOP_SPONSORS_[sp.toLowerCase()]) {
          allSponsors[sp.toLowerCase()] = sp;
        }
      }
      if (ev.city && ev.city.length >= 3 && !QA_STOP_SPONSORS_[ev.city.toLowerCase()]) {
        allCities[ev.city.toLowerCase()] = ev.city;
      }
    }
  }

  // Load Event Content sheet once for O(1) lookup
  var eventContentMap = {};
  var ecSheet = ss.getSheetByName('Event Content');
  if (ecSheet && ecSheet.getLastRow() >= 2) {
    var ecData = ecSheet.getRange(2, 1, ecSheet.getLastRow() - 1, 3).getValues();
    for (var k = 0; k < ecData.length; k++) {
      var name = String(ecData[k][0] || '').trim();
      if (!name) continue;
      var parsed = null;
      try { parsed = ecData[k][1] ? JSON.parse(ecData[k][1]) : null; } catch (e) {}
      var updated = ecData[k][2] ? new Date(ecData[k][2]) : null;
      eventContentMap[name] = { row: k + 2, content: parsed, lastUpdated: updated };
    }
  }

  return {
    rows: rows,
    folderOwners: folderOwners,
    briefOwners: briefOwners,
    slugOwners: slugOwners,
    allSponsors: allSponsors,
    allCities: allCities,
    eventContentMap: eventContentMap
  };
}

function evaluateEventQa_(ev, ctx, checkDocs) {
  var findings = [];
  var add = function(severity, check, message, details) {
    findings.push({ severity: severity, check: check, message: message, details: details || '' });
  };

  var ecEntry = ctx.eventContentMap[ev.eventName] || null;
  var content = ecEntry ? ecEntry.content : null;
  var expectedDatePrefix = (typeof formatDatePrefix_ === 'function') ? formatDatePrefix_(ev.eventDate) : '';

  // -----------------------------------------------------------------------
  // CHECK 1: URL slug duplicates & typos (Col A vs Col W + known terms)
  // -----------------------------------------------------------------------
  var dupSlugs = (ctx.slugOwners[ev.slug] || []).filter(function(r) { return r !== ev.row; });
  if (dupSlugs.length > 0) {
    add('FAIL', 'slug', 'Duplicate URL slug "' + ev.slug + '" shared with Config row(s): ' + dupSlugs.join(', ') + '.');
  }
  if (ev.configSlug && typeof isValidEventSlug_ === 'function' && !isValidEventSlug_(ev.configSlug)) {
    add('FAIL', 'slug', 'Slug "' + ev.configSlug + '" has invalid characters. Use only lowercase letters, numbers, and hyphens.');
  } else if (ev.configSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(ev.configSlug))) {
    add('FAIL', 'slug', 'Slug "' + ev.configSlug + '" has invalid characters. Use only lowercase letters, numbers, and hyphens.');
  }
  var aliasEntries = (typeof parseLegacyAliases_ === 'function') ? parseLegacyAliases_(ev.legacyAliases) : String(ev.legacyAliases || '').split(',').map(function(x) { return String(x || '').trim(); }).filter(Boolean);
  for (var ai = 0; ai < aliasEntries.length; ai++) {
    var aliasKey = String(aliasEntries[ai] || '').trim().toLowerCase();
    var aliasOwners = (ctx.slugOwners[aliasKey] || []).filter(function(r) { return r !== ev.row; });
    if (aliasOwners.length > 0) {
      add('FAIL', 'slug', 'Legacy alias "' + aliasEntries[ai] + '" overlaps Config row(s): ' + aliasOwners.join(', ') + '.');
    }
  }
  var slugTypos = detectSlugTypos_(ev.eventName, ev.displayName);
  for (var st = 0; st < slugTypos.length; st++) {
    add('WARN', 'slug', 'Possible slug typo in Col A ("' + ev.slug + '"): ' + slugTypos[st] + ' (do not rename if TinyURLs were already shared).');
  }
  if (slugTypos.length) {
    var suggested = suggestCleanSlugFromTypo_(ev.eventName, ev.displayName, slugTypos);
    if (suggested && suggested !== String(ev.configSlug || '').toLowerCase()) {
      add('WARN', 'slug', 'Add a clean Slug "' + suggested + '" and move the old name "' + ev.eventName + '" into Legacy Aliases so shared TinyURLs keep working.');
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 2: Drive folder (Col Q), Briefing Doc (Col S), and generated docs
  // -----------------------------------------------------------------------
  if (!ev.driveFolderId) {
    add('WARN', 'drive_setup', 'Missing Drive Folder ID (Config Col Q).');
  } else {
    var dupF = (ctx.folderOwners[ev.driveFolderId] || []).filter(function(r) { return r !== ev.row; });
    if (dupF.length > 0) {
      add('FAIL', 'drive_setup', 'Drive Folder (Col Q) is shared with Config row(s): ' + dupF.join(', ') + '.');
    }
    if (checkDocs) {
      try {
        var folder = DriveApp.getFolderById(ev.driveFolderId);
        var fName = folder.getName();
        var fDate = extractQaDatePrefix_(fName);
        if (expectedDatePrefix && fDate && fDate !== expectedDatePrefix) {
          add('FAIL', 'drive_setup', 'Drive Folder "' + fName + '" has date ' + fDate + ', expected ' + expectedDatePrefix + '.');
        }
      } catch (e) {
        add('FAIL', 'drive_setup', 'Drive Folder (Col Q) is inaccessible: ' + e.message);
      }
    }
  }

  var briefingLastUpdated = null;
  if (ev.briefingDocId) {
    var dupB = (ctx.briefOwners[ev.briefingDocId] || []).filter(function(r) { return r !== ev.row; });
    if (dupB.length > 0) {
      add('FAIL', 'drive_setup', 'Briefing Doc (Col S) is shared with Config row(s): ' + dupB.join(', ') + '.');
    }
    if (checkDocs) {
      try {
        var bFile = DriveApp.getFileById(ev.briefingDocId);
        var bName = bFile.getName();
        briefingLastUpdated = bFile.getLastUpdated();
        var bDate = extractQaDatePrefix_(bName);
        if (expectedDatePrefix && bDate && bDate !== expectedDatePrefix) {
          add('FAIL', 'drive_setup', 'Briefing Doc "' + bName + '" has date ' + bDate + ', expected ' + expectedDatePrefix + '.');
        }
        if (ev.driveFolderId && !fileIsInFolder_(bFile, ev.driveFolderId)) {
          add('WARN', 'drive_setup', 'Briefing Doc "' + bName + '" is outside the event Drive folder (Col Q).');
        }
      } catch (e) {
        add('FAIL', 'drive_setup', 'Briefing Doc (Col S) is inaccessible: ' + e.message);
      }
    }
  }

  // Generated docs folder membership + Face Book date check + staleness
  var fbChecked = false;
  if (content && checkDocs) {
    for (var dk = 0; dk < QA_DOC_URL_KEYS_.length; dk++) {
      var key = QA_DOC_URL_KEYS_[dk];
      var url = content[key];
      if (!url) continue;
      var fileId = extractDriveIdFromUrl_(url);
      if (!fileId) continue;
      try {
        var df = DriveApp.getFileById(fileId);
        if (df.isTrashed()) {
          add('WARN', 'docs', 'Generated doc ' + key + ' ("' + df.getName() + '") is in Trash.');
          continue;
        }
        if (ev.driveFolderId && !fileIsInFolder_(df, ev.driveFolderId)) {
          add('FAIL', 'docs', 'Generated doc ' + key + ' ("' + df.getName() + '") is outside Config Col Q folder.');
        }
        if (key === '_faceBookSheetUrl') {
          fbChecked = true;
          checkFaceBookTitleDate_(df.getName(), expectedDatePrefix, add);
        }
        if (ecEntry && ecEntry.lastUpdated && df.getLastUpdated().getTime() + 60000 < ecEntry.lastUpdated.getTime()) {
          add('WARN', 'stale', 'Generated doc ' + key + ' is older than Event Content Last Updated (may be out of date).');
        }
      } catch (e) {
        add('WARN', 'docs', 'Could not inspect generated doc ' + key + ': ' + e.message);
      }
    }
  }

  // Also check any "* Face Book" sheet inside Col Q folder if not already checked via _faceBookSheetUrl
  if (!fbChecked && ev.driveFolderId && checkDocs) {
    try {
      var fbFolder = DriveApp.getFolderById(ev.driveFolderId);
      var sheets = fbFolder.getFilesByType(MimeType.GOOGLE_SHEETS);
      while (sheets.hasNext()) {
        var shFile = sheets.next();
        if (!shFile.isTrashed() && /\bFace Book$/i.test(shFile.getName())) {
          checkFaceBookTitleDate_(shFile.getName(), expectedDatePrefix, add);
        }
      }
    } catch (e) {}
  }

  // -----------------------------------------------------------------------
  // CHECK 3: Config Col T vs Event Content formDescription drift
  // -----------------------------------------------------------------------
  var colTNorm = normalizeQaWhitespace_(ev.formDescription);
  var ecDescNorm = normalizeQaWhitespace_(content && content.formDescription ? content.formDescription : '');
  if (colTNorm && ecDescNorm && colTNorm !== ecDescNorm) {
    add('FAIL', 'rsvp_copy', 'Config Col T and Event Content formDescription disagree (run syncAllFormDescriptionsFromConfig(false) or edit Col T).');
  } else if (!colTNorm && ecDescNorm) {
    add('WARN', 'rsvp_copy', 'Event Content has formDescription but Config Col T (master) is empty.');
  } else if (colTNorm && !ecDescNorm && content) {
    add('WARN', 'rsvp_copy', 'Config Col T is set but Event Content formDescription is empty.');
  }

  // -----------------------------------------------------------------------
  // CHECK 4: Capacity conflicts vs Config Col G (master Target Attendees)
  // -----------------------------------------------------------------------
  if (ev.targetAttendees > 0) {
    var capSources = [
      { label: 'Config Col L (Topic)', text: ev.eventTopic },
      { label: 'Config Col T (Form Desc)', text: ev.formDescription },
      { label: 'Config Col AX (Web Blurb)', text: ev.websiteBlurb }
    ];
    if (content) {
      capSources.push({ label: 'Event Content ctaTension', text: content.ctaTension || '' });
      capSources.push({ label: 'Event Content aboutEvent', text: content.aboutEvent || '' });
      capSources.push({ label: 'Event Content formDescription', text: content.formDescription || '' });
      capSources.push({ label: 'Event Content outreach/emails', text: flattenStrings_(content.emails || '') + ' ' + (content.linkedin1stDegree || '') + ' ' + (content.slack || '') });
    }
    for (var cs = 0; cs < capSources.length; cs++) {
      var foundNums = extractCapacityNumbers_(capSources[cs].text);
      for (var fn = 0; fn < foundNums.length; fn++) {
        var n = foundNums[fn];
        var diffPct = Math.abs(n - ev.targetAttendees) / ev.targetAttendees;
        if (diffPct > 0.25) {
          add('FAIL', 'capacity', capSources[cs].label + ' mentions capacity ' + n + ', conflicting with master Target Attendees (Col G = ' + ev.targetAttendees + ').');
        }
      }
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 5: Leftover sponsor / city / date text from another event
  // -----------------------------------------------------------------------
  var combinedCopy = [
    ev.formDescription,
    ev.websiteBlurb,
    content ? flattenStrings_({
      aboutEvent: content.aboutEvent,
      aboutSponsor: content.aboutSponsor,
      formDescription: content.formDescription,
      ctaTension: content.ctaTension,
      emails: content.emails,
      linkedin1stDegree: content.linkedin1stDegree,
      linkedinConnectRequest: content.linkedinConnectRequest,
      slack: content.slack,
      reminder: content.reminder,
      runOfShow: content.runOfShow
    }) : ''
  ].join('\n');

  if (combinedCopy.trim()) {
    var ownSponsors = {};
    var ownSponsorIds = {};
    var mySp = qaSplitSponsors_(ev.sponsors);
    for (var ms = 0; ms < mySp.length; ms++) {
      ownSponsors[mySp[ms].toLowerCase()] = true;
      ownSponsorIds[qaSponsorIdentity_(mySp[ms])] = true;
    }

    var foreignSponsors = [];
    for (var spKey in ctx.allSponsors) {
      if (!ctx.allSponsors.hasOwnProperty(spKey)) continue;
      var spName = ctx.allSponsors[spKey];
      var spId = qaSponsorIdentity_(spName);
      if (ownSponsors[spKey] || (spId && ownSponsorIds[spId])) continue;
      if (spId.length < 4) continue;
      if (sponsorMentionedInCopy_(spName, combinedCopy)) {
        foreignSponsors.push(spName);
      }
    }
    if (foreignSponsors.length > 0) {
      add('FAIL', 'leftover_copy', 'Copy mentions sponsor(s) from other events: ' + foreignSponsors.slice(0, 5).join(', ') + '.');
    }

    if (ev.city) {
      var ownCity = ev.city.toLowerCase();
      var foreignCities = [];
      for (var cKey in ctx.allCities) {
        if (!ctx.allCities.hasOwnProperty(cKey)) continue;
        if (cKey === ownCity || ownCity.indexOf(cKey) !== -1 || cKey.indexOf(ownCity) !== -1) continue;
        if (qaCitiesAreSame_(cKey, ownCity)) continue;
        if (cKey.length < 4 && qaSponsorIdentity_(cKey).length < 4) continue;
        if (sponsorMentionedInCopy_(ctx.allCities[cKey], combinedCopy)) {
          foreignCities.push(ctx.allCities[cKey]);
        }
      }
      if (foreignCities.length > 0) {
        add('WARN', 'leftover_copy', 'Copy mentions city from another event (' + foreignCities.slice(0, 4).join(', ') + ') while Col U is "' + ev.city + '".');
      }
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 6: Stale briefing / cache check
  // -----------------------------------------------------------------------
  if (briefingLastUpdated && ecEntry && ecEntry.lastUpdated && briefingLastUpdated.getTime() > ecEntry.lastUpdated.getTime() + 60000) {
    add('WARN', 'stale', 'Briefing Doc was updated after Event Content was last generated — consider regenerating.');
  }
  // -----------------------------------------------------------------------
  // CHECK 7: Cover, theme colors, venue privacy, archive flag
  // -----------------------------------------------------------------------
  var ux = content || {};
  if (ux.themePreset && typeof isKnownThemePreset_ === 'function' && !isKnownThemePreset_(ux.themePreset)) {
    add('WARN', 'theme', 'Theme preset "' + ux.themePreset + '" is not on the Event Dash preset allowlist.');
  } else if (ux.themePreset && typeof isKnownThemePreset_ !== 'function') {
    var qaThemeAllow = {
      classic: true, 'flagship-party': true, 'editorial-dark': true,
      'warm-dinner': true, 'cabana-pool-party': true, custom: true
    };
    var qaPresetKey = String(ux.themePreset || '').trim().toLowerCase().replace(/[_\s]+/g, '-');
    if (qaPresetKey && !qaThemeAllow[qaPresetKey]) {
      add('WARN', 'theme', 'Theme preset "' + ux.themePreset + '" is not on the Event Dash preset allowlist.');
    }
  }
  if (ux.accentColor && typeof isValidHexColor_ === 'function' && String(ux.accentColor).trim() && !isValidHexColor_(ux.accentColor)) {
    add('WARN', 'theme', 'Custom accent color "' + ux.accentColor + '" is not a valid hex value.');
  }
  if (ux.surfaceColor && typeof isValidHexColor_ === 'function' && String(ux.surfaceColor).trim() && !isValidHexColor_(ux.surfaceColor)) {
    add('WARN', 'theme', 'Custom surface color "' + ux.surfaceColor + '" is not a valid hex value.');
  }
  var hideVenue = (typeof hideVenueUntilConfirmed_ === 'function')
    ? hideVenueUntilConfirmed_(ev, ux)
    : /^(yes|y|true|1|on)$/i.test(String(ux.hideVenueUntilConfirmed || ''));
  if (hideVenue && !String(ev.city || '').trim()) {
    add('WARN', 'venue_privacy', 'Hide exact venue until confirmed is on, but City is blank. Guests will only see a generic location line.');
  }
  if (!(ux.heroImageUrl || ev.venueImageUrl || (ev.lpConfig && ev.lpConfig.venueImageUrl))) {
    add('WARN', 'cover', 'No cover image yet. Upload one or pick a Storm King brand cover before sharing the page.');
  }

  if (ev.lpDocIdA && typeof CacheService !== 'undefined') {
    try {
      var lpCached = CacheService.getScriptCache().get('lp_doc_' + ev.lpDocIdA);
      if (lpCached && ecEntry && ecEntry.lastUpdated && (Date.now() - ecEntry.lastUpdated.getTime()) < 60000) {
        add('WARN', 'stale', 'LP doc cache (lp_doc_' + ev.lpDocIdA + ') is warm right after an edit — run bustLandingDocCache_ if changes are not visible.');
      }
    } catch (e) {}
  }

  var failCount = 0;
  var warnCount = 0;
  for (var f = 0; f < findings.length; f++) {
    if (findings[f].severity === 'FAIL') failCount++;
    else warnCount++;
  }
  var status = failCount > 0 ? 'FAIL' : (warnCount > 0 ? 'WARN' : 'PASS');

  return {
    row: ev.row,
    eventName: ev.eventName,
    displayName: ev.displayName,
    eventDate: ev.eventDate,
    status: status,
    failCount: failCount,
    warnCount: warnCount,
    findings: findings
  };
}

// =========================================================================
// HELPERS & SHEET WRITER
// =========================================================================

function checkFaceBookTitleDate_(title, expectedDatePrefix, add) {
  if (!expectedDatePrefix) return;
  var actual = extractQaDatePrefix_(title);
  if (actual && actual !== expectedDatePrefix) {
    add('FAIL', 'facebook_date', 'Face Book title "' + title + '" has date ' + actual + ', expected ' + expectedDatePrefix + ' (1-day/2-day date shift).');
  }
}

function extractQaDatePrefix_(str) {
  var m = String(str || '').match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (!m) return '';
  return parseInt(m[1], 10) + '/' + parseInt(m[2], 10);
}

function extractDriveIdFromUrl_(url) {
  var m = String(url || '').match(/\/d\/([a-zA-Z0-9_-]+)/);
  return m ? m[1] : '';
}

function fileIsInFolder_(file, folderId) {
  var parents = file.getParents();
  while (parents.hasNext()) {
    if (parents.next().getId() === folderId) return true;
  }
  return false;
}

function normalizeQaWhitespace_(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function escapeQaRegex_(str) {
  return String(str || '').replace(/[.*+?^$()|[\]\\]/g, '\\$&');
}

function qaSplitSponsors_(raw) {
  if (typeof splitSponsors_ === 'function') return splitSponsors_(raw);
  if (!raw) return [];
  return String(raw).split(/\s*[,|]\s*|\s+&\s+/).map(function(part) { return part.trim(); }).filter(Boolean);
}

var QA_TLD_TOKENS_ = { ai: true, io: true, com: true, co: true, app: true, net: true };

/** "Peec.ai" and "Peec AI" share one identity. A single-token name is unchanged. */
function qaSponsorTokens_(name) {
  var tokens = String(name || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.length > 1 && QA_TLD_TOKENS_[tokens[tokens.length - 1]]) tokens = tokens.slice(0, -1);
  return tokens;
}

function qaSponsorIdentity_(name) {
  return qaSponsorTokens_(name).join('');
}

/**
 * Whole-phrase match that treats a hyphen as part of the word, so
 * "full-funnel" does not count as the sponsor "Funnel".
 */
function sponsorMentionedInCopy_(name, copy) {
  var tokens = qaSponsorTokens_(name);
  if (!tokens.length) return false;
  var body = tokens.map(escapeQaRegex_).join('[\\s.\\-]*');
  var re = new RegExp('(^|[^A-Za-z0-9\\-])' + body + '(?=[^A-Za-z0-9\\-]|$)', 'i');
  return re.test(String(copy || ''));
}

var QA_CITY_ALIASES_ = {
  'nyc': ['new york', 'new york city', 'ny'],
  'ny': ['nyc', 'new york', 'new york city'],
  'new york': ['nyc', 'ny', 'new york city'],
  'new york city': ['nyc', 'ny', 'new york'],
  'sf': ['san francisco'],
  'san francisco': ['sf'],
  'la': ['los angeles'],
  'los angeles': ['la'],
  'vegas': ['las vegas'],
  'las vegas': ['vegas']
};

function qaCityAliasSet_(city) {
  var key = String(city || '').trim().toLowerCase();
  var set = {};
  if (!key) return set;
  set[key] = true;
  var aliases = QA_CITY_ALIASES_[key] || [];
  for (var i = 0; i < aliases.length; i++) set[aliases[i]] = true;
  return set;
}

function qaCitiesAreSame_(a, b) {
  var left = String(a || '').trim().toLowerCase();
  var right = String(b || '').trim().toLowerCase();
  if (!left || !right) return false;
  if (left === right) return true;
  if (left.indexOf(right) !== -1 || right.indexOf(left) !== -1) return true;
  var aliases = qaCityAliasSet_(left);
  return !!aliases[right];
}

/** One added or removed character at the start or end (retail / etail), not a mid-word edit. */
function isQaAffixExtension_(a, b) {
  var longer = a.length >= b.length ? a : b;
  var shorter = a.length >= b.length ? b : a;
  if (longer.length !== shorter.length + 1) return false;
  return longer.indexOf(shorter) === 0 || longer.indexOf(shorter) === longer.length - shorter.length;
}

function flattenStrings_(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(flattenStrings_).join(' ');
  if (typeof val === 'object') {
    var out = [];
    for (var k in val) {
      if (val.hasOwnProperty(k)) out.push(flattenStrings_(val[k]));
    }
    return out.join(' ');
  }
  return '';
}

function extractCapacityNumbers_(text) {
  if (!text) return [];
  var nums = [];
  var s = String(text);
  var patterns = [
    /(?:limited to|capped at|up to|about|around|roughly|approximately|~)\s*(\d{1,3})\s*(?:[-–]|to)\s*(\d{1,3})\s*(?:guests?|people|execs?|executives?|leaders?|leaders|seats?|spots?|attendees?)/gi,
    /(?:limited to|capped at|up to|~)\s*(\d{1,3})\s*(?:guests?|people|execs?|executives?|leaders?|seats?|spots?|attendees?)/gi,
    /\b(\d{1,3})\s*(?:[-–]|to)\s*(\d{1,3})\s*(?:guests?|people|execs?|executives?|leaders?|seats?|spots?|attendees?)\b/gi
  ];
  for (var p = 0; p < patterns.length; p++) {
    var m;
    while ((m = patterns[p].exec(s)) !== null) {
      var n1 = parseInt(m[1], 10);
      var n2 = m[2] ? parseInt(m[2], 10) : 0;
      var val = n2 ? Math.round((n1 + n2) / 2) : n1;
      if (val >= 5 && val <= 500 && nums.indexOf(val) === -1) nums.push(val);
    }
  }
  return nums;
}

function suggestCleanSlugFromTypo_(eventName, displayName, slugTypos) {
  var name = String(eventName || '');
  var typos = slugTypos || detectSlugTypos_(eventName, displayName);
  for (var i = 0; i < typos.length; i++) {
    var m = String(typos[i] || '').match(/"([^"]+)" looks like a typo for "([^"]+)"/);
    if (m) name = name.replace(new RegExp(m[1], 'ig'), m[2]);
  }
  if (typeof generateEventSlug_ === 'function') return generateEventSlug_(name);
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function detectSlugTypos_(eventName, displayName) {
  var issues = [];
  var tokens = String(eventName || '').toLowerCase().split(/[^a-z0-9]+/).filter(function(t) { return t.length >= 5; });
  var refTokens = QA_KNOWN_TERMS_.slice();
  if (displayName) {
    var dToks = String(displayName).toLowerCase().split(/[^a-z0-9]+/).filter(function(t) { return t.length >= 5; });
    for (var i = 0; i < dToks.length; i++) {
      if (refTokens.indexOf(dToks[i]) === -1) refTokens.push(dToks[i]);
    }
  }
  for (var t = 0; t < tokens.length; t++) {
    var tok = tokens[t];
    if (refTokens.indexOf(tok) !== -1) continue;
    for (var r = 0; r < refTokens.length; r++) {
      var ref = refTokens[r];
      if (Math.abs(tok.length - ref.length) > 1) continue;
      if (levenshtein_(tok, ref) === 1) {
        if (isQaAffixExtension_(tok, ref)) continue;
        issues.push('"' + tok + '" looks like a typo for "' + ref + '"');
        break;
      }
    }
  }
  return issues;
}

function levenshtein_(a, b) {
  var m = a.length, n = b.length;
  var dp = [];
  for (var i = 0; i <= m; i++) {
    dp[i] = [i];
    for (var j = 1; j <= n; j++) {
      dp[i][j] = i === 0 ? j : 0;
    }
  }
  for (var i2 = 1; i2 <= m; i2++) {
    for (var j2 = 1; j2 <= n; j2++) {
      var cost = a.charAt(i2 - 1) === b.charAt(j2 - 1) ? 0 : 1;
      dp[i2][j2] = Math.min(dp[i2 - 1][j2] + 1, dp[i2][j2 - 1] + 1, dp[i2 - 1][j2 - 1] + cost);
    }
  }
  return dp[m][n];
}

function writePreLaunchQaResultsToSheet_(results, checkedAt) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Pre-Launch QA');
  if (!sheet) {
    sheet = ss.insertSheet('Pre-Launch QA');
  }
  sheet.clear();
  var headers = ['Row', 'Event ID (Col A)', 'Display Name (Col W)', 'Date (Col E)', 'Status', 'Fails', 'Warns', 'Findings', 'Checked At'];
  var out = [headers];

  for (var i = 0; i < results.length; i++) {
    var r = results[i];
    var summary = r.findings.map(function(f) {
      return '[' + f.severity + ':' + f.check + '] ' + f.message;
    }).join('\n');
    out.push([
      r.row,
      r.eventName,
      r.displayName,
      r.eventDate,
      r.status,
      r.failCount,
      r.warnCount,
      summary || 'All checks passed',
      checkedAt
    ]);
  }

  sheet.getRange(1, 1, out.length, headers.length).setValues(out);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setBackground('#1a3d32')
    .setFontColor('#ffffff');

  // Color-code Status column (col 5)
  for (var rowIdx = 1; rowIdx < out.length; rowIdx++) {
    var st = out[rowIdx][4];
    var cell = sheet.getRange(rowIdx + 1, 5);
    if (st === 'FAIL') cell.setBackground('#fee2e2').setFontColor('#991b1b').setFontWeight('bold');
    else if (st === 'WARN') cell.setBackground('#fef3c7').setFontColor('#92400e').setFontWeight('bold');
    else cell.setBackground('#dcfce7').setFontColor('#166534').setFontWeight('bold');
  }

  sheet.setColumnWidth(1, 55);
  sheet.setColumnWidth(2, 220);
  sheet.setColumnWidth(3, 240);
  sheet.setColumnWidth(4, 100);
  sheet.setColumnWidth(5, 80);
  sheet.setColumnWidth(6, 55);
  sheet.setColumnWidth(7, 60);
  sheet.setColumnWidth(8, 520);
  sheet.setColumnWidth(9, 150);
  if (out.length > 1) {
    sheet.getRange(2, 8, out.length - 1, 1).setWrap(true);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    qaSponsorTokens_: qaSponsorTokens_,
    qaSponsorIdentity_: qaSponsorIdentity_,
    sponsorMentionedInCopy_: sponsorMentionedInCopy_,
    qaCitiesAreSame_: qaCitiesAreSame_,
    isQaAffixExtension_: isQaAffixExtension_,
    detectSlugTypos_: detectSlugTypos_,
    suggestCleanSlugFromTypo_: suggestCleanSlugFromTypo_,
    evaluateEventQa_: evaluateEventQa_
  };
}

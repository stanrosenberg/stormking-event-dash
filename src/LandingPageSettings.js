/**
 * LandingPageSettings.gs · CODE_VERSION 75 · One place to edit the landing page.
 * CV74: writes are staff-only (isStaffViewer_), see note below.
 *
 * Stan, 2026-10-23: everything a guest sees on an event landing page should be
 * editable from the Dashboard / LP Editor without opening the Config sheet.
 *
 * New Config columns (run setupLandingPageColumns() once to add the headers):
 *   AU (47)  Who It's For         e.g. "Director+ at brands doing $20M+ online"
 *   AV (48)  Registration Status  Open (blank) | Waitlist | Closed
 * Columns this file also writes, through the existing updaters where one exists
 * so their side effects (calendar sync, name cascade, cache refresh) still run:
 *   B  Event Type          L  Event Topic (sub-headline)    M/N Start/End time
 *   E  Date (updateEventDate)          O  Venue (updateEventVenue)
 *   U  City (updateEventCity)          W  External name (updateExternalEventName)
 *   X  Timezone (updateEventTimezone)  Y  Member-led (Yes/No)
 *   Z  Host (updateEventHost)          C  Sponsors (updateEventSponsors)
 *   AS / AT  Brand strip on/off + hide list (LandingBrands.gs)
 * And one Script Property: LP_ABOUT_SKEN (the "About Storm King" block that
 * appears on every landing page).
 *
 * Registration Status behaviour (submitRSVP in Code.gs):
 *   Open      unchanged.
 *   Waitlist  page says "Waitlist open"; every new request is recorded as
 *             Waitlisted and gets the existing waitlist email. Nobody is
 *             auto-confirmed, auto-approve list included. Seat counts are never
 *             shown.
 *   Closed    page hides the form; submitRSVP turns requests away politely
 *             (covers the standalone ?view=rsvp form too).
 */

/**
 * CV74: the writes in this file change public pages, and google.script.run
 * functions can be called by anyone who can load a page from the public
 * deployment. So they run only for a signed-in Storm King address (same rule
 * as approvals: isApprover_ in Approvals.gs). In practice that means using the
 * editor / Dashboard from CONFIG.INTERNAL_DASHBOARD_URL (domain sign-in); the
 * Dashboard now opens the editor there. Public pages are unaffected.
 */
function isStaffViewer_() {
  if (typeof ADMIN_ACTOR_EMAIL_ !== 'undefined' && ADMIN_ACTOR_EMAIL_) return true;  // CV99: HMAC-signed Admin API call
  if (typeof _DASH_API_OK !== 'undefined' && _DASH_API_OK === true) return true;  // CV93: a DashApi.gs call whose key checked out (read-only actions)
  try { var who = getReviewerEmail_(); return !!who && isApprover_(who); } catch (e) { return false; }
}
function requireStaff_() {
  if (!isStaffViewer_()) {
    throw new Error('Open this from the internal Storm King link (sign in with your stormkingconsulting.co account) to make changes.');
  }
}
/**
 * CV76: who is looking at the Dash. The Dash still opens on the public link,
 * but since CV76 every change it makes (and the approval queue, which shows
 * guest emails) needs the internal sign-in link, so the page shows a banner
 * pointing there when this says staff:false.
 */
function getViewerContext() {
  var staff = isStaffViewer_();
  // CV78 UX: the signed-in address picks the "What needs me" view (Stan / Sarah /
  // Events). Only returned to staff; the public link never sees an address.
  return { staff: staff, email: staff ? getReviewerEmail_() : '', internalUrl: getInternalBaseUrl() + '?view=dashboard', test: isTestMode_() };
}

/** URL of the domain-restricted deployment, for links that open editing tools. */
function getInternalBaseUrl() {
  return (CONFIG.INTERNAL_DASHBOARD_URL || getWebAppUrl()).split('?')[0];
}

var LP_COL_AUDIENCE = 47;      // AU
var LP_COL_REG_STATUS = 48;    // AV
var LP_COL_PUBLISH = 49;       // AW  Publish to Website (CV74, WebsiteFeed.gs)
var LP_COL_WEB_BLURB = 50;     // AX  Website Blurb
var LP_COL_WEB_LINK = 51;      // AY  Website Link

/** 'open' | 'waitlist' | 'closed' from whatever is typed in the cell. */
function normalizeRegistrationStatus_(v) {
  var s = String(v || '').trim().toLowerCase();
  if (s.indexOf('wait') === 0) return 'waitlist';
  if (s === 'closed' || s === 'close' || s === 'off' || s === 'no' || s.indexOf('closed') === 0) return 'closed';
  return 'open';
}

function registrationStatusLabel_(s) {
  return s === 'waitlist' ? 'Waitlist' : (s === 'closed' ? 'Closed' : 'Open');
}

/** Raw Config row values for the LP-only columns (AS..AV). */
function readLpSettingCells_(row) {
  var out = { brandsOnLp: '', brandsHide: '', audience: '', registrationStatus: 'open' };
  if (!row) return out;
  var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
  if (!sheet || sheet.getLastColumn() < 45) return out;
  var width = Math.min(4, sheet.getLastColumn() - 44);
  var v = sheet.getRange(row, 45, 1, width).getValues()[0];
  out.brandsOnLp = String(v[0] || '');
  out.brandsHide = String(v[1] || '');
  out.audience = String(v[2] || '');
  out.registrationStatus = normalizeRegistrationStatus_(v[3]);
  return out;
}

/** 'HH:mm' for <input type="time">, from a sheet Date or a "6:30 PM" string. */
function timeForInput_(timeVal) {
  if (!timeVal) return '';
  if (timeVal instanceof Date) return Utilities.formatDate(timeVal, Session.getScriptTimeZone(), 'HH:mm');
  var m = String(timeVal).trim().toUpperCase().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/);
  if (!m) return '';
  var h = parseInt(m[1], 10);
  if (m[3] === 'PM' && h < 12) h += 12;
  if (m[3] === 'AM' && h === 12) h = 0;
  return (h < 10 ? '0' : '') + h + ':' + m[2];
}

/** "18:30" → "6:30 PM" (what gets written back to the sheet). */
function timeFromInput_(hhmm) {
  var m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  var h = parseInt(m[1], 10);
  var ampm = h >= 12 ? 'PM' : 'AM';
  var h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + m[2] + ' ' + ampm;
}

/**
 * Everything the LP Editor's "Page basics", "Social proof" and "About Storm
 * King" cards show. Merged into getLandingEditorData_'s payload.
 */
function getLandingPageSettings_(event) {
  var cells = readLpSettingCells_(event.row);
  // CV78 speed: the brand preview reads the whole guest list and the member
  // survey, so the editor now asks for it separately once that card is on
  // screen (previewLpBrandsForRow) instead of holding up the whole page.
  var preview = null;
  var aboutSken = '';
  try { aboutSken = PropertiesService.getScriptProperties().getProperty('LP_ABOUT_SKEN') || ''; } catch (e2) {}
  var types = Object.keys(CONFIG.DEFAULTS || {});
  if (types.indexOf('Custom') === -1) types.push('Custom');
  return {
    eventTopic:          event.eventTopic || '',
    eventTypes:          types,
    startTimeInput:      timeForInput_(event.startTime),
    endTimeInput:        timeForInput_(event.endTime),
    timezone:            event.timezone || '',
    audience:            cells.audience,
    registrationStatus:  cells.registrationStatus,
    brandsOnLp:          (String(cells.brandsOnLp).trim().toLowerCase() === 'no') ? 'no' : 'yes',
    brandsHide:          cells.brandsHide,
    brandPreview:        preview,
    aboutSken:           aboutSken,
    requiresApprovalRaw: event.requiresApprovalRaw || '',
    // CV74
    brandAllow:          (function () { try { return PropertiesService.getScriptProperties().getProperty('LP_BRAND_ALLOW') || ''; } catch (e) { return ''; } })(),
    publishToWebsite:    !!event.publishToWebsite,
    websiteBlurb:        event.websiteBlurb || '',
    websiteLink:         event.websiteLink || '',
    websiteFeedUrl:      (typeof getWebsiteFeedUrl === 'function') ? getWebsiteFeedUrl() : '',
    slug:                event.slug || '',
    legacyAliases:       event.legacyAliases || '',
    canonicalSlug:       (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : (event.canonicalSlug || '')
  };
}

/**
 * Save any subset of the page's basics from the LP Editor. The client only
 * sends fields that changed, so each existing updater (and its cache refresh /
 * calendar sync) runs only when needed.
 *
 * @param {number} eventRow
 * @param {Object} fields
 * @return {{success: boolean, error?: string, saved?: string[]}}
 */
function saveLandingPageBasics(eventRow, fields) {
  bustEventsCache_();  // CV78 (Perf.gs)
  if (!eventRow || !fields) return { success: false, error: 'Missing event or fields.' };
  if (!isStaffViewer_()) return { success: false, error: 'Open the editor from the internal Storm King link (signed in) to save changes.' };
  var saved = [];
  try {
    var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
    ensureLpColumns_(sheet);  // in case setupLandingPageColumns hasn't been run
    if (!sheet) return { success: false, error: 'Config sheet not found.' };
    var has = function (k) { return Object.prototype.hasOwnProperty.call(fields, k); };
    var str = function (k) { return String(fields[k] == null ? '' : fields[k]).trim(); };

    // Existing updaters first: they carry calendar / cascade side effects.
    if (has('externalEventName')) { updateExternalEventName(eventRow, str('externalEventName')); saved.push('headline'); }
    if (has('sponsors'))          { updateEventSponsors(eventRow, str('sponsors')); saved.push('sponsors'); }
    if (has('host'))              { updateEventHost(eventRow, str('host')); saved.push('host'); }
    if (has('venue'))             { updateEventVenue(eventRow, str('venue')); saved.push('venue'); }
    if (has('city'))              { updateEventCity(eventRow, str('city')); saved.push('city'); }
    if (has('timezone'))          { updateEventTimezone(eventRow, str('timezone')); saved.push('timezone'); }
    if (has('eventDate')) {
      var dr = updateEventDate(eventRow, str('eventDate'));
      if (dr && dr.success === false) return { success: false, error: dr.error || 'Date not saved.' };
      saved.push('date');
    }

    // Plain cells.
    if (has('eventTopic'))   { sheet.getRange(eventRow, 12).setValue(str('eventTopic')); saved.push('sub-headline'); }
    if (has('eventType'))    { sheet.getRange(eventRow, 2).setValue(str('eventType')); saved.push('event type'); }
    if (has('isMemberOnly')) { sheet.getRange(eventRow, 25).setValue(fields.isMemberOnly ? 'Yes' : 'No'); saved.push('member-led'); }
    if (has('audience'))     { sheet.getRange(eventRow, LP_COL_AUDIENCE).setValue(str('audience')); saved.push('who it\'s for'); }
    if (has('registrationStatus')) {
      var rs = normalizeRegistrationStatus_(fields.registrationStatus);
      sheet.getRange(eventRow, LP_COL_REG_STATUS).setValue(rs === 'open' ? '' : registrationStatusLabel_(rs));
      saved.push('registration');
    }
    if (has('brandsOnLp')) {
      sheet.getRange(eventRow, LP_BRANDS_COL_TOGGLE).setValue(String(fields.brandsOnLp).toLowerCase() === 'no' ? 'No' : '');
      saved.push('brand strip');
    }
    if (has('brandsHide')) { sheet.getRange(eventRow, LP_BRANDS_COL_HIDE).setValue(str('brandsHide')); saved.push('hidden brands'); }
    if (has('featuredBrands')) { sheet.getRange(eventRow, LP_BRANDS_COL_FEATURED).setValue(str('featuredBrands')); saved.push('featured brands'); }
    // CV74: global allow list (LandingBrands.gs rule 3 override), all events.
    if (has('brandAllow')) { PropertiesService.getScriptProperties().setProperty('LP_BRAND_ALLOW', str('brandAllow')); saved.push('brand allow list'); }
    // CV74 website publishing
    var webChanged = false;
    if (has('publishToWebsite')) { sheet.getRange(eventRow, LP_COL_PUBLISH).setValue(fields.publishToWebsite ? 'Yes' : ''); saved.push('website'); webChanged = true; }
    if (has('websiteBlurb')) { sheet.getRange(eventRow, LP_COL_WEB_BLURB).setValue(str('websiteBlurb')); saved.push('website blurb'); webChanged = true; }
    if (has('websiteLink')) { sheet.getRange(eventRow, LP_COL_WEB_LINK).setValue(str('websiteLink')); saved.push('website link'); webChanged = true; }

    if ((has('slug') || has('legacyAliases') || has('eventName')) && typeof ensureEventSlugColumns_ === 'function') {
      var currentName = String(sheet.getRange(eventRow, 1).getValue() || '').trim();
      var cells = readEventSlugCells_(sheet, eventRow);
      var nextName = has('eventName') ? str('eventName') : currentName;
      var rawSlug = has('slug') ? str('slug') : cells.slug;
      if (has('slug') && rawSlug && /[^a-z0-9-]/.test(rawSlug)) {
        return { success: false, error: 'Slug can only use lowercase letters, numbers, and hyphens.', saved: saved };
      }
      var nextSlug = rawSlug;
      if (nextSlug && typeof normalizeEventSlug_ === 'function') nextSlug = normalizeEventSlug_(nextSlug);
      if (nextSlug && typeof isValidEventSlug_ === 'function' && !isValidEventSlug_(nextSlug)) {
        return { success: false, error: 'Slug can only use lowercase letters, numbers, and hyphens.', saved: saved };
      }
      var nextAliases = has('legacyAliases') ? str('legacyAliases') : cells.aliases;
      if (typeof preserveLegacyAliasesOnChange_ === 'function') {
        nextAliases = preserveLegacyAliasesOnChange_({
          oldSlug: cells.slug || ((typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_({ eventName: currentName, slug: cells.slug }) : ''),
          newSlug: nextSlug,
          oldName: currentName,
          newName: nextName,
          aliases: nextAliases
        });
      }
      if (typeof findSlugCollision_ === 'function' && typeof getEventsFromConfig_lite_ === 'function') {
        var clash = findSlugCollision_(getEventsFromConfig_lite_(), nextSlug, nextAliases, eventRow);
        if (clash) return { success: false, error: 'That slug or alias is already used by "' + clash.eventName + '".', saved: saved };
      }
      if (has('eventName') && nextName && nextName !== currentName) {
        sheet.getRange(eventRow, 1).setValue(nextName);
        saved.push('event name');
      }
      writeEventSlugCells_(sheet, eventRow, nextSlug, nextAliases);
      saved.push('slug');
    }

    // Times: write M/N, then move the calendar event to match.
    if (has('startTime') || has('endTime')) {
      var start = has('startTime') ? timeFromInput_(fields.startTime) : '';
      var end = has('endTime') ? timeFromInput_(fields.endTime) : '';
      if (has('startTime')) sheet.getRange(eventRow, 13).setValue(start);
      if (has('endTime')) sheet.getRange(eventRow, 14).setValue(end);
      SpreadsheetApp.flush();
      try { updateCalendarEventTimes_(eventRow); } catch (calErr) { Logger.log('Calendar time sync failed: ' + calErr.message); }
      saved.push('times');
    }

    if (has('brandsOnLp') || has('brandsHide') || has('brandAllow') || has('featuredBrands')) { try { clearLpBrandCache(); } catch (cErr) {} }
    // Anything the website card shows invalidates the feed cache.
    if (has('hideVenueUntilConfirmed') || has('rsvpMode') || has('themePreset') || has('accentColor') ||
        has('surfaceColor') || has('eyebrowBadge') || has('ctaLabel') || has('vibeNote') || has('heroImageUrl') ||
        has('perkChips') || has('timelineStops') || has('inTheRoom') || has('galleryImageUrls') ||
        has('showConfirmedBrands')) {
      if (typeof saveEventUxFields_ === 'function') {
        var uxSave = saveEventUxFields_(eventRow, fields);
        if (uxSave && uxSave.success === false) return uxSave;
        saved.push('page design');
      }
    }

    if (webChanged || saved.length) { try { clearWebsiteFeedCache_(); } catch (wErr) {} }
    try { refreshDashboardCache(); } catch (rErr) {}
    return { success: true, saved: saved };
  } catch (e) {
    Logger.log('saveLandingPageBasics error: ' + e.message);
    return { success: false, error: e.message, saved: saved };
  }
}

/**
 * Re-time an event's calendar entry from Config E/M/N. Guests' copies update
 * in place; no notification email goes out (same as updateCalendarEventDate_).
 */
function updateCalendarEventTimes_(eventRow) {
  var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
  var v = sheet.getRange(eventRow, 1, 1, 14).getValues()[0];
  var date = v[4], calEventId = v[8], start = v[12], end = v[13];
  if (!calEventId || !date || !start || !end) return;
  var calendar = getOrCreateCalendar_();
  if (!calendar) return;
  var tz = Session.getScriptTimeZone();
  Calendar.Events.patch({
    start: { dateTime: combineDateTime_(new Date(date), start, tz), timeZone: tz },
    end:   { dateTime: combineDateTime_(new Date(date), end, tz), timeZone: tz }
  }, calendar.getId(), String(calEventId).replace(/@google\.com$/, ''));
}

/** Save the "About Storm King" paragraph shown on every landing page. */
function saveLpAboutSken(text) {
  bustEventsCache_();  // CV78 (Perf.gs)
  if (!isStaffViewer_()) return { success: false, error: 'Open the editor from the internal Storm King link (signed in) to save changes.' };
  var t = String(text || '').trim();
  if (t.length < 40) return { success: false, error: 'That looks too short to replace the network blurb.' };
  PropertiesService.getScriptProperties().setProperty('LP_ABOUT_SKEN', t);
  return { success: true };
}

/** Live preview of the brand strip for the editor, bypassing the 10-minute cache. */
function previewLpBrandsForRow(eventRow, keepPublicCache) {
  requireStaff_();
  var events = getEventsFromConfig_lite_();
  var ev = null;
  for (var i = 0; i < events.length; i++) if (events[i].row === eventRow) { ev = events[i]; break; }
  if (!ev) return { names: [], total: 0 };
  if (!keepPublicCache) { try { clearLpBrandCache(); } catch (e) {} }  // CV78: the first look doesn't need to reset the public page's cache
  return computeLpRsvpBrands_(ev, true); // includes what was left off and why (editor only)
}

/** Quick switch from the Dashboard: Open / Waitlist / Closed. */
function setRegistrationStatus(eventRow, status) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  return saveLandingPageBasics(eventRow, { registrationStatus: status });
}

/**
 * CV78: the venue photo banner (Asana "New Event Dash Requests": venue photo as
 * a sliding banner). Saves the order / removals from the editor. Col AD holds
 * variant A's photos, AM variant B's, pipe-separated; the first is the lead
 * photo and the share image. Uploads append through uploadLpImage (Code.gs).
 */
function saveVenueImages(eventRow, variant, urls) {
  bustEventsCache_();  // CV78 (Perf.gs)
  requireStaff_();
  var col = (variant === 'b') ? 39 : 30; // AM or AD
  var clean = [];
  (urls || []).forEach(function (u) {
    u = String(u || '').trim();
    if (/^https:\/\/[^\s|]+$/i.test(u) && clean.indexOf(u) === -1) clean.push(u);
  });
  clean = clean.slice(0, 8);
  var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
  sheet.getRange(eventRow, col).setValue(clean.join('|'));
  return { success: true, urls: clean };
}

/**
 * CV78 (Asana "Storm Spot Event Needs": ability to change the TinyURL). Makes a
 * new tinyurl.com/{alias} for the event's landing page (variant A or B) and
 * makes it the one "Copy public link" hands out. TinyURL aliases are global, so
 * a taken one is refused rather than silently changed. Earlier short links keep
 * pointing at the page, so nothing already shared breaks.
 */
function setLpShortAlias(eventRow, variant, alias) {
  bustEventsCache_();  // CV78 (Perf.gs)
  requireStaff_();
  alias = String(alias || '').trim();
  if (!/^[a-zA-Z0-9_-]{5,30}$/.test(alias)) return { success: false, error: 'Use 5 to 30 letters, numbers, dashes or underscores.' };
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };
  var props = PropertiesService.getScriptProperties();
  var token = String(props.getProperty('TINYURL_API_TOKEN') || '').trim();
  if (!token) return { success: false, error: 'The TinyURL account isn\'t connected (TINYURL_API_TOKEN).' };
  var v = (variant === 'b') ? 'b' : 'a';
  var slug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : String(event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
  var longUrl = (CONFIG.WEB_APP_URL || '') + '?view=landing&event=' + slug + (v === 'b' ? '&v=b' : '');
  var resp = UrlFetchApp.fetch('https://api.tinyurl.com/create', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'Authorization': 'Bearer ' + token },
    payload: JSON.stringify({ url: longUrl, domain: 'tinyurl.com', alias: alias })
  });
  var code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    Logger.log('setLpShortAlias ' + alias + ' → ' + code + ': ' + resp.getContentText());
    return { success: false, error: code === 422 ? 'tinyurl.com/' + alias + ' is taken. Try another.' : 'TinyURL said no (' + code + '). Try another ending.' };
  }
  var shortUrl = '';
  try { shortUrl = String(JSON.parse(resp.getContentText()).data.tiny_url || ''); } catch (e) {}
  if (shortUrl.indexOf('http') !== 0) return { success: false, error: 'TinyURL returned something unexpected.' };
  // Same cache key getShortenedUrl_ (Code.gs) reads, so every "copy link" now returns this one.
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, longUrl), hex = '';
  for (var i = 0; i < digest.length; i++) { var b = digest[i] & 0xff; hex += (b < 16 ? '0' : '') + b.toString(16); }
  props.setProperty('shortUrl3_' + hex, shortUrl);
  return { success: true, url: shortUrl };
}

/** One-time: add headers + notes for AS..AV if they're blank. */
/**
 * CV77 pre-merge fix: the live Config sheet stops at column AR (44 columns),
 * and Apps Script refuses to read or write past a sheet's last column. Grow
 * it to AZ (52) before touching AS–AZ. Safe to call every time.
 */
function ensureLpColumns_(sheet) {
  var need = 52; // AZ, the last landing page column (LP_BRANDS_COL_FEATURED)
  if (sheet && sheet.getMaxColumns() < need) sheet.insertColumnsAfter(sheet.getMaxColumns(), need - sheet.getMaxColumns());
}

function setupLandingPageColumns() {
  var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
  ensureLpColumns_(sheet);
  var heads = [
    [LP_BRANDS_COL_TOGGLE, 'RSVP Brands on LP', 'Blank or Yes = show who\'s coming on the landing page (needs 3+ approved brands). No = never.'],
    [LP_BRANDS_COL_HIDE, 'Hide Brands on LP', 'Comma-separated company names to leave off this event\'s landing page.'],
    [LP_COL_AUDIENCE, 'Who It\'s For', 'One line shown on the landing page, e.g. "Director+ at brands doing $20M+ online".'],
    [LP_COL_REG_STATUS, 'Registration Status', 'Blank/Open, Waitlist, or Closed. Waitlist records new requests as Waitlisted. Closed hides the form.'],
    [LP_COL_PUBLISH, 'Publish to Website', 'Yes = show this event on stormkingconsulting.co while it is upcoming. Blank = not public.'],
    [LP_COL_WEB_BLURB, 'Website Blurb', 'One or two sentences for the website card. Blank uses the sub-headline.'],
    [LP_COL_WEB_LINK, 'Website Link', 'Optional button link for the website card (e.g. a tinyurl). Blank uses the landing page.'],
    [LP_BRANDS_COL_FEATURED, 'Featured Brands', 'Brands to show after the first three, picked in the LP Editor. Comma-separated.']
  ];
  for (var i = 0; i < heads.length; i++) {
    var cell = sheet.getRange(1, heads[i][0]);
    if (!cell.getValue()) cell.setValue(heads[i][1]);
    cell.setNote(heads[i][2]);
  }
  var rows = Math.max(sheet.getMaxRows() - 1, 1);
  sheet.getRange(2, LP_COL_REG_STATUS, rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Open', 'Waitlist', 'Closed'], true).setAllowInvalid(true).build());
  return 'Added landing page columns AS–AZ.';
}

/**
 * Perf.gs · CODE_VERSION 78 · Short caches for the busiest reads (Stan, 10/29:
 * "performance updates... since that's critical").
 *
 * 1. EVENT LIST. Almost every page and button looks an event up by its slug
 *    (getEventByIdLite_), which used to read the whole Config sheet every time:
 *    each door check-in tap, partner-page save, landing page view. The list is
 *    now kept for 30 seconds (and reused within one request).
 * 2. LANDING PAGE DATA. A landing page view rebuilt everything from the Config
 *    sheet, its Google Doc and the guest list. The finished data is kept for 60
 *    seconds per event and variant, so a link shared in a big Slack channel
 *    doesn't rebuild it for every click.
 *
 * Both are thrown away the moment anything changes them: every Dash and editor
 * save calls bustEventsCache_ (directly, or through refreshDashboardCache).
 * The bust bumps a "generation" number that's part of every key, so all cached
 * copies go stale at once. Anything edited straight in the Config sheet shows
 * within a minute.
 */

var PERF_EVENTS_TTL_ = 600;     // CV78 round 3: 10 min (was 30s); every save still clears it at once
var PERF_LANDING_TTL_ = 1800;   // CV78 round 3: 30 min (was 60s); kept warm by warmLandingPages
var PERF_WARM_AGE_MS_ = 20 * 60 * 1000;   // the warm-up rebuilds anything older than this
var PERF_WARM_DAYS_AHEAD_ = 45;
var _perfEventsMemo = null;

function perfGen_() {
  var cache = CacheService.getScriptCache();
  var g = cache.get('perfGen');
  if (!g) { g = String(Date.now()); cache.put('perfGen', g, 21600); }
  return g;
}

/** Call after any change to the Config sheet or a landing page. */
function bustEventsCache_() {
  _perfEventsMemo = null;
  try { _publicEventsListMemo = null; } catch (e0) {}
  try { CacheService.getScriptCache().put('perfGen', String(Date.now()) + Math.floor(Math.random() * 1000), 21600); } catch (e) {}
}

// Dates don't survive JSON, so they're tagged on the way in and revived on the way out.
function perfPack_(v) {
  if (v instanceof Date) return { __d: v.getTime() };
  if (Array.isArray(v)) return v.map(perfPack_);
  if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = perfPack_(v[k]); }); return o; }
  return v;
}
function perfUnpack_(v) {
  if (v && typeof v === 'object') {
    if (!Array.isArray(v) && typeof v.__d === 'number' && Object.keys(v).length === 1) return new Date(v.__d);
    if (Array.isArray(v)) return v.map(perfUnpack_);
    var o = {}; Object.keys(v).forEach(function (k) { o[k] = perfUnpack_(v[k]); }); return o;
  }
  return v;
}

function perfCacheGet_(key) {
  try { var hit = CacheService.getScriptCache().get(key); return hit ? perfUnpack_(JSON.parse(hit)) : null; } catch (e) { return null; }
}
var PERF_CACHE_MAX_CHARS_ = 95000; // CacheService rejects a value at 100 KB

function perfValueFitsCache_(serialized) {
  return typeof serialized === 'string' && serialized.length > 0 && serialized.length < PERF_CACHE_MAX_CHARS_;
}

function eventSlugKey_(eventName) {
  return String(eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-').substring(0, 80);
}

function eventContentCacheKey_(eventName, gen) {
  return 'evC_' + String(gen || '') + '_' + eventSlugKey_(eventName);
}

function rsvpQuestionsCacheKey_(eventName, gen) {
  return 'evQ_' + String(gen || '') + '_' + eventSlugKey_(eventName);
}

/** True when a cache key was written under a generation that has since been busted. */
function cacheKeyStaleForGeneration_(key, gen) {
  var m = String(key || '').match(/^ev[CQ]_(\d+)_/);
  if (!m) return false;
  return m[1] !== String(gen || '');
}

function perfCachePut_(key, value, ttl) {
  try {
    var s = JSON.stringify(perfPack_(value));
    if (perfValueFitsCache_(s)) CacheService.getScriptCache().put(key, s, ttl);
  } catch (e) {}
}

/** The lite event list, cached. Writers keep using getEventsFromConfig_lite_ directly. */
function eventsLiteCached_() {
  if (_perfEventsMemo) return _perfEventsMemo;
  var key = 'evLite_' + perfGen_();
  var hit = perfCacheGet_(key);
  if (hit && hit.length) { _perfEventsMemo = hit; return hit; }
  var fresh = getEventsFromConfig_lite_();
  perfCachePut_(key, fresh, PERF_EVENTS_TTL_);
  _perfEventsMemo = fresh;
  return fresh;
}

function landingKey_(event, variant) {
  return 'lpData_' + perfGen_() + '_' + String(event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-').substring(0, 120) + '_' + variant;
}

/** Build and cache one landing page's data. Returns it stamped with when and how long it took. */
function buildLandingData_(event, variant) {
  var t0 = Date.now();
  var data = getLandingData_(event, variant);
  if (data) {
    data._perf = { builtAt: Date.now(), buildMs: Date.now() - t0 };
    perfCachePut_(landingKey_(event, variant), data, PERF_LANDING_TTL_);
  }
  return data;
}

/** Landing page data, cached per event and variant. _perf.hit says whether this view was served from cache. */
function landingDataCached_(event, variant) {
  var hit = perfCacheGet_(landingKey_(event, variant));
  if (hit) { hit._perf = hit._perf || {}; hit._perf.hit = true; return hit; }
  var data = buildLandingData_(event, variant);
  if (data) data._perf.hit = false;
  return data;
}

/**
 * 5. WARM LANDING PAGES (CV78 round 3). Every 10 minutes, rebuild the landing
 * page data for events in the next 45 days, so a guest clicking a link gets a
 * ready page instead of waiting for the Config sheet, the Google Doc and the
 * guest list to be read. Skips anything built in the last 20 minutes, so a quiet
 * run costs a few seconds. Install once: installLandingWarmup.
 *
 * Freshness: every Dash / editor save and every approval clears these at once.
 * Edits typed straight into the Config sheet or the LP Google Doc show within
 * about 20 minutes, or immediately after pressing Refresh on the Dash.
 */
function warmLandingPages() {
  var tz = Session.getScriptTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var until = Utilities.formatDate(new Date(Date.now() + PERF_WARM_DAYS_AHEAD_ * 86400000), tz, 'yyyy-MM-dd');
  _perfEventsMemo = null;
  var events = getEventsFromConfig_lite_();
  perfCachePut_('evLite_' + perfGen_(), events, PERF_EVENTS_TTL_);
  var built = 0, skipped = 0, started = Date.now();
  events.forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < today || d > until) return;
    if (Date.now() - started > 4 * 60 * 1000) return;  // stay well inside the 6-minute limit
    var hit = perfCacheGet_(landingKey_(ev, 'a'));
    if (hit && hit._perf && Date.now() - hit._perf.builtAt < PERF_WARM_AGE_MS_) { skipped++; return; }
    try { if (buildLandingData_(ev, 'a')) built++; } catch (e) { Logger.log('warm ' + ev.eventName + ': ' + e.message); }
  });
  return 'Landing pages warmed: ' + built + ' rebuilt, ' + skipped + ' already fresh.';
}

/** Run once from the editor. Replaces any earlier copy. */
function installLandingWarmup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'warmLandingPages') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('warmLandingPages').timeBased().everyMinutes(10).create();
  return warmLandingPages() + ' Runs every 10 minutes from now on.';
}

/**
 * 6. LANDING PAGE TIMING LOG (CV78 round 3). Each landing page view reports how
 * long it took, into an "LP Timing" tab on the Config sheet: whether the data
 * came from the cache, how long building it took, and how long the page took
 * to be ready in the guest's browser. Google's own start-up time before the
 * page arrives can't be seen from inside it, so real waits are a bit longer.
 * Public (guests call it), so it only accepts numbers and stops at 400 rows a day.
 */
var LP_TIMING_SHEET_ = 'LP Timing';
var LP_TIMING_HEADERS_ = ['When', 'Event', 'Variant', 'Data from', 'Data build (ms)', 'Page ready (ms)', 'Fully loaded (ms)', 'Device'];
function logLpTiming(t) {
  try {
    if (!t || typeof t !== 'object') return;
    var cache = CacheService.getScriptCache();
    var dayKey = 'lpTimingN_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
    var n = parseInt(cache.get(dayKey) || '0', 10);
    if (n >= 400) return;
    var num = function (v) { v = Math.round(Number(v)); return isFinite(v) && v >= 0 && v < 600000 ? v : ''; };
    var slug = String(t.event || '').replace(/[^a-z0-9-]/gi, '').substring(0, 120);
    if (!slug) return;
    cache.put(dayKey, String(n + 1), 86400);
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sh = ss.getSheetByName(LP_TIMING_SHEET_);
    if (!sh) {
      sh = ss.insertSheet(LP_TIMING_SHEET_);
      sh.getRange(1, 1, 1, LP_TIMING_HEADERS_.length).setValues([LP_TIMING_HEADERS_]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    sh.appendRow([new Date(), slug, t.variant === 'b' ? 'b' : 'a', t.hit === true ? 'cache' : (t.hit === false ? 'rebuilt' : ''),
      num(t.buildMs), num(t.readyMs), num(t.loadMs), t.mobile ? 'phone' : 'desktop']);
  } catch (e) { Logger.log('logLpTiming: ' + e.message); }
}

/**
 * 3. DASH FIRST PAINT. The Dash used to ship every past event (40+) inside the
 * page before showing anything. Now the page carries the upcoming events in full
 * and only a light line per past event (enough for the "Past Events (N)" bar);
 * the full past list is fetched a moment after the first paint, or as soon as
 * someone opens Past Events (getDashboardData, already cached).
 */
function dashboardFirstPaint_(data) {
  try {
    if (!data || !data.events || !data.events.length) return data;
    var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
    var out = {};
    Object.keys(data).forEach(function (k) { out[k] = data[k]; });
    out.events = data.events.map(function (e) {
      var d = String(e.eventDate || '').substring(0, 10);
      if (!d || d >= today) return e;
      return { row: e.row, eventName: e.eventName, externalEventName: e.externalEventName, eventDate: e.eventDate,
        rsvpCount: e.rsvpCount || 0, rsvpGoal: e.rsvpGoal, targetAttendees: e.targetAttendees, group: e.group, eventType: e.eventType, pastLight: true };
    });
    out.pastLight = true;
    return out;
  } catch (e) { return data; }
}

/**
 * 4. EVENT SETUP IN ONE TRIP. Opening Event Setup used to ask for the RSVP
 * questions, wait, then ask for the generated content. This returns both.
 */
function getEventSetupBundle(eventName) {
  var out = { questions: [], content: null };
  try { out.questions = getRsvpQuestions_(eventName) || []; } catch (e) {}
  try { out.content = getEventContent_(eventName) || null; } catch (e2) {}
  return out;
}

/**
 * 7. FASTER APPROVALS (CV86, Stan 12/4: "speed up the event dash approval pages
 * as much as you can").
 *  - liteEventByRow_: the queue, answers and Face Book checks look the event up
 *    in the cached event list instead of re-reading the whole Config sheet and
 *    the calendar on every click. Falls back to the full read if the cached
 *    copy has no response sheet yet.
 *  - queueDashboardRefresh_: an approval or a new RSVP used to rebuild the whole
 *    Dash (every upcoming response sheet) before answering. Now the short caches
 *    are cleared at once and the rebuild runs about 15 seconds later in the
 *    background. Several decisions in a row share one rebuild.
 *  - The approval summary (chip and list) is cached for 5 minutes per
 *    generation; see getApprovalQueueSummary in Approvals.gs.
 */
var PERF_AQ_SUMMARY_TTL_ = 300;
var _aqBulkMemo = null;   // set by bulkSetRsvpStatus for the length of one bulk call

function liteEventByRow_(row) {
  var n = typeof row === 'string' ? parseInt(row, 10) : Number(row);
  var ev = null;
  try { ev = eventsLiteCached_().filter(function (e) { return e.row === n; })[0] || null; } catch (e) { ev = null; }
  if (!ev || !ev.responseSheetUrl) ev = getEventByRow_(n) || ev;
  return ev;
}

function queueDashboardRefresh_() {
  bustEventsCache_();
  var cache = CacheService.getScriptCache();
  try {
    if (cache.get('dashRefreshQueued')) return;
    cache.put('dashRefreshQueued', '1', 120);
    ScriptApp.newTrigger('runQueuedDashboardRefresh').timeBased().after(15 * 1000).create();
  } catch (e) {
    Logger.log('queueDashboardRefresh_: ' + e.message + ' (rebuilding now instead)');
    try { cache.remove('dashRefreshQueued'); } catch (e2) {}
    try { refreshDashboardCache(); } catch (e3) { Logger.log('refreshDashboardCache: ' + e3.message); }
  }
}

/** One-off trigger target. Deletes its own trigger when done. */
function runQueuedDashboardRefresh(e) {
  try { CacheService.getScriptCache().remove('dashRefreshQueued'); } catch (x) {}
  try { refreshDashboardCache(); } catch (err) { Logger.log('queued Dash refresh: ' + err.message); }
  finally {
    try {
      ScriptApp.getProjectTriggers().forEach(function (t) {
        if (t.getHandlerFunction() !== 'runQueuedDashboardRefresh') return;
        if (e && e.triggerUid && t.getUniqueId() !== e.triggerUid) return;
        ScriptApp.deleteTrigger(t);
      });
    } catch (x2) { Logger.log('trigger cleanup: ' + x2.message); }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    perfValueFitsCache_: perfValueFitsCache_,
    eventContentCacheKey_: eventContentCacheKey_,
    rsvpQuestionsCacheKey_: rsvpQuestionsCacheKey_,
    cacheKeyStaleForGeneration_: cacheKeyStaleForGeneration_,
    PERF_CACHE_MAX_CHARS_: PERF_CACHE_MAX_CHARS_
  };
}

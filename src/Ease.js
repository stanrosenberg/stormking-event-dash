/**
 * Ease.gs · CODE_VERSION 78 · Ease-of-use helpers (Stan, 10/29: "build the
 * speed updates and ease of use items").
 *
 * findGuest(q): the Dash search box. Finds a guest by name, company, title or
 * email across upcoming events and events from the last 60 days, and says
 * which event they asked for and where they stand (approved, waitlisted,
 * checked in...). Staff only, because results carry emails. The guest index
 * is built once and kept for 5 minutes (cleared with every save, like the
 * other Perf.gs caches), so typing doesn't reopen every guest sheet.
 */

var EASE_GUEST_TTL_ = 300;
var EASE_GUEST_DAYS_BACK_ = 60;

function guestIndex_() {
  var key = 'guestIdx_' + perfGen_();
  var hit = perfCacheGet_(key);
  if (hit && hit.length !== undefined) return hit;
  var tz = Session.getScriptTimeZone();
  var since = Utilities.formatDate(new Date(Date.now() - EASE_GUEST_DAYS_BACK_ * 86400000), tz, 'yyyy-MM-dd');
  var idx = [];
  eventsLiteCached_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!ev.responseSheetUrl || (d && d < since)) return;
    try {
      var id = extractSheetId_(ev.responseSheetUrl);
      if (!id) return;
      var data = SpreadsheetApp.openById(id).getSheets()[0].getDataRange().getValues();
      if (data.length < 2) return;
      var c = checkinCols_(data[0]);
      var st = statusColIndexFromHeaders_(data[0]);
      var title = ev.externalEventName || ev.eventName;
      for (var i = 1; i < data.length; i++) {
        var r = data[i];
        var name = c.first >= 0 ? (String(r[c.first] || '') + ' ' + (c.last >= 0 ? String(r[c.last] || '') : '')).trim() : (c.name >= 0 ? String(r[c.name] || '').trim() : '');
        var email = c.email >= 0 ? String(r[c.email] || '').trim() : '';
        if (!name && !email) continue;
        idx.push({
          n: name, e: email,
          c: c.org >= 0 ? String(r[c.org] || '').trim() : '',
          t: c.title >= 0 ? String(r[c.title] || '').trim().substring(0, 80) : '',
          s: st >= 0 ? (String(r[st] || '').trim() || 'Approved') : 'Approved',
          ci: c.checked >= 0 && !!r[c.checked],
          row: ev.row, ev: title, d: d
        });
      }
    } catch (err) { Logger.log('guestIndex_ ' + ev.eventName + ': ' + err.message); }
  });
  perfCachePut_(key, idx, EASE_GUEST_TTL_);  // skipped automatically if it's over the cache's size cap
  return idx;
}

/** Dash search (staff). Up to 20 matches, newest event first. */
function findGuest(q) {
  requireStaff_();
  q = String(q || '').trim().toLowerCase();
  if (q.length < 2) return { success: true, results: [] };
  var words = q.split(/\s+/);
  var out = guestIndex_().filter(function (g) {
    var hay = (g.n + ' ' + g.e + ' ' + g.c + ' ' + g.t).toLowerCase();
    return words.every(function (w) { return hay.indexOf(w) !== -1; });
  });
  out.sort(function (a, b) { return String(b.d).localeCompare(String(a.d)); });
  var hist = function () { return ''; };
  try { if (typeof guestHistoryMap_ === 'function') hist = guestHistoryMap_(); } catch (he) {}  // 11/7: Workflow.gs
  return {
    success: true,
    total: out.length,
    results: out.slice(0, 20).map(function (g) {
      return { name: g.n, email: g.e, company: g.c, title: g.t, status: g.ci ? 'Checked in' : g.s, eventRow: g.row, eventTitle: g.ev, eventDate: g.d, history: g.e ? hist(g.e) : '' };
    })
  };
}

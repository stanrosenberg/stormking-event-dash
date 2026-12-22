/**
 * Digest.gs · CODE_VERSION 78 · One short Slack post a morning (Stan, 11/7 and
 * 11/11: "simplify all the alerts... don't include events more than 14 days
 * from today").
 *
 * Routine Event Dash notes wait on a "Slack Digest" tab and go out as ONE post,
 * one short block per event, when the daily Event Automation run finishes
 * (~9am). Only events within 14 days of today (before or after) are included;
 * notes about anything further out are dropped, not saved for later. A few
 * notes that aren't about one event (website, partners) go under "Also".
 *
 * Posted straight away instead, because someone should act within the hour:
 * new RSVP requests and approvals, anything on hold, a partner asking for help,
 * and the roundtable wrap-up.
 *
 * Call slackEventNote_(ev, 'Short line.', type) for an event, slackNote_('Line.')
 * for anything else. Lines are one sentence, no emoji, at most one link.
 * Off switch: turnOffSlackDigest posts every note straight away (still filtered).
 *
 * CV79 (Notify.gs): each note has an alert type, and the Alerts panel on the Dash
 * decides per type: morning post, right away, or off, plus who owns it (their
 * @mention goes on the line once their Slack member ID is saved). The window
 * (14 days) is a setting. No morning post on Saturday or Sunday unless turned
 * on; Monday's post covers the weekend and adds a short "Next 2 weeks" overview.
 */

var DIGEST_SHEET_ = 'Slack Digest';
var DIGEST_HEADERS_ = ['At', 'Event', 'Line', 'Sent At', 'Event Date', 'Type'];
var DIGEST_WINDOW_DAYS_ = 14;  // default; the Alerts panel can change it (Notify.gs)

function slackDigestOn_() {
  return PropertiesService.getScriptProperties().getProperty('SLACK_DIGEST') !== 'off';
}
function turnOffSlackDigest() { PropertiesService.getScriptProperties().setProperty('SLACK_DIGEST', 'off'); return 'Event Dash notes post to Slack straight away again.'; }
function turnOnSlackDigest() { PropertiesService.getScriptProperties().deleteProperty('SLACK_DIGEST'); return 'Routine Event Dash notes now go out as one Slack post each morning.'; }

function digestSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(DIGEST_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(DIGEST_SHEET_);
    sh.getRange(1, 1, 1, DIGEST_HEADERS_.length).setValues([DIGEST_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < DIGEST_HEADERS_.length) {
    sh.getRange(1, 1, 1, DIGEST_HEADERS_.length).setValues([DIGEST_HEADERS_]).setFontWeight('bold');
  }
  return sh;
}

/** Days from today to an event date (negative = past), or null. */
function digestDays_(dateStr) {
  var d = String(dateStr || '').substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  var t = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var u = function (s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); };
  return Math.round((u(d) - u(t)) / 86400000);
}
function digestInWindow_(dateStr) {
  var n = digestDays_(dateStr);
  var w = DIGEST_WINDOW_DAYS_;
  try { w = notifySettings_().windowDays; } catch (e) {}
  return n !== null && Math.abs(n) <= w;
}

/** A note about one event. Dropped when the event is more than 14 days away. */
function slackEventNote_(ev, line, type) {
  if (!ev) return slackNote_({ text: line, type: type });
  if (!digestInWindow_(ev.eventDate)) return;
  slackNote_({ event: ev.externalEventName || ev.eventName, date: String(ev.eventDate || '').substring(0, 10), text: line, type: type });
}

/**
 * Queue a note. message: 'text' | { text } | { event, date, text }.
 * Old-style text with a *bold title* is matched to its event by name.
 */
function slackNote_(message) {
  var m = typeof message === 'string' ? { text: message } : (message || {});
  var text = String(m.text || '').replace(/^:[a-z0-9_+-]+:\s*/i, '').trim();
  if (!text) return;
  var event = m.event || '', date = m.date || '';
  if (!event) {
    var b = text.match(/^\*([^*]{2,120})\*:?\s*/);
    if (b) {
      var ev = digestFindEvent_(b[1]);
      if (ev) { event = b[1]; date = String(ev.eventDate || '').substring(0, 10); text = text.substring(b[0].length); }
    }
  }
  if (date && !digestInWindow_(date)) return;           // more than 14 days away: leave it out
  text = text.charAt(0).toUpperCase() + text.slice(1);
  var type = String(m.type || '');
  var mode = 'morning';
  try { if (type) mode = notifyType_(type).slack; } catch (te) {}
  if (mode === 'off') return;                            // turned off in the Alerts panel
  var mention = '';
  try { mention = type ? notifyMention_(type) : ''; } catch (me) {}
  if (mode === 'now' || !slackDigestOn_()) return slackPost_({ text: (event ? '*' + event + '*: ' : '') + text + (mention ? ' ' + mention : '') }, { thread: true });
  try { digestSheet_().appendRow([new Date(), event || 'Also', text.substring(0, 900), '', date, type]); }
  catch (e) { postSlack_({ text: (event ? '*' + event + '*: ' : '') + text }); }  // couldn't queue it: don't lose it
}

function digestFindEvent_(title) {
  var t = String(title || '').toLowerCase().trim();
  try {
    return getEventsFromConfig_lite_().filter(function (e) {
      return String(e.externalEventName || '').toLowerCase().trim() === t || String(e.eventName || '').toLowerCase().trim() === t;
    })[0] || null;
  } catch (e) { return null; }
}

function digestDateLabel_(dateStr) {
  var n = digestDays_(dateStr);
  if (n === null) return '';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  var p = dateStr.split('-');
  var nice = Utilities.formatDate(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)), 'UTC', 'EEE, MMM d');
  return n > 0 ? nice + ' (in ' + n + ' days)' : nice + ' (' + Math.abs(n) + ' days ago)';
}

/** Saturday or Sunday and weekend posts are off: the notes wait for Monday. */
function digestWeekendHold_() {
  var dow = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'u'));  // 1 = Mon … 7 = Sun
  var on = false;
  try { on = notifySettings_().weekendPosts; } catch (e) {}
  return (dow === 6 || dow === 7) && !on;
}

/**
 * Build the morning post from what's waiting. Returns { text, rows, count }
 * (text '' when nothing is in the window). Nothing is posted or marked here.
 * opts.monday: add the "Next 2 weeks" overview (Mondays, or the preview).
 */
function buildSlackDigest_(opts) {
  opts = opts || {};
  var sh = digestSheet_();
  var rows = sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, DIGEST_HEADERS_.length).getValues();
  var waiting = [], groups = {}, order = [], dates = {};
  rows.forEach(function (r, i) {
    if (r[3]) return;
    waiting.push(i + 2);
    var ev = String(r[1] || 'Also'), date = String(r[4] || '');
    if (date && !digestInWindow_(date)) return;           // drifted out of the window while waiting
    var line = String(r[2]), type = String(r[5] || '');
    if (type) {
      try { if (notifyType_(type).slack === 'off') return; var men = notifyMention_(type); if (men) line += ' ' + men; } catch (te) {}
    }
    if (!groups[ev]) { groups[ev] = []; order.push(ev); dates[ev] = date; }
    if (groups[ev].indexOf(line) === -1) groups[ev].push(line);
  });
  var overview = opts.monday ? digestOverview_() : '';
  if (!order.length && !overview) return { text: '', rows: waiting, count: 0 };
  // Soonest event first; past events after upcoming ones; "Also" last.
  order.sort(function (a, b) {
    if (a === 'Also') return 1; if (b === 'Also') return -1;
    var da = digestDays_(dates[a]), db = digestDays_(dates[b]);
    da = da === null ? 99 : (da < 0 ? 50 - da : da); db = db === null ? 99 : (db < 0 ? 50 - db : db);
    return da - db;
  });
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'EEE, MMM d');
  var blocks = order.map(function (ev) {
    var when = ev === 'Also' ? '' : digestDateLabel_(dates[ev]);
    return '*' + ev + '*' + (when ? '  ·  ' + when : '') + '\n' + groups[ev].map(function (l) { return '• ' + l; }).join('\n');
  });
  if (overview) blocks.push(overview);
  var text = '*Event Dash · ' + today + '*\n\n' + blocks.join('\n\n') + '\n\n<' + getInternalDashboardUrl_() + '|Open the Dash>';
  return { text: text.substring(0, 39000), rows: waiting, count: order.reduce(function (n, ev) { return n + groups[ev].length; }, 0) };
}

/** Monday: one line per event in the next 14 days (date, how full, what's next). */
function digestOverview_() {
  var evs = [];
  try { evs = (getDashboardData().events || []); } catch (e) { return ''; }
  var lines = evs.filter(function (e) { var n = digestDays_(e.eventDate); return n !== null && n >= 0 && n <= 14; })
    .sort(function (a, b) { return String(a.eventDate).localeCompare(String(b.eventDate)); })
    .map(function (e) {
      var p = String(e.eventDate).substring(0, 10).split('-');
      var nice = Utilities.formatDate(new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)), 'UTC', 'EEE, MMM d');
      var full = (e.rsvpCount || 0) + ' of ' + (e.targetAttendees || e.rsvpGoal || '?') + ' approved';
      var next = digestNextStep_(e);
      return '• ' + nice + ' · ' + (e.externalEventName || e.eventName) + ' · ' + full + (e.pendingCount ? ', ' + e.pendingCount + ' waiting' : '') + (next ? ' · next: ' + next : '');
    });
  return lines.length ? '*Next 2 weeks*\n' + lines.join('\n') : '';
}

/** Same schedule as the Dash card's "Next:" line. */
function digestNextStep_(e) {
  var days = digestDays_(e.eventDate);
  var steps = [[14, '2-week check'], [7, 'week-out note and 1-week check'], [2, 'sponsor guest brief'], [1, 'day-before reminder'], [0, 'event day']];
  if (!String(e.sponsors || '').trim()) steps = steps.filter(function (s) { return s[0] !== 2; });
  var s = steps.filter(function (x) { return x[0] <= days; })[0];
  return s ? s[1] : '';
}

/** Post everything waiting as one message. Returns how many notes went out. */
function flushSlackDigest_(opts) {
  opts = opts || {};
  if (!opts.force && digestWeekendHold_()) return 0;     // Monday's post covers the weekend
  var dow = Number(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'u'));
  var monday = false;
  try { monday = dow === 1 && notifySettings_().mondayOverview; } catch (e) {}
  var props = PropertiesService.getScriptProperties();
  var dayKey = 'DIGEST_OVERVIEW_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
  if (monday && props.getProperty(dayKey)) monday = false;  // overview once per Monday
  var d = buildSlackDigest_({ monday: monday });
  var sh = digestSheet_(), now = new Date();
  var markSent = function () { d.rows.forEach(function (rowNum) { sh.getRange(rowNum, 4).setValue(now); }); };
  if (!d.text) { markSent(); return 0; }
  slackPost_({ text: d.text }, { saveTs: true });
  markSent();
  if (monday) { try { Object.keys(props.getProperties()).forEach(function (k) { if (/^DIGEST_OVERVIEW_/.test(k)) props.deleteProperty(k); }); props.setProperty(dayKey, '1'); } catch (pe) {} }
  if (sh.getLastRow() > 600) { try { sh.deleteRows(2, Math.min(300, sh.getLastRow() - 300)); } catch (de) {} }  // keep the tab small
  return d.rows.length;
}

/** Staff (Alerts panel): what the next morning post will say, without posting it. */
function getSlackDigestPreview() {
  requireStaff_();
  var tz = Session.getScriptTimeZone();
  var tomorrowDow = Number(Utilities.formatDate(new Date(Date.now() + 86400000), tz, 'u'));
  var nextIsMonday = tomorrowDow === 1 || tomorrowDow === 6 || tomorrowDow === 7;  // Fri/Sat/Sun preview the Monday post
  var d = buildSlackDigest_({ monday: notifySettings_().mondayOverview && (nextIsMonday || Number(Utilities.formatDate(new Date(), tz, 'u')) === 1) });
  return { success: true, text: d.text || 'Nothing waiting. If nothing new comes in, there is no post tomorrow.', count: d.count,
           weekendHold: digestWeekendHold_() };
}

/** Hourly safety net (from sweepEventFollowUps): if the morning run didn't happen, don't let notes sit more than a day. */
function flushStaleSlackDigest_() {
  var sh = digestSheet_();
  if (sh.getLastRow() < 2) return 0;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
  var oldest = null;
  rows.forEach(function (r) { if (!r[3] && r[0] instanceof Date && (!oldest || r[0] < oldest)) oldest = r[0]; });
  if (digestWeekendHold_()) return 0;
  return oldest && Date.now() - oldest.getTime() > 26 * 3600000 ? flushSlackDigest_() : 0;
}

/** Run from the editor to see it now. */
function sendSlackDigestNow() { return flushSlackDigest_({ force: true }) + ' note(s) posted.'; }

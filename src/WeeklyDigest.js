/**
 * WeeklyDigest.gs · CODE_VERSION 78 · Weekly RSVP update (Asana "New Event Dash Requests").
 *
 * Every Monday morning, one message per week to Slack and by email to the
 * team: for each upcoming event, new requests in the last 7 days, approved
 * against target, pending and waitlisted, days to go, and a "needs a push"
 * flag when an event within two weeks is under 60% of its target.
 * Names and emails are left out; the counts are the point.
 *
 * Set up once from the editor: installWeeklyRsvpDigest (Mondays ~8am, script
 * time zone). Run sendWeeklyRsvpDigest by hand to see it right away.
 * Who gets the email: Script Property DIGEST_EMAILS (comma-separated),
 * defaulting to Stan and Kristen. In a test copy (TEST_MODE) Slack is skipped
 * and the email goes to the tester, like every other email.
 */

function digestRecipients_() {
  var p = PropertiesService.getScriptProperties().getProperty('DIGEST_EMAILS');
  return (p || [CONFIG.CONFIRMATION_FROM_EMAIL, CONFIG.CONFIRMATION_CONTACT_EMAIL].join(','))
    .split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s; });
}

/** One upcoming event's numbers. */
function digestEventLine_(ev, since) {
  var out = { title: ev.externalEventName || ev.eventName, date: ev.eventDate, target: Number(ev.targetAttendees) || 0,
    newThisWeek: 0, approved: 0, pending: 0, waitlisted: 0, published: !!ev.responseSheetUrl };
  var sheet = openResponseSheet_(ev);
  if (!sheet) return out;
  var c = countRsvpsByStatus_(sheet);
  out.approved = c.attending; out.pending = c.pending; out.waitlisted = c.waitlisted;
  var last = sheet.getLastRow();
  if (last > 1) {
    sheet.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) {
      var t = r[0] instanceof Date ? r[0] : new Date(r[0]);
      if (!isNaN(t) && t >= since) out.newThisWeek++;
    });
  }
  return out;
}

function buildWeeklyDigest_() {
  var tz = Session.getScriptTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var since = new Date(Date.now() - 7 * 86400000);
  var lines = getEventsFromConfig_lite_()
    .filter(function (ev) { return ev.eventDate && String(ev.eventDate).substring(0, 10) >= today; })
    .sort(function (a, b) { return String(a.eventDate).localeCompare(String(b.eventDate)); })
    .map(function (ev) {
      var l = digestEventLine_(ev, since);
      var d = new Date(String(ev.eventDate).substring(0, 10) + 'T12:00:00');
      l.days = Math.round((d.getTime() - new Date(today + 'T12:00:00').getTime()) / 86400000);
      l.dateLabel = Utilities.formatDate(d, tz, 'EEE MMM d');
      l.push = l.published && l.target > 0 && l.days <= 14 && l.approved < 0.6 * l.target;
      return l;
    });
  return { lines: lines, weekOf: Utilities.formatDate(new Date(), tz, 'MMMM d') };
}

function digestText_(dg, forSlack) {
  var b = function (s) { return forSlack ? '*' + s + '*' : s; };
  if (!dg.lines.length) return 'Weekly RSVP update (' + dg.weekOf + '): no upcoming events on the Dash.';
  var out = [b('Weekly RSVP update · week of ' + dg.weekOf)];
  dg.lines.forEach(function (l) {
    if (!l.published) { out.push('', b(l.title) + ' · ' + l.dateLabel + ' · RSVP form not published yet'); return; }
    out.push('', (l.push ? (forSlack ? ':warning: ' : '! ') : '') + b(l.title) + ' · ' + l.dateLabel + ' (' + (l.days === 0 ? 'today' : l.days + ' day' + (l.days === 1 ? '' : 's')) + ')');
    var parts = ['+' + l.newThisWeek + ' new this week', l.approved + (l.target ? ' of ' + l.target : '') + ' approved'];
    if (l.pending) parts.push(l.pending + ' pending');
    if (l.waitlisted) parts.push(l.waitlisted + ' waitlisted');
    out.push('    ' + parts.join(' · ') + (l.push ? ' · needs a push' : ''));
  });
  var url = '';
  try { url = getInternalDashboardUrl_(); } catch (e) {}
  if (url) out.push('', (forSlack ? '<' + url + '|Open the Event Dash>' : 'Event Dash: ' + url));
  return out.join('\n');
}

/** Trigger target (and runnable by hand). */
function sendWeeklyRsvpDigest() {
  var dg = buildWeeklyDigest_();
  try { postSlack_({ text: digestText_(dg, true) }); } catch (e) { Logger.log('Digest Slack failed: ' + e.message); }
  var subject = 'Weekly RSVP update · ' + dg.weekOf;
  var body = digestText_(dg, false);
  digestRecipients_().forEach(function (to) { sendStormKingEmail_(to, subject, body); });
  return body;
}

/** Run once from the editor. Replaces any earlier copy of the trigger. */
function installWeeklyRsvpDigest() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendWeeklyRsvpDigest') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendWeeklyRsvpDigest').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  return 'Weekly RSVP update scheduled for Monday mornings (~8am ' + Session.getScriptTimeZone() + ').';
}

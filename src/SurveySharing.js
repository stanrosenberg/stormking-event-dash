/**
 * SurveySharing.gs · CODE_VERSION 78 · Post-event surveys open to anyone
 * (Stan, 11/6: "any post-event surveys have the right sharing settings so anyone
 * can access the survey as a responder, even if not a member of the Storm King
 * team").
 *
 * Forms made by a stormkingconsulting.co account default to "only people in
 * Storm King can respond", which turns guests away at a Google sign-in. For each
 * event's post-event survey this:
 *   1. turns off "Restrict to users in Storm King" (setRequireLogin false),
 *   2. publishes the form if Google's newer publish setting has it unpublished,
 *   3. sets link sharing to "anyone with the link" as a viewer (for a form that
 *      means they can respond; it doesn't open the editor or the responses),
 *   4. reports any form that isn't accepting responses (left as it is, in case
 *      it was closed on purpose).
 *
 * Runs on its own for every new survey, and in the daily automation run for
 * events from 60 days ago to 30 days ahead. Run sweepSurveySharing from the
 * editor to check every survey at once (it posts a summary to Slack).
 */

/** The post-event survey Form for an event, or null. */
function postSurveyFormFor_(ev) {
  var content = {};
  try { content = getEventContent_(ev.eventName) || {}; } catch (e) {}
  var m = String(content._postSurveyEditUrl || '').match(/\/forms\/d\/([a-zA-Z0-9_-]+)/);
  if (m && m[1] !== 'e') { try { return FormApp.openById(m[1]); } catch (e1) {} }
  try {
    var sheet = surveySheetFor_(ev);
    var formUrl = sheet ? sheet.getParent().getFormUrl() : '';
    if (formUrl) return FormApp.openByUrl(formUrl);
  } catch (e2) {}
  return null;
}

/** Fix one form. Returns { changed: [..], problems: [..] }. */
function openSurveyToEveryone_(form) {
  var changed = [], problems = [];
  try {
    if (form.requiresLogin()) { form.setRequireLogin(false); changed.push('no Storm King sign-in needed'); }
  } catch (e) { problems.push('couldn\'t change the sign-in setting (' + e.message + ')'); }
  try {
    if (typeof form.isPublished === 'function' && !form.isPublished()) { form.setPublished(true); changed.push('published'); }
  } catch (e2) { problems.push('couldn\'t publish (' + e2.message + ')'); }
  try {
    var f = DriveApp.getFileById(form.getId());
    var access = f.getSharingAccess();
    if (access !== DriveApp.Access.ANYONE_WITH_LINK && access !== DriveApp.Access.ANYONE) {
      f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      changed.push('anyone with the link can respond');
    }
  } catch (e3) { problems.push('couldn\'t change link sharing (' + e3.message + ')'); }
  try { if (!form.isAcceptingResponses()) problems.push('not accepting responses (left closed)'); } catch (e4) {}
  return { changed: changed, problems: problems };
}

/** Sweep surveys for events in a window (days relative to today). */
function sweepSurveySharing_(daysBack, daysAhead) {
  var tz = Session.getScriptTimeZone();
  var from = Utilities.formatDate(new Date(Date.now() - daysBack * 86400000), tz, 'yyyy-MM-dd');
  var to = Utilities.formatDate(new Date(Date.now() + daysAhead * 86400000), tz, 'yyyy-MM-dd');
  var out = { checked: 0, fixed: [], problems: [], noSurvey: 0, problemEvents: [] };  // CV82: problemEvents for the 14-day Slack note (EventAutomation.gs)
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < from || d > to) return;
    var title = ev.externalEventName || ev.eventName;
    var form = null;
    try { form = postSurveyFormFor_(ev); } catch (e) {}
    if (!form) { out.noSurvey++; return; }
    out.checked++;
    var r = openSurveyToEveryone_(form);
    if (r.changed.length) out.fixed.push(title + ': ' + r.changed.join(', '));
    if (r.problems.length) {
      out.problems.push(title + ': ' + r.problems.join('; '));
      // CV82: one Slack note per event, only for events within 14 days of today.
      var dd = Math.round((new Date(d + 'T12:00:00') - new Date()) / 86400000);
      var pk = 'SURVEY_PROBLEM_NOTED_' + String(ev.eventName || title).toLowerCase().replace(/[^a-z0-9]/g, '-');
      var pp = PropertiesService.getScriptProperties();
      if (Math.abs(dd) <= 14 && !pp.getProperty(pk)) { out.problemEvents.push({ ev: ev, title: title }); pp.setProperty(pk, String(new Date())); }
    }
  });
  return out;
}

/** Run from the editor: every survey from the last year and the next 60 days. */
function sweepSurveySharing() {
  var r = sweepSurveySharing_(365, 60);
  var msg = 'Post-event surveys checked: ' + r.checked + '. Fixed ' + r.fixed.length + ', problems ' + r.problems.length + '.' +
    (r.fixed.length ? '\nFixed:\n- ' + r.fixed.join('\n- ') : '') + (r.problems.length ? '\nNeeds a look:\n- ' + r.problems.join('\n- ') : '');
  Logger.log(msg);
  if (r.fixed.length || r.problems.length) { try { slackNote_({ text: ':clipboard: ' + msg }); } catch (e) {} }
  return msg;
}

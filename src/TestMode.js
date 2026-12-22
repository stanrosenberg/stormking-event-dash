/**
 * TestMode.gs · CODE_VERSION 76 · A safe test copy of the Event Dash (Stan, 2026-10-23).
 *
 * Until now every change was tried against live events. This file lets a COPY
 * of the Apps Script project run against its own copy of the Config sheet, its
 * own calendar and its own deployment, with no code edits, so new versions can
 * be clicked through before the live deployments are updated.
 *
 * In the test copy (Script Property TEST_MODE = true):
 *   - every email the Dash would send goes to TEST_EMAIL_TO instead, with the
 *     real recipient in the subject ("[TEST to jane@brand.com] …")
 *   - Slack posts are skipped (and the copy has no webhook anyway)
 *   - calendar invites go to a "Storm King Events (TEST)" calendar
 *   - the Dash shows a TEST COPY banner
 * The overrides themselves are applied at the bottom of Config.gs.
 *
 * ONE-TIME SETUP (about 10 minutes)
 *   1. In the live project: Overview (ⓘ) → Make a copy. Open the copy.
 *   2. In the copy, run setupTestCopy from the Run menu and approve access.
 *      It copies the Config spreadsheet WITHOUT its event rows (so nothing can
 *      touch a live guest list), creates the TEST calendar and sets the
 *      properties above. It refuses to run in the live project.
 *   3. In the copy: Deploy → New deployment → Web app, Execute as: Me,
 *      Who has access: Anyone within stormkingconsulting.co. Copy its URL.
 *   4. Project Settings → Script Properties: add WEB_APP_URL_OVERRIDE and
 *      INTERNAL_DASHBOARD_URL_OVERRIDE, both set to that URL.
 *   5. Open that URL with ?view=dashboard, add a test event, and test.
 *
 * EACH NEW VERSION: paste the new files into the copy (not the live project),
 * Deploy → Manage deployments → edit → New version, click through, then paste
 * the same files into the live project.
 *
 * The copy has no time triggers (copies don't carry them), so the 10-minute
 * approval sweep and daily jobs only run there if you add them.
 */

var LIVE_SCRIPT_ID_ = '1uByoY9VCIcFDJa9xBaT16j-BpyTXPQDz8jraVXaNo3rnBiXFKoEP_r28';
var LIVE_CONFIG_SHEET_ID_ = '1x4phsMc8cOWi_mdFdJZDy-4K2GliHIt-XZ9TAUzFz24';

function isTestMode_() {
  try { return PropertiesService.getScriptProperties().getProperty('TEST_MODE') === 'true'; }
  catch (e) { return false; }
}

/** In test mode, send to the tester and keep the real recipient in the subject. */
function testModeRoute_(to, subject) {
  if (!isTestMode_()) return { to: to, subject: subject };
  var tester = PropertiesService.getScriptProperties().getProperty('TEST_EMAIL_TO') || Session.getEffectiveUser().getEmail();
  Logger.log('TEST_MODE: email for ' + to + ' sent to ' + tester);
  return { to: tester, subject: '[TEST to ' + to + '] ' + subject };
}

/** Run once inside the COPIED project. Never in the live one. */
function setupTestCopy() {
  if (ScriptApp.getScriptId() === LIVE_SCRIPT_ID_) {
    throw new Error('This is the live project. Make a copy first (Overview → Make a copy) and run setupTestCopy there.');
  }
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('CONFIG_SHEET_ID_OVERRIDE')) {
    return 'Already set up. Test Config sheet: https://docs.google.com/spreadsheets/d/' + props.getProperty('CONFIG_SHEET_ID_OVERRIDE');
  }

  // 1. Config spreadsheet copy, with the event rows removed so no test click
  //    can reach a live response sheet, calendar entry or landing page.
  var copy = DriveApp.getFileById(LIVE_CONFIG_SHEET_ID_).makeCopy('Storm King Event Config (TEST)');
  var ss = SpreadsheetApp.openById(copy.getId());
  var cfg = ss.getSheetByName('Config');
  if (cfg && cfg.getLastRow() > 1) cfg.deleteRows(2, cfg.getLastRow() - 1);

  // 2. Separate calendar.
  var cals = CalendarApp.getCalendarsByName('Storm King Events (TEST)');
  var cal = cals.length ? cals[0] : CalendarApp.createCalendar('Storm King Events (TEST)', {
    summary: 'Storm King Events (TEST)', timeZone: Session.getScriptTimeZone()
  });

  // 3. Properties. Slack stays off: the copy has no SLACK_WEBHOOK_URL.
  var me = Session.getEffectiveUser().getEmail();
  props.setProperties({
    TEST_MODE: 'true',
    TEST_EMAIL_TO: me,
    CONFIG_SHEET_ID_OVERRIDE: copy.getId(),
    CALENDAR_ID_OVERRIDE: cal.getId()
  });
  props.deleteProperty('SLACK_WEBHOOK_URL');

  var msg = 'Test copy ready.\n' +
    'Test Config sheet: ' + ss.getUrl() + '\n' +
    'Test emails go to: ' + me + '\n' +
    'Next: Deploy → New deployment (Web app, Execute as Me, Anyone within stormkingconsulting.co), then add ' +
    'WEB_APP_URL_OVERRIDE and INTERNAL_DASHBOARD_URL_OVERRIDE in Project Settings → Script Properties.';
  Logger.log(msg);
  return msg;
}

/** Quick check of which mode a project is in (run from the editor). */
function checkTestMode() {
  var p = PropertiesService.getScriptProperties().getProperties();
  var lines = [
    'Script: ' + (ScriptApp.getScriptId() === LIVE_SCRIPT_ID_ ? 'LIVE project' : 'copy'),
    'TEST_MODE: ' + (p.TEST_MODE || 'off'),
    'Config sheet: ' + CONFIG.CONFIG_SHEET_ID + (CONFIG.CONFIG_SHEET_ID === LIVE_CONFIG_SHEET_ID_ ? ' (LIVE)' : ' (test)'),
    'Web app URL: ' + CONFIG.WEB_APP_URL,
    'Emails go to: ' + (p.TEST_MODE === 'true' ? (p.TEST_EMAIL_TO || 'you') : 'real recipients'),
    'Slack: ' + (p.TEST_MODE === 'true' || !p.SLACK_WEBHOOK_URL ? 'off' : 'on')
  ];
  if (p.TEST_MODE === 'true' && CONFIG.CONFIG_SHEET_ID === LIVE_CONFIG_SHEET_ID_) {
    lines.push('WARNING: test mode is on but this still points at the LIVE Config sheet. Run setupTestCopy.');
  }
  Logger.log(lines.join('\n'));
  return lines.join('\n');
}

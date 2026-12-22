/**
 * Notify.gs · CODE_VERSION 79 · One place to set what each alert does (Stan,
 * 11/11: "better configure the notifications on the main view and maybe make
 * them something you can see or hide").
 *
 * ALERT TYPES. Every alert the Dash raises has a type (below). For each type,
 * the Alerts panel on the Dash sets:
 *   - On the Dash: shows in What needs me or not (only types that appear there)
 *   - Slack: Morning post | Right away | Off
 *   - Owner: Stan | Sarah | Kristen | Everyone. Drives the Mine filter on the
 *     Dash and the @mention in Slack (once the owner's Slack member ID is set).
 * Plus: how many days around today count (14), whether the morning post goes
 * out on weekends (no: Monday's post covers the weekend), the Monday overview of
 * the next two weeks, and threading same-day posts under the morning post
 * (needs SLACK_BOT_TOKEN and SLACK_CHANNEL_ID; the webhook can't thread).
 *
 * WHAT NEEDS ME STATE. Done and Snooze apply to everyone; Hide applies only to
 * the person who clicks it. Everything hidden, snoozed or done stays findable
 * under "Hidden" on the Dash and can be brought back. Kept 60 days.
 */

var NOTIFY_TYPES_ = [
  // key, label, on Dash? (null = never shown on the Dash), Slack default, owner default
  { key: 'today',      label: 'Event day',                                   dash: true,  slack: 'morning', owner: 'events' },
  { key: 'approve',    label: 'New RSVP requests to approve',                dash: true,  slack: 'now',     owner: 'events' },
  { key: 'decisions',  label: 'Approvals, waitlist and cancellations',       dash: null,  slack: 'now',     owner: 'events' },
  { key: 'behind',     label: 'Behind on RSVPs',                             dash: true,  slack: 'morning', owner: 'events' },
  { key: 'rsvpform',   label: 'RSVP form not published (requests are being turned away)', dash: true, slack: 'now', owner: 'events' },  // CV84
  { key: 'reminders',  label: 'Guest reminders (sent, in Drafts, on hold)',  dash: null,  slack: 'morning', owner: 'events' },
  { key: 'dayof',      label: 'Name tags and run sheet',                     dash: null,  slack: 'morning', owner: 'events' },
  { key: 'attendance', label: 'Mark who came',                               dash: true,  slack: 'now',     owner: 'events' },
  { key: 'roundtable', label: 'Roundtable wrap-up and thank-you',            dash: null,  slack: 'now',     owner: 'stan' },
  { key: 'emails',     label: 'Thank-you and missed-you drafts',             dash: true,  slack: 'morning', owner: 'stan' },
  { key: 'followups',  label: 'Follow-ups and sponsor intro requests',       dash: true,  slack: 'morning', owner: 'stan' },
  { key: 'members',    label: 'New members',                                 dash: true,  slack: 'morning', owner: 'sarah' },
  { key: 'invoice',    label: 'Final invoice',                               dash: true,  slack: 'off',     owner: 'stan' },
  { key: 'survey',     label: 'Post-event survey problems',                  dash: null,  slack: 'morning', owner: 'events' },
  { key: 'linkedin',   label: 'LinkedIn post draft',                         dash: null,  slack: 'morning', owner: 'stan' },
  { key: 'sponsor',    label: 'Sponsor check-ins and partner intros',        dash: null,  slack: 'morning', owner: 'stan' },
  { key: 'partnerhelp',label: 'A partner asks for help following up',        dash: null,  slack: 'now',     owner: 'stan' },
  { key: 'website',    label: 'Website',                                     dash: true,  slack: 'morning', owner: 'stan' }
];
var NOTIFY_PEOPLE_ = { stan: 'Stan', sarah: 'Sarah', events: 'Kristen' };
var NOTIFY_PROP_ = 'NOTIFY_SETTINGS';
var NEEDS_STATE_PROP_ = 'NEEDS_STATE';
var _notifyMemo = null;

function notifyDefaults_() {
  var types = {};
  NOTIFY_TYPES_.forEach(function (t) { types[t.key] = { dash: t.dash !== false, slack: t.slack, owner: t.owner }; });
  var people = {};
  Object.keys(NOTIFY_PEOPLE_).forEach(function (k) { people[k] = { name: NOTIFY_PEOPLE_[k], slackId: '' }; });
  return { windowDays: 14, weekendPosts: false, mondayOverview: true, threadNow: true, types: types, people: people };
}

/** Saved settings laid over the defaults, so a new type always has a value. */
function notifySettings_() {
  if (_notifyMemo) return _notifyMemo;
  var s = notifyDefaults_(), saved = {};
  try { saved = JSON.parse(PropertiesService.getScriptProperties().getProperty(NOTIFY_PROP_) || '{}') || {}; } catch (e) {}
  ['windowDays', 'weekendPosts', 'mondayOverview', 'threadNow'].forEach(function (k) { if (saved[k] !== undefined) s[k] = saved[k]; });
  Object.keys(saved.types || {}).forEach(function (k) { if (s.types[k]) Object.keys(saved.types[k]).forEach(function (f) { s.types[k][f] = saved.types[k][f]; }); });
  Object.keys(saved.people || {}).forEach(function (k) { if (s.people[k]) Object.keys(saved.people[k]).forEach(function (f) { s.people[k][f] = saved.people[k][f]; }); });
  s.windowDays = Math.max(3, Math.min(60, Number(s.windowDays) || 14));
  _notifyMemo = s;
  return s;
}

function notifyType_(key) {
  var s = notifySettings_();
  return s.types[key] || { dash: true, slack: 'morning', owner: 'all' };
}

/** "<@U123>" for the type's owner, or '' when no Slack ID is set. */
function notifyMention_(key) {
  var t = notifyType_(key), p = notifySettings_().people[t.owner];
  var id = p && String(p.slackId || '').trim();
  return /^[UW][A-Z0-9]{6,}$/.test(id) ? '<@' + id + '>' : '';
}

/** Staff (Alerts panel). */
function getNotifySettings() {
  requireStaff_();
  var props = PropertiesService.getScriptProperties();
  return { success: true, settings: notifySettings_(),
    types: NOTIFY_TYPES_.map(function (t) { return { key: t.key, label: t.label, onDash: t.dash !== null }; }),
    owners: [['stan', notifySettings_().people.stan.name], ['sarah', notifySettings_().people.sarah.name], ['events', notifySettings_().people.events.name], ['all', 'Everyone']],
    canThread: !!(props.getProperty('SLACK_BOT_TOKEN') && props.getProperty('SLACK_CHANNEL_ID')) };
}

/** Staff (Alerts panel): save. Only known keys and values are kept. */
function saveNotifySettings(input) {
  requireStaff_();
  input = input || {};
  var out = { types: {}, people: {} };
  out.windowDays = Math.max(3, Math.min(60, Math.round(Number(input.windowDays) || 14)));
  out.weekendPosts = !!input.weekendPosts;
  out.mondayOverview = input.mondayOverview !== false;
  out.threadNow = input.threadNow !== false;
  NOTIFY_TYPES_.forEach(function (t) {
    var v = (input.types || {})[t.key] || {};
    out.types[t.key] = {
      dash: t.dash === null ? false : v.dash !== false,
      slack: ['morning', 'now', 'off'].indexOf(v.slack) !== -1 ? v.slack : t.slack,
      owner: ['stan', 'sarah', 'events', 'all'].indexOf(v.owner) !== -1 ? v.owner : t.owner
    };
  });
  Object.keys(NOTIFY_PEOPLE_).forEach(function (k) {
    var p = (input.people || {})[k] || {};
    out.people[k] = { name: String(p.name || NOTIFY_PEOPLE_[k]).trim().substring(0, 30) || NOTIFY_PEOPLE_[k],
                      slackId: (String(p.slackId || '').trim().toUpperCase().match(/^[UW][A-Z0-9]{6,}$/) || [''])[0] };
  });
  PropertiesService.getScriptProperties().setProperty(NOTIFY_PROP_, JSON.stringify(out));
  _notifyMemo = null;
  try { CacheService.getScriptCache().remove('needsMe_' + perfGen_()); } catch (e) {}
  return getNotifySettings();
}

// ───────────────────────── Posting to Slack ─────────────────────────

/** Bot posting is on when both keys are saved (saveApiKeys). Lets same-day posts thread. */
function slackBot_() {
  var p = PropertiesService.getScriptProperties();
  var token = p.getProperty('SLACK_BOT_TOKEN'), channel = p.getProperty('SLACK_CHANNEL_ID');
  return token && channel ? { token: token, channel: channel } : null;
}

function digestTsKey_() {
  return 'DIGEST_TS_' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd');
}

/**
 * Post a message. opts.thread: reply under today's morning post when the bot is
 * set up and threading is on. opts.saveTs: remember this post as today's
 * morning post. Falls back to the webhook (postSlack_) otherwise.
 */
function slackPost_(payload, opts) {
  opts = opts || {};
  var bot = slackBot_();
  if (!bot || isTestMode_()) return postSlack_(payload);
  var props = PropertiesService.getScriptProperties();
  var body = { channel: bot.channel, text: payload.text || '', unfurl_links: false };
  if (payload.blocks) body.blocks = payload.blocks;
  if (opts.thread && notifySettings_().threadNow) { var ts = props.getProperty(digestTsKey_()); if (ts) body.thread_ts = ts; }
  try {
    var res = UrlFetchApp.fetch('https://slack.com/api/chat.postMessage', {
      method: 'post', contentType: 'application/json; charset=utf-8', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + bot.token }, payload: JSON.stringify(body)
    });
    var data = JSON.parse(res.getContentText() || '{}');
    if (!data.ok) { Logger.log('Slack bot: ' + data.error + ', using the webhook'); return postSlack_(payload); }
    if (opts.saveTs) {
      // Clear yesterday's and keep today's, so the properties don't pile up.
      Object.keys(props.getProperties()).forEach(function (k) { if (/^DIGEST_TS_/.test(k) && k !== digestTsKey_()) props.deleteProperty(k); });
      props.setProperty(digestTsKey_(), data.ts);
    }
    return true;
  } catch (e) { Logger.log('Slack bot: ' + e.message); return postSlack_(payload); }
}

/**
 * An alert that would post straight away. Follows the type's setting: Off drops
 * it, Morning post queues `line` (or the text) for tomorrow's post, Right away
 * posts it (in today's thread when threading is on) with the owner's @mention.
 * opts: { ev, line }.
 */
function slackNow_(type, payload, opts) {
  opts = opts || {};
  var mode = notifyType_(type).slack;
  if (mode === 'off') return false;
  if (opts.ev && !digestInWindow_(opts.ev.eventDate)) return false;
  if (mode === 'morning') {
    var line = opts.line || String(payload.text || '').replace(/^\*[^*]+\*:?\s*/, '');
    if (opts.ev) slackEventNote_(opts.ev, line, type); else slackNote_({ text: line, type: type });
    return true;
  }
  var mention = notifyMention_(type);
  if (mention) {
    payload = JSON.parse(JSON.stringify(payload));
    payload.text = String(payload.text || '') + ' ' + mention;
    if (payload.blocks) payload.blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: 'For ' + mention }] });
  }
  return slackPost_(payload, { thread: true });
}

// ───────────────────────── What needs me: Done / Snooze / Hide ─────────────────────────

function needsState_() {
  var s = {};
  try { s = JSON.parse(PropertiesService.getScriptProperties().getProperty(NEEDS_STATE_PROP_) || '{}') || {}; } catch (e) {}
  s.done = s.done || {}; s.snooze = s.snooze || {}; s.hidden = s.hidden || {};
  return s;
}

function saveNeedsState_(s) {
  var cutoff = Date.now() - 60 * 86400000;
  ['done', 'snooze'].forEach(function (k) { Object.keys(s[k]).forEach(function (key) { if (!(s[k][key].at > cutoff)) delete s[k][key]; }); });
  Object.keys(s.hidden).forEach(function (who) {
    Object.keys(s.hidden[who]).forEach(function (key) { if (!(s.hidden[who][key] > cutoff)) delete s.hidden[who][key]; });
    if (!Object.keys(s.hidden[who]).length) delete s.hidden[who];
  });
  var json = JSON.stringify(s);
  if (json.length > 8500) {  // a property holds 9 KB: drop the oldest done items first
    var keys = Object.keys(s.done).sort(function (a, b) { return s.done[a].at - s.done[b].at; });
    while (json.length > 8500 && keys.length) { delete s.done[keys.shift()]; json = JSON.stringify(s); }
  }
  PropertiesService.getScriptProperties().setProperty(NEEDS_STATE_PROP_, json);
}

/** What the viewer should see: done/snoozed for everyone, hidden for them. */
function needsViewState_() {
  var s = needsState_(), me = String(getReviewerEmail_() || '').toLowerCase();
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var snooze = {};
  Object.keys(s.snooze).forEach(function (k) { if (s.snooze[k].until > today) snooze[k] = s.snooze[k]; });
  var set = notifySettings_();
  var dash = {}, owners = {};
  Object.keys(set.types).forEach(function (k) { dash[k] = set.types[k].dash; owners[k] = set.types[k].owner; });
  return { done: s.done, snooze: snooze, hidden: s.hidden[me] || {}, me: me, windowDays: set.windowDays, dash: dash, owners: owners,
           names: { stan: set.people.stan.name, sarah: set.people.sarah.name, events: set.people.events.name } };
}

/**
 * Staff (What needs me): action = done | snooze | hide | restore.
 * until = 'yyyy-MM-dd' for snooze (default tomorrow).
 */
function setNeedsItem(key, action, until) {
  requireStaff_();
  key = String(key || '').substring(0, 160);
  if (!key) return { success: false, error: 'No item.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(5000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var s = needsState_(), me = String(getReviewerEmail_() || '').toLowerCase(), by = reviewerDisplayName_(me);
    var tz = Session.getScriptTimeZone();
    if (action === 'done') s.done[key] = { at: Date.now(), by: by };
    else if (action === 'snooze') {
      var u = /^\d{4}-\d{2}-\d{2}$/.test(String(until || '')) ? until : Utilities.formatDate(new Date(Date.now() + 86400000), tz, 'yyyy-MM-dd');
      s.snooze[key] = { at: Date.now(), by: by, until: u };
    } else if (action === 'hide') { s.hidden[me] = s.hidden[me] || {}; s.hidden[me][key] = Date.now(); }
    else if (action === 'restore') { delete s.done[key]; delete s.snooze[key]; if (s.hidden[me]) delete s.hidden[me][key]; }
    else return { success: false, error: 'Unknown action.' };
    saveNeedsState_(s);
  } finally { lock.releaseLock(); }
  return { success: true, state: needsViewState_() };
}

// ───────────────────────── Dash button use (step 3) ─────────────────────────

var USAGE_PROP_ = 'DASH_USAGE';

/** Staff (Dash): add a batch of button clicks { name: count }. Kept per month, 3 months. */
function logDashClicks(counts) {
  if (!isStaffViewer_()) return { success: false };
  var month = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM');
  var lock = LockService.getScriptLock();
  try { lock.waitLock(3000); } catch (e) { return { success: false }; }
  try {
    var props = PropertiesService.getScriptProperties(), u = {};
    try { u = JSON.parse(props.getProperty(USAGE_PROP_) || '{}') || {}; } catch (e2) {}
    u[month] = u[month] || {};
    Object.keys(counts || {}).slice(0, 60).forEach(function (k) {
      var name = String(k).replace(/[^\w .&'/-]/g, '').substring(0, 40);
      if (name) u[month][name] = (u[month][name] || 0) + Math.max(0, Math.min(500, Number(counts[k]) || 0));
    });
    Object.keys(u).sort().slice(0, -3).forEach(function (m) { delete u[m]; });
    var json = JSON.stringify(u);
    if (json.length < 8800) props.setProperty(USAGE_PROP_, json);
  } finally { lock.releaseLock(); }
  return { success: true };
}

/** Staff (Alerts panel): button clicks over the last 3 months, most used first. */
function getDashUsage() {
  requireStaff_();
  var u = {};
  try { u = JSON.parse(PropertiesService.getScriptProperties().getProperty(USAGE_PROP_) || '{}') || {}; } catch (e) {}
  var total = {};
  Object.keys(u).forEach(function (m) { Object.keys(u[m]).forEach(function (k) { total[k] = (total[k] || 0) + u[m][k]; }); });
  var since = Object.keys(u).sort()[0] || '';
  return { success: true, since: since, rows: Object.keys(total).map(function (k) { return { name: k, count: total[k] }; }).sort(function (a, b) { return b.count - a.count; }) };
}

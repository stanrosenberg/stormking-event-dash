/**
 * Checklist.gs · CODE_VERSION 78 · The post-event checklist on the recap
 * (Stan, 10/29). Mirrors the after-the-event tasks in the Asana dinner project
 * template. Items the Dash can see tick themselves; the rest are ticked by
 * hand and saved per event (Script Property CHECKLIST_{slug}).
 */

var CHECKLIST_ITEMS_ = [
  { key: 'attendance', label: 'Attendance recorded', how: 'Door check-in, or Fix attendance below' },
  { key: 'drafts',     label: 'Thank-you and missed-you emails drafted', how: 'Made at 8am the morning after; send them from Gmail' },
  { key: 'sent',       label: 'Thank-you and missed-you emails sent', how: 'Tick once you\'ve sent them', manual: true },
  { key: 'survey',     label: 'Post-event survey responses coming in', how: 'Counts responses to the event\'s survey' },
  { key: 'photos',     label: 'Photos shared with partners', how: 'Photos & files below' },
  { key: 'partners',   label: 'Partner follow-up links sent', how: 'Partner follow-up below' },
  { key: 'followups',  label: 'Every follow-up request is in Asana', how: 'Follow-up requests below' },
  { key: 'members',    label: 'New members sent to Sarah', how: 'Not in the network yet below' },
  { key: 'intros',     label: 'Intros made to the sponsor(s)', how: 'Tick when done', manual: true },
  { key: 'linkedin',   label: 'LinkedIn post published', how: 'Draft is under LinkedIn post below; tick once it\'s up', manual: true },
  { key: 'review',     label: 'Success review scheduled with the sponsor', how: 'Tick when it\'s on the calendar', manual: true },
  { key: 'invoice',    label: 'Final invoice sent', how: 'Tick when sent', manual: true }
];

function checklistTicks_(slug) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('CHECKLIST_' + slug) || '{}') || {}; } catch (e) { return {}; }
}

/** R is the recap being built (Recap.gs getSponsorRecap). */
function postEventChecklist_(slug, R) {
  var props = PropertiesService.getScriptProperties();
  var ticks = checklistTicks_(slug);
  var fu = R.followUps || {};
  var assets = (R.assets && R.assets.items) || [];
  var auto = {
    attendance: !!R.attendanceRecorded,
    drafts: !!(props.getProperty('MORNING_AFTER_' + slug) && String(props.getProperty('MORNING_AFTER_' + slug)).indexOf('gave up') !== 0) ||
      !!props.getProperty('POSTEVENT_DRAFTED_' + slug + '_missedYou') || !!props.getProperty('POSTEVENT_DRAFTED_' + slug + '_thankYouDinner') || !!props.getProperty('POSTEVENT_DRAFTED_' + slug + '_thankYouRoundtable'),
    survey: (fu.responses || 0) > 0,
    photos: assets.some(function (a) { return a.share && a.kind !== 'link'; }),
    partners: (R.partnerLinks || []).some(function (l) { return !l.off; }),
    followups: !(fu.waiting || []).length &&
      !(R.partnerFeedback || []).some(function (f) { return f.needsHelp === 'Yes' && !f.asanaUrl; }) &&
      !(fu.intros || []).some(function (x) { return !x.asanaUrl; }),
    members: !!props.getProperty('NEWMEMBERS_DONE_' + slug)
  };
  var detail = {
    survey: (fu.responses || 0) + ' response' + (fu.responses === 1 ? '' : 's'),
    photos: assets.filter(function (a) { return a.share; }).length + ' shared',
    partners: (function (n) { return n + ' link' + (n === 1 ? '' : 's'); })((R.partnerLinks || []).filter(function (l) { return !l.off; }).length)
  };
  return CHECKLIST_ITEMS_.map(function (it) {
    var done = it.manual ? !!ticks[it.key] : (!!auto[it.key] || !!ticks[it.key]);
    return { key: it.key, label: it.label, how: it.how, manual: !!it.manual, done: done, auto: !it.manual && !!auto[it.key], detail: detail[it.key] || '' };
  });
}

/** Staff: tick or untick an item by hand. Returns the fresh recap. */
function setChecklistItem(eventId, key, done) {
  requireStaff_();
  var ok = CHECKLIST_ITEMS_.some(function (it) { return it.key === key; });
  if (!ok) return { success: false, error: 'Unknown item.' };
  var ticks = checklistTicks_(eventId);
  if (done) ticks[key] = new Date().toISOString(); else delete ticks[key];
  PropertiesService.getScriptProperties().setProperty('CHECKLIST_' + eventId, JSON.stringify(ticks));
  try { CacheService.getScriptCache().remove('ckst_' + eventId); } catch (ce) {}
  if (done) { try { var sev = getEventByIdLite_(eventId); if (sev && typeof syncEventAsana_ === 'function') syncEventAsana_(sev); } catch (ae) { Logger.log('Asana sync: ' + ae.message); } }  // 11/7: tick the matching Asana task too
  return { success: true, checklist: postEventChecklist_(eventId, getSponsorRecapLight_(eventId)) };
}

/** Enough of the recap for the checklist, without the slow parts. */
function getSponsorRecapLight_(eventId) {
  var R = buildRecap_(eventId);
  if (!R || !R.success) return {};
  var slug = checkinSlug_(R.event.internalName);
  try { R.partnerFeedback = listPartnerFeedback_(slug); } catch (e) { R.partnerFeedback = []; }
  try { R.partnerLinks = listPartnerRecapLinks_(slug); } catch (e2) { R.partnerLinks = []; }
  try { R.assets = listEventAssets_(slug, false); } catch (e3) { R.assets = { items: [] }; }
  try { R.followUps = surveyFollowUpsData_(slug); } catch (e4) { R.followUps = {}; }
  return R;
}

/**
 * CV78: "What needs me" on the Dash. The after-the-event items for events in
 * the last 7 days (who still needs checking in, drafts waiting to be sent,
 * follow-up requests not in Asana, checklist progress). Pending approvals and
 * today's events come from the Dash's own data. Cached 5 minutes. Staff only.
 */
function getNeedsMe() {
  requireStaff_();
  var cache = CacheService.getScriptCache(), key = 'needsMe_' + perfGen_();
  var hit = cache.get(key);
  if (hit) { var h = JSON.parse(hit); try { h.state = needsViewState_(); } catch (se) {} return h; }  // CV79: Done/Snooze/Hide are never cached
  var tz = Session.getScriptTimeZone();
  var today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var win = 14; try { win = notifySettings_().windowDays; } catch (we) {}
  var weekAgo = Utilities.formatDate(new Date(Date.now() - win * 86400000), tz, 'yyyy-MM-dd');  // 11/11: the last 14 days (Alerts panel setting)
  var items = [];
  eventsLiteCached_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < weekAgo || d >= today || !ev.responseSheetUrl) return;
    var slug = checkinSlug_(ev.eventName);
    var title = ev.externalEventName || ev.eventName;
    try {
      var R = getSponsorRecapLight_(slug);
      if (!R.success) return;
      if (!R.attendanceRecorded) { items.push({ kind: 'attendance', roles: ['events'], row: ev.row, slugOf: ev.eventName, title: title, text: 'Mark who came' }); return; }
      var list = postEventChecklist_(slug, R);
      var get = function (k) { return list.filter(function (i) { return i.key === k; })[0] || {}; };
      if (get('drafts').done && !get('sent').done) items.push({ kind: 'drafts', roles: ['stan'], row: ev.row, slugOf: ev.eventName, title: title, text: 'Send the thank-you and missed-you drafts (Gmail)' });
      var fu = R.followUps || {};
      var waiting = (fu.waiting || []).length + (R.partnerFeedback || []).filter(function (f) { return f.needsHelp === 'Yes' && !f.asanaUrl; }).length + (fu.intros || []).filter(function (x) { return !x.asanaUrl; }).length;
      if (waiting) items.push({ kind: 'followups', roles: ['stan'], row: ev.row, slugOf: ev.eventName, title: title, text: waiting + ' follow-up' + (waiting === 1 ? '' : 's') + ' not in Asana yet' });
      // CV78 UX: role-specific steps, so Sarah and Stan each see their own.
      if (get('members').key && !get('members').done) items.push({ kind: 'members', roles: ['sarah'], row: ev.row, slugOf: ev.eventName, title: title, text: 'New members to add' });
      if (get('invoice').key && !get('invoice').done) items.push({ kind: 'invoice', roles: ['stan'], row: ev.row, slugOf: ev.eventName, title: title, text: 'Send the final invoice' });
      // 11/11: overall checklist progress is on the Past events rows now, not in this list.
    } catch (e) { Logger.log('getNeedsMe ' + title + ': ' + e.message); }
  });
  items.forEach(function (i) { i.key = (i.kind === 'drafts' ? 'emails' : i.kind) + '|' + checkinSlug_(String(i.slugOf || i.title)) + (i.kind === 'followups' ? '|' + parseInt(i.text, 10) : ''); });  // a new follow-up brings it back
  // CV87: sponsor slot alerts (High/Medium) from the 2027 Event Interest Tracker (SponsorUpdates.gs).
  try { if (typeof sponsorSlotNeeds_ === 'function') items = items.concat(sponsorSlotNeeds_()); } catch (sle) { Logger.log('getNeedsMe slots: ' + sle.message); }
  var out = { success: true, items: items };
  try { cache.put(key, JSON.stringify(out), 300); } catch (e2) {}
  try { out.state = needsViewState_(); } catch (se2) {}
  return out;
}

/** Staff (Dash, past events): after-the-event checklist progress for up to 10 events. { status: { row: { done, total } } }. Cached 30 min. */
function getChecklistStatus(rows) {
  requireStaff_();
  var cache = CacheService.getScriptCache(), out = {};
  var events = getEventsFromConfig_lite_();
  (rows || []).slice(0, 10).forEach(function (row) {
    var ev = events.filter(function (e) { return e.row === Number(row); })[0];
    if (!ev) return;
    var slug = checkinSlug_(ev.eventName), key = 'ckst_' + slug;
    var hit = cache.get(key);
    if (hit) { out[row] = JSON.parse(hit); return; }
    try {
      var items = postEventChecklist_(slug, getSponsorRecapLight_(slug));
      out[row] = { done: items.filter(function (i) { return i.done; }).length, total: items.length };
      cache.put(key, JSON.stringify(out[row]), 1800);
    } catch (e) { Logger.log('getChecklistStatus ' + slug + ': ' + e.message); }
  });
  return { success: true, status: out };
}

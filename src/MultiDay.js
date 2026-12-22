/**
 * MultiDay.gs · CODE_VERSION 94 · Multi-day events (Stan, 12/17: Talk Shop
 * Cabana at Shoptalk 2027, Mon 3/22 and Tue 3/23).
 *
 * An event becomes multi-day when it has two or more rows on the "Event Days"
 * tab of the Config sheet (edited from Event setup > Details > Event days).
 * Approved defaults (Dec 2026):
 *   - guests pick one day or both ("Which days will you join?" on the form,
 *     added automatically, never stored with the RSVP questions)
 *   - capacity and waitlist per day: an auto-approved guest whose day is full
 *     goes on that day's waitlist ("Waitlisted Days" column); if every day they
 *     picked is full, the whole request is Waitlisted
 *   - one calendar invite per day, same venue. Day 1 reuses the event's
 *     existing invite when its date matches; the others are created on first use
 *   - per-day check-in on the door page (today's guests only)
 *   - reminders and the recap stay once per event (unchanged)
 *
 * Event Days columns: A Event Name | B Day # | C Date (yyyy-mm-dd) | D Label |
 *   E Start | F End | G Capacity | H Calendar Event ID
 */

var MD_SHEET = 'Event Days';
var MD_DAYS_LABEL = 'Which days will you join?';
var MD_WAITLIST_COL = 'Waitlisted Days';
var _mdMemo = {};

function mdSheet_(create) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(MD_SHEET);
  if (!sh && create) {
    sh = ss.insertSheet(MD_SHEET);
    sh.getRange(1, 1, 1, 8).setValues([['Event Name', 'Day #', 'Date', 'Label', 'Start', 'End', 'Capacity', 'Calendar Event ID']])
      .setFontWeight('bold').setBackground('#f1f5f9');
    sh.getRange('C:F').setNumberFormat('@');
    sh.setColumnWidth(1, 260);
  }
  return sh;
}

function mdCellDate_(v) {
  var tz = Session.getScriptTimeZone();
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var s = String(v || '').trim();
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  var d = s ? new Date(s) : null;
  return d && !isNaN(d) ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : '';
}

function mdCellTime_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'h:mm a');
  return String(v || '').trim();
}

function mdDateObj_(ymd) {
  var p = String(ymd || '').split('-');
  return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
}

function mdDefaultLabel_(ymd) {
  return Utilities.formatDate(mdDateObj_(ymd), Session.getScriptTimeZone(), 'EEE M/d');
}

/** The event's days, sorted by date. [] for a one-day event. */
function mdGetDays_(eventName, fresh) {
  var key = String(eventName || '');
  if (!key) return [];
  if (!fresh && _mdMemo[key]) return _mdMemo[key];
  var sh = mdSheet_(false);
  var days = [];
  if (sh && sh.getLastRow() > 1) {
    var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]).trim() !== key) continue;
      var date = mdCellDate_(vals[i][2]);
      if (!date) continue;
      days.push({
        row: i + 2,
        date: date,
        label: String(vals[i][3] || '').trim() || mdDefaultLabel_(date),
        start: mdCellTime_(vals[i][4]),
        end: mdCellTime_(vals[i][5]),
        capacity: parseInt(vals[i][6], 10) || 0,
        calEventId: String(vals[i][7] || '').trim()
      });
    }
  }
  days.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  _mdMemo[key] = days;
  return days;
}

function mdIsMultiDay_(event) {
  return !!(event && event.eventName && mdGetDays_(event.eventName).length > 1);
}

function mdTimeText_(event, d) {
  var s = d.start || formatTimeForDisplay_(event.startTime);
  var e = d.end || formatTimeForDisplay_(event.endTime);
  return s && e ? s + ' \u2013 ' + e : (s || '');
}

/** Day objects the answer names. Empty answer: all days when allIfEmpty. */
function mdParseDays_(days, value, allIfEmpty) {
  var raw = String(value || '').trim();
  if (!raw) return allIfEmpty ? days.slice() : [];
  var parts = raw.toLowerCase().split(/\s*[,;\n]\s*/);
  var out = days.filter(function (d) { return parts.indexOf(d.label.toLowerCase()) > -1; });
  return out.length || !allIfEmpty ? out : days.slice();
}

function mdColIndex_(headers, label) {
  var want = String(label).toLowerCase();
  for (var i = 0; i < headers.length; i++) if (String(headers[i] || '').trim().toLowerCase() === want) return i;
  return -1;
}

/** Per-day counts from a response sheet's values. null for one-day events. */
function mdDayCountsFromValues_(event, values, excludeRow) {
  var days = mdGetDays_(event.eventName);
  if (days.length < 2) return null;
  var counts = days.map(function (d) { return { label: d.label, date: d.date, capacity: d.capacity, approved: 0, pending: 0, waitlisted: 0 }; });
  if (!values || values.length < 2) return counts;
  var h = values[0];
  var sIdx = statusColIndexFromHeaders_(h), dIdx = mdColIndex_(h, MD_DAYS_LABEL), wIdx = mdColIndex_(h, MD_WAITLIST_COL);
  for (var r = 1; r < values.length; r++) {
    if (excludeRow && r + 1 === excludeRow) continue;
    var st = (sIdx >= 0 ? String(values[r][sIdx] || '').trim().toLowerCase() : '') || 'approved';
    if (st !== 'approved' && st !== 'pending' && st !== 'waitlisted') continue;
    var picked = mdParseDays_(days, dIdx >= 0 ? values[r][dIdx] : '', true);
    var wl = mdParseDays_(days, wIdx >= 0 ? values[r][wIdx] : '', false);
    picked.forEach(function (d) {
      var c = counts[days.indexOf(d)];
      if (st === 'waitlisted' || wl.indexOf(d) > -1) c.waitlisted++;
      else if (st === 'approved') c.approved++;
      else c.pending++;
    });
  }
  return counts;
}

function mdDayCounts_(event) {
  var sheet = openResponseSheet_(event);
  return mdDayCountsFromValues_(event, sheet ? sheet.getDataRange().getValues() : null);
}

/**
 * submitRSVP hook, before the status is written. Only an Approved request is
 * checked (a human decides pending ones, with the per-day counts in the queue).
 */
function mdApplyCapacityOnSubmit_(event, sheet, rowNum, status) {
  if (status !== RSVP_STATUS.APPROVED || !mdIsMultiDay_(event)) return status;
  var days = mdGetDays_(event.eventName);
  var values = sheet.getDataRange().getValues();
  var dIdx = mdColIndex_(values[0], MD_DAYS_LABEL);
  var picked = mdParseDays_(days, dIdx >= 0 ? values[rowNum - 1][dIdx] : '', true);
  var counts = mdDayCountsFromValues_(event, values, rowNum);
  var full = picked.filter(function (d) { var c = counts[days.indexOf(d)]; return d.capacity > 0 && c.approved >= d.capacity; });
  if (!full.length) return status;
  if (full.length === picked.length) return RSVP_STATUS.WAITLISTED;
  var f = {};
  f[MD_WAITLIST_COL] = full.map(function (d) { return d.label; }).join(', ');
  setResponseFields_(sheet, rowNum, f);
  return status;
}

/** { confirmed: [day], waitlisted: [day] } for the guest's newest row. */
function mdGuestDays_(event, email) {
  var days = mdGetDays_(event.eventName);
  var out = { confirmed: days.slice(), waitlisted: [] };
  var sheet = openResponseSheet_(event);
  if (!sheet || !email) return out;
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return out;
  var idx = buildResponseHeaderIndex_(values[0]);
  var dIdx = mdColIndex_(values[0], MD_DAYS_LABEL), wIdx = mdColIndex_(values[0], MD_WAITLIST_COL);
  var want = String(email).trim().toLowerCase();
  for (var r = values.length - 1; r >= 1; r--) {
    var em = idx.email >= 0 ? String(values[r][idx.email] || '').trim().toLowerCase() : '';
    if (em !== want) continue;
    var picked = mdParseDays_(days, dIdx >= 0 ? values[r][dIdx] : '', true);
    var wl = mdParseDays_(days, wIdx >= 0 ? values[r][wIdx] : '', false);
    out.confirmed = picked.filter(function (d) { return wl.indexOf(d) < 0; });
    out.waitlisted = picked.filter(function (d) { return wl.indexOf(d) > -1; });
    return out;
  }
  return out;
}

// ── Calendar: one invite per day ──────────────────────────────────────────

function mdTeamAttendees_(event, calendarId) {
  var team = [];
  if (event.calendarEventId) {
    try {
      var m = Calendar.Events.get(calendarId, String(event.calendarEventId).replace(/@google\.com$/, ''));
      (m.attendees || []).forEach(function (a) {
        var em = String(a.email || '').toLowerCase();
        if (/@stormkingconsulting\.co$/.test(em) || em === 'fred@fireflies.ai') team.push({ email: em, responseStatus: 'accepted' });
      });
    } catch (e) { Logger.log('mdTeamAttendees_: ' + e.message); }
  }
  if (!team.length) {
    ['kristen@stormkingconsulting.co', 'stan@stormkingconsulting.co', 'evin@stormkingconsulting.co'].forEach(function (em) {
      team.push({ email: em, responseStatus: 'accepted' });
    });
  }
  return team;
}

function mdCreateDayCalendarEvent_(event, d) {
  var tz = Session.getScriptTimeZone();
  var calendarId = event.calendarEventId ? calendarIdForEvent_(String(event.calendarEventId).replace(/@google\.com$/, '')) : newEventCalendarId_();
  var title = calendarTitleFor_(event.externalEventName, event.eventName) + ' \u00B7 ' + d.label;
  var start = d.start || event.startTime, end = d.end || event.endTime;
  var date = mdDateObj_(d.date);
  var venue = String(event.venue || '').trim(), city = String(event.city || '').trim();
  var virtual = venue.toLowerCase() === 'virtual' || city.toLowerCase() === 'virtual';
  var location = (!virtual && venue && venue.toUpperCase() !== 'TBD') ? (city ? venue + ', ' + city : venue) : (!virtual ? city : '');
  var description = 'Storm King Consulting Event (' + d.label + ')\n' +
    (event.sponsors ? 'Sponsors: ' + event.sponsors + '\n' : '') +
    (location ? 'Location: ' + location + '\n' : '') +
    '\nReach out to kristen@stormkingconsulting.co for help.';
  if (start && end) {
    var res = {
      summary: title, description: description,
      start: { dateTime: combineDateTime_(date, start, tz), timeZone: tz },
      end: { dateTime: combineDateTime_(date, end, tz), timeZone: tz },
      guestsCanModify: false, guestsCanInviteOthers: false,
      reminders: { useDefault: false, overrides: [] },
      attendees: mdTeamAttendees_(event, calendarId)
    };
    if (location) res.location = location;
    return Calendar.Events.insert(res, calendarId).id;
  }
  var ev = CalendarApp.getCalendarById(calendarId).createAllDayEvent(title, date, { description: description, location: location });
  return ev.getId();
}

/** Makes sure every day has its invite; returns the days. */
function mdEnsureDayCalendars_(event) {
  var days = mdGetDays_(event.eventName, true);
  var sh = mdSheet_(false);
  days.forEach(function (d) {
    if (d.calEventId) return;
    if (event.calendarEventId && d.date === String(event.eventDate || '').substring(0, 10)) {
      d.calEventId = String(event.calendarEventId);
    } else {
      try { d.calEventId = mdCreateDayCalendarEvent_(event, d) || ''; } catch (e) { Logger.log('mdCreateDayCalendarEvent_ ' + d.label + ': ' + e.message); }
    }
    if (d.calEventId && sh) sh.getRange(d.row, 8).setValue(d.calEventId);
  });
  return days;
}

/** addGuestToEventCalendar_ hook: the guest goes on each confirmed day. */
function mdAddGuest_(event, guestEmail) {
  if (!guestEmail) return false;
  mdEnsureDayCalendars_(event);
  var mine = mdGuestDays_(event, guestEmail).confirmed;
  if (!mine.length) return true;  // every day they picked is waitlisted: nothing to add yet
  var ok = true;
  mine.forEach(function (d) {
    var ce = d.calEventId ? findCalendarEvent_(d.calEventId) : null;
    if (!ce) { ok = false; return; }
    try { ce.addGuest(guestEmail); } catch (e) { ok = false; Logger.log('mdAddGuest_ ' + d.label + ': ' + e.message); }
  });
  return ok;
}

/** removeGuestFromEventCalendar_ hook: off every day. */
function mdRemoveGuest_(event, guestEmail) {
  if (!guestEmail) return false;
  var any = false;
  mdGetDays_(event.eventName, true).forEach(function (d) {
    var ce = d.calEventId ? findCalendarEvent_(d.calEventId) : null;
    if (!ce) return;
    try { ce.removeGuest(guestEmail); any = true; } catch (e) {}
  });
  return any;
}

/** Calendar link in the confirmation: the guest's first confirmed day. */
function mdCalendarEventFor_(event, guestEmail) {
  if (!mdIsMultiDay_(event)) return null;
  var first = mdGuestDays_(event, guestEmail).confirmed.filter(function (d) { return d.calEventId; })[0];
  if (!first) return null;
  var copy = {};
  Object.keys(event).forEach(function (k) { copy[k] = event[k]; });
  copy.calendarEventId = first.calEventId;
  return copy;
}

/** "Date/Time" lines for the default confirmation email. '' for one-day events. */
function mdConfirmationLines_(event, guestEmail) {
  if (!mdIsMultiDay_(event)) return '';
  var g = mdGuestDays_(event, guestEmail);
  var tz = Session.getScriptTimeZone();
  var line = function (d) {
    var t = mdTimeText_(event, d);
    return '- ' + Utilities.formatDate(mdDateObj_(d.date), tz, 'EEEE, MMMM d') + (t ? ', ' + t + (event.timezone ? ' ' + event.timezone : '') : '') + '\n';
  };
  var out = (g.confirmed.length === 1 ? 'Your day:\n' : 'Your days:\n') + g.confirmed.map(line).join('');
  if (g.waitlisted.length) {
    out += 'Waitlist: ' + g.waitlisted.map(function (d) { return d.label; }).join(', ') +
      ' is full right now. We\'ll reach out personally if a seat opens.\n';
  }
  return out + 'Each day has its own calendar invite.\n';
}

// ── Landing page ──────────────────────────────────────────────────────────

/** The "Which days" question, placed after the email question. */
function mdInjectQuestion_(event, questions) {
  var qs = (questions || []).filter(function (q) { return q.type !== 'days'; });
  if (!mdIsMultiDay_(event)) return qs;
  var days = mdGetDays_(event.eventName);
  var q = { label: MD_DAYS_LABEL, type: 'days', options: days.map(function (d) { return d.label; }), required: true, sortOrder: 0, isCalendarEmail: false };
  var at = -1;
  for (var i = 0; i < qs.length; i++) if (qs[i].isCalendarEmail || qs[i].type === 'email') { at = i; break; }
  var out = qs.slice();
  out.splice(at >= 0 ? at + 1 : Math.min(1, out.length), 0, q);
  return out;
}

/** What the landing page needs to show the dates. null for one-day events. */
function mdLpInfo_(event) {
  if (!mdIsMultiDay_(event)) return null;
  var tz = Session.getScriptTimeZone();
  var days = mdGetDays_(event.eventName);
  var counts = null;
  try { counts = mdDayCounts_(event); } catch (e) {}
  var f = function (d, p) { return Utilities.formatDate(mdDateObj_(d.date), tz, p); };
  var first = days[0], last = days[days.length - 1];
  var sameMonth = first.date.substring(0, 7) === last.date.substring(0, 7);
  var times = days.map(function (d) { return mdTimeText_(event, d); });
  var oneTime = times.every(function (t) { return t === times[0]; });
  return {
    days: days.map(function (d, i) {
      var c = counts ? counts[i] : null;
      return { label: d.label, date: d.date, long: f(d, 'EEEE, MMMM d'), time: times[i], full: !!(c && d.capacity > 0 && c.approved >= d.capacity) };
    }),
    label: f(first, 'EEEE, MMMM d') + ' \u2013 ' + f(last, 'EEEE, MMMM d'),
    short: f(first, 'EEE, MMM d') + ' \u2013 ' + f(last, 'EEE, MMM d'),
    dayRange: sameMonth ? f(first, 'd') + '\u2013' + f(last, 'd') : f(first, 'MMM d') + '\u2013' + f(last, 'MMM d'),
    timesLine: oneTime ? (times[0] ? 'Each day, ' + times[0] : '') : days.map(function (d, i) { return d.label + ' ' + times[i]; }).join(' \u00B7 '),
    lastDate: last.date
  };
}

// ── Door check-in ─────────────────────────────────────────────────────────

/** Today's day on a multi-day event, or null. */
function mdToday_(event) {
  if (!mdIsMultiDay_(event)) return null;
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return mdGetDays_(event.eventName).filter(function (d) { return d.date === today; })[0] || null;
}

function mdCheckinColName_(d) { return 'Checked In \u00B7 ' + d.label; }

/** getCheckinList hook: tag each guest's days; on an event day show only that day's guests and that day's check-in. */
function mdCheckinFilter_(event, data, guests) {
  if (!mdIsMultiDay_(event) || !data || data.length < 2) return guests;
  var days = mdGetDays_(event.eventName);
  var h = data[0], tz = Session.getScriptTimeZone();
  var dIdx = mdColIndex_(h, MD_DAYS_LABEL), wIdx = mdColIndex_(h, MD_WAITLIST_COL);
  var today = mdToday_(event);
  var cIdx = today ? mdColIndex_(h, mdCheckinColName_(today)) : -1;
  var out = [];
  guests.forEach(function (g) {
    var r = data[g.row - 1] || [];
    var picked = mdParseDays_(days, dIdx >= 0 ? r[dIdx] : '', true);
    var wl = mdParseDays_(days, wIdx >= 0 ? r[wIdx] : '', false);
    var mine = picked.filter(function (d) { return wl.indexOf(d) < 0; });
    g.days = mine.length === days.length ? 'All days' : mine.map(function (d) { return d.label; }).join(', ');
    if (today) {
      if (mine.indexOf(today) < 0) return;
      var v = cIdx >= 0 ? r[cIdx] : '';
      g.checkedInAt = v ? Utilities.formatDate(new Date(v), tz, 'h:mm a') : '';
      g.checkedIn24 = v ? Utilities.formatDate(new Date(v), tz, 'HH:mm') : '';
    }
    out.push(g);
  });
  return out;
}

/** Label for the door page header on an event day. */
function mdTodayLabel_(event) {
  var t = mdToday_(event);
  return t ? t.label : '';
}

/**
 * setCheckIn / setCheckInTime hook: write today's column too. The plain
 * "Checked In At" column keeps meaning "came at least once" for the recap.
 */
function mdCheckinWrite_(event, sheet, rowNum, stamp, mainCol) {
  var today = mdToday_(event);
  if (!today) return;
  var col = findOrCreateResponseCol_(sheet, mdCheckinColName_(today));
  sheet.getRange(rowNum, col).setValue(stamp || '');
  if (stamp) return;
  // Unchecked today: keep the main column if another day was checked.
  var others = mdGetDays_(event.eventName).filter(function (d) { return d !== today; });
  for (var i = 0; i < others.length; i++) {
    var oc = findResponseCol_(sheet, mdCheckinColName_(others[i]));
    var ov = oc > 0 ? sheet.getRange(rowNum, oc).getValue() : '';
    if (ov) { sheet.getRange(rowNum, mainCol).setValue(ov); return; }
  }
}

// ── Dash (staff only) ─────────────────────────────────────────────────────

/** Event setup > Event days card. */
function getEventDays(eventName) {
  requireStaff_();
  var days = mdGetDays_(eventName, true);
  var counts = null;
  if (days.length > 1) {
    var ev = null;
    try { ev = getEventsFromConfig_lite_().filter(function (e) { return e.eventName === eventName; })[0]; } catch (e) {}
    if (!ev) ev = getEventsFromConfig_().filter(function (e) { return e.eventName === eventName; })[0];
    try { counts = ev ? mdDayCounts_(ev) : null; } catch (e2) {}
  }
  return {
    success: true,
    days: days.map(function (d) { return { date: d.date, label: d.label, start: d.start, end: d.end, capacity: d.capacity || '', hasInvite: !!d.calEventId }; }),
    counts: counts || []
  };
}

/** Replace the event's days. Keeps each day's calendar invite when its date stays. */
function saveEventDays(eventName, days) {
  requireStaff_();
  eventName = String(eventName || '').trim();
  if (!eventName) return { success: false, error: 'No event.' };
  var clean = [], seen = {};
  (days || []).forEach(function (d) {
    var date = mdCellDate_(d && d.date);
    if (!date || seen[date]) return;
    seen[date] = true;
    clean.push({
      date: date,
      label: String(d.label || '').trim() || mdDefaultLabel_(date),
      start: String(d.start || '').trim(),
      end: String(d.end || '').trim(),
      capacity: parseInt(d.capacity, 10) || ''
    });
  });
  if (clean.length === 1) return { success: false, error: 'Add at least two days, or remove them all to make it a one-day event.' };
  clean.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  var labels = {};
  for (var i = 0; i < clean.length; i++) {
    var k = clean[i].label.toLowerCase();
    if (labels[k]) return { success: false, error: 'Two days have the label "' + clean[i].label + '". Each day needs its own.' };
    labels[k] = true;
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var old = mdGetDays_(eventName, true);
    var keepCal = {};
    old.forEach(function (d) { if (d.calEventId) keepCal[d.date] = d.calEventId; });
    var sh = mdSheet_(true);
    for (var r = sh.getLastRow(); r >= 2; r--) {
      if (String(sh.getRange(r, 1).getValue()).trim() === eventName) sh.deleteRow(r);
    }
    if (clean.length) {
      var rows = clean.map(function (d, n) { return [eventName, n + 1, d.date, d.label, d.start, d.end, d.capacity, keepCal[d.date] || '']; });
      var start = sh.getLastRow() + 1;
      sh.getRange(start, 3, rows.length, 4).setNumberFormat('@');
      sh.getRange(start, 1, rows.length, 8).setValues(rows);
    }
    delete _mdMemo[eventName];
  } finally {
    lock.releaseLock();
  }
  try { bustEventsCache_(); } catch (e) {}
  var res = getEventDays(eventName);
  res.message = clean.length ? 'Saved ' + clean.length + ' days. The landing page now asks which days.' : 'Saved. This is a one-day event again.';
  return res;
}


/** Run from the editor: checks the multi-day logic with made-up data. Writes nothing. */
function mdSelfTest() {
  var out = [];
  var ok = function (name, cond) { out.push((cond ? 'PASS ' : 'FAIL ') + name); };
  _mdMemo['__md_test'] = [
    { row: 0, date: '2027-03-22', label: 'Mon 3/22', start: '', end: '', capacity: 2, calEventId: '' },
    { row: 0, date: '2027-03-23', label: 'Tue 3/23', start: '9:00 AM', end: '1:00 PM', capacity: 0, calEventId: '' }
  ];
  var ev = { eventName: '__md_test', startTime: '6:00 PM', endTime: '9:00 PM', eventDate: '2027-03-22' };
  ok('multi-day detected', mdIsMultiDay_(ev));
  ok('one-day event untouched', !mdIsMultiDay_({ eventName: '__nope__' }));
  var qs = mdInjectQuestion_(ev, [{ label: 'Name', type: 'text' }, { label: 'Email', type: 'email', isCalendarEmail: true }, { label: 'Title', type: 'text' }]);
  ok('days question after email', qs[2] && qs[2].type === 'days' && qs[2].options.join('|') === 'Mon 3/22|Tue 3/23');
  var days = mdGetDays_('__md_test');
  ok('parse one day', mdParseDays_(days, 'Tue 3/23', true).length === 1);
  ok('parse both', mdParseDays_(days, 'Mon 3/22, Tue 3/23', true).length === 2);
  ok('blank means all days', mdParseDays_(days, '', true).length === 2);
  var vals = [
    ['Timestamp', 'Email', MD_DAYS_LABEL, 'RSVP Status', MD_WAITLIST_COL],
    [new Date(), 'a@x.com', 'Mon 3/22, Tue 3/23', 'Approved', ''],
    [new Date(), 'b@x.com', 'Mon 3/22', 'Approved', ''],
    [new Date(), 'c@x.com', 'Mon 3/22, Tue 3/23', 'Approved', 'Mon 3/22'],
    [new Date(), 'd@x.com', 'Tue 3/23', 'Pending', '']
  ];
  var c = mdDayCountsFromValues_(ev, vals);
  ok('Mon counts 2 approved 1 waitlisted', c[0].approved === 2 && c[0].waitlisted === 1);
  ok('Tue counts 2 approved 1 pending', c[1].approved === 2 && c[1].pending === 1);
  var lp = mdLpInfo_(ev);
  ok('LP label ' + lp.short + ' / ' + lp.timesLine + ' / ' + lp.dayRange, lp.short.indexOf('Mar 22') > -1 && lp.dayRange === '22\u201323');
  ok('LP day times', lp.days[0].time === '6:00 PM \u2013 9:00 PM' && lp.days[1].time === '9:00 AM \u2013 1:00 PM');
  delete _mdMemo['__md_test'];
  Logger.log(out.join('\n'));
  return out.join('\n');
}


/** CV95: run from the editor after editing the Config or RSVP Questions sheet directly, so landing pages show the change now. */
function refreshLandingPages() {
  try { bustAllLpDocCaches(); } catch (e) { Logger.log('bustAllLpDocCaches: ' + e.message); }
  bustEventsCache_();
  return 'Landing pages will rebuild on their next view.';
}

/** CV95 (Stan 12/17): the About Storm King blurb says 1,200+ members. Keeps any other wording edited in the LP editor. */
function updateAboutSkenMemberCount() {
  var props = PropertiesService.getScriptProperties();
  var old = props.getProperty('LP_ABOUT_SKEN') || '';
  if (!old) { setLpAboutSkenDefault(); refreshLandingPages(); return 'No saved blurb; saved the default (1,200+ members).'; }
  var next = old.replace(/\b\d[\d,]*\+\s*(leaders|members|executives)/i, '1,200+ members');
  if (next === old) return 'No member count found in the blurb. Current text: ' + old;
  props.setProperty('LP_ABOUT_SKEN', next);
  refreshLandingPages();
  Logger.log('Before: ' + old + '\nAfter: ' + next);
  return next;
}

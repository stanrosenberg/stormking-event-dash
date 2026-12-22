/**
 * Storm King Event RSVP Dashboard
 * Calendar automation
 *
 * Handles:
 * 1. Auto-creating Google Calendar events when new rows are added to Config
 * 2. Auto-adding guests to calendar events when someone RSVPs via Google Form
 *
 * 2026-09-11: the backup Google Form RSVP path was retired. onRsvpFormSubmit,
 * findCalEventForForm_, installFormTrigger and installAllFormTriggers are gone,
 * and publishRsvpForm no longer installs a trigger. removeAllFormSubmitTriggers
 * and auditTriggers replace them. Full account in Code.gs's CODE_VERSION 61
 * changelog entry, including the corrected diagnosis of why the trigger cap
 * filled up. Item 2 below no longer happens: guests reach the calendar through
 * submitRSVP, not through a form-submit trigger.
 */

// ═══════════════════════════════════════════
// CALENDAR EVENT CREATION
// ═══════════════════════════════════════════

/**
 * Create a Google Calendar event for a new Config sheet row.
 * Uses Calendar Advanced Service for timed events and Google Meet links.
 *
 * PREREQUISITE: Enable "Google Calendar API" in Apps Script:
 *   Resources → Advanced Google Services → Google Calendar API → ON
 *
 * For Roundtables: creates a timed event with Google Meet link.
 * For Dinners/Experiences: creates a timed event without Meet.
 * Falls back to all-day event if no start/end time provided.
 *
 * @param {number} row - The Config sheet row number
 * @returns {string} The created calendar event ID
 */
function createCalendarEvent(row) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  var data = sheet.getRange(row, 1, 1, 25).getValues()[0];

  var eventName = data[0];      // A
  var eventType = data[1];      // B
  var sponsors = data[2];       // C
  var eventDate = data[4];      // E
  var calEventId = data[8];     // I
  var eventTopic = data[11];    // L
  var startTime = data[12];     // M
  var endTime = data[13];       // N
  var venue = data[14];         // O
  var city = data[20] || '';    // U

  // Don't create if no name or date, or if already has a cal event
  if (!eventName || !eventDate || calEventId) return null;

  // CV78: new invites can come from a different calendar (e.g. events@) once
  // NEW_EVENT_CALENDAR_ID is set. Existing invites stay where they are.
  var calendarId = newEventCalendarId_();
  var tz = Session.getScriptTimeZone();
  var date = new Date(eventDate);

  // Build event title. CV75: use the public headline (Col W) when there is
  // one, so guests see "Storm King: The Beauty Operator Dinner" rather than the
  // internal name with sponsor names in it (Stan, Slack 10/2).
  var title = calendarTitleFor_(data[22], eventName);

  // Build description
  var description = 'Storm King Consulting Event\n' +
    (cleanSponsors_(sponsors) ? 'Sponsors: ' + cleanSponsors_(sponsors) + '\n' : '') +
    'Type: ' + (eventType || 'TBD') + '\n';
  if (eventTopic) description += 'Topic: ' + eventTopic + '\n';
  if (venue) {
    var locationStr = venue;
    if (city && city.toLowerCase() !== 'virtual') locationStr += ', ' + city;
    description += 'Location: ' + locationStr + '\n';
  }
  description += '\nReach out to kristen@stormkingconsulting.co for help.';

  // Check if we have start/end times for a timed event
  var hasTime = startTime && endTime;

  if (hasTime) {
    // Build start/end DateTime from date + time
    var startDateTime = combineDateTime_(date, startTime, tz);
    var endDateTime = combineDateTime_(date, endTime, tz);

    // Build the event resource for Calendar Advanced Service
    var eventResource = {
      summary: title,
      description: description,
      start: {
        dateTime: startDateTime,
        timeZone: tz
      },
      end: {
        dateTime: endDateTime,
        timeZone: tz
      },
      // Lock down guest permissions: guests can't modify the event or invite others
      guestsCanModify: false,
      guestsCanInviteOthers: false,
      // No reminders from our side — invitees use their own defaults
      reminders: {
        useDefault: false,
        overrides: []
      }
    };

    // Add venue as location if not virtual
    if (venue && venue.toLowerCase() !== 'virtual') {
      eventResource.location = city ? venue + ', ' + city : venue;
    }

    // Add Google Meet for Roundtables
    if (eventType === 'Roundtable') {
      eventResource.conferenceData = {
        createRequest: {
          requestId: Utilities.getUuid(),
          conferenceSolutionKey: {
            type: 'hangoutsMeet'
          }
        }
      };
    }

    // Add team members based on event type
    // Roundtables: Stan, Kristen, Evin + Fireflies notetaker + Google Meet
    // (CV92: Katie removed; her address no longer exists and every invite bounced)
    // Dinners/Lunches/Experiences: Stan, Kristen (co-org), Evin
    if (eventType === 'Roundtable') {
      eventResource.attendees = [
        { email: 'stan@stormkingconsulting.co', responseStatus: 'accepted' },
        { email: 'kristen@stormkingconsulting.co', responseStatus: 'accepted' },
        { email: 'evin@stormkingconsulting.co', responseStatus: 'accepted' },
        { email: 'fred@fireflies.ai', responseStatus: 'accepted' }
      ];
    } else {
      // Dinner, Lunch, Experience
      eventResource.attendees = [
        { email: 'kristen@stormkingconsulting.co', responseStatus: 'accepted' },
        { email: 'stan@stormkingconsulting.co', responseStatus: 'accepted' },
        { email: 'evin@stormkingconsulting.co', responseStatus: 'accepted' }
      ];
    }

    // Create via Calendar Advanced Service
    var createdEvent = Calendar.Events.insert(
      eventResource,
      calendarId,
      { conferenceDataVersion: eventType === 'Roundtable' ? 1 : 0 }
    );

    // Write the calendar event ID back to Column I
    sheet.getRange(row, 9).setValue(createdEvent.id);

    // Write the calendar event HTML link to Column V (for Dashboard link)
    if (createdEvent.htmlLink) {
      sheet.getRange(row, 22).setValue(createdEvent.htmlLink);
    }

    Logger.log('Created timed calendar event for: ' + eventName +
      ' (ID: ' + createdEvent.id + ')' +
      (eventType === 'Roundtable' ? ' with Google Meet + Fireflies' : ''));
    return createdEvent.id;

  } else {
    // Fallback: create all-day event (legacy behavior for events without times)
    var calEvent = CalendarApp.getCalendarById(calendarId).createAllDayEvent(title, date, { description: description });
    sheet.getRange(row, 9).setValue(calEvent.getId());

    Logger.log('Created all-day calendar event for: ' + eventName + ' (ID: ' + calEvent.getId() + ')');
    return calEvent.getId();
  }
}

/**
 * Combine a date and a time value into an ISO datetime string.
 * Handles time as Date object (from Sheets) or string ("2:00 PM").
 */
function combineDateTime_(date, timeVal, tz) {
  var hours = 0;
  var minutes = 0;

  if (timeVal instanceof Date) {
    // Google Sheets stores time-only values as Date objects (on epoch day)
    hours = timeVal.getHours();
    minutes = timeVal.getMinutes();
  } else if (typeof timeVal === 'string') {
    // Parse "2:00 PM", "14:00", "12:30 pm", etc.
    var timeStr = timeVal.trim().toUpperCase();
    var match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/);
    if (match) {
      hours = parseInt(match[1], 10);
      minutes = parseInt(match[2], 10);
      if (match[3] === 'PM' && hours < 12) hours += 12;
      if (match[3] === 'AM' && hours === 12) hours = 0;
    }
  }

  var combined = new Date(date);
  combined.setHours(hours, minutes, 0, 0);
  return Utilities.formatDate(combined, tz, "yyyy-MM-dd'T'HH:mm:ss");
}

/**
 * Create calendar events for ALL Config rows that don't have one yet.
 * Useful for initial setup / catch-up.
 */
function createAllMissingCalendarEvents() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  var data = sheet.getDataRange().getValues();
  var created = 0;

  for (var i = 1; i < data.length; i++) {
    if (data[i][0] && data[i][4] && !data[i][8]) {
      createCalendarEvent(i + 1);
      created++;
    }
  }

  Logger.log('Created ' + created + ' calendar events.');
  return 'Created ' + created + ' new calendar events.';
}


// ═══════════════════════════════════════════
// AUTO-ADD GUESTS ON FORM SUBMIT
// ═══════════════════════════════════════════



// ═══════════════════════════════════════════
// AUTO-CREATE EVENTS ON CONFIG EDIT
// ═══════════════════════════════════════════

/**
 * Enhanced onEdit handler for Config sheet — also creates calendar events.
 * This extends the onConfigEdit function in Config.gs.
 *
 * Install as an onEdit trigger.
 */
function onConfigEditWithCalendar(e) {
  // First, run the default onConfigEdit for target auto-fill and token generation
  onConfigEdit(e);

  if (!e) return;
  var sheet = e.range.getSheet();
  if (sheet.getName() !== 'Config') return;

  var row = e.range.getRow();
  if (row < 2) return;

  // Check if this row now has both a name (col A) and date (col E) but no cal event (col I)
  var eventName = sheet.getRange(row, 1).getValue();
  var eventDate = sheet.getRange(row, 5).getValue();
  var calEventId = sheet.getRange(row, 9).getValue();

  if (eventName && eventDate && !calEventId) {
    createCalendarEvent(row);
  }
}


// ═══════════════════════════════════════════
// CALENDAR HELPERS
// ═══════════════════════════════════════════

/**
 * CV78: CALENDAR OWNERSHIP (Asana "New Event Dash Requests": calendar invite
 * ownership, possibly a new events@ address). Guests see the calendar an
 * invite lives on as its organizer. To move NEW invites to another calendar,
 * e.g. the primary calendar of events@stormkingconsulting.co:
 *   1. Signed in as events@, share that calendar with the account this script
 *      runs as, with "Make changes to events".
 *   2. In the script editor, run useCalendarForNewEvents('events@stormkingconsulting.co').
 *      It checks access and saves Script Property NEW_EVENT_CALENDAR_ID.
 * Invites already sent stay on the old calendar and keep working: every edit,
 * guest add and reply lookup finds the calendar an invite is actually on.
 * useCalendarForNewEvents('') goes back to the old calendar.
 */
function newEventCalendarId_() {
  var id = PropertiesService.getScriptProperties().getProperty('NEW_EVENT_CALENDAR_ID');
  if (id && !isTestMode_()) return id;
  return getOrCreateCalendar_().getId();
}

/** Which calendar an existing invite lives on (old Storm King Events or the new one). Cached 6 h. */
function calendarIdForEvent_(calEventId) {
  var primary = '';
  try { primary = getOrCreateCalendar_().getId(); } catch (e) {}
  var alt = PropertiesService.getScriptProperties().getProperty('NEW_EVENT_CALENDAR_ID') || '';
  if (!alt || alt === primary || !calEventId) return primary;
  var bare = String(calEventId).replace(/@google\.com$/, '');
  var key = 'calOf_' + bare.replace(/[^a-zA-Z0-9]/g, '').substring(0, 60);
  var cache = CacheService.getScriptCache();
  var hit = cache.get(key);
  if (hit) return hit;
  var found = primary;
  [primary, alt].some(function (c) {
    try { var it = Calendar.Events.get(c, bare); if (it && it.status !== 'cancelled') { found = c; return true; } } catch (e) {}
    return false;
  });
  try { cache.put(key, found, 21600); } catch (e) {}
  return found;
}

/** Run once from the editor to switch where new invites are created. Pass '' to switch back. */
function useCalendarForNewEvents(calendarIdOrEmail) {
  var props = PropertiesService.getScriptProperties();
  var id = String(calendarIdOrEmail || '').trim();
  if (!id) { props.deleteProperty('NEW_EVENT_CALENDAR_ID'); return 'New invites go back to the Storm King Events calendar.'; }
  var cal = CalendarApp.getCalendarById(id);
  if (!cal) throw new Error('This account can\'t see calendar ' + id + '. Share it with ' + Session.getEffectiveUser().getEmail() + ' ("Make changes to events") first.');
  // Prove we can write to it: create and delete a private test event.
  var t = new Date(Date.now() + 86400000 * 400);
  var probe = cal.createEvent('Storm King Dash access check (deleting)', t, new Date(t.getTime() + 600000));
  probe.deleteEvent();
  props.setProperty('NEW_EVENT_CALENDAR_ID', cal.getId());
  return 'New invites will come from "' + cal.getName() + '" (' + cal.getId() + '). Existing invites are unchanged.';
}

/**
 * Get the shared Storm King Events calendar, or create it.
 */
function getOrCreateCalendar_() {
  // If a calendar ID is configured, use it
  if (CONFIG.CALENDAR_ID) {
    return CalendarApp.getCalendarById(CONFIG.CALENDAR_ID);
  }

  // Otherwise, look for an existing one by name
  var calendars = CalendarApp.getCalendarsByName(isTestMode_() ? 'Storm King Events (TEST)' : 'Storm King Events');  // CV76
  if (calendars.length > 0) {
    // Save the ID for next time
    CONFIG.CALENDAR_ID = calendars[0].getId();
    return calendars[0];
  }

  // Create a new one
  var newCal = CalendarApp.createCalendar('Storm King Events', {
    summary: 'Storm King Events',
    description: 'Shared calendar for all Storm King Consulting events. Auto-managed by the RSVP Dashboard.',
    timeZone: Session.getScriptTimeZone()
  });

  Logger.log('Created new calendar: Storm King Events (ID: ' + newCal.getId() + ')');
  Logger.log('IMPORTANT: Update CONFIG.CALENDAR_ID in Config.gs with: ' + newCal.getId());

  return newCal;
}


// ═══════════════════════════════════════════
// CALENDAR EVENT DATE UPDATE
// ═══════════════════════════════════════════

/**
 * Update the date of an existing calendar event.
 * Preserves the original start/end times if the event is timed.
 * Falls back to all-day event if no time info.
 *
 * @param {string} calEventId - The calendar event ID
 * @param {string} newDate - New date in 'yyyy-MM-dd' format
 */
function updateCalendarEventDate_(calEventId, newDate) {
  var calendarId = calendarIdForEvent_(calEventId);  // CV78
  if (!calendarId) return;
  var tz = Session.getScriptTimeZone();

  // Get existing event to check if it's timed or all-day
  var existing = Calendar.Events.get(calendarId, calEventId);
  if (!existing) return;

  var patch = {};
  if (existing.start && existing.start.dateTime) {
    // Timed event — preserve the time, change the date
    var oldStart = new Date(existing.start.dateTime);
    var oldEnd = new Date(existing.end.dateTime);
    var dateParts = newDate.split('-');
    var newYear = parseInt(dateParts[0], 10);
    var newMonth = parseInt(dateParts[1], 10) - 1;
    var newDay = parseInt(dateParts[2], 10);

    var newStart = new Date(oldStart);
    newStart.setFullYear(newYear, newMonth, newDay);
    var newEnd = new Date(oldEnd);
    newEnd.setFullYear(newYear, newMonth, newDay);

    patch.start = { dateTime: newStart.toISOString(), timeZone: tz };
    patch.end = { dateTime: newEnd.toISOString(), timeZone: tz };
  } else {
    // All-day event
    var nextDay = new Date(newDate + 'T00:00:00');
    nextDay.setDate(nextDay.getDate() + 1);
    var endDate = Utilities.formatDate(nextDay, tz, 'yyyy-MM-dd');
    patch.start = { date: newDate };
    patch.end = { date: endDate };
  }

  Calendar.Events.patch(patch, calendarId, calEventId);
}


/** CV75: "Storm King: {headline}" (falls back to the internal name). */
function calendarTitleFor_(externalName, eventName) {
  return 'Storm King: ' + (String(externalName || '').trim() || String(eventName || '').trim());
}

/**
 * CV75: bring an existing calendar entry's title and location in line with the
 * Config row after the headline, venue or city is edited from the Dash. Patches
 * in place with no email to guests (Calendar.Events.patch default), so the TBD
 * location problem from Slack (10/5) fixes itself once the venue is entered.
 * Safe to call when the event has no calendar entry yet (does nothing).
 */
function syncCalendarDetails_(eventRow) {
  var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
  var v = sheet.getRange(eventRow, 1, 1, 23).getValues()[0];
  var eventName = v[0], calEventId = v[8], venue = String(v[14] || '').trim(), city = String(v[20] || '').trim(), external = v[22];
  if (!calEventId) return { patched: false };
  var calendarId = calendarIdForEvent_(calEventId);  // CV78
  if (!calendarId) return { patched: false };
  var patch = { summary: calendarTitleFor_(external, eventName) };
  var virtual = venue.toLowerCase() === 'virtual' || city.toLowerCase() === 'virtual';
  if (venue && !virtual && venue.toUpperCase() !== 'TBD') {
    patch.location = city ? venue + ', ' + city : venue;
  } else if (!virtual && city) {
    patch.location = city;
  }
  Calendar.Events.patch(patch, calendarId, String(calEventId).replace(/@google\.com$/, ''));
  return { patched: true, summary: patch.summary, location: patch.location || '' };
}


// ═══════════════════════════════════════════
// FORM TRIGGER INSTALLATION
// ═══════════════════════════════════════════

/**
 * Delete every onRsvpFormSubmit trigger in the project.
 *
 * One-time cleanup, kept because it is re-runnable and reports what it found.
 * Run from the editor's Run dropdown: removeAllFormSubmitTriggers
 *
 * Why this exists. The backup Google Forms are no longer used for RSVPs (Evin,
 * 2026-09-11): every guest comes through the landing page or the branded RSVP
 * form, both of which post to submitRSVP and add the calendar guest themselves.
 * The onRsvpFormSubmit path was the only consumer of these triggers, so all of
 * them are now dead weight.
 *
 * They had also become actively harmful. publishRsvpForm creates a NEW Google
 * Form on every publish, so each republish installed another trigger and
 * orphaned the previous one. That filled the Apps Script cap of 20 triggers per
 * user per script with 16 triggers on forms the Config sheet no longer
 * references, at which point publishRsvpForm's install call started throwing
 * inside its own try/catch and failing silently. Every one of the 8 events
 * upcoming on 2026-09-11 had a form with no trigger as a result. Nothing broke
 * visibly, because the orphans could never resolve a calendar event and the real
 * RSVP path never depended on them.
 *
 * @returns {string} Result line, also written to the log
 */
function removeAllFormSubmitTriggers() {
  var all = ScriptApp.getProjectTriggers();
  var removed = 0;
  for (var i = 0; i < all.length; i++) {
    if (all[i].getHandlerFunction() !== 'onRsvpFormSubmit') continue;
    ScriptApp.deleteTrigger(all[i]);
    removed++;
  }
  var after = ScriptApp.getProjectTriggers().length;
  var msg = 'Removed ' + removed + ' onRsvpFormSubmit trigger(s). Project now at ' +
    after + ' of 20 triggers.';
  Logger.log(msg);
  return msg;
}


/**
 * Read-only inventory of every trigger in the project, grouped by handler, with
 * the total against the Apps Script cap of 20 per user per script.
 *
 * Run from the editor's Run dropdown: auditTriggers
 *
 * Worth running before adding any new time-based trigger. The cap is a hard
 * limit and hitting it makes installs fail rather than queue, and callers that
 * wrap the install in a try/catch will swallow that failure (see
 * removeAllFormSubmitTriggers for how that played out).
 *
 * @returns {string} Summary line, with the detail in the log
 */
function auditTriggers() {
  var all = ScriptApp.getProjectTriggers();
  var byFn = {};
  var order = [];

  for (var i = 0; i < all.length; i++) {
    var fn = all[i].getHandlerFunction();
    if (!byFn[fn]) {
      byFn[fn] = [];
      order.push(fn);
    }
    byFn[fn].push(all[i]);
  }

  Logger.log('=== Trigger audit ===');
  Logger.log('Total: ' + all.length + ' of 20 (Apps Script cap per user per script)');
  Logger.log('Free slots: ' + Math.max(20 - all.length, 0));
  Logger.log('');

  for (var o = 0; o < order.length; o++) {
    var fn2 = order[o];
    var list = byFn[fn2];
    Logger.log(fn2 + ' x' + list.length);
    for (var k = 0; k < list.length; k++) {
      var srcId = '';
      try { srcId = list[k].getTriggerSourceId() || ''; } catch (e) { srcId = ''; }
      Logger.log('      ' + String(list[k].getEventType()) +
        (srcId ? ' | source: ' + srcId : ''));
    }
  }

  return all.length + '/20 triggers across ' + order.length + ' handler(s). See the log.';
}

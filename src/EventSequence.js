/**
 * EventSequence.gs · CODE_VERSION 79 · Event invite sequences, built the same
 * way every time and created in Apollo from the Dash (Stan, 11/11: "Build the
 * sequence automation first"; the standard is the Event Invite Sequence
 * Standard doc).
 *
 * THE STANDARD (enforced here, not just written down):
 *   - Name "M/D Event name" (the Repeat-Opens task reads the date at the front).
 *   - 4 automatic emails: Email 1 starts the thread 30 minutes after someone is
 *     added; Emails 2 to 4 reply in that thread, 3 days apart.
 *   - Email 1 subject "Storm King Exec Network: <hook>, <Mon D>"; "Hi
 *     {{first_name}}," on every email; no em or en dashes; no exclamation
 *     points; the tinyurl.com/sk-... RSVP link on every email; one bold facts
 *     line (day, date, time, place); confirmed brands from Email 2 on.
 *   - A one-email Last call sequence (new thread) built from the same event.
 *   - Created PAUSED in Apollo on Stan's Normal Business Hours schedule. A person
 *     reads it and turns it on in Apollo; that's when email starts.
 *
 * WRITING FORMAT in the Dash editor: text in [square brackets] becomes the
 * RSVP link; a line wrapped in *asterisks* is bold (the facts line);
 * {{first_name}} is Apollo's merge field.
 *
 * Where it lives: "Event Sequences" tab on the Config sheet, one row per event
 * and kind (invite, lastcall). When a sequence is created, its Apollo id is
 * added to the event's Apollo setting, so approved guests are stopped in it.
 */

var SEQ_SHEET_ = 'Event Sequences';
var SEQ_HEADERS_ = ['Event', 'Kind', 'Steps', 'Apollo Id', 'Apollo Name', 'Created At', 'Created By', 'Saved At', 'Saved By'];
var SEQ_DEFAULT_SCHEDULE_ = '64be789b908fe700a3bba25e';  // "Normal Business Hours" (Stan); APOLLO_SCHEDULE_ID overrides
var SEQ_WAITS_ = [[30, 'minute'], [3, 'day'], [3, 'day'], [3, 'day']];
var SEQ_LIMITS_ = [[80, 140], [50, 110], [50, 100], [30, 80]];
var SEQ_MONTHS_ = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var SEQ_DAYS_ = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function seqSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(SEQ_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(SEQ_SHEET_);
    sh.getRange(1, 1, 1, SEQ_HEADERS_.length).setValues([SEQ_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function seqRead_(slug, kind) {
  var sh = seqSheet_();
  if (sh.getLastRow() < 2) return null;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, SEQ_HEADERS_.length).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === slug && String(rows[i][1]) === kind) {
      var steps = []; try { steps = JSON.parse(rows[i][2] || '[]'); } catch (e) {}
      return { row: i + 2, steps: steps, apolloId: String(rows[i][3] || ''), apolloName: String(rows[i][4] || ''),
               createdAt: rows[i][5] instanceof Date ? Utilities.formatDate(rows[i][5], Session.getScriptTimeZone(), 'MMM d, h:mm a') : String(rows[i][5] || ''),
               createdBy: String(rows[i][6] || ''), savedAt: rows[i][7] instanceof Date ? Utilities.formatDate(rows[i][7], Session.getScriptTimeZone(), 'MMM d, h:mm a') : String(rows[i][7] || ''),
               savedBy: String(rows[i][8] || '') };
    }
  }
  return null;
}

function seqWrite_(slug, kind, patch) {
  var sh = seqSheet_(), cur = seqRead_(slug, kind) || {};
  var vals = [slug, kind, JSON.stringify(patch.steps || cur.steps || []).substring(0, 45000), patch.apolloId !== undefined ? patch.apolloId : (cur.apolloId || ''),
    patch.apolloName !== undefined ? patch.apolloName : (cur.apolloName || ''), patch.createdAt || cur.createdAt || '', patch.createdBy || cur.createdBy || '',
    patch.savedAt || new Date(), patch.savedBy || reviewerDisplayName_(getReviewerEmail_()) || 'Event Dash'];
  if (cur.row) sh.getRange(cur.row, 1, 1, vals.length).setValues([vals]); else sh.appendRow(vals);
}

// ───────────────────────── event facts ─────────────────────────

function seqParts_(ev) {
  var d = String(ev.eventDate || '').substring(0, 10).split('-');
  if (d.length < 3) return null;
  var dt = new Date(Date.UTC(+d[0], +d[1] - 1, +d[2], 12));
  return { dow: SEQ_DAYS_[dt.getUTCDay()], month: SEQ_MONTHS_[+d[1] - 1], mon: SEQ_MONTHS_[+d[1] - 1].substring(0, 3), day: +d[2], md: (+d[1]) + '/' + (+d[2]) };
}

function seqClock_(v) {
  if (v instanceof Date) v = Utilities.formatDate(v, Session.getScriptTimeZone(), 'HH:mm');  // a time cell read from the sheet
  var m = String(v || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return '';
  var h = +m[1], ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return { t: h + (m[2] === '00' ? '' : ':' + m[2]), ap: ap };
}

function seqVirtual_(ev) {
  return /virtual|zoom|online/i.test(String(ev.venue || '') + ' ' + String(ev.city || '')) || /virtual/i.test(String(ev.eventType || ''));
}

/** "Thursday, November 5 | 6 to 9 PM | New York City" */
function seqFactsLine_(ev) {
  var p = seqParts_(ev); if (!p) return '';
  var a = seqClock_(ev.startTime), b = seqClock_(ev.endTime), time = '';
  if (a && b) time = a.ap === b.ap ? a.t + ' to ' + b.t + ' ' + b.ap : a.t + ' ' + a.ap + ' to ' + b.t + ' ' + b.ap;
  else if (a) time = a.t + ' ' + a.ap;
  var tz = String(ev.timezone || '');
  if (time && seqVirtual_(ev)) time += /los_angeles|pacific|pt/i.test(tz) ? ' PT' : /chicago|central|ct/i.test(tz) ? ' CT' : ' ET';
  var place = seqVirtual_(ev) ? 'Virtual' : (String(ev.city || '').trim() || String(ev.venue || '').trim());
  return [p.dow + ', ' + p.month + ' ' + p.day, time, place].filter(Boolean).join(' | ');
}

function seqTitle_(ev) { return String(ev.externalEventName || ev.eventName || '').trim(); }

function seqName_(ev, kind) {
  var p = seqParts_(ev);
  var t = seqTitle_(ev).replace(/^\s*\d{1,2}\/\d{1,2}(\/\d{2,4})?\s*/, '');
  return ((p ? p.md + ' ' : '') + t + (kind === 'lastcall' ? ' Last Call' : '')).replace(/[—–]/g, '-').substring(0, 190);
}

function seqSponsorText_(ev) {
  var list = (typeof sponsorListFor_ === 'function' ? sponsorListFor_(ev) : String(ev.sponsors || '').split(/\s*[,|]\s*|\s+&\s+/)).filter(Boolean);
  if (!list.length) return '';
  return list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' and ' + list.slice(-1)[0];
}

/** Up to 4 brands already approved (the landing page's own list: brands only, no agencies or consultants), shown once 3+. */
function seqBrands_(ev) {
  try {
    var b = getLpRsvpBrands_(ev) || {};
    var n = (b.names || []).slice(0, 4);
    return n.length >= 3 ? n : [];
  } catch (e) { return []; }
}

function seqBrandsLine_(ev) {
  var n = seqBrands_(ev);
  if (!n.length) return '';
  return n.slice(0, -1).join(', ') + ' and ' + n.slice(-1)[0] + ' are already joining us.';
}

/** The event's tinyurl.com/sk-... link (falls back to the landing page). */
function seqRsvpLink_(ev) {
  var slug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(ev) : String(ev.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
  var longUrl = (CONFIG.WEB_APP_URL || getWebAppUrl()) + '?view=landing&event=' + slug;
  try { return getShortenedUrl_(longUrl, 'sk-' + slug) || longUrl; } catch (e) { return longUrl; }
}

// ───────────────────────── the standard, applied ─────────────────────────

/** Dashes out, greeting fixed, a link on every email, facts line and brands where they belong. */
function seqStandardize_(ev, steps, kind) {
  var facts = seqFactsLine_(ev), brands = seqBrandsLine_(ev), brandNames = seqBrands_(ev);
  return (steps || []).map(function (s, i) {
    var subject = String(s.subject || ''), body = String(s.body || '').replace(/\r/g, '');
    var undash = function (t) {
      return t.replace(/(\d)\s*[–—]\s*(\d)/g, '$1 to $2').replace(/\s*[—–]\s*/g, ', ').replace(/,\s*,/g, ',');
    };
    subject = undash(subject).replace(/!+/g, '').trim();
    body = undash(body).replace(/\[(LP|RSVP) LINK\]/g, 'RSVP [here]').replace(/\{\{\s*contact\.first_name\s*\}\}/g, '{{first_name}}');
    body = body.replace(/^\s*(hey|hello|dear|hi)\s*,?\s*\{\{first_name\}\}\s*[,!.]?\s*/i, '');
    body = 'Hi {{first_name}},\n\n' + body.replace(/^\s+/, '');
    body = body.replace(/\n\s*(regards|thanks|best|cheers)?,?\s*\n?\s*stan\s*$/i, '').replace(/\n{3,}/g, '\n\n').trim();
    if (facts && i === 0 && body.indexOf('*' + facts + '*') === -1 && body.indexOf(facts) === -1) {
      var parts = body.split('\n\n'); parts.splice(Math.max(1, parts.length - 1), 0, '*' + facts + '*'); body = parts.join('\n\n');
    }
    if (kind !== 'lastcall' && i === 1 && brands && !brandNames.some(function (n) { return body.indexOf(n) !== -1; })) {
      var p2 = body.split('\n\n'); p2.splice(Math.max(1, p2.length - 1), 0, brands); body = p2.join('\n\n');
    }
    if (!/\[[^\]]+\]/.test(body)) body += '\n\nRSVP [here].';
    return { subject: i === 0 ? subject : '', body: body };
  });
}

/** Problems that block creating it in Apollo, and things worth a second look. */
function seqLint_(steps, kind) {
  var problems = [], warnings = [];
  var n = kind === 'lastcall' ? 1 : 4;
  if ((steps || []).length !== n) problems.push('Needs ' + n + ' email' + (n === 1 ? '' : 's') + '.');
  (steps || []).forEach(function (s, i) {
    var tag = kind === 'lastcall' ? 'Last call' : 'Email ' + (i + 1), body = String(s.body || ''), subj = String(s.subject || '');
    if (i === 0 && !subj.trim()) problems.push(tag + ': needs a subject.');
    if (!/^Hi \{\{first_name\}\},/.test(body)) problems.push(tag + ': start with "Hi {{first_name}},".');
    if (/[—–]/.test(body + subj)) problems.push(tag + ': has a dash (— or –).');
    if (!/\[[^\]]+\]/.test(body)) problems.push(tag + ': no RSVP link (put the link words in [brackets]).');
    if (/\[(LP|RSVP) LINK\]|\{\{contact\./.test(body)) problems.push(tag + ': has a placeholder left in it.');
    if (/\b(hey|dear)\b/i.test(body.split('\n')[0])) problems.push(tag + ': greeting should be "Hi".');
    if (/!/.test(body + subj)) warnings.push(tag + ': has an exclamation point.');
    if (/\b(exclusive|vip|don't miss|limited spots|secure your seat|reserve your spot)\b/i.test(body)) warnings.push(tag + ': reads like marketing ("exclusive", "don\'t miss"...).');
    var words = body.replace(/\{\{[^}]+\}\}/g, 'x').split(/\s+/).filter(Boolean).length, lim = kind === 'lastcall' ? [30, 90] : SEQ_LIMITS_[i] || [30, 140];
    if (words > lim[1]) warnings.push(tag + ': ' + words + ' words (aim for ' + lim[0] + ' to ' + lim[1] + ').');
  });
  return { problems: problems, warnings: warnings };
}

/** A plain first draft from the event's own details (no AI needed). */
function seqTemplate_(ev, kind) {
  var p = seqParts_(ev) || { dow: '', month: '', day: '' }, title = seqTitle_(ev), sp = seqSponsorText_(ev), topic = String(ev.eventTopic || '').trim();
  var virtual = seqVirtual_(ev), what = virtual || /roundtable/i.test(String(ev.eventType || '')) ? 'a private exec roundtable' : 'a private exec dinner';
  var where = !virtual && ev.venue ? ' at ' + ev.venue : '';
  var date = p.dow + ', ' + p.month + ' ' + p.day, short = p.month + ' ' + p.day, part = virtual ? 'that day' : 'that evening';
  if (kind === 'lastcall') {
    return [{ subject: 'Last call: ' + title + ', ' + p.mon + ' ' + p.day,
      body: 'We\'re closing the guest list for ' + title + ' on ' + date + '.\n\nIf you\'d like a seat, RSVP [here].' }];
  }
  return [
    { subject: 'Storm King Exec Network: ' + title + ', ' + p.mon + ' ' + p.day,
      body: 'We\'re hosting ' + what + where + ' on ' + date + (sp ? ', alongside ' + sp : '') + '.\n\n' +
        (topic ? 'We\'ll get into ' + topic.charAt(0).toLowerCase() + topic.slice(1).replace(/[.]+$/, '') + '.\n\n' : '') +
        'It\'s a small group of senior brand, ecommerce and marketing leaders, with plenty of time to actually talk.\n\nIf it sounds like a fit, RSVP [here].' },
    { subject: '', body: 'Quick follow-up on ' + short + '.\n\nThe group is coming together nicely, and we\'re keeping it small enough that everyone can actually spend time together.\n\nIf you\'re around ' + part + ', [come join us].' },
    { subject: '', body: (topic ? 'The conversation will land somewhere around ' + topic.charAt(0).toLowerCase() + topic.slice(1).replace(/[.]+$/, '') + '.\n\n' : 'Wanted to share a bit more on ' + short + '.\n\n') +
        'It\'s peers comparing notes, not a panel or a pitch' + (sp ? ', with ' + sp + ' at the table as hosts' : '') + '.\n\nRSVP [here] if you\'d like to join.' },
    { subject: '', body: 'We\'re getting close to finalizing the table for ' + short + ', so we wanted to send one last note.\n\nIf you\'re around ' + part + ', we\'d love to have you with us. RSVP [here].' }
  ];
}

/** The Dash's generated emails (Generate content), if there are any. */
function seqFromContent_(ev) {
  var c = {}; try { c = getEventContent_(ev.eventName) || {}; } catch (e) {}
  var e = c.emails || {};
  if (!e.invite1 || !e.invite1.body) return null;
  return ['invite1', 'invite2', 'invite3', 'invite4'].map(function (k) { return { subject: (e[k] || {}).subject || '', body: (e[k] || {}).body || '' }; });
}

// ───────────────────────── staff calls ─────────────────────────

/** Staff: everything the Sequence panel needs. */
function getEventSequence(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName), out = { success: true, kinds: {} };
  ['invite', 'lastcall'].forEach(function (kind) {
    var saved = seqRead_(slug, kind), steps, source;
    if (saved && saved.steps.length) { steps = saved.steps; source = 'saved'; }
    else if (kind === 'invite' && seqFromContent_(ev)) { steps = seqStandardize_(ev, seqFromContent_(ev), kind); source = 'generated'; }
    else { steps = seqStandardize_(ev, seqTemplate_(ev, kind), kind); source = 'template'; }
    out.kinds[kind] = { steps: steps, source: source, lint: seqLint_(steps, kind), name: seqName_(ev, kind),
      apolloId: saved ? saved.apolloId : '', apolloUrl: saved && saved.apolloId ? 'https://app.apollo.io/#/sequences/' + saved.apolloId : '',
      createdAt: saved ? saved.createdAt : '', createdBy: saved ? saved.createdBy : '', savedAt: saved ? saved.savedAt : '', savedBy: saved ? saved.savedBy : '' };
  });
  out.event = { title: seqTitle_(ev), facts: seqFactsLine_(ev), link: seqRsvpLink_(ev), brands: seqBrands_(ev), sponsors: seqSponsorText_(ev) };
  out.apollo = !!apolloKey_(); out.ai = !!PropertiesService.getScriptProperties().getProperty('CLAUDE_API_KEY');
  return out;
}

/** Staff: save edited emails (the standard is applied again, so a pasted dash can't slip through). */
function saveEventSequence(eventId, kind, steps) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  kind = kind === 'lastcall' ? 'lastcall' : 'invite';
  var clean = seqStandardize_(ev, (steps || []).slice(0, kind === 'lastcall' ? 1 : 4).map(function (s) { return { subject: String(s.subject || '').substring(0, 200), body: String(s.body || '').substring(0, 4000) }; }), kind);
  seqWrite_(checkinSlug_(ev.eventName), kind, { steps: clean });
  return getEventSequence(eventId);
}

/** Staff: rewrite to the standard with AI, from the event, the current emails and the standard's rules. */
function rewriteEventSequence(eventId, kind) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  kind = kind === 'lastcall' ? 'lastcall' : 'invite';
  var cur = getEventSequence(eventId).kinds[kind].steps;
  var brands = seqBrands_(ev);
  var prompt = 'You write event invite emails for Storm King, a network of senior ecommerce and marketing leaders at consumer brands. ' +
    'They go out from Stan\'s Apollo account as 1:1 email. Rewrite the ' + (kind === 'lastcall' ? 'one last-call email' : 'four invite emails') + ' below to this standard.\n\n' +
    'EVENT\n- Title: ' + seqTitle_(ev) + '\n- Type: ' + (ev.eventType || '') + '\n- When: ' + seqFactsLine_(ev) + '\n- Venue: ' + (ev.venue || '') + '\n- Topic: ' + (ev.eventTopic || '') +
    '\n- Co-hosts (sponsors): ' + (seqSponsorText_(ev) || 'none') + '\n- Brands already confirmed: ' + (brands.length ? brands.join(', ') : 'none yet, do not name any') + '\n\n' +
    'THE STANDARD\n' +
    (kind === 'lastcall'
      ? '- One email: close the guest list kindly. Subject "Last call: <title>, <Mon D>". Name the confirmed brands if any. 30 to 90 words.\n'
      : '- Email 1 invites (what, when, where, with whom; 80 to 140 words; subject "Storm King Exec Network: <hook>, <Mon D>"). Email 2 is the room: who is coming and what it feels like (50 to 110). Email 3 is the one question the room will dig into (50 to 100). Email 4 closes the guest list kindly, no topic (30 to 80). Emails 2 to 4 reply in the same thread: no subject.\n') +
    '- Every email starts "Hi {{first_name}}," and has the RSVP link once, written as words in square brackets, e.g. "RSVP [here]." or "[come join us]".\n' +
    '- Email 1 has the facts line on its own line wrapped in asterisks: *' + seqFactsLine_(ev) + '*\n' +
    '- Plural "we", sent from Stan. Short paragraphs, contractions, plain words. Sponsors named once as co-hosts ("alongside ..."), never sold. Lead with who is coming, the theme and the venue.\n' +
    '- No em dashes, no en dashes, no exclamation points, no emoji, no signature, no markdown other than the [link] and *facts* marks.\n' +
    '- Never invent facts: no numbers, headcounts, brand names, people or claims that are not in EVENT above or in the current emails.\n' +
    '- Avoid: exclusive, VIP, don\'t miss, limited spots, secure your seat, reserve your spot, "the kind of".\n\n' +
    'CURRENT EMAILS (keep what is good, fix what breaks the standard):\n' + JSON.stringify(cur) + '\n\n' +
    'Return ONLY JSON: {"steps":[{"subject":"...","body":"..."}' + (kind === 'lastcall' ? '' : ',{...},{...},{...}') + ']}. Use \\n for line breaks.';
  var raw = '';
  try { raw = callClaude_(prompt); } catch (e) { return { success: false, error: e.message }; }
  var m = String(raw).match(/\{[\s\S]*\}/), parsed = null;
  try { parsed = JSON.parse(m ? m[0] : raw); } catch (pe) { return { success: false, error: 'The AI answer wasn\'t readable. Try again.' }; }
  var steps = (parsed && parsed.steps) || [];
  if (steps.length !== (kind === 'lastcall' ? 1 : 4)) return { success: false, error: 'The AI returned ' + steps.length + ' emails. Try again.' };
  return saveEventSequence(eventId, kind, steps);
}

/** The editor's text → Apollo's HTML, one <div> per line like a hand-written Apollo email. */
function seqToHtml_(text, link) {
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var lines = String(text || '').replace(/\r/g, '').split('\n');
  var html = lines.map(function (line) {
    if (!line.trim()) return '<div><br></div>';
    var bold = /^\*[^*].*\*$/.test(line.trim());
    var t = esc(bold ? line.trim().slice(1, -1) : line);
    t = t.replace(/\[([^\]]+)\]/g, function (_, words) { return '<a href="' + esc(link) + '" target="_blank">' + words + '</a>'; });
    return '<div>' + (bold ? '<strong>' + t + '</strong>' : t) + '</div>';
  }).join('');
  return '<html><head></head><body>' + html + '</body></html>';
}

/** The request body for Apollo's Create a Sequence (inactive). */
function seqApolloPayload_(ev, kind, steps, link) {
  var waits = kind === 'lastcall' ? [[0, 'minute']] : SEQ_WAITS_;
  return {
    name: seqName_(ev, kind), active: false,
    emailer_schedule_id: PropertiesService.getScriptProperties().getProperty('APOLLO_SCHEDULE_ID') || SEQ_DEFAULT_SCHEDULE_,
    permissions: 'team_can_use', mark_finished_if_reply: true, mark_finished_if_interested: true, mark_paused_if_ooo: true, mark_finished_if_click: false,
    emailer_steps: steps.map(function (s, i) {
      return { type: 'auto_email', wait_time: (waits[i] || [3, 'day'])[0], wait_mode: (waits[i] || [3, 'day'])[1],
        emailer_touches: [{ type: i === 0 ? 'new_thread' : 'reply_to_thread', status: 'approved', include_signature: true,
          emailer_template: { subject: i === 0 ? s.subject : '', body_html: seqToHtml_(s.body, link) } }] };
    })
  };
}

/**
 * Staff: create the saved sequence in Apollo, PAUSED. Refuses while the
 * standard isn't met, or when this event already has one (unless again=true).
 * Adds the new id to the event's Apollo setting so approved guests are stopped in it.
 */
function createEventSequenceInApollo(eventId, kind, again) {
  requireStaff_();
  if (isTestMode_()) return { success: false, error: 'Test copy: Apollo is left alone.' };
  if (!apolloKey_()) return { success: false, error: 'Apollo isn\'t connected (APOLLO_API_KEY).' };
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  kind = kind === 'lastcall' ? 'lastcall' : 'invite';
  var slug = checkinSlug_(ev.eventName);
  var saved = seqRead_(slug, kind);
  if (!saved || !saved.steps.length) return { success: false, error: 'Save the emails first, so what goes to Apollo is what you read.' };
  if (saved.apolloId && !again) return { success: false, exists: true, error: 'This event already has one in Apollo.', apolloUrl: 'https://app.apollo.io/#/sequences/' + saved.apolloId };
  var lint = seqLint_(saved.steps, kind);
  if (lint.problems.length) return { success: false, error: 'Fix these first: ' + lint.problems.join(' ') };
  var link = seqRsvpLink_(ev);
  if (!/tinyurl\.com/.test(link)) return { success: false, error: 'Couldn\'t make the tinyurl.com/sk-... link for this event. Check the TinyURL token, then try again.' };
  var name = seqName_(ev, kind);
  var dupe = apolloFetch_('post', '/emailer_campaigns/search', { q_name: name, per_page: 10 });
  if (dupe.ok && !again && (dupe.data.emailer_campaigns || []).some(function (c) { return String(c.name || '').trim().toLowerCase() === name.toLowerCase(); }))
    return { success: false, exists: true, error: 'Apollo already has a sequence called "' + name + '". Open it there, or rename this event\'s one.' };
  var r = apolloFetch_('post', '/sequences', seqApolloPayload_(ev, kind, saved.steps, link));
  if (!r.ok) {
    var why = r.code === 403 ? 'The Apollo key isn\'t allowed to create sequences. Give it the sequences/create permission (or use a master key).'
      : r.code === 422 ? 'Apollo turned it down: ' + String((r.data && (r.data.error || r.data.message)) || 'check the schedule and the emails').substring(0, 200)
      : 'Apollo didn\'t answer (' + r.code + ').';
    return { success: false, error: why };
  }
  var camp = (r.data && (r.data.emailer_campaign || r.data.sequence)) || r.data || {};
  var id = String(camp.id || '');
  if (!id) return { success: false, error: 'Apollo answered without a sequence id. Check Apollo before trying again.' };
  var by = reviewerDisplayName_(getReviewerEmail_());
  seqWrite_(slug, kind, { apolloId: id, apolloName: name, createdAt: new Date(), createdBy: by });
  // Approved guests are stopped in every sequence on this setting (EventAutomation.gs).
  try {
    var s = autoSettingsFor_(slug), list = String(s.apolloSequence || '').split(/\s*,\s*/).filter(Boolean);
    if (list.indexOf(id) === -1) { list.push(id); s.apolloSequence = list.join(', '); writeAutoSettings_(slug, s); }
  } catch (ae) { Logger.log('seq → auto settings: ' + ae.message); }
  try { slackNote_({ text: (kind === 'lastcall' ? 'Last call' : 'Invite') + ' sequence "' + name + '" is in Apollo, paused. Add the invite list and turn it on when ready.', type: 'reminders' }); } catch (se) {}
  return { success: true, apolloId: id, apolloUrl: 'https://app.apollo.io/#/sequences/' + id, name: name };
}

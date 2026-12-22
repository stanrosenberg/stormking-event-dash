/**
 * Workflow.gs · CODE_VERSION 78 · Before- and after-event helpers (Stan, 11/7:
 * "Yes make these changes").
 *
 * BEFORE THE EVENT (daily, from runEventAutomation):
 *   - 3 weeks / 2 weeks / 1 week out: if approved is under 50% / 80% / 100% of
 *     target (the Asana template's milestones), Slack and email say so, with
 *     the waitlist and pending counts and where to act (the queue's one-tap
 *     waitlist approve, or another push of the Apollo invite sequence).
 *   - 2 days out: Slack links the name tags (ready to print) and the run sheet.
 *   - Day of: Slack links the run sheet.
 *   Each is posted once per event (stamped on a "Workflow Stamps" tab).
 *
 * RUN SHEET (?view=runsheet&event={slug}, staff only, internal link):
 *   date, time, venue, sponsors, host team, the door page, name tags, venue
 *   contact / timeline / seating (typed in and saved to a "Run Sheets" tab),
 *   dietary needs from the RSVP form, and the approved guest list. Prints.
 *
 * AFTER THE EVENT:
 *   - Sponsor scorecard (recap and partner page): show rate, brand-side
 *     leaders, share VP and above, brands, intros requested, meetings booked,
 *     high-quality conversations, guest rating from the survey. Copy as text
 *     for renewal emails.
 *   - Partner page gets "Did it turn into a meeting?" per guest.
 *   - 30 days after: one Gmail DRAFT per sponsor (never sent) listing the
 *     intros made and asking which became meetings, with their recap link.
 *   - Guest history in Dash search: events attended, no-shows, intros asked.
 */

var WF_STAMPS_SHEET_ = 'Workflow Stamps';
var RUNSHEET_SHEET_ = 'Run Sheets';
var RUNSHEET_HEADERS_ = ['Event', 'Venue Contact', 'Timeline', 'Seating', 'Notes', 'Updated By', 'Updated At', 'Discussion Questions'];
var RUNSHEET_FIELDS_ = ['venueContact', 'timeline', 'seating', 'notes'];
var RS_COL_ = { venueContact: 1, timeline: 2, seating: 3, notes: 4, questions: 7 };  // 11/7: + discussion questions

// ───────────────────────── stamps ─────────────────────────

function wfSheet_(name, headers) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
  return sh;
}
function wfStamps_() {
  var sh = wfSheet_(WF_STAMPS_SHEET_, ['Event', 'Step', 'At', 'Detail']);
  var out = {};
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { out[r[0] + '|' + r[1]] = 1; });
  return out;
}
function wfStamp_(slug, step, detail) {
  wfSheet_(WF_STAMPS_SHEET_, ['Event', 'Step', 'At', 'Detail']).appendRow([slug, step, new Date(), String(detail || '').substring(0, 300)]);
}

function wfNorm_(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function wfLinks_(slug) {
  var base = getInternalBaseUrl();
  return { recap: base + '?view=recap&event=' + slug, runsheet: base + '?view=runsheet&event=' + slug, nametags: base + '?view=nametags&event=' + slug, dash: getInternalDashboardUrl_() };
}

// ───────────────────────── before the event ─────────────────────────

/** Daily (from runEventAutomation). Returns lines for the log. */
function runPreEventChecks_() {
  var stamps = wfStamps_(), log = [];
  getEventsFromConfig_lite_().forEach(function (ev) {
    var days = autoDaysUntil_(ev);
    if (days === null || days > 21 || days < -33) return;
    var slug = checkinSlug_(ev.eventName), title = ev.externalEventName || ev.eventName, L = wfLinks_(slug);
    var done = function (step) { return stamps[slug + '|' + step]; };
    try {
      // 11/7: the template's milestones (3 weeks 50%, 2 weeks 80%, 1 week 100%) instead of the Asana "Target" tasks.
      // 11/11: nothing further out than 14 days.
      var mile = [[14, 0.8, 'fill14'], [7, 1, 'fill7']].filter(function (m) { return days <= m[0] && days >= m[0] - 2 && !done(m[2]); })[0];
      if (mile) {
        var R = buildRecap_(slug), target = Number(ev.targetAttendees) || 0;
        var c = (R && R.counts) || {}, need = Math.ceil(target * mile[1]);
        if (target && (c.approved || 0) < need) {
          var pending = Math.max(0, (c.requested || 0) - (c.approved || 0) - (c.waitlisted || 0) - (c.declined || 0) - (c.cancelled || 0));
          var msg = title + ' is ' + days + ' days out with ' + (c.approved || 0) + ' of ' + target + ' approved; the ' + Math.round(mile[1] * 100) + '% milestone is ' + need +
            ' (' + (c.waitlisted || 0) + ' on the waitlist, ' + pending + ' waiting for review).';
          var how = (c.waitlisted ? 'Approve from the waitlist in one tap in the Approval Queue. ' : '') + (pending ? 'Review the pending requests. ' : '') +
            'Or suggest more names to the sponsor and push the Apollo invite sequence again. Dash: ' + L.dash;
          try { slackEventNote_(ev, 'Behind: ' + (c.approved || 0) + ' of ' + target + ' approved (aim for ' + need + ' by now).' + (pending ? ' ' + pending + ' waiting for review.' : '') + (c.waitlisted ? ' ' + c.waitlisted + ' on the waitlist.' : ''), 'behind'); } catch (se) {}
          try { sendStormKingEmail_(CONFIG.CONFIRMATION_FROM_EMAIL, 'Below the ' + Math.round(mile[1] * 100) + '% milestone: ' + title, msg + '\n\n' + how); } catch (me) {}
          log.push(title + ': below the ' + Math.round(mile[1] * 100) + '% milestone');
        }
        wfStamp_(slug, mile[2], (c.approved || 0) + '/' + target);
      }
      if (days === 2 && !done('tags2')) {
        var n = 0; try { n = nameTagGuests_(ev).length; } catch (ne) {}
        try { slackEventNote_(ev, 'Print the <' + L.nametags + '|name tags> (' + n + ' guests).', 'dayof'); } catch (se2) {}
        wfStamp_(slug, 'tags2', n);
        log.push(title + ': name tags reminder');
      }
      if (days === 0 && !done('runsheet0')) {
        try { slackEventNote_(ev, 'Today. <' + L.runsheet + '|Run sheet>', 'today'); } catch (se3) {}
        wfStamp_(slug, 'runsheet0', '');
        log.push(title + ': run sheet posted');
      }
      if (days <= -30 && days >= -33 && !done('sponsor30') && cleanSponsors_(ev.sponsors)) {
        var made = sponsorCheckInDrafts_(ev);
        wfStamp_(slug, 'sponsor30', made + ' draft(s)');
        if (made) {
          try { slackNote_({ text: 'Sponsor check-in for ' + title + ' (did the intros turn into meetings?) is in Gmail Drafts.', type: 'sponsor' }); } catch (se4) {}
          log.push(title + ': sponsor check-ins drafted');
        }
      }
    } catch (e) { Logger.log('runPreEventChecks_ ' + title + ': ' + e.message); }
  });
  return log;
}

/**
 * CV84: daily. An upcoming event with RSVP questions saved but no response
 * sheet (Config Col F) turns away every landing page request, which is what
 * happened to the Zuma Shoptalk dinner. Raised every day until it's fixed, at
 * any distance from the event (not limited to the 14-day window). Events that
 * haven't been through Generate All yet have no questions and are skipped.
 */
function runRsvpFormCheck_() {
  var log = [];
  getEventsFromConfig_lite_().forEach(function (ev) {
    var days = autoDaysUntil_(ev);
    if (days === null || days < 0 || ev.responseSheetUrl) return;
    var title = ev.externalEventName || ev.eventName;
    try {
      var qs = getRsvpQuestions_(ev.eventName) || [];
      if (!qs.length) return;
      reportRsvpPublishFailure_(ev, 'Daily check: the event has ' + qs.length + ' RSVP questions saved but no response sheet linked in Config.');
      log.push(title + ': RSVP form not published');
    } catch (e) { Logger.log('runRsvpFormCheck_ ' + title + ': ' + e.message); }
  });
  return log;
}

// ───────────────────────── run sheet ─────────────────────────

function runSheetRow_(slug) {
  var sh = wfSheet_(RUNSHEET_SHEET_, RUNSHEET_HEADERS_);
  if (sh.getLastRow() < 2) return { at: -1, rec: [slug, '', '', '', '', '', '', ''] };
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, RUNSHEET_HEADERS_.length).getValues();
  for (var i = 0; i < vals.length; i++) if (String(vals[i][0]) === slug) return { at: i + 2, rec: vals[i] };
  return { at: -1, rec: [slug, '', '', '', '', '', '', ''] };
}

/** Approved guests with dietary answers. No emails. */
function runSheetGuests_(ev) {
  if (!ev || !ev.responseSheetUrl) return [];
  var data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues();
  if (data.length < 2) return [];
  var c = checkinCols_(data[0]);
  var di = -1;
  data[0].forEach(function (x, i) { if (di < 0 && /dietary|allerg/i.test(String(x || ''))) di = i; });
  var st = statusColIndexFromHeaders_(data[0]);
  var seen = {}, out = [];
  for (var i = data.length - 1; i >= 1; i--) {
    var r = data[i];
    if (!rowIsAttending_(r, st)) continue;
    var name = c.first >= 0 ? (String(r[c.first] || '') + ' ' + (c.last >= 0 ? String(r[c.last] || '') : '')).trim() : (c.name >= 0 ? String(r[c.name] || '').trim() : '');
    var k = (c.email >= 0 ? String(r[c.email] || '').trim().toLowerCase() : '') || name.toLowerCase();
    if (!name || seen[k]) continue;
    seen[k] = 1;
    var diet = di >= 0 ? String(r[di] || '').trim() : '';
    if (/^(no|none|n\/?a|nope|nothing|-+|no restrictions?|not really|nah)\.?$/i.test(diet)) diet = '';
    out.push({ name: name, company: c.org >= 0 ? String(r[c.org] || '').trim() : '', title: c.title >= 0 ? String(r[c.title] || '').trim() : '', diet: diet });
  }
  return out.sort(function (a, b) { return a.name.localeCompare(b.name); });
}

function rsEsc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }

function doGetRunSheet_(e, eventId) {
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev || !isStaffViewer_()) {
    return HtmlService.createHtmlOutput('<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F">' +
      '<h1 style="font-family:Georgia,serif;font-weight:600">' + (ev ? 'Sign in to see the run sheet' : 'Event not found') + '</h1>' +
      '<p style="color:#5E6B69">Open it from the Event Dash on the internal Storm King link.</p></div>');
  }
  var slug = checkinSlug_(ev.eventName), L = wfLinks_(slug);
  var R = buildRecap_(slug) || {};
  var guests = runSheetGuests_(ev);
  var diets = guests.filter(function (g) { return g.diet; });
  var topics = []; try { topics = rsvpTopicAnswers_(ev); } catch (te) { Logger.log('rsvpTopicAnswers_: ' + te.message); }
  var rs = runSheetRow_(slug).rec;
  var door = ''; try { var cl = checkinLinkFor_(ev); door = cl || ''; } catch (de) {}
  var title = ev.externalEventName || ev.eventName;
  var when = [String(ev.eventDate || '').substring(0, 10), ev.startTime ? formatTimeForDisplay_(ev.startTime) : ''].filter(Boolean).join(' · ');
  var field = function (k, label, ph) {
    var v = rs[RS_COL_[k]] || '';
    return '<label class="f"><span>' + label + '</span><textarea data-k="' + k + '" rows="3" placeholder="' + rsEsc_(ph) + '">' + rsEsc_(v) + '</textarea><em class="pr">' + rsEsc_(v).replace(/\n/g, '<br>') + '</em></label>';
  };
  var html = '<!doctype html><html><head><meta charset="utf-8"><title>Run sheet: ' + rsEsc_(title) + '</title><style>' +
    'body{font-family:Inter,Helvetica,Arial,sans-serif;color:#3B4746;background:#F3F4EE;margin:0;padding:16px;font-size:15px;line-height:1.45}' +
    '.w{max-width:860px;margin:0 auto;background:#fff;border:1px solid #DCE2D3;border-radius:12px;padding:20px}' +
    'h1{font-family:Georgia,serif;color:#17453F;margin:0 0 4px;font-size:26px}h2{font-family:Georgia,serif;color:#17453F;font-size:19px;margin:22px 0 8px}' +
    '.meta{color:#5E6B69}.links a{display:inline-block;margin:8px 12px 0 0;color:#225C53;font-weight:600}' +
    '.f{display:block;margin:10px 0}.f span{display:block;font-weight:700;color:#17453F;font-size:13px;text-transform:uppercase;letter-spacing:.04em}' +
    'textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;border:1px solid #DCE2D3;border-radius:8px;padding:8px}.pr{display:none}' +
    'table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 8px;border-top:1px solid #DCE2D3;vertical-align:top}th{font-size:12px;text-transform:uppercase;color:#5E6B69}' +
    '.diet{background:#FFF4E5;border-radius:8px;padding:10px 12px}#st,#st2{color:#5E6B69;font-size:13px;min-height:18px}' +
    '.btn.ghost{background:#fff;color:#225C53;border:1.5px solid #225C53}.tp{border-top:1px solid #DCE2D3;padding:8px 0}.tp summary{cursor:pointer;font-weight:600;color:#17453F}.tp ul{margin:6px 0 0;padding-left:18px}.tp li{margin:4px 0}' +
    '.btn{background:#225C53;color:#fff;border:0;border-radius:20px;padding:9px 18px;font-weight:700;font-size:15px;cursor:pointer}' +
    '@media print{body{background:#fff;padding:0}.w{border:0}textarea,.links,.btn,#st{display:none}.pr{display:block;font-style:normal}}' +
    '@media (max-width:600px){.w{padding:14px}td:nth-child(3),th:nth-child(3){display:none}}</style></head><body><div class="w">' +
    '<h1>' + rsEsc_(title) + '</h1><div class="meta">' + rsEsc_(when) + ' · ' + rsEsc_([ev.venue, ev.city].filter(Boolean).join(', ')) + '</div>' +
    '<div class="meta">' + (cleanSponsors_(ev.sponsors) ? 'Sponsors: ' + rsEsc_(cleanSponsors_(ev.sponsors)) + ' · ' : '') + guests.length + ' approved' + (ev.targetAttendees ? ' (target ' + rsEsc_(ev.targetAttendees) + ')' : '') + '</div>' +
    '<div class="links">' + (door ? '<a href="' + rsEsc_(door) + '" target="_blank">Door check-in</a>' : '') + '<a href="' + rsEsc_(L.nametags) + '" target="_blank">Name tags</a><a href="' + rsEsc_(L.recap) + '" target="_blank">Recap</a><a href="javascript:print()">Print</a></div>' +
    '<h2>Logistics</h2>' + field('venueContact', 'Venue contact', 'Name, phone, email') + field('timeline', 'Timeline', '6:30 arrivals · 7:00 seated · 7:15 welcome …') +
    field('seating', 'Seating', 'Who sits where, host spots') + field('notes', 'Other notes', 'Parking, AV, menu, budget') +
    '<button type="button" class="btn" id="save">Save</button> <button type="button" class="btn ghost" id="venue">Email the venue</button> <span id="st">' + (rs[5] ? 'Last saved by ' + rsEsc_(rs[5]) : '') + '</span>' +
    '<h2>Discussion</h2>' + (topics.length ? topics.map(function (t) {
      return '<details class="tp"><summary>' + rsEsc_(t.question) + ' <span class="meta">(' + t.answers.length + ')</span></summary><ul>' + t.answers.map(function (a) { return '<li>' + rsEsc_(a.text) + ' <span class="meta">' + rsEsc_([a.name, a.company].filter(Boolean).join(', ')) + '</span></li>'; }).join('') + '</ul></details>';
    }).join('') : '<p class="meta">No answers to the RSVP topic questions yet.</p>') +
    field('questions', 'Discussion questions', 'Click "Suggest questions" to draft them from what guests wrote, then edit') +
    '<button type="button" class="btn ghost" id="suggest">Suggest questions</button> <span id="st2"></span>' +
    '<h2>Dietary needs (' + diets.length + ')</h2>' + (diets.length ? '<div class="diet">' + diets.map(function (g) { return '<div><b>' + rsEsc_(g.name) + '</b>: ' + rsEsc_(g.diet) + '</div>'; }).join('') + '</div>' : '<p class="meta">None noted on the RSVP form.</p>') +
    ((R.hostTeam || []).length ? '<h2>Host team</h2><p>' + R.hostTeam.map(function (p) { return rsEsc_(p.name) + (p.company ? ' (' + rsEsc_(p.company) + ')' : ''); }).join(', ') + '</p>' : '') +
    '<h2>Guests (' + guests.length + ')</h2><table><tr><th>Name</th><th>Company</th><th>Title</th></tr>' +
    guests.map(function (g) { return '<tr><td>' + rsEsc_(g.name) + '</td><td>' + rsEsc_(g.company) + '</td><td>' + rsEsc_(g.title) + '</td></tr>'; }).join('') + '</table>' +
    '</div><script>var EV=' + JSON.stringify(slug) + ';document.getElementById("save").onclick=function(){var p={};Array.prototype.forEach.call(document.querySelectorAll("textarea[data-k]"),function(t){p[t.getAttribute("data-k")]=t.value;});' +
    'var s=document.getElementById("st");s.textContent="Saving…";google.script.run.withSuccessHandler(function(r){s.textContent=r&&r.success?"Saved":((r&&r.error)||"Not saved");}).withFailureHandler(function(e){s.textContent=e.message;}).saveRunSheet(EV,p);};' +
    'document.getElementById("venue").onclick=function(){var s=document.getElementById("st");s.textContent="Saving and drafting…";var p={};Array.prototype.forEach.call(document.querySelectorAll("textarea[data-k]"),function(t){p[t.getAttribute("data-k")]=t.value;});' +
    'google.script.run.withSuccessHandler(function(){google.script.run.withSuccessHandler(function(r){s.textContent=r&&r.success?"Draft is in Gmail"+(r.to?" (to "+r.to+")":" (add the venue\u2019s email in the To line)"):((r&&r.error)||"Not drafted");}).withFailureHandler(function(e){s.textContent=e.message;}).draftVenueEmail(EV);}).saveRunSheet(EV,p);};' +
    'document.getElementById("suggest").onclick=function(){var s=document.getElementById("st2"),b=this;b.disabled=true;s.textContent="Writing…";google.script.run.withSuccessHandler(function(r){b.disabled=false;if(r&&r.success){var t=document.querySelector("textarea[data-k=questions]");t.value=r.questions;s.textContent="Drafted and saved. Edit as you like, then Save.";}else s.textContent=(r&&r.error)||"Not drafted";}).withFailureHandler(function(e){b.disabled=false;s.textContent=e.message;}).suggestDiscussionQuestions(EV);};</script></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Run sheet: ' + title);
}

/** Staff (run sheet page): save venue contact / timeline / seating / notes. */
function saveRunSheet(eventId, patch) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (e) { return { success: false, error: 'Busy, try again.' }; }
  try {
    var found = runSheetRow_(slug), rec = found.rec.slice();
    while (rec.length < RUNSHEET_HEADERS_.length) rec.push('');
    Object.keys(RS_COL_).forEach(function (k) { if (patch && patch[k] !== undefined) rec[RS_COL_[k]] = String(patch[k] || '').substring(0, 5000); });
    rec[5] = reviewerDisplayName_(getReviewerEmail_()) || 'Event Dash';
    rec[6] = new Date();
    var sh = wfSheet_(RUNSHEET_SHEET_, RUNSHEET_HEADERS_);
    if (found.at > 0) sh.getRange(found.at, 1, 1, rec.length).setValues([rec]); else sh.appendRow(rec);
  } finally { lock.releaseLock(); }
  return { success: true };
}

/** The door page link without creating a new key (only if one exists). */
function checkinLinkFor_(ev) {
  var key = checkinKeyFor_(checkinSlug_(ev.eventName));
  return key ? getWebAppUrl().split('?')[0] + '?view=checkin&event=' + checkinSlug_(ev.eventName) + '&k=' + key : '';
}

/** Staff (Dash): run sheet link. */
function getRunSheetLink(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  return { success: true, url: wfLinks_(checkinSlug_(ev.eventName)).runsheet };
}

// ───────────────────────── after the event ─────────────────────────

/** Average of the survey's rating question (1-5 or 1-10), or null. */
function surveyRating_(ev) {
  try {
    var sheet = surveySheetFor_(ev);
    if (!sheet || sheet.getLastRow() < 2) return null;
    var data = sheet.getDataRange().getValues();
    for (var j = 0; j < data[0].length; j++) {
      if (!/rate|rating|likely|recommend|score|scale|out of|1-10|1 to 10/i.test(String(data[0][j] || ''))) continue;
      var nums = [];
      for (var i = 1; i < data.length; i++) { var v = parseFloat(data[i][j]); if (!isNaN(v) && v >= 0 && v <= 10) nums.push(v); }
      if (nums.length < Math.max(1, Math.floor((data.length - 1) / 2))) continue;
      var avg = nums.reduce(function (a, b) { return a + b; }, 0) / nums.length;
      return { avg: Math.round(avg * 10) / 10, outOf: nums.some(function (n) { return n > 5; }) ? 10 : 5, n: nums.length, question: String(data[0][j]).substring(0, 120) };
    }
  } catch (e) { Logger.log('surveyRating_: ' + e.message); }
  return null;
}

/** Numbers a sponsor cares about. partner (optional) narrows intros and meetings to them. */
function eventScorecard_(slug, partner, R) {
  R = R || buildRecap_(slug);
  if (!R || !R.success) return null;
  var ev = getEventByIdLite_(slug) || {};
  var c = R.counts || {}, pn = wfNorm_(partner);
  var mine = function (name) { return !pn || wfNorm_(name) === pn || wfNorm_(name).indexOf(pn) === 0 || pn.indexOf(wfNorm_(name)) === 0; };
  var brandSide = (R.attendees || []).length;
  var senior = (R.seniority || []).filter(function (s) { return /C-suite|VP/.test(s.label); }).reduce(function (a, s) { return a + s.count; }, 0);
  var intros = 0;
  try { intros = introQueueRows_().filter(function (r) { return String(r.Key).indexOf(slug + '|') === 0 && String(r.Status) !== 'Skipped' && mine(r.Partner); }).length; } catch (e) {}
  var fb = []; try { fb = listPartnerFeedback_(slug).filter(function (f) { return mine(f.partner); }); } catch (e2) {}
  var out = {
    title: R.event.title, date: String(R.event.date || '').substring(0, 10), partner: partner || '',
    approved: c.approved || 0, attended: R.attendanceRecorded ? (c.checkedIn || 0) : null, target: R.event.target || 0,
    showRate: R.attendanceRecorded && c.approved ? Math.round(100 * (c.checkedIn || 0) / c.approved) : null,
    brandSide: brandSide, seniorPct: brandSide ? Math.round(100 * senior / brandSide) : 0, brands: (R.brands || []).length,
    intros: intros, meetings: fb.filter(function (f) { return f.meeting === 'Yes'; }).length,
    highQuality: fb.filter(function (f) { return f.quality === 'High'; }).length,
    rating: surveyRating_(ev)
  };
  out.text = [
    out.title + (out.date ? ' (' + out.date + ')' : '') + (partner ? ' · ' + partner : ''),
    out.attended !== null ? 'Attended: ' + out.attended + ' of ' + out.approved + ' approved (' + out.showRate + '% show rate)' + (out.target ? ', target ' + out.target : '') : 'Approved: ' + out.approved + (out.target ? ' of a ' + out.target + ' target' : ''),
    'Brand-side leaders: ' + out.brandSide + ' (' + out.seniorPct + '% VP and above), ' + out.brands + ' brands',
    'Intros requested by guests: ' + out.intros,
    'Meetings booked so far: ' + out.meetings + (out.highQuality ? ' · High-quality conversations: ' + out.highQuality : ''),
    out.rating ? 'Guest rating: ' + out.rating.avg + ' / ' + out.rating.outOf + ' (' + out.rating.n + ' responses)' : ''
  ].filter(Boolean).join('\n');
  return out;
}

/** Staff (recap): the event's scorecard, overall and per sponsor. */
function getEventScorecard(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName), R = buildRecap_(slug);
  var all = eventScorecard_(slug, '', R);
  var per = (sponsorListFor_(ev) || []).map(function (p) { return eventScorecard_(slug, p, R); }).filter(Boolean);
  return { success: true, overall: all, sponsors: per };
}

/** 30 days on: one draft per sponsor. Returns how many were made. */
function sponsorCheckInDrafts_(ev) {
  var slug = checkinSlug_(ev.eventName), title = ev.externalEventName || ev.eventName;
  var rows = []; try { rows = introQueueRows_().filter(function (r) { return String(r.Key).indexOf(slug + '|') === 0 && String(r.Status) === 'Ready for Spot'; }); } catch (e) {}
  var links = []; try { links = listPartnerRecapLinks_(slug) || []; } catch (e2) {}
  var made = 0, made_to = 0;
  (sponsorListFor_(ev) || []).forEach(function (partner) {
    var pn = wfNorm_(partner);
    var mine = rows.filter(function (r) { return wfNorm_(r.Partner) === pn; });
    var link = links.filter(function (l) { return !l.off && wfNorm_(l.partner) === pn; })[0];
    var lines = ['Hi there,', '', 'It has been about a month since ' + title + ', and I wanted to check in on how the follow-ups have gone.', ''];
    if (mine.length) {
      lines.push('These guests asked to be introduced to you:');
      mine.forEach(function (r) { lines.push('- ' + r.Name + [r.Title, r.Company].filter(Boolean).map(function (x, i) { return (i ? ' at ' : ', ') + x; }).join('')); });
      lines.push('', 'Did any of these turn into a meeting or an active conversation?');
    } else {
      lines.push('Did any of the conversations from the evening turn into meetings or active opportunities?');
    }
    lines.push(link ? 'You can mark each person on your recap page, which takes about a minute: ' + link.url + '\n\nA quick reply works just as well.' : 'A quick reply with names is perfect.');
    lines.push('', 'It helps us make the next one even more useful for you.', '', 'Regards,', 'Stan');
    var subject = 'Checking in on ' + title;
    var to = ''; try { to = sponsorContacts_(partner).join(','); } catch (ce) {}
    if (to) made_to++;
    try { GmailApp.createDraft(to, subject, lines.join('\n'), { from: CONFIG.CONFIRMATION_FROM_EMAIL, name: 'Stan Rosenberg' }); made++; }
    catch (e3) { try { GmailApp.createDraft(to, subject, lines.join('\n'), { name: 'Stan Rosenberg' }); made++; } catch (e4) { Logger.log('sponsor check-in draft ' + partner + ': ' + e4.message); } }
  });
  return made;
}

/** Guest history by email for Dash search: attended, no-shows, intros asked. */
function guestHistoryMap_() {
  var att = {}; try { att = attendanceHistoryMap_() || {}; } catch (e) {}
  var intros = {};
  try { introQueueRows_().forEach(function (r) { var em = String(r.Email || '').toLowerCase(); if (em && String(r.Status) !== 'Skipped') intros[em] = (intros[em] || 0) + 1; }); } catch (e2) {}
  return function (email) {
    var em = String(email || '').toLowerCase(), a = att[em] || {}, parts = [];
    if (a.a) parts.push('attended ' + a.a);
    if (a.n) parts.push(a.n + ' no-show' + (a.n === 1 ? '' : 's'));
    if (intros[em]) parts.push(intros[em] + ' intro' + (intros[em] === 1 ? '' : 's') + ' asked');
    return parts.join(' · ');
  };
}

// ───────────────────────── sponsor contacts (11/7) ─────────────────────────

/**
 * Who a sponsor email goes to: the "Sponsor contacts" saved on the partner's
 * Partner Hub page, or else the sponsor's own team from their most recent
 * past event (people on the RSVP list whose company is the sponsor). Up to 3.
 */
function sponsorContacts_(partner) {
  var rows = {}; try { rows = phRows_(); } catch (e) {}
  var hub = Object.keys(rows).map(function (k) { return rows[k]; }).filter(function (h) { return phMatches_(partner, [h.partner].concat(h.aka || [])); })[0];
  if (hub && (hub.contacts || []).length) return hub.contacts.slice(0, 3);
  return sponsorContactsFromEvents_(partner, hub ? hub.aka : []);
}

function sponsorContactsFromEvents_(partner, aka) {
  var names = [partner].concat(aka || []), pn = names.map(wfNorm_).filter(function (x) { return x.length >= 3; });
  var domain = String(CONFIG.APPROVER_DOMAIN || 'stormkingconsulting.co').toLowerCase();
  var evs = []; try { evs = phEventsFor_(partner, aka); } catch (e) {}
  for (var i = 0; i < Math.min(evs.length, 3); i++) {
    var R = buildRecap_(checkinSlug_(evs[i].eventName));
    var found = (R && R.hostTeam || []).filter(function (p) {
      var em = String(p.email || '').toLowerCase(), co = wfNorm_(p.company), dom = wfNorm_((em.split('@')[1] || '').split('.')[0]);
      return em && em.split('@')[1] !== domain && pn.some(function (n) { return (co && (co.indexOf(n) === 0 || n.indexOf(co) === 0)) || (dom && (dom === n || n.indexOf(dom) === 0)); });
    }).map(function (p) { return String(p.email).toLowerCase(); });
    if (found.length) return found.filter(function (x, j, a) { return a.indexOf(x) === j; }).slice(0, 3);
  }
  return [];
}

// ───────────────────────── copy setup from a past event (11/7) ─────────────────────────

/** Past events, same type first, newest first. */
function pastEventsLike_(ev) {
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return getEventsFromConfig_lite_().filter(function (e) { return e.row !== ev.row && String(e.eventDate || '').substring(0, 10) < today && e.eventName; })
    .sort(function (a, b) { return (a.eventType === ev.eventType ? 0 : 1) - (b.eventType === ev.eventType ? 0 : 1) || String(b.eventDate).localeCompare(String(a.eventDate)); });
}

/**
 * opts: { automation, runsheet, target, questions }.
 *   automation: reminder / survey nudge modes and the sponsor brief switch (not done stamps or the Apollo sequence)
 *   runsheet:   timeline, seating and notes (venue contact too when it's the same venue)
 *   target:     target, RSVP goal and "who it's for"
 *   questions:  the RSVP questions (replaces this event's)
 */
function copyEventSetup_(target, source, opts) {
  opts = opts || {};
  var tSlug = checkinSlug_(target.eventName), sSlug = checkinSlug_(source.eventName), done = [];
  if (opts.automation) {
    var all = allAutoSettings_(), src = all[sSlug], cur = all[tSlug] || autoDefaults_();
    if (src) {
      cur.reminders = src.reminders; cur.surveyNudge = src.surveyNudge; cur.sponsorBrief = src.sponsorBrief;
      writeAutoSettings_(tSlug, cur); done.push('reminder settings');
    }
  }
  if (opts.runsheet) {
    var s = runSheetRow_(sSlug).rec;
    if (s[2] || s[3] || s[4] || s[1]) {
      var found = runSheetRow_(tSlug), rec = found.rec.slice();
      var sameVenue = wfNorm_(target.venue) && wfNorm_(target.venue) === wfNorm_(source.venue);
      if (sameVenue && !rec[1]) rec[1] = s[1];
      [2, 3, 4].forEach(function (i) { if (!rec[i]) rec[i] = s[i]; });
      rec[5] = 'Copied from ' + (source.externalEventName || source.eventName); rec[6] = new Date();
      var sh = wfSheet_(RUNSHEET_SHEET_, RUNSHEET_HEADERS_);
      if (found.at > 0) sh.getRange(found.at, 1, 1, rec.length).setValues([rec]); else sh.appendRow(rec);
      done.push('run sheet' + (sameVenue ? ' (with the venue contact)' : ''));
    }
  }
  if (opts.target) {
    var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
    var src2 = sheet.getRange(source.row, 7, 1, 2).getValues()[0];
    if (src2[0]) sheet.getRange(target.row, 7, 1, 2).setValues([[src2[0], src2[1] || '']]);
    if (source.audience) sheet.getRange(target.row, 47).setValue(source.audience);  // AU
    try { bustEventsCache_(); } catch (be) {}
    done.push('target and who it\'s for');
  }
  if (opts.questions) {
    var q = getRsvpQuestions_(source.eventName);
    if (q.length) { saveRsvpQuestions(target.eventName, q); done.push(q.length + ' RSVP questions'); }
  }
  return done;
}

/** Staff (Event Setup): past events to copy from, with the suggested one first. */
function getCopySetupOptions(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  return { success: true, type: ev.eventType || '', events: pastEventsLike_(ev).slice(0, 25).map(function (e) {
    return { row: e.row, label: String(e.eventDate || '').substring(0, 10) + ' · ' + (e.externalEventName || e.eventName) + (e.eventType ? ' (' + e.eventType + ')' : '') };
  }) };
}

/** Staff (Event Setup): copy the ticked parts from a past event. */
function copyEventSetup(eventRow, sourceRow, opts) {
  requireStaff_();
  var ev = checkinEventByRow_(parseInt(eventRow, 10)), src = checkinEventByRow_(parseInt(sourceRow, 10));
  if (!ev || !src) return { success: false, error: 'Event not found.' };
  var done = copyEventSetup_(ev, src, opts || {});
  return { success: true, copied: done, from: src.externalEventName || src.eventName };
}

/** New events (addNewEvent): start from the last event of the same type's reminder settings and run sheet. */
function autoCopyFromLastOfType_(newRow) {
  try { bustEventsCache_(); } catch (e) {}
  var ev = checkinEventByRow_(newRow);
  if (!ev || !ev.eventType) return [];
  var src = pastEventsLike_(ev).filter(function (e) { return e.eventType === ev.eventType; })[0];
  return src ? copyEventSetup_(ev, src, { automation: true, runsheet: true }) : [];
}

// ───────────────────────── run sheet: discussion and venue email (11/7) ─────────────────────────

var RS_IDENTITY_RE_ = /^(first|last)? ?name|name tag|e-?mail|title|role|company|organi[sz]ation|linkedin|phone|dietary|allerg|extended your invitation|who invited|industry friends|consulting with/i;

/** What guests wrote to the RSVP's topic questions, approved guests only. [{ question, answers: [{ name, company, text }] }] */
function rsvpTopicAnswers_(ev) {
  if (!ev || !ev.responseSheetUrl) return [];
  var data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues();
  if (data.length < 2) return [];
  var c = checkinCols_(data[0]), st = statusColIndexFromHeaders_(data[0]);
  var cols = [];
  data[0].forEach(function (h, i) {
    var label = String(h || '').trim();
    if (!label || RS_IDENTITY_RE_.test(label) || /timestamp|status|reviewed|finalized|checked in|nudged|apollo|referred|variant|finalize|token|submitted/i.test(label)) return;
    if (label.length < 12) return;  // short system columns
    cols.push({ i: i, q: label });
  });
  var out = cols.map(function (col) { return { question: col.q, answers: [] }; });
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    if (!rowIsAttending_(row, st)) continue;
    var name = c.first >= 0 ? (String(row[c.first] || '') + ' ' + (c.last >= 0 ? String(row[c.last] || '') : '')).trim() : (c.name >= 0 ? String(row[c.name] || '').trim() : '');
    cols.forEach(function (col, k) {
      var t = String(row[col.i] == null ? '' : row[col.i]).trim();
      if (!t || /^(n\/?a|none|no|-+|nothing|tbd)\.?$/i.test(t)) return;
      out[k].answers.push({ name: name, company: c.org >= 0 ? String(row[c.org] || '').trim() : '', text: t.substring(0, 600) });
    });
  }
  return out.filter(function (t) { return t.answers.length; });
}

/** Staff (run sheet): draft 6 to 8 discussion questions from the RSVP answers and save them. */
function suggestDiscussionQuestions(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var topics = rsvpTopicAnswers_(ev);
  if (!topics.length) return { success: false, error: 'No answers to the RSVP topic questions yet.' };
  var answers = topics.map(function (t) { return 'Q: ' + t.question + '\n' + t.answers.map(function (a) { return '- ' + a.text; }).join('\n'); }).join('\n\n').substring(0, 12000);
  var prompt = 'You help Stan, who hosts small, off-the-record peer dinners and roundtables for senior ecommerce and marketing leaders at consumer brands. ' +
    'Event: ' + (ev.externalEventName || ev.eventName) + (ev.eventTopic ? '. Theme: ' + ev.eventTopic : '') + (cleanSponsors_(ev.sponsors) ? '. Hosted with ' + cleanSponsors_(ev.sponsors) + ' (do not make it about them).' : '.') + '\n\n' +
    'What guests said they want to discuss (from the RSVP form):\n' + answers + '\n\n' +
    'Write 6 to 8 open discussion questions for the host, in the order they would flow through the evening: an easy opener, the themes most guests raised, one forward-looking closer. ' +
    'Peer to peer, practical, no vendor pitch, no names, no em dashes. Return only the numbered questions, one per line.';
  var text = String(callClaude_(prompt) || '').replace(/\s*[\u2014\u2013]\s*/g, ', ').trim();
  if (!text) return { success: false, error: 'The AI came back empty. Try again.' };
  saveRunSheet(eventId, { questions: text });
  return { success: true, questions: text };
}

/** Staff (run sheet): a Gmail draft to the venue with headcount, timeline, seating and dietary needs. Never sent. */
function draftVenueEmail(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName), rs = runSheetRow_(slug).rec;
  var contact = String(rs[1] || ''), to = (contact.match(/[^\s<>,;]+@[^\s<>,;]+\.[a-z]{2,}/i) || [''])[0];
  var first = (contact.replace(to, '').trim().match(/^[A-Za-z][A-Za-z'-]+/) || [''])[0];
  var guests = runSheetGuests_(ev), diets = guests.filter(function (g) { return g.diet; });
  var d = String(ev.eventDate || '').substring(0, 10).split('-');
  var nice = d.length === 3 ? Utilities.formatDate(new Date(Date.UTC(+d[0], +d[1] - 1, +d[2], 12)), 'UTC', 'EEEE, MMMM d') : '';
  var time = ev.startTime ? formatTimeForDisplay_(ev.startTime) : '';
  var lines = ['Hi ' + (first || 'there') + ',', '',
    'Looking forward to ' + (nice || 'our event') + '. Here are the details for our group so far.', '',
    'Guests: ' + guests.length + ' confirmed' + (time ? ', arriving from ' + time : '') + '.'];
  if (String(rs[2] || '').trim()) lines.push('', 'Timeline:', String(rs[2]).trim());
  if (String(rs[3] || '').trim()) lines.push('', 'Seating:', String(rs[3]).trim());
  lines.push('', diets.length ? 'Dietary needs:' : 'No dietary restrictions have come in so far.');
  diets.forEach(function (g) { lines.push('- ' + g.name + ': ' + g.diet); });
  lines.push('', 'I will confirm the final headcount the day before. Please let me know if you need anything else from us.', '', 'Regards,', 'Stan');
  var subject = 'Storm King group' + (nice ? ' on ' + nice : '') + ': headcount, timeline and dietary needs';
  try { GmailApp.createDraft(to, subject, lines.join('\n'), { from: CONFIG.CONFIRMATION_FROM_EMAIL, name: 'Stan Rosenberg' }); }
  catch (e) { GmailApp.createDraft(to, subject, lines.join('\n'), { name: 'Stan Rosenberg' }); }
  return { success: true, to: to, guests: guests.length, diets: diets.length };
}

/**
 * SponsorIntros.gs · CODE_VERSION 78 · "Open to an intro?" link in the
 * sorry-we-missed-you email (Stan, 10/29: "make sure we see if anyone would be
 * willing to take an intro with the sponsor(s)... a great way to continue
 * supporting our partner community").
 *
 * ?view=intro&event={slug}: the guest types the email they RSVP'd with, ticks
 * which sponsor(s) they'd like to meet (all ticked by default when there are
 * several) and can add a line about what they're working on. Nothing is
 * required beyond the email, and the page never says whether an address is on
 * the guest list.
 *
 * When the email is on the event's RSVP list, the request is saved on an
 * "Intro Requests" tab of the Config sheet, Stan gets an Asana task
 * (AsanaTasks.gs) and Slack gets a short post. Addresses that aren't on the list
 * are saved but flagged, with no task. Max 3 tries per email per event per day.
 * The staff recap lists the requests under Follow-up requests.
 */

var INTRO_REQUESTS_SHEET_ = 'Intro Requests';
var INTRO_REQUESTS_HEADERS_ = ['Event', 'When', 'Email', 'Name', 'Company', 'Sponsors', 'Note', 'On Guest List', 'Asana Task'];

function sponsorListFor_(ev) {
  return String(cleanSponsors_(ev && ev.sponsors) || '').split(/\s*(?:,|&|\+|\band\b)\s*/i)
    .map(function (s) { return s.trim(); }).filter(function (s) { return s; });
}

function introLinkFor_(ev) {
  return getWebAppUrl().split('?')[0] + '?view=intro&event=' + checkinSlug_(ev.eventName);
}

function renderIntroRequestPage_(e, eventId) {
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  var esc = function (s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var sponsors = ev ? sponsorListFor_(ev) : [];
  var title = ev ? esc(ev.externalEventName || ev.eventName) : '';
  var who = sponsors.length ? esc(postEventSponsorWords_(ev.sponsors)) : 'the partners who hosted it';
  var body = !ev
    ? '<h1>Event not found</h1><p>Reply to the email you got from us and we\'ll sort it out.</p>'
    : '<div class="eyebrow">Open to an intro?</div><h1>' + title + '</h1>' +
      '<p>We\'re sorry we missed you. If you\'d be open to a quick introduction to ' + who + ', let us know below. No pressure at all, and we\'ll only connect you if you say yes here.</p>' +
      '<form id="f"><label for="em">The email you RSVP\'d with</label><input id="em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" required>' +
      (sponsors.length > 1 ? '<fieldset><legend>Who would you like to meet?</legend>' + sponsors.map(function (s, i) {
        return '<label class="ck"><input type="checkbox" name="sp" value="' + esc(s) + '" checked> ' + esc(s) + '</label>';
      }).join('') + '</fieldset>' : '') +
      '<label for="nt">Anything helpful for the intro? (optional)</label><textarea id="nt" rows="3" maxlength="600" placeholder="What you\'re working on, or what you\'d like to learn"></textarea>' +
      '<button id="b" type="submit">Yes, introduce me</button></form><p id="m" class="msg" role="status"></p>' +
      '<script>document.getElementById("f").onsubmit=function(ev){ev.preventDefault();var b=document.getElementById("b"),m=document.getElementById("m"),v=document.getElementById("em").value.trim();' +
      'if(!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(v)){m.textContent="Check the email address.";return;}' +
      'var sp=[].slice.call(document.querySelectorAll("input[name=sp]:checked")).map(function(x){return x.value;});' +
      'if(document.querySelectorAll("input[name=sp]").length&&!sp.length){m.textContent="Pick at least one.";return;}' +
      'b.disabled=true;b.textContent="Sending…";' +
      'google.script.run.withSuccessHandler(function(r){m.textContent=(r&&r.message)||"Thanks.";if(r&&r.success){document.getElementById("f").style.display="none";}else{b.disabled=false;b.textContent="Yes, introduce me";}})' +
      '.withFailureHandler(function(){b.disabled=false;b.textContent="Yes, introduce me";m.textContent="Something went wrong. Please just reply to our email instead.";})' +
      '.requestSponsorIntro(' + JSON.stringify(eventId) + ',v,sp,document.getElementById("nt").value);};</script>';
  return HtmlService.createHtmlOutput(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Storm King Consulting</title><meta name="robots" content="noindex">' +
    '<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,600&family=Inter:wght@400;600;800&display=swap" rel="stylesheet">' +
    '<style>body{margin:0;background:#F3F4EE;font-family:Inter,Helvetica,Arial,sans-serif;color:#3B4746}' +
    '.top{background:#17453F;border-top:4px solid #9CA77E;height:14px}.box{max-width:520px;margin:0 auto;padding:32px 16px}' +
    '.card{background:#fff;border:1px solid #DCE2D3;border-radius:16px;padding:28px 22px}' +
    '.eyebrow{font-size:12px;font-weight:800;letter-spacing:2.4px;text-transform:uppercase;color:#5F6C40}' +
    'h1{font-family:Newsreader,Georgia,serif;font-weight:600;font-size:28px;line-height:1.15;color:#17453F;margin:8px 0 12px}p{font-size:16px;line-height:1.55}' +
    'label{display:block;font-weight:700;font-size:14px;color:#17453F;margin:18px 0 6px}fieldset{border:0;padding:0;margin:18px 0 0}legend{font-weight:700;font-size:14px;color:#17453F;margin-bottom:4px}' +
    'label.ck{display:flex;align-items:center;gap:10px;font-weight:600;font-size:16px;color:#3B4746;margin:6px 0;min-height:40px}label.ck input{width:20px;height:20px;min-height:0;accent-color:#225C53}' +
    'input,textarea{width:100%;box-sizing:border-box;min-height:50px;padding:12px 14px;border:1.5px solid #DCE2D3;border-radius:12px;font-size:16px;font-family:inherit}' +
    'input:focus,textarea:focus{outline:none;border-color:#225C53}button{width:100%;min-height:52px;margin-top:16px;border:none;border-radius:30px;background:#225C53;color:#fff;font-size:16px;font-weight:800;font-family:inherit;cursor:pointer}' +
    'button[disabled]{opacity:.6}.msg{font-size:15px;color:#225C53;min-height:22px}</style></head>' +
    '<body><div class="top"></div><div class="box"><div class="card">' + body + '</div></div></body></html>'
  ).setTitle(ev ? 'Open to an intro? · ' + (ev.externalEventName || ev.eventName) : 'Storm King Consulting')
   .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function introRequestsSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(INTRO_REQUESTS_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(INTRO_REQUESTS_SHEET_);
    sh.getRange(1, 1, 1, INTRO_REQUESTS_HEADERS_.length).setValues([INTRO_REQUESTS_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Public (the page above). Same answer whether or not the email is on the list. */
function requestSponsorIntro(eventId, email, sponsors, note) {
  var same = { success: true, message: 'Thank you. We\'ll make the introduction by email in the next few days.' };
  var addr = String(email || '').trim().toLowerCase();
  if (!isValidEmail_(addr)) return { success: false, message: 'Check the email address.' };
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev) return same;

  var cache = CacheService.getScriptCache();
  var rk = 'introreq_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, eventId + '|' + addr)).substring(0, 22);
  var n = Number(cache.get(rk) || 0);
  if (n >= 3) return same;
  cache.put(rk, String(n + 1), 86400);

  var allowed = sponsorListFor_(ev);
  var picked = (sponsors || []).map(String).filter(function (s) { return allowed.indexOf(s) !== -1; });
  if (!picked.length) picked = allowed;
  note = String(note || '').trim().substring(0, 600);

  var guest = {}, onList = false;
  try {
    var event = getEventById_(eventId);
    var sheet = openResponseSheet_(event);
    var rowNum = sheet ? findRsvpRowByEmail_(sheet, addr) : -1;
    if (rowNum > 1) { guest = readGuestFromRow_(sheet, rowNum); onList = true; }
  } catch (e) { Logger.log('requestSponsorIntro lookup: ' + e.message); }

  var row = [eventId, new Date(), addr, guest.fullName || '', guest.org || '', picked.join(', '), note, onList ? 'Yes' : 'No', ''];
  var sh = introRequestsSheet_();
  sh.appendRow(row);
  if (!onList) return same;

  var who = (guest.fullName || addr) + (guest.org ? ' (' + guest.org + ')' : '');
  var task = { success: false };
  // 11/7: once Spot picks up event intros, the intro goes out from Spot instead of an Asana task.
  if (typeof spotIntrosOn_ === 'function' && spotIntrosOn_()) {
    try { queueEventIntros_(ev); } catch (qe) { Logger.log('Intro queue: ' + qe.message); }
    return same;
  }
  try {
    task = createFollowUpTask_({
      ev: ev,
      name: 'Intro request: ' + who + ' → ' + picked.join(', ') + ' (missed ' + eventLabelFor_(ev) + ')',
      notes: who + (guest.title ? ', ' + guest.title : '') + ' couldn\'t make ' + eventLabelFor_(ev) + ' but asked for an introduction to ' + picked.join(', ') + '.\n\n' +
        'Email: ' + addr + '\n' + (note ? 'Their note: ' + note + '\n' : '') + '\nFrom the "Open to an intro?" link in the sorry-we-missed-you email.\nRecap: ' + recapUrlFor_(ev)
    });
    if (task.success) sh.getRange(sh.getLastRow(), 9).setValue(task.url);
  } catch (te) { Logger.log('Intro request Asana: ' + te.message); }
  try {
    slackEventNote_(ev, who + ' missed it but wants an intro to ' + picked.join(', ') + '.' + (task.success ? ' Asana task made for Stan.' : ''), 'followups');
  } catch (se) {}
  return same;
}

/** Recap (staff): intro requests from the missed-you link. */
function listIntroRequests_(slug) {
  var sh = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName(INTRO_REQUESTS_SHEET_);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, INTRO_REQUESTS_HEADERS_.length).getValues()
    .filter(function (r) { return String(r[0]) === slug && String(r[7]) === 'Yes'; })
    .map(function (r) { return { name: String(r[3] || r[2]), company: String(r[4] || ''), sponsors: String(r[5] || ''), note: String(r[6] || ''), asanaUrl: String(r[8] || '') }; });
}

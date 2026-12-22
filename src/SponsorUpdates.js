/**
 * SponsorUpdates.gs · CODE_VERSION 80 · What sponsors see before the event
 * (Stan, 11/20: "external version of timeline/updates that can be shared with
 * event sponsors" and "an automated Slack message weekly that can be shared
 * with the sponsor for updates").
 *
 * 1. THE SPONSOR UPDATE PAGE  ?view=sponsorupdate&event={slug}&k={key}
 *    One link per event, made from the Dash (More → Sponsor updates), no sign-in.
 *    It shows:
 *      - RSVPs against the target: approved, pending review, waitlist;
 *      - confirmed brands (the same screened list the landing page shows);
 *      - who's coming: approved guests' titles and companies, never names or
 *        emails. The sponsors' own people and Storm King are left out;
 *      - the timeline: invites, the 2-week (80%) and 1-week (full) checkpoints,
 *        reminders, event day, recap. Each is done or upcoming, with the
 *        checkpoint result once it's passed;
 *      - every weekly update that was approved and posted.
 *    The link can be turned off or replaced from the Dash at any time.
 *
 * 2. THE WEEKLY SLACK UPDATE  (Fridays around 10am ET; installSponsorUpdateTrigger, run once)
 *    For each upcoming event with sponsors (next 60 days), one short update per
 *    sponsor, built from the same numbers. Nothing goes to a partner on its own:
 *      - it's saved as "Waiting for approval" on a "Sponsor Updates" tab;
 *      - our Slack gets one message with a "Review and post" link per update;
 *      - the link opens a staff page (internal deployment, Google sign-in) to
 *        edit the text, then Approve and post (to the partner's shared Slack
 *        channel, through the bot) or Skip.
 *    The partner's channel is set per partner (Dash → Sponsor updates, saved on
 *    the Partner Hub tab). The bot (SLACK_BOT_TOKEN) has to be added to that
 *    channel. A partner with no channel saved still gets an update made, with a
 *    Copy text button, so it can be pasted into email.
 */

var SFU_PREFIX_ = 'SPONSOR_UPDATE_';
var SFU_SHEET_ = 'Sponsor Updates';
var SFU_HEADERS_ = ['Id', 'Event', 'Partner', 'Channel', 'Text', 'Status', 'Created At', 'Decided By', 'Decided At', 'Slack Ts', 'Week'];
var SFU_WAITING_ = 'Waiting for approval', SFU_POSTED_ = 'Posted', SFU_SKIPPED_ = 'Skipped', SFU_NOCHANNEL_ = 'No channel saved', SFU_SENT_ = 'Sent another way';
var SFU_RANK_ = { 'C-Suite': 4, 'VP': 3, 'Head': 2.5, 'Director': 2, 'Senior': 1, 'Manager': 1 };

function sfuEsc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function sfuTz_() { return Session.getScriptTimeZone(); }
function sfuToday_() { return Utilities.formatDate(new Date(), sfuTz_(), 'yyyy-MM-dd'); }

/** yyyy-MM-dd + n days, as yyyy-MM-dd (noon UTC, so no DST surprises). */
function sfuAddDays_(ymd, n) {
  var p = String(ymd).split('-');
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12) + n * 86400000);
  return d.toISOString().substring(0, 10);
}
function sfuShort_(ymd) {
  var p = String(ymd || '').split('-');
  return p.length === 3 ? (+p[1]) + '/' + (+p[2]) : '';
}
function sfuLong_(ymd) {
  var p = String(ymd || '').split('-');
  if (p.length !== 3) return '';
  var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] + ', ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1] + ' ' + (+p[2]);
}

// ───────────────────────── the link ─────────────────────────

function sfuLink_(slug) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(SFU_PREFIX_ + slug) || 'null'); } catch (e) { return null; }
}
function sfuSaveLink_(slug, l) { PropertiesService.getScriptProperties().setProperty(SFU_PREFIX_ + slug, JSON.stringify(l)); }
function sfuUrl_(slug, key) { return getWebAppUrl().split('?')[0] + '?view=sponsorupdate&event=' + slug + '&k=' + key; }
function sfuLinkOk_(slug, key) { var l = sfuLink_(slug); return !!(l && !l.off && key && l.key === key); }

/** The event's link, made if it doesn't exist yet (and switched back on when asked). */
function sfuEnsureLink_(slug, reopen) {
  var l = sfuLink_(slug);
  if (!l) { l = { key: Utilities.getUuid().replace(/-/g, '').substring(0, 16), created: sfuToday_(), by: reviewerDisplayName_(getReviewerEmail_()) || 'Event Dash', off: false }; sfuSaveLink_(slug, l); }
  else if (reopen && l.off) { l.off = false; sfuSaveLink_(slug, l); }
  return l;
}

// ───────────────────────── the numbers ─────────────────────────

function sfuStampDetails_(slug) {
  var out = {};
  try {
    var sh = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Workflow Stamps');
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().forEach(function (r) { if (String(r[0]) === slug) out[String(r[1])] = String(r[3] || ''); });
  } catch (e) { Logger.log('sfuStampDetails_: ' + e.message); }
  return out;
}

function sfuLevel_(title) {
  var l = typeof levelFromTitle_ === 'function' ? levelFromTitle_(title) : '';
  return { label: l, rank: SFU_RANK_[l] || 0 };
}

/**
 * Everything the page and the weekly message show for one event. No guest
 * names or emails, ever.
 */
function sponsorUpdateData_(ev) {
  var slug = checkinSlug_(ev.eventName), d = String(ev.eventDate || '').substring(0, 10), today = sfuToday_();
  var sponsors = (typeof sponsorListFor_ === 'function' ? sponsorListFor_(ev) : String(ev.sponsors || '').split(/\s*,\s*/)).filter(Boolean);
  var target = Number(ev.targetAttendees) || 0;
  var c = {};
  try { var R = buildRecap_(slug); c = (R && R.counts) || {}; } catch (e) { Logger.log('sponsorUpdateData_ counts: ' + e.message); }
  var approved = c.approved || 0, waitlist = c.waitlisted || 0;
  var pending = Math.max(0, (c.requested || 0) - approved - waitlist - (c.declined || 0) - (c.cancelled || 0));
  var brands = { names: [], total: 0 };
  try { brands = getLpRsvpBrands_(ev) || brands; } catch (e2) {}
  // Who's coming: titles and companies of approved guests, most senior first.
  var guests = [];
  try {
    guests = nameTagGuests_(ev).filter(function (g) {
      var co = String(g.company || '');
      if (/storm\s*king/i.test(co)) return false;
      return !(typeof phMatches_ === 'function' && co && phMatches_(co, sponsors));
    }).map(function (g) { var L = sfuLevel_(g.title); return { title: String(g.title || '').trim(), company: String(g.company || '').trim(), level: L.label, rank: L.rank }; })
      .filter(function (g) { return g.title || g.company; })
      .sort(function (a, b) { return b.rank - a.rank || a.company.localeCompare(b.company); });
  } catch (e3) { Logger.log('sponsorUpdateData_ guests: ' + e3.message); }
  var mix = { csuite: 0, vp: 0, director: 0, other: 0 };
  guests.forEach(function (g) { if (g.rank >= 4) mix.csuite++; else if (g.rank >= 2.5) mix.vp++; else if (g.rank >= 2) mix.director++; else mix.other++; });
  // The timeline.
  var stamps = sfuStampDetails_(slug), auto = {};
  try { auto = autoSettingsFor_(slug) || {}; } catch (e4) {}
  var steps = [];
  if (d) {
    // CV87: invites count as out once the sequence is set OR anyone has RSVPed (the
    // Rangers night went out by hand, so the update kept saying "Invitations go out 12/22").
    var invitesOn = !!String(auto.apolloSequence || '').trim() || (approved + pending + waitlist) > 0;
    var step = function (key, date, label, detail, done) { steps.push({ key: key, date: date, label: label, detail: detail || '', done: !!done, today: date === today }); };
    var goal14 = target ? Math.ceil(target * 0.8) : 0;
    step('invites', sfuAddDays_(d, -28), 'Invitations go out', invitesOn ? 'Invite emails are running.' : 'Invite emails start about four weeks out.', invitesOn || sfuAddDays_(d, -28) < today);
    var check = function (stamp, goal, passed) { return stamp ? 'Checkpoint: ' + stamp.replace('/', ' of ') + ' approved.' : (goal ? (passed ? 'Goal was ' : 'Goal: ') + goal + ' approved.' : ''); };
    var p14 = sfuAddDays_(d, -14) < today, p7 = sfuAddDays_(d, -7) < today;
    // CV91: a checkpoint whose goal is already reached counts as done, so Next up
    // moves on (the Rangers update said "80% of the room on 1/5" with 16 of 15 in).
    var met14 = !!goal14 && approved >= goal14, met7 = !!target && approved >= target;
    var metNote = function (goal) { return 'Goal of ' + goal + ' approved reached early.'; };
    step('fill14', sfuAddDays_(d, -14), '2 weeks out: 80% of the room', (met14 && !p14 && !stamps.fill14) ? metNote(goal14) : check(stamps.fill14, goal14, p14), p14 || met14);
    step('fill7', sfuAddDays_(d, -7), '1 week out: full room', (met7 && !p7 && !stamps.fill7) ? metNote(target) : check(stamps.fill7, target, p7), p7 || met7);
    steps[steps.length - 2].checkpoint = steps[steps.length - 1].checkpoint = true;
    step('remind', sfuAddDays_(d, -2), 'Reminders to guests', 'Each guest gets the details and a way to release their seat.', sfuAddDays_(d, -2) < today);
    var tm = ''; try { tm = ev.startTime && typeof formatTimeForDisplay_ === 'function' ? formatTimeForDisplay_(ev.startTime) : ''; } catch (te) {}
    step('event', d, 'Event day', [tm, ev.venue || '', ev.city || ''].filter(Boolean).join(', '), d < today);
    step('recap', sfuAddDays_(d, 3), 'Recap and intros', 'Who came, follow-ups and any intros guests asked for.', sfuAddDays_(d, 3) < today);
  }
  var next = steps.filter(function (s) { return !s.done; })[0] || null;
  return {
    slug: slug, title: ev.externalEventName || ev.eventName, date: d, dateLong: sfuLong_(d), venue: ev.venue || '', city: ev.city || '',
    sponsors: sponsors, target: target, approved: approved, pending: pending, waitlist: waitlist,
    brands: (brands.names || []).slice(0, 40), brandsTotal: brands.total || (brands.names || []).length,
    guests: guests.map(function (g) { return { title: g.title, company: g.company, level: g.level }; }), mix: mix,
    steps: steps, next: next, nextNote: sfuNote_(slug), daysOut: d ? Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000) : null
  };
}

/** The weekly message for one sponsor (Slack mrkdwn, no dashes, no names). */
function sponsorUpdateText_(D, url) {
  var lines = [];
  lines.push('*' + D.title + '* · ' + D.dateLong + (D.city ? ' · ' + D.city : '') + ' · weekly update');
  // CV91: "16 of 15 approved" read like a mistake; past the goal, say so.
  var rs = (D.target && D.approved >= D.target) ? D.approved + ' approved, past the goal of ' + D.target : D.approved + (D.target ? ' of ' + D.target : '') + ' approved';
  var extra = [D.pending ? D.pending + ' waiting for review' : '', D.waitlist ? D.waitlist + ' on the waitlist' : ''].filter(Boolean);
  lines.push('*RSVPs:* ' + rs + (extra.length ? ' (' + extra.join(', ') + ')' : ''));
  if (D.brands.length) {
    var shown = D.brands.slice(0, 6), more = Math.max(0, D.brandsTotal - shown.length);
    lines.push('*Confirmed brands:* ' + shown.join(', ') + (more ? ' and ' + more + ' more' : ''));
  }
  var pl = function (n, one, many) { return n ? n + ' ' + (n === 1 ? one : many) : ''; };
  var mx = [pl(D.mix.csuite, 'C-suite or founder', 'C-suite or founders'), pl(D.mix.vp, 'VP or Head of', 'VPs or Heads of'), pl(D.mix.director, 'Director', 'Directors'), pl(D.mix.other, 'other leader', 'other leaders')].filter(Boolean);
  if (mx.length) lines.push('*Who\'s coming:* ' + mx.join(', '));
  if (D.nextNote) lines.push('*Next up:* ' + D.nextNote);  // CV87: the team's own line wins
  else if (D.next) lines.push('*Next up:* ' + D.next.label + ' on ' + sfuShort_(D.next.date) + (D.next.detail && /^Goal/.test(D.next.detail) ? ' (' + D.next.detail.replace(/\.$/, '').toLowerCase() + ')' : ''));
  // CV86: a bare link, not Slack's <url|words>. Pasted by hand (every update so
  // far went out that way) the <url|words> form isn't a link: Slack and email
  // keep "|event" on the end of the address and the page says the link isn't
  // active. Slack still turns a bare address into a link when the bot posts it.
  if (url) lines.push('Full timeline and guest titles: ' + url);
  return lines.join('\n');
}

// ───────────────────────── the page ─────────────────────────

/** ?view=sponsorupdate: key-protected, no sign-in. Built as one page here. */
function doGetSponsorUpdate_(e, eventId) {
  var key = (e && e.parameter && e.parameter.k) || '';
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev || !sfuLinkOk_(eventId, key)) {
    return HtmlService.createHtmlOutput('<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F">' +
      '<h1 style="font-family:Georgia,serif;font-weight:600">This link isn\'t active</h1><p style="color:#5E6B69">Ask the Storm King team for a current link.</p></div>');
  }
  var D = sponsorUpdateData_(ev);
  var posts = sfuRows_().filter(function (r) { return r.event === eventId && r.status === SFU_POSTED_; })
    .sort(function (a, b) { return String(b.decidedAt).localeCompare(String(a.decidedAt)); });
  return HtmlService.createHtmlOutput(sponsorUpdateHtml_(D, posts)).setTitle('Event update · ' + D.title)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function sfuMrkdwnToHtml_(t) {
  // CV86: both <url|words> (older rows) and bare links, in one pass so nothing is linked twice.
  return sfuEsc_(t).replace(/&lt;(https?:[^|\s]+)\|([^&]+)&gt;|(https?:\/\/[^\s<]+)/g, function (m, u, w, bare) {
    return u ? '<a href="' + u + '" target="_blank" rel="noopener">' + w + '</a>' : '<a href="' + bare + '" target="_blank" rel="noopener">event update page</a>';
  }).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
}

/** CV86: text to paste by hand. Slack keeps *bold*; email drops it. Old <url|words> become the bare url. */
function sfuPlainText_(t, forEmail) {
  var s = String(t || '').replace(/<(https?:[^|\s>]+)\|[^>]+>/g, '$1');
  return forEmail ? s.replace(/\*([^*\n]+)\*/g, '$1') : s;
}

function sponsorUpdateHtml_(D, posts) {
  var pct = D.target ? Math.min(100, Math.round(D.approved / D.target * 100)) : 0;
  var stat = function (n, l) { return '<div class="st"><b>' + n + '</b><span>' + l + '</span></div>'; };
  var timeline = D.steps.map(function (s) {
    var cls = s.done ? 'done' : (D.next && D.next.key === s.key ? 'now' : '');
    return '<li class="' + cls + '"><span class="dot" aria-hidden="true"></span><div><div class="tl-h"><b>' + sfuEsc_(s.label) + '</b><span>' + sfuEsc_(sfuLong_(s.date)) + '</span></div>' +
      (s.detail ? '<div class="tl-d">' + sfuEsc_(s.detail) + '</div>' : '') + '<div class="tl-s">' + (s.done ? (s.checkpoint ? 'Passed' : 'Done') : (cls === 'now' ? 'Next up' : 'Upcoming')) + '</div></div></li>';
  }).join('');
  var guests = D.guests.length ? '<table class="gt"><tr><td><b>Title</b></td><td><b>Company</b></td></tr>' + D.guests.map(function (g) {
    return '<tr><td>' + sfuEsc_(g.title) + '</td><td>' + sfuEsc_(g.company) + '</td></tr>';
  }).join('') + '</table>' : '<p class="muted">Approved guests will show here as they confirm.</p>';
  var brands = D.brands.length ? '<div class="chips">' + D.brands.map(function (b) { return '<span>' + sfuEsc_(b) + '</span>'; }).join('') + '</div>' +
    (D.brandsTotal > D.brands.length ? '<p class="muted">and ' + (D.brandsTotal - D.brands.length) + ' more</p>' : '') : '<p class="muted">Confirmed brands will show here as guests are approved.</p>';
  var history = posts.length ? posts.map(function (p) {
    return '<div class="post"><div class="post-d">' + sfuEsc_(p.decidedAtLabel || '') + '</div><div>' + sfuMrkdwnToHtml_(String(p.text || '').replace(/\nFull timeline[^\n]*$/, '')) + '</div></div>';
  }).join('') : '<p class="muted">Weekly updates will collect here.</p>';
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Event update · ' + sfuEsc_(D.title) + '</title>' +
    '<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,600&family=Inter:wght@400;600;800&display=swap" rel="stylesheet">' +
    '<style>*{box-sizing:border-box}body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;background:#F3F4EE;color:#3B4746;font-size:15px;line-height:1.45}' +
    'header{background:#17453F;color:#fff;padding:28px 16px 24px}header .in,main{max-width:860px;margin:0 auto}' +
    '.kick{font:800 11px Inter,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#C3CEA4}h1{font:600 30px/1.15 Newsreader,Georgia,serif;margin:6px 0 8px}' +
    'header p{margin:0;color:#D3E3DF}main{padding:16px}section{background:#fff;border-radius:16px;padding:18px;margin:0 0 14px;box-shadow:0 1px 4px rgba(23,69,63,.06)}' +
    'h2{font:600 20px Newsreader,Georgia,serif;color:#17453F;margin:0 0 12px}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}' +
    '.st{background:#F4F6F1;border-radius:12px;padding:12px}.st b{display:block;font:600 28px Newsreader,Georgia,serif;color:#17453F}.st span{font-size:12.5px;color:#5E6B69}' +
    '.bar{height:10px;background:#E8EDE2;border-radius:999px;margin:14px 0 4px;overflow:hidden}.bar i{display:block;height:100%;background:#225C53;border-radius:999px}' +
    '.muted{color:#5E6B69;font-size:13.5px;margin:6px 0 0}.chips{display:flex;flex-wrap:wrap;gap:6px}.chips span{background:#E8F1EF;color:#17453F;border-radius:999px;padding:5px 11px;font-weight:600;font-size:13.5px}' +
    'ol.tl{list-style:none;margin:0;padding:0}ol.tl li{display:flex;gap:12px;padding:0 0 16px;position:relative}ol.tl li:not(:last-child)::before{content:"";position:absolute;left:7px;top:18px;bottom:0;width:2px;background:#E8EDE2}' +
    '.dot{flex:0 0 16px;height:16px;border-radius:50%;border:2px solid #C9D2C0;background:#fff;margin-top:2px;position:relative;z-index:1}li.done .dot{background:#225C53;border-color:#225C53}li.now .dot{border-color:#5F6C40;background:#C3CEA4}' +
    '.tl-h{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}.tl-h span{color:#5E6B69;font-size:13px}.tl-d{font-size:13.5px;margin-top:2px}.tl-s{font:800 10.5px Inter,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#5F6C40;margin-top:3px}li.done .tl-s{color:#225C53}' +
    '.gt{width:100%;border-collapse:collapse;font-size:14px}.gt td{padding:8px 6px;border-top:1px solid #EEF1EA;vertical-align:top}.gt tr:first-child td{border-top:0;color:#5E6B69;font-size:12px;text-transform:uppercase;letter-spacing:.6px}' +
    '.post{border-top:1px solid #EEF1EA;padding:10px 0}.post:first-child{border-top:0;padding-top:0}.post-d{font:800 11px Inter,sans-serif;letter-spacing:1px;text-transform:uppercase;color:#5F6C40;margin-bottom:4px}' +
    'footer{text-align:center;color:#5E6B69;font-size:12.5px;padding:8px 16px 28px}.tl-note{background:#F4F6F1;border-radius:10px;padding:10px 12px;margin:0 0 14px;font-size:14px}' +
    '@media(max-width:640px){.stats{grid-template-columns:repeat(2,1fr)}h1{font-size:25px}}@media print{body{background:#fff}section{box-shadow:none;border:1px solid #E8EDE2}}' +
    '</style></head><body><header><div class="in"><div class="kick">Storm King · Event update</div><h1>' + sfuEsc_(D.title) + '</h1>' +
    '<p>' + sfuEsc_([D.dateLong, D.venue, D.city].filter(Boolean).join(' · ')) + (D.sponsors.length ? '<br>Hosted with ' + sfuEsc_(D.sponsors.join(', ')) : '') + '</p></div></header><main>' +
    '<section><h2>RSVPs</h2><div class="stats">' + stat(D.approved, 'approved') + stat(D.target || '–', 'target') + stat(D.pending, 'waiting for review') + stat(D.waitlist, 'waitlist') + '</div>' +
    (D.target ? '<div class="bar" role="img" aria-label="' + pct + '% of target"><i style="width:' + pct + '%"></i></div><p class="muted">' + pct + '% of the target' + (D.daysOut !== null && D.daysOut >= 0 ? ', ' + D.daysOut + ' day' + (D.daysOut === 1 ? '' : 's') + ' out' : '') + '.</p>' : '') + '</section>' +
    '<section><h2>Timeline</h2>' + (D.nextNote ? '<p class="tl-note"><b>Next up:</b> ' + sfuEsc_(D.nextNote) + '</p>' : '') + '<ol class="tl">' + timeline + '</ol></section>' +
    '<section><h2>Confirmed brands</h2>' + brands + '</section>' +
    '<section><h2>Who\'s coming</h2>' + guests + '<p class="muted">Approved guests\' titles and companies. Names are shared after the event.</p></section>' +
    '<section><h2>Weekly updates</h2>' + history + '</section>' +
    '</main><footer>Updated ' + sfuEsc_(Utilities.formatDate(new Date(), sfuTz_(), 'MMM d, h:mm a')) + ' ET · Storm King Executive Network</footer></body></html>';
}

// ───────────────────────── the weekly update ─────────────────────────

function sfuSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(SFU_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(SFU_SHEET_);
    sh.getRange(1, 1, 1, SFU_HEADERS_.length).setValues([SFU_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function sfuRows_() {
  var sh = sfuSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, SFU_HEADERS_.length).getValues().map(function (r, i) {
    var at = r[8] instanceof Date ? r[8] : null;
    return { row: i + 2, id: String(r[0]), event: String(r[1]), partner: String(r[2]), channel: String(r[3] || ''), text: String(r[4] || ''), status: String(r[5] || ''),
      created: r[6], decidedBy: String(r[7] || ''), decidedAt: at ? at.toISOString() : String(r[8] || ''),
      decidedAtLabel: at ? Utilities.formatDate(at, sfuTz_(), 'MMM d') : '', ts: String(r[9] || ''), week: String(r[10] || '') };
  });
}

function sfuWeek_() { return Utilities.formatDate(new Date(), sfuTz_(), "YYYY-'W'ww"); }

/** The partner's saved Slack channel id (Partner Hub tab), or ''. */
function sfuChannelFor_(partner) {
  try {
    var rows = phRows_();
    var hit = Object.keys(rows).map(function (k) { return rows[k]; }).filter(function (h) { return phMatches_(partner, [h.partner].concat(h.aka || [])); })[0];
    return hit ? (hit.slack || '') : '';
  } catch (e) { return ''; }
}

/** Make this week's updates for one event (skips any already made this week). Returns the new rows. */
function sfuPrepareEvent_(ev, force) {
  var slug = checkinSlug_(ev.eventName), week = sfuWeek_(), rows = sfuRows_(), made = [];
  var D = sponsorUpdateData_(ev);
  if (!D.sponsors.length) return made;
  var link = sfuEnsureLink_(slug, false), url = link.off ? '' : sfuUrl_(slug, link.key);
  var text = sponsorUpdateText_(D, url), sh = sfuSheet_();
  D.sponsors.forEach(function (sp) {
    var dup = rows.filter(function (r) { return r.event === slug && phNorm_(r.partner) === phNorm_(sp) && r.week === week && r.status !== SFU_SKIPPED_; })[0];
    if (dup && !force) return;
    var channel = sfuChannelFor_(sp);
    var row = { id: Utilities.getUuid().substring(0, 8), event: slug, partner: sp, channel: channel, text: text, status: channel ? SFU_WAITING_ : SFU_NOCHANNEL_, week: week };
    sh.appendRow([row.id, slug, sp, channel, text, row.status, new Date(), '', '', '', week]);
    made.push(row);
  });
  return made;
}

function sfuReviewUrl_(id) { return getInternalBaseUrl() + '?view=sponsorpost&id=' + id; }

/** One message in our Slack with a Review and post link per update. */
function sfuAnnounce_(made, evTitles) {
  if (!made.length) return;
  var blocks = [{ type: 'section', text: { type: 'mrkdwn', text: '*Weekly sponsor updates are ready to review* (' + made.length + '). Nothing goes to a partner until someone approves it.' } }];
  made.slice(0, 20).forEach(function (m) {
    blocks.push({ type: 'section', text: { type: 'mrkdwn', text: '*' + (evTitles[m.event] || m.event) + '* · ' + m.partner + (m.channel ? '' : ' · no Slack channel saved, copy the text instead') },
      accessory: { type: 'button', text: { type: 'plain_text', text: m.channel ? 'Review and post' : 'Review' }, url: sfuReviewUrl_(m.id) } });
  });
  var text = 'Weekly sponsor updates ready to review: ' + made.map(function (m) { return (evTitles[m.event] || m.event) + ' / ' + m.partner + ' ' + sfuReviewUrl_(m.id); }).join(' · ');
  var mention = ''; try { mention = notifyMention_('sponsor') || ''; } catch (e) {}
  if (mention) blocks.push({ type: 'context', elements: [{ type: 'mrkdwn', text: 'For ' + mention }] });
  try { slackPost_({ text: text + (mention ? ' ' + mention : ''), blocks: blocks }, {}); } catch (se) { Logger.log('sfuAnnounce_: ' + se.message); }
}

/** Fridays around 10am ET (trigger). Upcoming sponsored events in the next 60 days. */
function runWeeklySponsorUpdates() {
  if (isTestMode_()) return 'Test copy: no sponsor updates.';
  var today = sfuToday_(), until = sfuAddDays_(today, 60), made = [], titles = {};
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < today || d > until || !cleanSponsors_(ev.sponsors)) return;
    try {
      var m = sfuPrepareEvent_(ev, false);
      titles[checkinSlug_(ev.eventName)] = ev.externalEventName || ev.eventName;
      made = made.concat(m);
    } catch (e) { Logger.log('runWeeklySponsorUpdates ' + ev.eventName + ': ' + e.message); }
  });
  sfuAnnounce_(made, titles);
  return made.length + ' sponsor update(s) waiting for approval.';
}

/** Run once from the editor: every Friday around 10am (the project is on New York time). */
function installSponsorUpdateTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'runWeeklySponsorUpdates') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('runWeeklySponsorUpdates').timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(10).create();
  return 'Weekly sponsor updates: Fridays around 10am ET.';
}

// ───────────────────────── review and post (staff) ─────────────────────────

/** ?view=sponsorpost&id=: staff only, internal link. */
function doGetSponsorPost_(e) {
  var id = (e && e.parameter && e.parameter.id) || '';
  if (!isStaffViewer_()) {
    return HtmlService.createHtmlOutput('<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F"><h1 style="font-family:Georgia,serif;font-weight:600">Sign in to review this update</h1><p style="color:#5E6B69">Open the link from Slack while signed in to your Storm King Google account.</p></div>');
  }
  var r = sfuRows_().filter(function (x) { return x.id === id; })[0];
  if (!r) return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:40px">That update isn\'t there anymore.</p>');
  var ev = getEventByIdLite_(r.event), title = ev ? (ev.externalEventName || ev.eventName) : r.event;
  var open = r.status === SFU_WAITING_ || r.status === SFU_NOCHANNEL_;
  // CV91: until the Slack bot is set up (SLACK_BOT_TOKEN), don't offer a post
  // button that can only fail. Copy for Slack leads, with a link to their channel.
  var bot = !!PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN');
  var chUrl = r.channel ? 'https://slack.com/app_redirect?channel=' + encodeURIComponent(r.channel) : '';
  var where = r.channel
    ? (bot ? 'posts to <a href="' + chUrl + '" target="_blank" rel="noopener">their Slack channel</a>'
           : 'copy it into <a href="' + chUrl + '" target="_blank" rel="noopener">their Slack channel</a>, then click Mark as sent')
    : 'no Slack channel saved (copy the text and send it another way)';
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sponsor update · ' + sfuEsc_(r.partner) + '</title>' +
    '<style>*{box-sizing:border-box}body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;background:#F3F4EE;color:#3B4746}.w{max-width:720px;margin:0 auto;padding:20px 16px}' +
    'h1{font:600 24px Georgia,serif;color:#17453F;margin:0 0 4px}.m{color:#5E6B69;font-size:14px;margin:0 0 14px}textarea{width:100%;min-height:220px;font:14px/1.5 Inter,Helvetica,sans-serif;border:1px solid #DCE2D3;border-radius:10px;padding:12px}' +
    '.pv{background:#fff;border-radius:12px;padding:14px;margin:12px 0;font-size:14px;line-height:1.5}.pv a{color:#17453F}.row{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}' +
    'button{min-height:44px;padding:10px 18px;border-radius:999px;border:1.5px solid #17453F;background:#fff;color:#17453F;font:800 14px Inter,sans-serif;cursor:pointer}button.go{background:#17453F;color:#fff}' +
    '.st{display:inline-block;background:#E8F1EF;color:#17453F;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700}.err{color:#9A3412;font-weight:600}</style></head><body><div class="w">' +
    '<h1>' + sfuEsc_(title) + '</h1><p class="m">Weekly update for <b>' + sfuEsc_(r.partner) + '</b> · ' + where +
    ' · <span class="st">' + sfuEsc_(r.status) + '</span>' + (r.decidedBy ? ' by ' + sfuEsc_(r.decidedBy) : '') + '</p>' +
    '<textarea id="t"' + (open ? '' : ' readonly') + ' aria-label="Update text">' + sfuEsc_(r.text) + '</textarea>' +
    '<div class="pv" id="pv"></div><div id="msg"></div>' +
    (open ? '<div class="row">' + ((r.channel && bot) ? '<button class="go" onclick="go(\'post\')">Approve and post to ' + sfuEsc_(r.partner) + '</button><button onclick="copyT(0)">Copy for Slack</button>' : '<button class="go" onclick="copyT(0)">Copy for Slack</button>') + (chUrl && !bot ? '<button onclick="window.open(\'' + chUrl + '\',\'_blank\')">Open their channel</button>' : '') + '<button onclick="copyT(1)">Copy for email</button><button onclick="go(\'sent\')">Mark as sent</button>' +
      '<button onclick="go(\'skip\')">Skip this week</button></div>' : '') +
    '<p class="m" style="margin-top:16px">*Bold* is Slack formatting (Copy for email leaves it out). Keep guest names out: this goes to the partner.</p></div>' +
    '<script>var id=' + JSON.stringify(r.id) + ';function esc(s){return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}' +
    'function lk(m,u,w,b){return u?\'<a href="\'+u+\'" target="_blank" rel="noopener">\'+w+"</a>":\'<a href="\'+b+\'" target="_blank" rel="noopener">event update page</a>\'}' +
    'function pv(){var t=document.getElementById("t").value;document.getElementById("pv").innerHTML=esc(t).replace(/&lt;(https?:[^|\\s]+)\\|([^&]+)&gt;|(https?:\\/\\/[^\\s<]+)/g,lk).replace(/\\*([^*\\n]+)\\*/g,"<b>$1</b>").replace(/\\n/g,"<br>")}' +
    'document.getElementById("t").addEventListener("input",pv);pv();' +
    'function plain(e){var s=document.getElementById("t").value.replace(/<(https?:[^|\\s>]+)\\|[^>]+>/g,"$1");return e?s.replace(/\\*([^*\\n]+)\\*/g,"$1"):s}' +
    'function copyT(e){var s=plain(e),m=document.getElementById("msg"),ok=function(){m.textContent=e?"Copied for email. Click Mark as sent once it\u2019s gone out.":"Copied for Slack. Paste it in their channel, then click Mark as sent."};' +
    'var fb=function(){var x=document.createElement("textarea");x.value=s;document.body.appendChild(x);x.select();try{document.execCommand("copy");ok()}catch(er){m.textContent="Select the text and copy it."}x.remove()};' +
    'if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(s).then(ok,fb)}else{fb()}}' +
    'function go(a){var b=document.querySelectorAll("button");b.forEach(function(x){x.disabled=true});document.getElementById("msg").textContent="Working…";' +
    'google.script.run.withSuccessHandler(function(r){if(!r||!r.success){document.getElementById("msg").innerHTML=\'<p class="err">\'+esc((r&&r.error)||"Didn\\u2019t work")+"</p>";b.forEach(function(x){x.disabled=false});return}' +
    'document.getElementById("msg").innerHTML="<p><b>"+esc(r.message)+"</b></p>";document.querySelector(".row").remove()}).withFailureHandler(function(e){document.getElementById("msg").innerHTML=\'<p class="err">\'+esc(e.message)+"</p>";b.forEach(function(x){x.disabled=false})})' +
    '.decideSponsorUpdate(id,a,document.getElementById("t").value)}</script></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Sponsor update · ' + r.partner).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Staff: action = 'post' (to the partner's channel), 'sent' (sent another way) or 'skip'. */
function decideSponsorUpdate(id, action, text) {
  requireStaff_();
  var r = sfuRows_().filter(function (x) { return x.id === id; })[0];
  if (!r) return { success: false, error: 'That update isn\'t there anymore.' };
  if (r.status !== SFU_WAITING_ && r.status !== SFU_NOCHANNEL_) return { success: false, error: 'Already ' + r.status.toLowerCase() + (r.decidedBy ? ' by ' + r.decidedBy : '') + '.' };
  text = String(text || r.text).substring(0, 3500);
  var by = reviewerDisplayName_(getReviewerEmail_()) || 'Staff', sh = sfuSheet_();
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) return { success: false, error: 'The text has an email address in it. Take it out before posting to a partner.' };
  if (action === 'skip' || action === 'sent') {
    sh.getRange(r.row, 5, 1, 5).setValues([[text, action === 'skip' ? SFU_SKIPPED_ : SFU_SENT_, r.created, by, new Date()]]);
    return { success: true, message: action === 'skip' ? 'Skipped for this week.' : 'Marked as sent. It shows on their event update page.' };
  }
  if (!r.channel) return { success: false, error: 'No Slack channel saved for ' + r.partner + '. Add it in the Dash (More → Sponsor updates).' };
  if (isTestMode_()) return { success: false, error: 'Test copy: nothing is posted to partners.' };
  var token = PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN');
  if (!token) return { success: false, error: 'The Slack bot isn\'t set up (SLACK_BOT_TOKEN), so it can\'t post to partner channels.' };
  var res = UrlFetchApp.fetch('https://slack.com/api/chat.postMessage', { method: 'post', contentType: 'application/json; charset=utf-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify({ channel: r.channel, text: text, unfurl_links: false, unfurl_media: false }) });
  var data = {}; try { data = JSON.parse(res.getContentText() || '{}'); } catch (pe) {}
  if (!data.ok) {
    var why = data.error === 'not_in_channel' || data.error === 'channel_not_found' ? 'The Storm King bot isn\'t in that channel yet. Add it to ' + r.partner + '\'s channel (or check the channel id), then try again.' : 'Slack said: ' + (data.error || res.getResponseCode());
    return { success: false, error: why };
  }
  sh.getRange(r.row, 5, 1, 6).setValues([[text, SFU_POSTED_, r.created, by, new Date(), String(data.ts || '')]]);
  return { success: true, message: 'Posted to ' + r.partner + '\'s channel. It also shows on their event update page.' };
}

// ───────────────────────── Dash panel (staff) ─────────────────────────

/** Staff: the event's link, each sponsor's channel and this week's updates. */
function getSponsorUpdatePanel(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var l = sfuLink_(eventId);
  var sponsors = sponsorListFor_(ev).map(function (sp) { return { partner: sp, channel: sfuChannelFor_(sp) }; });
  var updates = sfuRows_().filter(function (r) { return r.event === eventId; }).slice(-12).reverse()
    .map(function (r) { return { id: r.id, partner: r.partner, status: r.status, week: r.week, decidedBy: r.decidedBy, url: sfuReviewUrl_(r.id) }; });
  return { success: true, event: ev.externalEventName || ev.eventName, link: l && !l.off ? sfuUrl_(eventId, l.key) : '', off: !!(l && l.off), hasLink: !!l,
    sponsors: sponsors, updates: updates, bot: !!PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN'),
    note: (l && l.note) || '', noteBy: (l && l.noteBy) || '', noteAt: (l && l.noteAt) || '' };
}

/** Staff: make (or switch back on) the link. */
function makeSponsorUpdateLink(eventId) {
  requireStaff_();
  if (!getEventByIdLite_(eventId)) return { success: false, error: 'Event not found.' };
  sfuEnsureLink_(eventId, true);
  return getSponsorUpdatePanel(eventId);
}

/** Staff: turn the link off, or replace it with a new one (the old one stops working). */
function changeSponsorUpdateLink(eventId, action) {
  requireStaff_();
  var l = sfuLink_(eventId);
  if (!l) return getSponsorUpdatePanel(eventId);
  if (action === 'off') l.off = true;
  else if (action === 'new') { l.key = Utilities.getUuid().replace(/-/g, '').substring(0, 16); l.off = false; l.created = sfuToday_(); }
  sfuSaveLink_(eventId, l);
  return getSponsorUpdatePanel(eventId);
}

/** Staff: save a partner's shared Slack channel id (C… or G…). Blank clears it. */
function setPartnerSlackChannel(eventId, partner, channel) {
  requireStaff_();
  channel = String(channel || '').trim().replace(/^#/, '');
  if (channel && !/^[CG][A-Z0-9]{8,12}$/.test(channel)) return { success: false, error: 'Use the channel id (starts with C, from the channel\'s details in Slack), not its name.' };
  var rows = phRows_();
  var hub = Object.keys(rows).map(function (k) { return rows[k]; }).filter(function (h) { return phMatches_(partner, [h.partner].concat(h.aka || [])); })[0];
  if (!hub) hub = { partner: partner, slug: phSlug_(partner), aka: [], key: '', emails: false, off: false, contacts: [] };
  hub.slack = channel;
  phWriteRow_(hub);
  return getSponsorUpdatePanel(eventId);
}

/** Staff: make this week's updates for one event now (same review step). */
function prepareSponsorUpdatesNow(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var made = sfuPrepareEvent_(ev, true), t = {};
  t[eventId] = ev.externalEventName || ev.eventName;
  sfuAnnounce_(made, t);
  var out = getSponsorUpdatePanel(eventId);
  out.made = made.length;
  return out;
}


// ───────────────────────── CV87: the team's own "Next up" line ─────────────────────────

/** The event's saved Next up note, or ''. Kept with the link settings. */
function sfuNote_(slug) { var l = sfuLink_(slug); return (l && l.note) ? String(l.note) : ''; }

/**
 * Staff: save (or clear, with blank) the Next up line sponsors see in the weekly
 * update and on the page, in place of the automatic timeline step. It stays until
 * someone changes or clears it. No email addresses (it goes to partners).
 */
function setSponsorUpdateNote(eventId, note) {
  requireStaff_();
  if (!getEventByIdLite_(eventId)) return { success: false, error: 'Event not found.' };
  note = String(note || '').replace(/\s+/g, ' ').trim().substring(0, 300);
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(note)) return { success: false, error: 'Take the email address out: this line goes to sponsors.' };
  var l = sfuEnsureLink_(eventId, false);
  l.note = note;
  l.noteBy = note ? (reviewerDisplayName_(getReviewerEmail_()) || 'Staff') : '';
  l.noteAt = note ? sfuToday_() : '';
  sfuSaveLink_(eventId, l);
  return getSponsorUpdatePanel(eventId);
}

// ───────────────────────── CV87: sponsor slots, holds and exclusivity ─────────────────────────
/*
 * Reads the "2027 Event Interest Tracker" sheet (Events + Partner Status tabs),
 * the same one the daily event tracker sweep kept up to date, so the caps, soft
 * holds and conflicts it used to flag every morning live on the Dash.
 *   Partner Status columns used by header: Event, Partner, Status (Committed /
 *   Soft hold / Interested / Declined), Package / price, Next step / notes, and
 *   two optional ones: "Hold until" (a date) and "Category" (for exclusivity).
 *   Events columns used: Event, Date, Sponsor spots total, Notes.
 * Read-only: nothing here writes to the tracker. Script Property
 * EVENT_TRACKER_SHEET_ID points it at another copy if the sheet moves.
 */
var SLOTS_SHEET_DEFAULT_ = '1kq_aUqcEj6J5Gs6zlc0RpUj0L-067jgZEE80GgNvF-8';

function slotsSheetId_() { return PropertiesService.getScriptProperties().getProperty('EVENT_TRACKER_SHEET_ID') || SLOTS_SHEET_DEFAULT_; }

function slotsCol_(headers, names) {
  var h = headers.map(function (x) { return String(x || '').trim().toLowerCase(); });
  for (var i = 0; i < names.length; i++) { var j = h.indexOf(names[i]); if (j > -1) return j; }
  return -1;
}

function slotsYmd_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, sfuTz_(), 'yyyy-MM-dd');
  var s = String(v || '').trim(); if (!s) return '';
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
  if (m) { var y = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : sfuToday_().substring(0, 4); return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  return '';
}

/** Pure: build the events, partners and flags from the two tabs' values. Testable without Sheets. */
function slotsBuild_(evVals, psVals, today) {
  var out = [], byName = {};
  if (evVals && evVals.length > 1) {
    var eh = evVals[0], cE = slotsCol_(eh, ['event']), cD = slotsCol_(eh, ['date']), cT = slotsCol_(eh, ['sponsor spots total', 'spots', 'cap']), cN = slotsCol_(eh, ['notes']);
    for (var i = 1; i < evVals.length; i++) {
      var name = String(evVals[i][cE] || '').trim();
      if (!name || /^how to use|^blue text|^committed|^source:/i.test(name)) { if (!name) continue; else break; }
      var cap = cT > -1 && String(evVals[i][cT]).trim() !== '' ? Number(evVals[i][cT]) : null;
      var e = { name: name, date: cD > -1 ? String(evVals[i][cD] instanceof Date ? Utilities.formatDate(evVals[i][cD], sfuTz_(), 'EEE MMM d, yyyy') : (evVals[i][cD] || '')) : '',
        cap: (cap === null || isNaN(cap)) ? null : cap, notes: cN > -1 ? String(evVals[i][cN] || '') : '', partners: [], flags: [] };
      out.push(e); byName[name.toLowerCase()] = e;
    }
  }
  if (psVals && psVals.length > 1) {
    var ph = psVals[0], pE = slotsCol_(ph, ['event']), pP = slotsCol_(ph, ['partner']), pS = slotsCol_(ph, ['status']),
      pPr = slotsCol_(ph, ['package / price', 'package', 'price']), pNo = slotsCol_(ph, ['next step / notes', 'notes']),
      pH = slotsCol_(ph, ['hold until', 'hold expires', 'lapse date']), pC = slotsCol_(ph, ['category', 'exclusivity category']);
    for (var r = 1; r < psVals.length; r++) {
      var en = String(psVals[r][pE] || '').trim(), pn = String(psVals[r][pP] || '').trim();
      if (!en || !pn) continue;
      var ev = byName[en.toLowerCase()];
      if (!ev) { ev = { name: en, date: '', cap: null, notes: '', partners: [], flags: [] }; out.push(ev); byName[en.toLowerCase()] = ev; }
      var st = String(psVals[r][pS] || '').trim(), sl = st.toLowerCase();
      var status = /commit/.test(sl) ? 'Committed' : /hold/.test(sl) ? 'Soft hold' : /declin|pass|lost/.test(sl) ? 'Declined' : /interest/.test(sl) ? 'Interested' : (st || 'Interested');
      ev.partners.push({ partner: pn, status: status, price: pPr > -1 ? String(psVals[r][pPr] || '').trim() : '',
        holdUntil: pH > -1 ? slotsYmd_(psVals[r][pH]) : '', category: pC > -1 ? String(psVals[r][pC] || '').trim() : '',
        notes: pNo > -1 ? String(psVals[r][pNo] || '').trim() : '', row: r + 1 });
    }
  }
  var days = function (ymd) { return Math.round((Date.parse(ymd + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000); };
  var rank = { 'Committed': 0, 'Soft hold': 1, 'Interested': 2, 'Declined': 3 };
  out.forEach(function (e) {
    var by = function (s) { return e.partners.filter(function (p) { return p.status === s; }); };
    var com = by('Committed'), hold = by('Soft hold'), int = by('Interested');
    e.committed = com.length; e.holds = hold.length; e.interested = int.length;
    e.open = e.cap === null ? null : e.cap - com.length - hold.length;
    var flag = function (level, code, text) { e.flags.push({ level: level, code: code, text: text }); };
    if (e.cap !== null && e.open < 0) flag('High', 'over', (com.length + hold.length) + ' committed or held for ' + e.cap + ' sponsor spot' + (e.cap === 1 ? '' : 's') + '.');
    hold.forEach(function (p) {
      if (!p.holdUntil) return;
      var n = days(p.holdUntil);
      if (n < 0) flag('High', 'lapsed|' + p.partner, p.partner + '’s hold lapsed ' + sfuShort_(p.holdUntil) + '. Release it or extend it.');
      else if (n <= 2) flag('High', 'lapse|' + p.partner, p.partner + '’s hold lapses ' + (n === 0 ? 'today' : sfuShort_(p.holdUntil)) + '.');
      else if (n <= 7) flag('Medium', 'lapse7|' + p.partner, p.partner + '’s hold lapses ' + sfuShort_(p.holdUntil) + '.');
    });
    if (e.cap !== null && e.open >= 0 && int.length > e.open) flag('Medium', 'oversub', e.open === 0 ? 'Full, with ' + int.length + ' more interested. Tell them, or add a spot.' : int.length + ' interested for ' + e.open + ' open spot' + (e.open === 1 ? '' : 's') + '. Decide who gets first refusal.');
    var cats = {};
    com.concat(hold).forEach(function (p) {
      if (!p.category) return;
      var k = p.category.toLowerCase();
      if (cats[k]) flag(cats[k].status === 'Committed' && p.status === 'Committed' ? 'High' : 'Medium', 'cat|' + k, cats[k].partner + ' and ' + p.partner + ' are both ' + p.category + ' at this event (category exclusivity).');
      else cats[k] = p;
    });
    var seen = {};
    e.partners.forEach(function (p) {
      var k = p.partner.toLowerCase();
      if (p.status === 'Declined') return;
      if (seen[k]) flag('Low', 'dup|' + k, p.partner + ' is listed twice for this event (rows ' + seen[k] + ' and ' + p.row + ').');
      else seen[k] = p.row;
    });
    com.forEach(function (p) { if (!/\$|\d/.test(p.price)) flag('Low', 'price|' + p.partner.toLowerCase(), p.partner + ' is committed with no price on file. Confirm the package.'); });
    e.partners.sort(function (a, b) { return rank[a.status] - rank[b.status] || a.partner.localeCompare(b.partner); });
    var lv = { High: 0, Medium: 1, Low: 2 };
    e.flags.sort(function (a, b) { return lv[a.level] - lv[b.level]; });
  });
  return out;
}

/** Staff: every tracked event with its sponsors and flags. Cached 10 minutes; fresh=true skips the cache. */
function getSponsorSlots(fresh) {
  requireStaff_();
  var cache = CacheService.getScriptCache(), key = 'slots_v1';
  if (!fresh) { var hit = cache.get(key); if (hit) { try { return JSON.parse(hit); } catch (pe) {} } }
  var id = slotsSheetId_(), ss;
  try { ss = SpreadsheetApp.openById(id); } catch (e) {
    var who = ''; try { who = Session.getEffectiveUser().getEmail(); } catch (we) {}
    return { success: false, error: 'Can’t open the 2027 Event Interest Tracker' + (who ? '. Share it with ' + who + ' (the account the Dash runs as)' : '') + ', or set EVENT_TRACKER_SHEET_ID.' };
  }
  var evSh = ss.getSheetByName('Events'), psSh = ss.getSheetByName('Partner Status');
  if (!evSh || !psSh) return { success: false, error: 'The tracker needs an Events tab and a Partner Status tab.' };
  var events = slotsBuild_(evSh.getDataRange().getValues(), psSh.getDataRange().getValues(), sfuToday_());
  var out = { success: true, events: events, url: 'https://docs.google.com/spreadsheets/d/' + id + '/edit', at: new Date().toISOString(),
    hasHoldCol: slotsCol_(psSh.getRange(1, 1, 1, psSh.getLastColumn()).getValues()[0], ['hold until', 'hold expires', 'lapse date']) > -1,
    hasCatCol: slotsCol_(psSh.getRange(1, 1, 1, psSh.getLastColumn()).getValues()[0], ['category', 'exclusivity category']) > -1 };
  try { var s = JSON.stringify(out); if (s.length < 95000) cache.put(key, s, 600); } catch (ce) {}
  return out;
}

/** For What needs me (Checklist.gs): High and Medium flags only, one item each. */
function sponsorSlotNeeds_() {
  var r; try { r = getSponsorSlots(false); } catch (e) { return []; }
  if (!r || !r.success) return [];
  var items = [];
  r.events.forEach(function (e) {
    e.flags.forEach(function (f) {
      if (f.level === 'Low') return;
      items.push({ kind: 'slots', roles: ['stan'], level: f.level, title: e.name, text: f.text,
        key: 'slots|' + String(e.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '|' + f.code });
    });
  });
  return items;
}

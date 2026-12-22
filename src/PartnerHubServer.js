/**
 * PartnerHub.gs · CODE_VERSION 78 · One page per partner with everyone they met
 * (Stan, 11/6: "a consolidated view where partners can see all of the people
 * they met across the events they sponsored and provide the ability to log one
 * off intros to add to that list").
 *
 * ?view=partnerhub                    staff: every partner, with counts and links
 * ?view=partnerhub&p={partner}        staff: one partner's page, plus the tools
 * ?view=partnerhub&p={partner}&k={key} the partner's own link (no sign-in)
 *
 * The page lists, across every past event the partner sponsored:
 *   - everyone marked as attended (brand-side and agency guests; the sponsor's
 *     own people and Storm King are left out), with title, company, LinkedIn,
 *     which events, and the partner's notes from each event's follow-up link;
 *   - guests who asked for an intro to them from the missed-you email;
 *   - one-off intros logged by Storm King (or by the partner), e.g. an intro made
 *     outside an event.
 * Emails show only on links made with "include emails", as on the event links.
 *
 * Which events count: the event's Sponsor(s) field names the partner. Names are
 * matched loosely ("Right Side Up" also matches "Right Side Up, Chord"); add
 * other spellings ("RSU") under "Also known as" on the staff page.
 *
 * Storage (Config sheet): "Partner Hub" tab (links, aliases) and "Partner
 * Intros" tab (logged intros). Event lists are cached 6 hours and cleared by any
 * Dash save.
 */

var PARTNER_HUB_SHEET_ = 'Partner Hub';
var PARTNER_HUB_HEADERS_ = ['Partner', 'Slug', 'Also Known As', 'Key', 'Include Emails', 'Created By', 'Created At', 'Off', 'Contact Emails', 'Slack Channel'];  // CV80: the partner's shared Slack channel id (SponsorUpdates.gs)
var PARTNER_INTROS_SHEET_ = 'Partner Intros';
var PARTNER_INTROS_HEADERS_ = ['ID', 'Partner Slug', 'Partner', 'Name', 'Title', 'Company', 'Email', 'LinkedIn', 'Intro Date', 'Note', 'Logged By', 'Logged At', 'Source'];

function phSheet_(name, headers) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');  // 11/7: Contact Emails
  }
  return sh;
}

function phNorm_(s) {
  return String(s || '').toLowerCase().replace(/\b(inc|llc|co|corp|the|agency|group|ltd)\b/g, '').replace(/[^a-z0-9]/g, '');
}
function phSlug_(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 60);
}
function phEsc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/** Hub rows by slug: { partner, slug, aka: [], key, emails, off, row }. */
function phRows_() {
  var sh = phSheet_(PARTNER_HUB_SHEET_, PARTNER_HUB_HEADERS_);
  var data = sh.getDataRange().getValues(), out = {};
  for (var i = 1; i < data.length; i++) {
    var slug = String(data[i][1] || '').trim();
    if (!slug) continue;
    out[slug] = { partner: String(data[i][0] || ''), slug: slug, aka: String(data[i][2] || '').split(/\s*[,;|]\s*/).filter(Boolean),
      key: String(data[i][3] || ''), emails: String(data[i][4]).toLowerCase() === 'yes' || data[i][4] === true,
      off: String(data[i][7]).toLowerCase() === 'yes' || data[i][7] === true, row: i + 1,
      contacts: String(data[i][8] || '').split(/[\s,;]+/).filter(function (x) { return /@/.test(x); }), slack: String(data[i][9] || '').trim() };
  }
  return out;
}
function phWriteRow_(h) {
  var sh = phSheet_(PARTNER_HUB_SHEET_, PARTNER_HUB_HEADERS_);
  var vals = [h.partner, h.slug, (h.aka || []).join(', '), h.key || '', h.emails ? 'Yes' : 'No', h.by || reviewerDisplayName_(getReviewerEmail_()) || '', h.created || new Date(), h.off ? 'Yes' : 'No', (h.contacts || []).join(', '), h.slack || ''];
  if (h.row) sh.getRange(h.row, 1, 1, vals.length).setValues([vals]);
  else sh.appendRow(vals);
}

/** Does one sponsor name on an event mean this partner? */
function phMatches_(sponsorName, names) {
  var s = phNorm_(sponsorName);
  if (!s) return false;
  return names.some(function (n) {
    var a = phNorm_(n);
    return a && (a === s || (a.length >= 4 && s.indexOf(a) === 0) || (s.length >= 4 && a.indexOf(s) === 0));
  });
}

/** Every partner named as a sponsor on any event, plus hub rows. */
function phAllPartners_() {
  var rows = phRows_();
  var bySlug = {};
  Object.keys(rows).forEach(function (k) { bySlug[k] = { partner: rows[k].partner, slug: k, aka: rows[k].aka, events: 0, upcoming: 0 }; });
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    sponsorListFor_(ev).forEach(function (sp) {
      var hit = Object.keys(bySlug).filter(function (k) { return phMatches_(sp, [bySlug[k].partner].concat(bySlug[k].aka)); })[0];
      if (!hit) { hit = phSlug_(sp); if (!hit) return; bySlug[hit] = bySlug[hit] || { partner: sp, slug: hit, aka: [], events: 0, upcoming: 0 }; }
      if (d && d < today) bySlug[hit].events++; else bySlug[hit].upcoming++;
    });
  });
  return bySlug;
}

/** Past events this partner sponsored, newest first. */
function phEventsFor_(partner, aka) {
  var names = [partner].concat(aka || []);
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return getEventsFromConfig_lite_().filter(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    return d && d < today && sponsorListFor_(ev).some(function (sp) { return phMatches_(sp, names); });
  }).sort(function (a, b) { return String(b.eventDate).localeCompare(String(a.eventDate)); });
}

/** Attended guests for one event (cached 6 h per Dash generation). */
function phEventPeople_(ev) {
  var slug = checkinSlug_(ev.eventName);
  var key = 'phEv_' + perfGen_() + '_' + slug.substring(0, 80);
  var hit = perfCacheGet_(key);
  if (hit) return hit;
  var out = { recorded: false, people: [], title: ev.externalEventName || ev.eventName, date: String(ev.eventDate || '').substring(0, 10), slug: slug };
  try {
    var R = buildRecap_(slug);
    if (R && R.success) {
      out.recorded = !!R.attendanceRecorded;
      var enrich = {};
      try { enrich = getEnrichmentData_(ev.eventName) || {}; } catch (e) {}
      if (out.recorded) {
        out.people = [].concat(R.attendees || [], R.others || []).filter(function (p) { return p.checked; }).map(function (p) {
          var en = enrich[String(p.name || '').toLowerCase()] || {};
          return { row: p.row, name: p.name, title: p.title || '', company: p.company || '', email: String(p.email || '').toLowerCase(), linkedin: en.linkedinUrl || '' };
        });
      }
    }
  } catch (e2) { Logger.log('phEventPeople_ ' + ev.eventName + ': ' + e2.message); }
  perfCachePut_(key, out, 21600);
  return out;
}

function phIntros_(slug) {
  var sh = phSheet_(PARTNER_INTROS_SHEET_, PARTNER_INTROS_HEADERS_);
  if (sh.getLastRow() < 2) return [];
  var tz = Session.getScriptTimeZone();
  return sh.getRange(2, 1, sh.getLastRow() - 1, PARTNER_INTROS_HEADERS_.length).getValues()
    .filter(function (r) { return String(r[1]) === slug && r[0]; })
    .map(function (r) {
      return { id: String(r[0]), name: String(r[3] || ''), title: String(r[4] || ''), company: String(r[5] || ''), email: String(r[6] || '').toLowerCase(),
        linkedin: String(r[7] || ''), date: r[8] instanceof Date ? Utilities.formatDate(r[8], tz, 'yyyy-MM-dd') : String(r[8] || ''),
        note: String(r[9] || ''), by: String(r[10] || ''), source: String(r[12] || 'Storm King') };
    });
}

/**
 * Everyone this partner met. includeEmails for staff or links made with emails.
 * Returns { partner, events: [...], people: [...] }.
 */
function phBuild_(hub, includeEmails) {
  var events = phEventsFor_(hub.partner, hub.aka);
  var names = [hub.partner].concat(hub.aka || []);
  var people = {}, order = [];
  var keyOf = function (p) { return p.email || ('n:' + String(p.name || '').toLowerCase().replace(/[^a-z]/g, '')); };
  var add = function (p) {
    var k = keyOf(p);
    if (!k || k === 'n:') return null;
    if (!people[k]) { people[k] = { name: p.name, title: p.title || '', company: p.company || '', email: p.email || '', linkedin: p.linkedin || '', events: [], intros: [], quality: '', notes: [], askedIntro: false }; order.push(k); }
    var t = people[k];
    if (!t.title && p.title) t.title = p.title;
    if (!t.company && p.company) t.company = p.company;
    if (!t.linkedin && p.linkedin) t.linkedin = p.linkedin;
    return t;
  };
  var evOut = [];
  events.forEach(function (ev) {
    var E = phEventPeople_(ev);
    var fb = {};
    try { listPartnerFeedback_(E.slug).forEach(function (f) { if (phMatches_(f.partner, names)) fb[f.row] = f; }); } catch (e) {}
    E.people.forEach(function (p) {
      var t = add(p);
      if (!t) return;
      t.events.push({ title: E.title, date: E.date });
      var f = fb[p.row];
      if (f) { if (f.quality) t.quality = f.quality; if (f.notes) t.notes.push(f.notes); if (f.needsHelp === 'Yes') t.needsHelp = true; }
    });
    var asked = 0;
    try {
      listIntroRequests_(E.slug).forEach(function (r) {
        if (!String(r.sponsors || '').split(/\s*[,;|]\s*/).some(function (s) { return phMatches_(s, names); })) return;
        var t = add({ name: r.name, company: r.company, email: '' });
        if (t) { t.askedIntro = true; if (r.note) t.notes.push('Asked for an intro: ' + r.note); asked++; }
      });
    } catch (e2) {}
    evOut.push({ title: E.title, date: E.date, recorded: E.recorded, met: E.people.length, askedIntro: asked });
  });
  phIntros_(hub.slug).forEach(function (i) {
    var t = add(i);
    if (t) t.intros.push({ id: i.id, date: i.date, note: i.note, by: i.by, source: i.source });
  });
  var list = order.map(function (k) {
    var p = people[k];
    var last = p.events.map(function (e) { return e.date; }).concat(p.intros.map(function (i) { return i.date; })).sort().pop() || '';
    return { name: p.name, title: p.title, company: p.company, email: includeEmails ? p.email : '', linkedin: p.linkedin,
      events: p.events, intros: p.intros, quality: p.quality, notes: p.notes, askedIntro: p.askedIntro, needsHelp: !!p.needsHelp, last: last };
  }).sort(function (a, b) { return String(b.last).localeCompare(String(a.last)) || a.name.localeCompare(b.name); });
  return { partner: hub.partner, slug: hub.slug, events: evOut, people: list,
    counts: { people: list.length, events: evOut.length, intros: list.filter(function (p) { return p.intros.length; }).length } };
}

function phHubFor_(slug) {
  var rows = phRows_();
  if (rows[slug]) return rows[slug];
  var all = phAllPartners_();
  return all[slug] ? { partner: all[slug].partner, slug: slug, aka: all[slug].aka || [], key: '', emails: false, off: false, contacts: [] } : null;
}

// ───────────────────────── page ─────────────────────────

function doGetPartnerHub_(e) {
  var p = (e && e.parameter) || {};
  var slug = String(p.p || '').trim(), key = String(p.k || '').trim();
  var staff = isStaffViewer_();
  var deny = function (msg) {
    return HtmlService.createHtmlOutput('<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F">' +
      '<h1 style="font-family:Georgia,serif;font-weight:600">' + phEsc_(msg) + '</h1><p style="color:#5E6B69">Ask the Storm King team for a current link.</p></div>');
  };
  var mode;
  if (!slug) { if (!staff) return deny('This page is for the Storm King team'); mode = 'index'; }
  else if (key) {
    var h = phRows_()[slug];
    if (!h || h.off || h.key !== key) return deny('This link isn\'t active');
    mode = 'partner';
  } else { if (!staff) return deny('This link isn\'t active'); mode = 'staff'; }
  var tpl = HtmlService.createTemplateFromFile('PartnerHub');
  tpl.injectedMode = mode;
  tpl.injectedSlug = slug;
  tpl.injectedKey = key;
  return tpl.evaluate().setTitle(mode === 'index' ? 'Partners · Storm King' : 'Who you\'ve met · Storm King')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function phAccess_(slug, key) {
  var hub = phHubFor_(slug);
  if (!hub) return null;
  if (key) return (!hub.off && hub.key && hub.key === key) ? { hub: hub, staff: false } : null;
  return isStaffViewer_() ? { hub: hub, staff: true } : null;
}

/** Page data for the partner (with key) or staff (no key). */
function getPartnerHubData(slug, key) {
  var a = phAccess_(slug, key);
  if (!a) return { success: false, error: 'This link isn\'t active.' };
  var d = phBuild_(a.hub, a.staff || a.hub.emails);
  d.success = true;
  d.staff = a.staff;
  d.emails = a.staff || a.hub.emails;
  if (a.staff) {
    d.aka = a.hub.aka || [];
    d.contacts = a.hub.contacts || [];
    d.suggestedContacts = (function () { try { return (a.hub.contacts || []).length ? [] : sponsorContactsFromEvents_(a.hub.partner, a.hub.aka); } catch (e) { return []; } })();
    d.link = a.hub.key && !a.hub.off ? phUrl_(slug, a.hub.key) : '';
    d.linkEmails = !!a.hub.emails;
  }
  return d;
}

function phUrl_(slug, key) {
  return getWebAppUrl().split('?')[0] + '?view=partnerhub&p=' + encodeURIComponent(slug) + '&k=' + key;
}

/**
 * Log a one-off intro. Staff (no key) or the partner (their key).
 * person = { name, title, company, email, linkedin, date (yyyy-mm-dd), note }.
 */
function logPartnerIntro(slug, key, person) {
  var a = phAccess_(slug, key);
  if (!a) return { success: false, error: 'This link isn\'t active.' };
  person = person || {};
  var clean = function (v, n) { return String(v == null ? '' : v).trim().substring(0, n); };
  var p = { name: clean(person.name, 120), title: clean(person.title, 120), company: clean(person.company, 120), email: clean(person.email, 200).toLowerCase(),
    linkedin: clean(person.linkedin, 300), date: clean(person.date, 10), note: clean(person.note, 1000) };
  if (!p.name) return { success: false, error: 'Add a name.' };
  if (p.email && !isValidEmail_(p.email)) return { success: false, error: 'Check the email address.' };
  if (p.linkedin && !/^https?:\/\//i.test(p.linkedin)) p.linkedin = 'https://' + p.linkedin.replace(/^\/+/, '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) p.date = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  if (!a.staff) {  // partner-logged: light rate limit
    var cache = CacheService.getScriptCache(), ck = 'phLog_' + slug, n = parseInt(cache.get(ck) || '0', 10);
    if (n >= 30) return { success: false, error: 'That\'s a lot at once. Try again later.' };
    cache.put(ck, String(n + 1), 3600);
  }
  var by = a.staff ? (reviewerDisplayName_(getReviewerEmail_()) || 'Storm King') : a.hub.partner;
  phSheet_(PARTNER_INTROS_SHEET_, PARTNER_INTROS_HEADERS_).appendRow([Utilities.getUuid().substring(0, 8), slug, a.hub.partner, p.name, p.title, p.company, p.email, p.linkedin,
    p.date, p.note, by, new Date(), a.staff ? 'Storm King' : 'Partner']);
  if (!a.staff) { try { slackNote_({ text: a.hub.partner + ' logged an intro with ' + p.name + (p.company ? ' (' + p.company + ')' : '') + '.', type: 'sponsor' }); } catch (e) {} }
  return getPartnerHubData(slug, key);
}

/** Staff: remove a logged intro. */
function deletePartnerIntro(slug, id) {
  requireStaff_();
  var sh = phSheet_(PARTNER_INTROS_SHEET_, PARTNER_INTROS_HEADERS_);
  var data = sh.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]) === String(id) && String(data[i][1]) === slug) { sh.deleteRow(i + 1); break; }
  }
  return getPartnerHubData(slug, '');
}

/** Staff: the partner's link (made the first time). includeEmails changes the existing link's setting. */
function getPartnerHubLink(slug, includeEmails) {
  requireStaff_();
  var hub = phHubFor_(slug);
  if (!hub) return { success: false, error: 'Partner not found.' };
  if (!hub.key || hub.off) { hub.key = Utilities.getUuid().replace(/-/g, '').substring(0, 20); hub.off = false; hub.created = new Date(); }
  hub.emails = !!includeEmails;
  phWriteRow_(hub);
  return { success: true, url: phUrl_(slug, hub.key), emails: hub.emails };
}

function turnOffPartnerHubLink(slug) {
  requireStaff_();
  var hub = phRows_()[slug];
  if (hub) { hub.off = true; phWriteRow_(hub); }
  return { success: true };
}

/** Staff: other spellings of the partner's name on events ("RSU"). */
function setPartnerAliases(slug, akaText) {
  requireStaff_();
  var hub = phHubFor_(slug);
  if (!hub) return { success: false, error: 'Partner not found.' };
  hub.aka = String(akaText || '').split(/\s*[,;|]\s*/).map(function (s) { return s.trim().substring(0, 60); }).filter(Boolean).slice(0, 10);
  phWriteRow_(hub);
  return getPartnerHubData(slug, '');
}

/** Staff (11/7): who sponsor emails (guest brief, 30-day check-in) are addressed to. */
function setPartnerContacts(slug, text) {
  requireStaff_();
  var hub = phHubFor_(slug);
  if (!hub) return { success: false, error: 'Partner not found.' };
  hub.contacts = String(text || '').split(/[\s,;]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); }).slice(0, 5);
  phWriteRow_(hub);
  return getPartnerHubData(slug, '');
}

/** Staff index: every partner. */
function listHubPartners() {
  requireStaff_();
  var rows = phRows_();
  var all = phAllPartners_();
  return { success: true, partners: Object.keys(all).map(function (k) {
    var r = rows[k] || {};
    return { slug: k, partner: all[k].partner, events: all[k].events, upcoming: all[k].upcoming, hasLink: !!(r.key && !r.off), aka: all[k].aka || [] };
  }).filter(function (p) { return p.events || p.upcoming; }).sort(function (a, b) { return b.events - a.events || a.partner.localeCompare(b.partner); }) };
}

/** Dash: the staff index URL (internal deployment). */
function getPartnerHubIndexUrl() {
  requireStaff_();
  return { success: true, url: getInternalBaseUrl() + '?view=partnerhub' };
}

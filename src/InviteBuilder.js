/**
 * InviteBuilder.gs · CODE_VERSION 79 · Build an event's invite list from Spot
 * (Stan, 11/11: "a tool in Dash to read the details from StormSpot to build
 * invite lists with the lanes we want to lean into for invites and the intent
 * signals. That'll be a good test of what a merge can look like").
 *
 * HOW IT WORKS
 *   1. The Dash asks Spot for everyone it might invite (network members and
 *      Stan's first-degree connections, in the event's metro unless virtual),
 *      with what Spot knows about each person: topic interests, intent signals,
 *      sponsors they asked to meet, sponsor target accounts, intros already made,
 *      RSVP history. Spot side: 5-storm-spot/INVITE-POOL-SPEC.md (read only).
 *   2. The Dash adds what only it knows: who actually came to past events and
 *      who no-showed (Attendance History), and who already RSVP'd to this event.
 *   3. It leaves out anyone on the Apollo "Storm King Exclusion List", anyone
 *      Spot has as do-not-contact, Storm King staff, the sponsor's own clients
 *      (their excluded accounts) unless you include them, and consultants unless
 *      you include them.
 *   4. It scores each person on the lanes you pick (Lean in / On / Off) and
 *      returns the top N, split into Tier 1 and Tier 2, each with the reasons.
 *
 * SPONSOR ICP (Stan, 11/11: "We have the ICP filters from StormSpot as the
 * first place for picks. Would love to read that directly into the builder"):
 * Spot runs every person through its own pick scorer against each sponsor's
 * targeting list and says fits / doesn't fit, with its reason. By default only
 * people who fit at least one sponsor's ICP are kept (setting: any sponsor,
 * every sponsor, or don't require), so nobody retypes levels or industries
 * here. Sponsors with no targeting in Spot don't filter anyone.
 *
 * NOTHING IS SENT. "Save to sheet" writes an "Invite list" tab in the event's
 * RSVP spreadsheet. "Add to an Apollo list" puts the people on an Apollo list
 * named "Invites · <event>" (checked against the Exclusion List again, one by
 * one) so the team adds them to the invite sequence in Apollo as today.
 *
 * Needs STORMSPOT_POOL_URL and STORMSPOT_DASH_KEY (Setup.gs saveApiKeys) once
 * Evin has added the Spot endpoint. Until then the panel says so.
 */

var INVITE_LANES_ = [
  { key: 'icp',      label: 'Fits the sponsor\'s ICP',                   hint: 'From the ICP tab of Storm King Partner Contracts (Spot\'s targeting): level, titles, revenue, geography, platform, verticals', def: 3 },
  { key: 'said',     label: 'Said they care about the topic',            hint: 'Refresh survey or category grid', def: 3 },
  { key: 'engaged',  label: 'Engaged with the topic before',             hint: 'Roundtables, vendor intros or sponsored events in these categories', def: 3 },
  { key: 'signals',  label: 'Fresh intent signals',                      hint: 'Asked for a vendor, evaluating a tool, a pain point (Exec Slack and more)', def: 3 },
  { key: 'asked',    label: 'Asked to meet a sponsor',                   hint: 'Named the sponsor on a product feedback survey', def: 3 },
  { key: 'target',   label: 'On a sponsor\'s target account list',       hint: 'The sponsor told us they want this company', def: 1 },
  { key: 'senior',   label: 'Senior leaders',                            hint: 'C-suite counts most, then VP, Head, Director', def: 1 },
  { key: 'bigger',   label: 'Larger brands',                             hint: '$50M+ revenue or 200+ people', def: 1 },
  { key: 'members',  label: 'Network members first',                     hint: 'Exec Network members over first-degree connections', def: 1 },
  { key: 'regulars', label: 'Came to past events',                       hint: 'Checked in at the door, or RSVP\'d in Spot', def: 1 },
  { key: 'lapsed',   label: 'Engaged before, quiet for 6+ months',       hint: 'Good for "come back" invites', def: 0 },
  { key: 'fresh',    label: 'New faces',                                 hint: 'Never RSVP\'d to anything', def: 0 }
];
var INVITE_CATS_FALLBACK_ = [
  ['ai', 'AI'], ['email_sms_loyalty', 'Email, SMS & Loyalty'], ['analytics_measurement', 'Analytics & Measurement'],
  ['performance_marketing', 'Performance Marketing & Acquisition'], ['onsite_conversion', 'Onsite Conversion & Personalization'],
  ['customer_experience', 'Customer Experience'], ['post_purchase', 'Post-Purchase'], ['creative_brand_content', 'Creative, Brand & Content'],
  ['seo_organic', 'SEO & Organic Growth'], ['commerce_operations', 'Commerce & Operations'], ['leadership_strategy', 'Leadership & Business Strategy'], ['offline', 'Offline']
];
var INVITE_METROS_ = [['nyc', 'New York (tri-state)'], ['la', 'Los Angeles'], ['sf_bay', 'SF Bay Area'], ['boston', 'Boston'], ['miami', 'Miami'],
  ['chicago', 'Chicago'], ['denver', 'Denver'], ['austin', 'Austin'], ['seattle', 'Seattle'], ['other', 'Other places']];
var INVITE_SENIORITY_ = { 'C-Suite': 1, 'VP': 0.85, 'Head': 0.7, 'Director': 0.5, 'Senior': 0.25, 'Manager': 0.15 };
var INVITE_PROP_ = 'INVITE_SETTINGS';

function spotPoolConfig_() {
  var p = PropertiesService.getScriptProperties();
  var url = String(p.getProperty('STORMSPOT_POOL_URL') || '').trim(), key = String(p.getProperty('STORMSPOT_DASH_KEY') || '').trim();
  return url && key ? { url: url, key: key } : null;
}

/** The event's metro from its city, or '' (virtual / unknown). */
function inviteMetroFor_(ev) {
  var c = String((ev && (ev.city || ev.venue)) || '').toLowerCase();
  if (!c || /virtual|zoom|online/.test(c)) return '';
  var map = [[/new york|nyc|brooklyn|manhattan|jersey|hoboken|westchester|connecticut|stamford|tri-?state/, 'nyc'], [/los angeles|\bla\b|santa monica|venice|hollywood/, 'la'],
    [/san francisco|\bsf\b|oakland|palo alto|bay area/, 'sf_bay'], [/boston|cambridge/, 'boston'], [/miami|fort lauderdale/, 'miami'], [/chicago/, 'chicago'],
    [/denver|boulder/, 'denver'], [/austin/, 'austin'], [/seattle/, 'seattle']];
  for (var i = 0; i < map.length; i++) if (map[i][0].test(c)) return map[i][1];
  return '';
}

function inviteSettingsAll_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(INVITE_PROP_) || '{}') || {}; } catch (e) { return {}; }
}

/** Staff: everything the builder panel needs before the first build. */
function getInviteBuilderContext(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var saved = inviteSettingsAll_()[slug] || null;
  var metro = inviteMetroFor_(ev);
  var lanes = {};
  INVITE_LANES_.forEach(function (l) { lanes[l.key] = l.def; });
  var virtual = /virtual|roundtable/i.test(String(ev.eventType || '') + ' ' + String(ev.city || '') + ' ' + String(ev.venue || '')) && !metro;
  return {
    success: true, connected: !!spotPoolConfig_(), apollo: !!apolloKey_(), source: spotPoolConfig_() ? 'spot' : 'sheet',
    event: { id: eventId, title: ev.externalEventName || ev.eventName, date: ev.eventDate, city: ev.city || '', type: ev.eventType || '', target: Number(ev.targetAttendees) || 0,
             sponsors: String(ev.sponsors || '').split(/\s*[,|]\s*|\s+&\s+/).map(function (s) { return s.trim(); }).filter(Boolean) },
    lanes: INVITE_LANES_, metros: INVITE_METROS_, categories: INVITE_CATS_FALLBACK_,
    settings: saved || { lanes: lanes, categories: null, metros: metro ? [metro] : [], segments: ['network_member', 'stans_first_degree'],
                         icpRule: 'any', minSeniority: '', size: Math.max(40, Math.min(150, (Number(ev.targetAttendees) || 20) * 2)),
                         includeConsultants: false, includeClients: false, industry: '' },
    metroGuess: metro, virtual: virtual
  };
}

// ───────────────────────── Reading Spot ─────────────────────────

/** The pool from Spot, cached 10 minutes in pieces (a cache value holds 100 KB). */
function fetchSpotPool_(sponsors, metros, segments) {
  var cfg = spotPoolConfig_();
  if (!cfg) throw new Error('Spot isn\'t connected yet (STORMSPOT_POOL_URL and STORMSPOT_DASH_KEY).');
  var payload = { sponsors: sponsors || [], metros: metros || [], segments: segments || [] };
  var cache = CacheService.getScriptCache();
  var key = 'spotPool_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(payload))).substring(0, 20);
  var head = cache.get(key);
  if (head) {
    var n = Number(head), parts = cache.getAll(Array.apply(null, Array(n)).map(function (_, i) { return key + '_' + i; }));
    var joined = '', ok = true;
    for (var i = 0; i < n; i++) { var p = parts[key + '_' + i]; if (p == null) { ok = false; break; } joined += p; }
    if (ok) { try { return JSON.parse(joined); } catch (e) {} }
  }
  var res = UrlFetchApp.fetch(cfg.url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-event-dash-key': cfg.key }, payload: JSON.stringify(payload) });
  var code = res.getResponseCode();
  if (code !== 200) throw new Error(code === 403 ? 'Spot turned the key down. Check STORMSPOT_DASH_KEY.' : code === 503 ? 'Spot\'s endpoint isn\'t switched on yet (EVENT_DASH_READ_KEY).' : 'Spot didn\'t answer (' + code + ').');
  var text = res.getContentText();
  var data = JSON.parse(text);
  if (!data.ok) throw new Error(data.error || 'Spot returned an error.');
  try {
    var size = 95000, pieces = {}, count = Math.ceil(text.length / size);
    if (count <= 40) {
      for (var j = 0; j < count; j++) pieces[key + '_' + j] = text.substring(j * size, (j + 1) * size);
      cache.putAll(pieces, 600); cache.put(key, String(count), 600);
    }
  } catch (ce) { Logger.log('Spot pool cache: ' + ce.message); }
  return data;
}

/** Every email on the Apollo Storm King Exclusion List (null if Apollo can't be read). Cached 6 hours. */
function exclusionEmailSet_() {
  if (!apolloKey_()) return null;
  var cache = CacheService.getScriptCache(), hit = cache.get('apExclEmails');
  if (hit) { var set0 = {}; JSON.parse(hit).forEach(function (e) { set0[e] = 1; }); return set0; }
  var id = exclusionListId_();
  if (!id) return null;
  var set = {}, list = [];
  for (var page = 1; page <= 40; page++) {
    var data = apolloPost_('/contacts/search', { contact_label_ids: [id], per_page: 100, page: page });
    if (!data) return page === 1 ? null : set;
    var cs = data.contacts || [];
    cs.forEach(function (c) {
      if ((c.label_ids || []).indexOf(id) === -1) return;  // only people really on the list
      var e = String(c.email || '').toLowerCase(); if (e && !set[e]) { set[e] = 1; list.push(e); }
    });
    var total = data.pagination && data.pagination.total_pages;
    if (!cs.length || (total && page >= total)) break;
  }
  try { cache.put('apExclEmails', JSON.stringify(list), 21600); } catch (e) {}
  return set;
}

/** Emails already on this event's RSVP sheet (any status). */
function inviteAlreadyRsvpd_(ev) {
  var out = {};
  if (!ev.responseSheetUrl) return out;
  try {
    var sheet = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
    var data = sheet.getDataRange().getValues();
    var c = checkinCols_(data[0]);
    if (c.email < 0) return out;
    for (var i = 1; i < data.length; i++) { var e = String(data[i][c.email] || '').trim().toLowerCase(); if (e) out[e] = 1; }
  } catch (e2) { Logger.log('inviteAlreadyRsvpd_: ' + e2.message); }
  return out;
}

// ───────────────────────── Scoring ─────────────────────────

/** How strongly one person fits each lane (0 to 1), plus the reasons to show. */
function inviteLaneHits_(c, cats, att, today) {
  var hits = {}, why = [];  // why: [lane, text]
  var fits = (c.icp || []).filter(function (x) { return x.ok; });
  if (fits.length) {
    var best = 0;
    fits.forEach(function (x) { best = Math.max(best, 0.8 + Math.min(0.2, 0.1 * (Number(x.v) || 0)) - (x.s ? 0.3 : 0)); });
    hits.icp = Math.min(1, best);
    why.push(['icp', 'Fits ' + fits.map(function (x) { return x.p; }).join(' and ') + '\'s ICP']);
  }
  var catSet = {}; (cats || []).forEach(function (k) { catSet[k] = 1; });
  var tp = (c.tp || []).map(function (x) { var p = String(x).split(':'); return { cat: p[0], src: p[1] }; }).filter(function (t) { return catSet[t.cat]; });
  if (tp.some(function (t) { return t.src === 's'; })) { hits.said = 1; why.push(['said', 'Said they care about this topic']); }
  var eng = {}; tp.forEach(function (t) { if (t.src !== 's') eng[t.src] = 1; });
  var engN = Object.keys(eng).length;
  if (engN) { hits.engaged = Math.min(1, 0.6 + 0.2 * (engN - 1)); why.push(['engaged', 'Engaged on this topic (' + Object.keys(eng).map(function (k) { return { r: 'roundtables', v: 'vendor intros', e: 'sponsored events' }[k]; }).join(', ') + ')']); }
  var sg = (c.sg || []).filter(function (s) { return (s.c && catSet[s.c]) || s.p; });
  if (sg.length) { hits.signals = Math.min(1, 0.7 + 0.3 * (sg.length - 1)); why.push(['signals', 'Signal: ' + String(sg[0].s || sg[0].k || '').substring(0, 90) + (sg[0].d ? ' (' + String(sg[0].d).substring(0, 10) + ')' : '')]); }
  if ((c.ask || []).length) { hits.asked = 1; why.push(['asked', 'Asked to meet ' + c.ask.join(', ')]); }
  if ((c.tgt || []).length) { hits.target = 1; why.push(['target', c.tgt.join(', ') + ' target account']); }
  var sen = INVITE_SENIORITY_[c.sen] || 0;
  if (sen) { hits.senior = sen; if (sen >= 0.7) why.push(['senior', c.sen]); }
  var rev = Number(c.rev) || 0, emp = Number(c.emp) || 0;
  if (rev >= 5e7 || emp >= 200) { hits.bigger = 1; why.push(['bigger', rev >= 5e7 ? '$' + Math.round(rev / 1e6) + 'M brand' : emp + '+ people']); }
  else if (rev >= 1e7 || emp >= 50) hits.bigger = 0.5;
  if (c.mem) { hits.members = 1; why.push(['members', 'Member']); }
  var came = (att && att.s) || 0, rsvps = Number(c.rn) || 0;
  if (came || rsvps) { hits.regulars = Math.min(1, Math.max(came, rsvps) / 3); why.push(['regulars', came ? 'Came to ' + came + ' event' + (came === 1 ? '' : 's') : rsvps + ' RSVP' + (rsvps === 1 ? '' : 's') + ' before']); }
  var last = c.rl ? String(c.rl).substring(0, 10) : '';
  if ((came || rsvps) && last && (Date.parse(today) - Date.parse(last)) / 86400000 > 180) { hits.lapsed = 1; why.push(['lapsed', 'Quiet since ' + last.substring(0, 7)]); }
  if (!rsvps && !(att && att.a)) { hits.fresh = 1; why.push(['fresh', 'New face']); }
  return { hits: hits, why: why };
}

function inviteScore_(hits, weights) {
  var s = 0;
  Object.keys(hits).forEach(function (k) { s += (Number(weights[k]) || 0) * hits[k]; });
  return s;
}

/**
 * Staff: build the list. o = { lanes: {key: 0|1|3}, categories: [], metros: [],
 * segments: [], minSeniority: '' | 'Director' | 'VP' | 'C-Suite', industry: 'words',
 * size, includeConsultants, includeClients }. Saves o as this event's settings.
 */
function buildInviteList(eventId, o) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  o = o || {};
  var sponsors = String(ev.sponsors || '').split(/\s*[,|]\s*|\s+&\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
  var data;
  try { data = spotPoolConfig_() ? fetchSpotPool_(sponsors, o.metros || [], o.segments || []) : sheetInvitePool_(sponsors, o.metros || []); }  // IcpSheet.gs until Spot is connected
  catch (e) { return { success: false, error: e.message, notConnected: !spotPoolConfig_() }; }

  // Categories: what you picked, else the sponsors' categories in Spot.
  var cats = (o.categories && o.categories.length) ? o.categories : [];
  if (!cats.length) (data.sponsors || []).forEach(function (s) { (s.categories || []).forEach(function (c) { if (cats.indexOf(c) === -1) cats.push(c); }); });
  var weights = o.lanes || {};
  if (weights.icp === undefined) weights.icp = 3;  // lists saved before the ICP lane existed
  var minSen = { 'C-Suite': 1, 'VP': 0.85, 'Head': 0.7, 'Director': 0.5 }[o.minSeniority] || 0;
  var words = String(o.industry || '').toLowerCase().split(/\s*,\s*/).filter(Boolean);
  var size = Math.max(5, Math.min(300, Number(o.size) || 40));

  var excl = exclusionEmailSet_();
  var already = inviteAlreadyRsvpd_(ev);
  var att = {}; try { att = attendanceHistoryMap_() || {}; } catch (ae) {}
  var staffDomain = String(CONFIG.APPROVER_DOMAIN || 'stormkingconsulting.co').toLowerCase();
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var counts = { pool: (data.contacts || []).length, exclusion: 0, rsvpd: 0, consultants: 0, clients: 0, seniority: 0, industry: 0, staff: 0, icp: 0, left: 0 };
  var icpWhy = {};
  // CV83 (Stan, 11/11: "make sure the list pull is based on either one or both partners ICP"):
  // 'any' = fits either sponsor, 'all' = fits every sponsor, 'only:<Sponsor>' = just that one, 'off' = not required.
  var icpRule = o.icpRule === 'all' || o.icpRule === 'off' ? o.icpRule : 'any';
  var icpOnly = '', icpKey_ = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  if (/^only:/.test(String(o.icpRule || ''))) {
    icpOnly = String(o.icpRule).substring(5);
    if (sponsors.some(function (s) { return icpKey_(s) === icpKey_(icpOnly); })) icpRule = String(o.icpRule); else icpOnly = '';
  }
  var laneCounts = {};
  var scored = [];
  (data.contacts || []).forEach(function (c) {
    var em = String(c.em || '').toLowerCase();
    if (!em) return;
    if (em.split('@')[1] === staffDomain || c.aff) { counts.staff++; return; }  // Storm King, or works for a partner
    var icp = c.icp || [];
    if (icp.some(function (x) { return !x.ok && x.r === 'no longer in role'; })) { counts.left++; return; }
    if (icpOnly) { icp = icp.filter(function (x) { return icpKey_(x.p) === icpKey_(icpOnly); }); c = Object.assign({}, c, { icp: icp }); }  // one sponsor: its ICP alone gates and scores
    if (excl && excl[em]) { counts.exclusion++; return; }
    if (already[em]) { counts.rsvpd++; return; }
    if (c.con && !o.includeConsultants) { counts.consultants++; return; }
    if ((c.exc || []).length && !o.includeClients) { counts.clients++; return; }
    if (minSen && (INVITE_SENIORITY_[c.sen] || 0) < minSen) { counts.seniority++; return; }
    if (icp.length && icpRule !== 'off') {
      var okN = icp.filter(function (x) { return x.ok; }).length;
      if (icpRule === 'all' ? okN < icp.length : okN === 0) {
        counts.icp++;
        icp.forEach(function (x) { if (!x.ok) icpWhy[x.r || 'other'] = (icpWhy[x.r || 'other'] || 0) + 1; });
        return;
      }
    }
    if (words.length && !words.some(function (w) { return String(c.ind || '').toLowerCase().indexOf(w) !== -1 || String(c.co || '').toLowerCase().indexOf(w) !== -1; })) { counts.industry++; return; }
    var a = att[em] || null;
    var L = inviteLaneHits_(icpRule === 'off' ? Object.assign({}, c, { icp: [] }) : c, cats, a, today);
    Object.keys(L.hits).forEach(function (k) { if (L.hits[k] >= 0.5) laneCounts[k] = (laneCounts[k] || 0) + 1; });
    var score = inviteScore_(L.hits, weights);
    var flags = [];
    if (a && a.n >= 2) { score -= 2; flags.push(a.n + ' no-shows'); }
    (c.met || []).forEach(function (m) { flags.push('Already met ' + String(m).split(':')[0]); });
    icp.forEach(function (x) { if (x.ok && x.s) flags.push('One level below ' + x.p + '\'s ICP'); });
    var unk = {}; icp.forEach(function (x) { if (x.ok) (x.u || []).forEach(function (u) { unk[u] = 1; }); });
    if (Object.keys(unk).length && icpRule !== 'off') flags.push('Apollo doesn\'t know: ' + Object.keys(unk).join(', '));
    if ((c.exc || []).length) flags.push('Client of ' + c.exc.join(', '));
    if (c.con) flags.push('Consultant');
    if (c.lc && (Date.parse(today) - Date.parse(c.lc)) / 86400000 <= 3) flags.push('Emailed in the last 3 days');
    score += (INVITE_SENIORITY_[c.sen] || 0) * 0.05;  // tie-break on seniority
    // Reasons from the lanes you weight most first; lanes switched off aren't shown.
    var why = L.why.filter(function (w) { return (Number(weights[w[0]]) || 0) > 0; })
      .sort(function (x, y) { return (Number(weights[y[0]]) || 0) - (Number(weights[x[0]]) || 0); }).map(function (w) { return w[1]; });
    scored.push({ c: c, score: Math.round(score * 100) / 100, why: why, flags: flags });
  });
  scored.sort(function (x, y) { return y.score - x.score || String(x.c.n).localeCompare(String(y.c.n)); });
  var top = scored.slice(0, size), half = Math.ceil(top.length / 2);
  var spotBase = String(PropertiesService.getScriptProperties().getProperty('STORMSPOT_APP_URL') || '').replace(/\/$/, '');
  var rows = top.map(function (s, i) {
    var c = s.c;
    return { tier: i < half ? 1 : 2, name: c.n || '', email: String(c.em || '').toLowerCase(), title: c.t || '', company: c.co || '', seniority: c.sen || '',
             metro: c.m || '', member: !!c.mem, score: s.score, why: s.why.slice(0, 8), flags: s.flags, linkedin: c.li || '',
             spotUrl: spotBase && c.id ? spotBase + '/contacts/' + c.id : '' };
  });
  // Remember these choices for this event.
  try {
    var all = inviteSettingsAll_(), slug = checkinSlug_(ev.eventName);
    all[slug] = { lanes: weights, icpRule: icpRule, categories: o.categories || null, metros: o.metros || [], segments: o.segments || [], minSeniority: o.minSeniority || '',
                  size: size, includeConsultants: !!o.includeConsultants, includeClients: !!o.includeClients, industry: o.industry || '', at: Date.now() };
    var keys = Object.keys(all).sort(function (a, b) { return (all[b].at || 0) - (all[a].at || 0); });
    keys.slice(25).forEach(function (k) { delete all[k]; });  // keep the 25 most recent events
    PropertiesService.getScriptProperties().setProperty(INVITE_PROP_, JSON.stringify(all));
  } catch (se) { Logger.log('Invite settings: ' + se.message); }
  var catNames = {};
  (data.categories && data.categories.length ? data.categories.map(function (x) { return [x.slug, x.name]; }) : INVITE_CATS_FALLBACK_).forEach(function (p) { catNames[p[0]] = p[1]; });
  return { success: true, rows: rows, counts: counts, eligible: scored.length, laneCounts: laneCounts, categoriesUsed: cats,
           categories: data.categories && data.categories.length ? data.categories.map(function (x) { return [x.slug, x.name]; }) : INVITE_CATS_FALLBACK_,
           sponsors: data.sponsors || [], icpWhy: icpWhy, icpRule: icpRule,
           sponsorsWithoutIcp: (data.sponsors || []).filter(function (x) { return !(x.icp || []).length; }).map(function (x) { return x.name; }), sponsorsMissing: sponsors.filter(function (n) { return !(data.sponsors || []).some(function (s) { return String(s.name).toLowerCase() === n.toLowerCase(); }); }),
           exclusionChecked: !!excl, company: data.company || null, generatedAt: data.generated_at || '', source: data.source || 'spot', icpSheetUrl: data.icpSheetUrl || '' };
}

// ───────────────────────── Saving ─────────────────────────

/** Staff: write the list to an "Invite list" tab in the event's RSVP spreadsheet. */
function saveInviteListToSheet(eventId, rows) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev || !ev.responseSheetUrl) return { success: false, error: 'This event has no RSVP spreadsheet yet.' };
  rows = (rows || []).slice(0, 300);
  var ss = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl));
  var sh = ss.getSheetByName('Invite list') || ss.insertSheet('Invite list');
  sh.clear();
  var header = ['Tier', 'Name', 'Email', 'Title', 'Company', 'Seniority', 'Metro', 'Why', 'Watch out', 'Score', 'LinkedIn', 'Spot', 'Built'];
  var now = new Date(), by = reviewerDisplayName_(getReviewerEmail_());
  var values = rows.map(function (r) {
    return [r.tier, r.name, r.email, r.title, r.company, r.seniority, r.metro, (r.why || []).join('; '), (r.flags || []).join('; '), r.score, r.linkedin || '', r.spotUrl || '', now];
  });
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (values.length) sh.getRange(2, 1, values.length, header.length).setValues(values);
  sh.setFrozenRows(1);
  sh.getRange(1, 14).setValue('Built by ' + by + ' from Spot. Nothing was sent.');
  return { success: true, url: ss.getUrl() + '#gid=' + sh.getSheetId(), count: values.length };
}

/**
 * Staff: put these people on an Apollo list named "Invites · <event>". Each one
 * is checked against the Exclusion List again; people Apollo doesn't have are
 * skipped (never created). Up to 150 a call.
 *
 * 11/11: uses Apollo's "Add Records to a List" endpoint
 * (POST /labels/add_entity_ids_to_label_names), which ADDS to a list by name and
 * creates the list the first time, so a person's other lists are never touched
 * (a contact update replaces the whole list set). Falls back to that update,
 * keeping every existing list, if the key can't use the endpoint.
 */
function addInviteListToApollo(eventId, emails) {
  requireStaff_();
  if (isTestMode_()) return { success: false, error: 'Test copy: Apollo is left alone.' };
  if (!apolloKey_()) return { success: false, error: 'Apollo isn\'t connected (APOLLO_API_KEY).' };
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var listName = ('Invites · ' + (ev.externalEventName || ev.eventName)).substring(0, 90);
  var exclId = exclusionListId_();
  var out = { added: 0, already: 0, excluded: 0, notInApollo: 0, skipped: 0 };
  var names = null, listId = '';
  try { names = apolloLabelNames_() || null; } catch (ne) {}
  if (names) Object.keys(names).forEach(function (id) { if (names[id] === listName) listId = id; });
  var toAdd = [];
  (emails || []).slice(0, 150).forEach(function (raw) {
    var email = String(raw || '').trim().toLowerCase();
    if (!isValidEmail_(email)) { out.skipped++; return; }
    var data = apolloPost_('/contacts/search', { q_keywords: email, per_page: 5 });
    if (!data) { out.skipped++; return; }
    var c = (data.contacts || []).filter(function (x) { return String(x.email || '').toLowerCase() === email; })[0];
    if (!c) { out.notInApollo++; return; }
    var ids = c.label_ids || [];
    if (exclId && ids.indexOf(exclId) !== -1) { out.excluded++; return; }   // Stan's rule: never
    if (listId && ids.indexOf(listId) !== -1) { out.already++; return; }
    toAdd.push(c);
  });
  var viaEndpoint = false;
  for (var i = 0; i < toAdd.length; i += 100) {
    var batch = toAdd.slice(i, i + 100);
    var r = apolloSend_('post', '/labels/add_entity_ids_to_label_names', {
      entity_ids: batch.map(function (c) { return c.id; }), label_names: [listName], modality: 'contacts' });
    if (r) { viaEndpoint = true; out.added += batch.length; continue; }
    // Fallback: the old way, sending back every list they're already on.
    batch.forEach(function (c) {
      var keep = (c.label_ids || []).map(function (id) { return names && names[id]; });
      if (!names || keep.some(function (n) { return !n; })) { out.skipped++; return; }  // a list we can't name: leave them alone
      var up = apolloSend_('put', '/contacts/' + c.id, { label_names: keep.concat([listName]) });
      if (up) out.added++; else out.skipped++;
    });
  }
  try { CacheService.getScriptCache().remove('apLabelNames'); } catch (e) {}
  if (!listId) { try { var n2 = apolloLabelNames_() || {}; Object.keys(n2).forEach(function (id) { if (n2[id] === listName) listId = id; }); } catch (e2) {} }
  return { success: true, list: listName, listUrl: listId ? 'https://app.apollo.io/#/lists/' + listId : '', viaEndpoint: viaEndpoint, result: out };
}

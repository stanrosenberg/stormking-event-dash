/**
 * NewMembers.gs · CODE_VERSION 78 · Attendees who aren't in the Storm King
 * network become "add as a member" Asana tasks for Sarah (Stan, 10/29).
 *
 * Who: brand-side guests who were checked in (the recap's "Who attended" list).
 * Sponsor and Storm King staff and agency / consultant / fractional guests are
 * left out, the same rule as recruitment ("full-time at ecommerce brands").
 *
 * "Already in Storm King" (11/6: also by name, for guests who RSVP with a
 * second email, and the Storm King Exclusion List; see networkStatus_) means any of:
 *   1. on the Apollo "Exec Network Members" list (needs APOLLO_API_KEY),
 *   2. in the New Member Survey responses sheet,
 *   3. already has a task in the Asana "New SK Exec Members" project that
 *      mentions their email (which also stops duplicate tasks).
 * Check 1 is the real member list. Without APOLLO_API_KEY the recap still
 * lists likely new members, but nothing is created automatically, because the
 * survey alone misses the members who never filled it in.
 *
 * The task matches how Sarah's member tasks look today: named after the person,
 * in New SK Exec Members → Reminder and on Sarah Task List, with the event,
 * title and company, email and LinkedIn in the notes. Due in two working days.
 * Made automatically the morning after the event (PostEventEmail.gs,
 * runMorningAfter) once Apollo is connected, or from the recap with "Send to Sarah".
 */

var NEW_MEMBER_ASANA_ = {
  assignee: '1209703510919914',        // Sarah McArthur
  project: '1210046405281488',         // New SK Exec Members
  section: '1210046405281507',         // → Reminder
  sarahList: '1209688074612405'        // Sarah Task List
};
var EXEC_NETWORK_APOLLO_LIST_ = '6560dab5ea83bb00ba09d33c';  // Apollo "Exec Network Members"

function apolloKey_() { return String(PropertiesService.getScriptProperties().getProperty('APOLLO_API_KEY') || '').trim(); }

/**
 * Apollo lookups (Stan, 11/6: "many of them are already in Storm King but
 * might have RSVP'd with a different email"). Each answer is cached 6 hours.
 */
var EXCLUSION_LIST_NAME_ = 'Storm King Exclusion List';

function apolloPost_(path, payload) {
  var res = UrlFetchApp.fetch('https://api.apollo.io/api/v1' + path, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'X-Api-Key': apolloKey_(), 'Cache-Control': 'no-cache' },
    payload: JSON.stringify(payload)
  });
  if (res.getResponseCode() !== 200) { Logger.log('Apollo ' + path + ' ' + res.getResponseCode() + ': ' + res.getContentText().substring(0, 200)); return null; }
  try { return JSON.parse(res.getContentText()); } catch (e) { return null; }
}

/** The Storm King Exclusion List's label ID (Script Property EXCLUSION_LIST_ID overrides). */
function exclusionListId_() {
  var fixed = PropertiesService.getScriptProperties().getProperty('EXCLUSION_LIST_ID');
  if (fixed) return fixed;
  if (!apolloKey_()) return '';
  var cache = CacheService.getScriptCache(), hit = cache.get('apExclList');
  if (hit !== null) return hit;
  var id = '';
  try {
    var res = UrlFetchApp.fetch('https://api.apollo.io/api/v1/labels', {
      method: 'get', muteHttpExceptions: true, headers: { 'X-Api-Key': apolloKey_(), 'Cache-Control': 'no-cache' }
    });
    if (res.getResponseCode() === 200) {
      var data = JSON.parse(res.getContentText());
      var list = Array.isArray(data) ? data : (data.labels || []);
      var match = list.filter(function (l) { return String(l.name || '').trim().toLowerCase() === EXCLUSION_LIST_NAME_.toLowerCase(); })[0];
      id = match ? match.id : '';
    }
  } catch (e) { Logger.log('Apollo labels: ' + e.message); }
  cache.put('apExclList', id, 21600);
  return id;
}

function normName_(n) {
  return String(n || '').toLowerCase().normalize ? String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
    : String(n || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function normCompany_(c) {
  return String(c || '').toLowerCase().replace(/\b(inc|llc|co|corp|company|the|brands?|group|ltd)\b/g, '').replace(/[^a-z0-9]/g, '');
}

function apolloContactSummary_(c, memberId, exclId) {
  var labels = c.label_ids || [];
  return { email: String(c.email || '').toLowerCase(), name: [c.first_name, c.last_name].filter(Boolean).join(' ') || c.name || '',
    company: c.organization_name || (c.account && c.account.name) || '', member: labels.indexOf(memberId) !== -1, excluded: !!exclId && labels.indexOf(exclId) !== -1 };
}

/** { member, excluded } for an exact email, or null when Apollo can't tell. */
function apolloEmailStatus_(email) {
  if (!apolloKey_() || !email) return null;
  var cache = CacheService.getScriptCache(), key = 'apEm2_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email)).substring(0, 22);
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var data = apolloPost_('/contacts/search', { q_keywords: email, per_page: 5 });
  if (!data) return null;
  var exclId = exclusionListId_();
  var mine = (data.contacts || []).filter(function (c) { return String(c.email || '').toLowerCase() === email; })
    .map(function (c) { return apolloContactSummary_(c, EXEC_NETWORK_APOLLO_LIST_, exclId); });
  var out = { found: mine.length > 0, member: mine.some(function (c) { return c.member; }), excluded: mine.some(function (c) { return c.excluded; }) };
  cache.put(key, JSON.stringify(out), 21600);
  return out;
}

/** Kept for older callers: true / false / null. */
function isOnApolloMemberList_(email) {
  var s = apolloEmailStatus_(email);
  return s ? s.member : null;
}

/** Apollo contacts with exactly this name, under any email. [] or null (Apollo didn't answer). */
function apolloNameMatches_(name) {
  var n = normName_(name);
  if (!apolloKey_() || n.split(' ').length < 2) return [];
  var cache = CacheService.getScriptCache(), key = 'apNm_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, n)).substring(0, 22);
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var data = apolloPost_('/contacts/search', { q_keywords: name, per_page: 10 });
  if (!data) return null;
  var exclId = exclusionListId_();
  var out = (data.contacts || []).map(function (c) { return apolloContactSummary_(c, EXEC_NETWORK_APOLLO_LIST_, exclId); })
    .filter(function (c) { return normName_(c.name) === n && (c.member || c.excluded); });
  try { cache.put(key, JSON.stringify(out), 21600); } catch (e) {}
  return out;
}

/** Member survey answers by normalized name → email (catches a second email). */
function memberSurveyNames_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('lpSurveyNames');
  if (hit) return JSON.parse(hit);
  var map = {};
  try {
    var id = PropertiesService.getScriptProperties().getProperty('LP_MEMBER_SURVEY_SHEET_ID') || LP_MEMBER_SURVEY_DEFAULT_ID;
    var values = SpreadsheetApp.openById(id).getSheets()[0].getDataRange().getValues();
    var h = values[0].map(function (x) { return String(x || '').trim().toLowerCase(); });
    var fi = -1, li = -1, ni = -1, ei = -1;
    h.forEach(function (x, i) {
      if (fi < 0 && /^first name/.test(x)) fi = i;
      if (li < 0 && /^last name/.test(x)) li = i;
      if (ni < 0 && (x === 'name' || x === 'full name' || /^(your )?(full )?name\b/.test(x)) && x.indexOf('company') === -1) ni = i;
      if (ei < 0 && x.indexOf('email') !== -1) ei = i;
    });
    for (var r = 1; r < values.length; r++) {
      var nm = fi >= 0 ? values[r][fi] + ' ' + (li >= 0 ? values[r][li] : '') : (ni >= 0 ? values[r][ni] : '');
      nm = normName_(nm);
      if (nm.split(' ').length >= 2) map[nm] = ei >= 0 ? String(values[r][ei] || '').trim().toLowerCase() : '';
    }
  } catch (e) { Logger.log('memberSurveyNames_: ' + e.message); }
  try { cache.put('lpSurveyNames', JSON.stringify(map), 21600); } catch (e2) {}
  return map;
}

/**
 * Network status for one person:
 *   member   - on the Exec Network list or in the member survey, by email, or by
 *              the same name at the same company under another email
 *   excluded - on the Storm King Exclusion List (never sent to Sarah)
 *   task     - already has a New SK Exec Members task
 *   possible - same name as a member under another email, different or no company
 *   new      - none of the above
 *   unknown  - Apollo didn't answer
 */
function networkStatus_(p, surveyed, surveyNames) {
  var email = String(p.email || '').toLowerCase();
  var out = { status: 'new', why: '' };
  if (email && surveyed[email]) return { status: 'member', why: 'filled in the new member survey' };
  var em = email ? apolloEmailStatus_(email) : null;
  if (em && em.excluded) return { status: 'excluded', why: 'on the Storm King Exclusion List' };
  if (em && em.member) return { status: 'member', why: 'on the Apollo Exec Network Members list' };
  if (email) {
    var t = null;
    try { t = newMemberAsanaTaskFor_(email); } catch (e) {}
    if (t) return { status: 'task', why: 'already in New SK Exec Members', taskUrl: t };
  }
  var n = normName_(p.name);
  var byName = apolloNameMatches_(p.name);
  if (byName && byName.length) {
    var co = normCompany_(p.company), dom = email.split('@')[1] || '';
    var excl = byName.filter(function (c) { return c.excluded; })[0];
    if (excl) return { status: 'excluded', why: 'same name on the Storm King Exclusion List as ' + excl.email };
    var same = byName.filter(function (c) {
      var cc = normCompany_(c.company);
      return (co && cc && (cc === co || cc.indexOf(co) === 0 || co.indexOf(cc) === 0)) || (dom && c.email.split('@')[1] === dom);
    })[0];
    if (same) return { status: 'member', why: 'on the member list as ' + same.email + (same.company ? ' (' + same.company + ')' : '') };
    var m = byName[0];
    return { status: 'possible', why: 'possibly already a member as ' + m.email + (m.company ? ' (' + m.company + ')' : ''), match: m.email };
  }
  if (surveyNames[n] !== undefined && n) {
    return { status: 'possible', why: 'someone with this name filled in the member survey' + (surveyNames[n] ? ' as ' + surveyNames[n] : '') };
  }
  if (!email) return { status: 'unknown', why: 'no email on the RSVP' };
  if (em === null && apolloKey_()) return { status: 'unknown', why: 'Apollo didn\'t answer' };
  out.why = apolloKey_() ? 'not on the Apollo member list under this email or name' : 'not in the survey (Apollo not connected)';
  return out;
}

/** The New SK Exec Members task that mentions this email, if any. */
function newMemberAsanaTaskFor_(email) {
  if (!asanaToken_() || !email) return null;
  // Only "found" is cached (6 h): a miss is always re-checked, so a task can't be made twice.
  var cache = CacheService.getScriptCache(), ck = 'nmTask_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email)).substring(0, 22);
  var hit = cache.get(ck);
  if (hit) return hit;
  var found = newMemberAsanaLookup_(email);
  if (found) { try { cache.put(ck, found, 21600); } catch (e) {} }
  return found;
}
function newMemberAsanaLookup_(email) {
  var r = asanaFetch_('get', '/workspaces/' + ASANA_DEFAULTS_.workspace + '/tasks/search?projects.any=' + NEW_MEMBER_ASANA_.project +
    '&text=' + encodeURIComponent(email) + '&opt_fields=permalink_url,name&limit=5');
  return (r.ok && r.data && r.data.length) ? (r.data[0].permalink_url || ('https://app.asana.com/0/0/' + r.data[0].gid)) : null;
}

/**
 * Brand-side attendees with their network status.
 * [{ name, title, company, email, linkedin, status, why, taskUrl }]
 */
function newMemberCandidates_(eventId) {
  var R = buildRecap_(eventId);
  if (!R || !R.success || !R.attendanceRecorded) return { recorded: !!(R && R.attendanceRecorded), people: [] };
  var surveyed = {}, surveyNames = {};
  try { surveyed = memberSurveyCategories_() || {}; } catch (e) {}
  try { surveyNames = memberSurveyNames_() || {}; } catch (e1) {}
  var enrich = {};
  try { enrich = getEnrichmentData_(R.event.internalName) || {}; } catch (e2) {}
  var apolloOn = !!apolloKey_();
  var people = (R.attendees || []).map(function (p) {   // once attendance is recorded, R.attendees holds only people who came
    var out = { name: p.name, title: p.title || '', company: p.company || '', email: String(p.email || '').toLowerCase(),
      linkedin: (enrich[String(p.name || '').toLowerCase()] || {}).linkedinUrl || '', row: p.row };
    var st = { status: 'unknown', why: 'couldn\'t check' };
    try { st = networkStatus_(out, surveyed, surveyNames); } catch (e3) { Logger.log('networkStatus_ ' + p.name + ': ' + e3.message); }
    out.status = st.status; out.why = st.why;
    if (st.taskUrl) out.taskUrl = st.taskUrl;
    return out;
  });
  return { recorded: true, apollo: apolloOn, asana: !!asanaToken_() && !isTestMode_(), people: people, event: R.event };
}

// ───────────── 11/7: clear new members go straight onto the Apollo list ─────────────

/** On unless Script Property AUTO_ADD_MEMBERS = off. */
function autoAddMembersOn_() {
  return PropertiesService.getScriptProperties().getProperty('AUTO_ADD_MEMBERS') !== 'off';
}

/** { id: name } for every Apollo list (cached 6 h). */
function apolloLabelNames_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('apLabelNames');
  if (hit) return JSON.parse(hit);
  var out = {};
  var res = UrlFetchApp.fetch('https://api.apollo.io/api/v1/labels', { method: 'get', muteHttpExceptions: true, headers: { 'X-Api-Key': apolloKey_(), 'Cache-Control': 'no-cache' } });
  if (res.getResponseCode() !== 200) return null;
  var data = JSON.parse(res.getContentText());
  (Array.isArray(data) ? data : (data.labels || [])).forEach(function (l) { if (l.id) out[l.id] = String(l.name || ''); });
  try { cache.put('apLabelNames', JSON.stringify(out), 21600); } catch (e) {}
  return out;
}

function apolloSend_(method, path, payload) {
  var res = UrlFetchApp.fetch('https://api.apollo.io/api/v1' + path, {
    method: method, contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'X-Api-Key': apolloKey_(), 'Cache-Control': 'no-cache' }, payload: JSON.stringify(payload)
  });
  var code = res.getResponseCode();
  if (code < 200 || code >= 300) { Logger.log('Apollo ' + method + ' ' + path + ' ' + code + ': ' + res.getContentText().substring(0, 200)); return null; }
  try { return JSON.parse(res.getContentText()); } catch (e) { return {}; }
}

/**
 * Put one person on the Exec Network Members list. Existing contact: keeps every
 * list they're already on (Apollo's update replaces the list set, so we send
 * all of them back; if any of their lists can't be named we don't touch them).
 * New contact: created on the list. Returns { ok, created, error }.
 */
function apolloAddMember_(p) {
  if (!apolloKey_() || !isValidEmail_(p.email)) return { ok: false, error: 'no Apollo key or no email' };
  var names = apolloLabelNames_();
  var memberName = names && names[EXEC_NETWORK_APOLLO_LIST_];
  if (!memberName) return { ok: false, error: 'couldn\'t read the Apollo list name' };
  var email = String(p.email).toLowerCase();
  var data = apolloPost_('/contacts/search', { q_keywords: email, per_page: 5 });
  if (!data) return { ok: false, error: 'Apollo didn\'t answer' };
  var c = (data.contacts || []).filter(function (x) { return String(x.email || '').toLowerCase() === email; })[0];
  var exclId = exclusionListId_();
  if (c) {
    var ids = c.label_ids || [];
    if (exclId && ids.indexOf(exclId) !== -1) return { ok: false, error: 'on the Exclusion List' };
    if (ids.indexOf(EXEC_NETWORK_APOLLO_LIST_) !== -1) return { ok: true, already: true };
    var keep = ids.map(function (id) { return names[id]; });
    if (keep.some(function (n) { return !n; })) return { ok: false, error: 'on an Apollo list we couldn\'t read, so left for Sarah' };
    var up = apolloSend_('put', '/contacts/' + c.id, { label_names: keep.concat([memberName]) });
    if (!up) return { ok: false, error: 'Apollo update failed' };
  } else {
    var parts = String(p.name || '').trim().split(/\s+/);
    var made = apolloSend_('post', '/contacts', { first_name: parts[0] || '', last_name: parts.slice(1).join(' '), email: email,
      organization_name: p.company || '', title: p.title || '', label_names: [memberName], run_dedupe: true });
    if (!made) return { ok: false, error: 'Apollo create failed' };
  }
  try { CacheService.getScriptCache().remove('apEm2_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email)).substring(0, 22)); } catch (ce) {}
  return { ok: true, created: !c };
}

/** One task for Sarah per event: send the Exec Network Details email to the people just added. */
function newMembersDetailsTask_(ev, people) {
  if (isTestMode_() || !asanaToken_() || !people.length) return { success: false };
  var lines = people.map(function (p) { return '- ' + [p.name, p.title, p.company].filter(Boolean).join(', ') + (p.email ? ' · ' + p.email : '') + (p.linkedin ? ' · ' + p.linkedin : ''); });
  var r = asanaFetch_('post', '/tasks', {
    workspace: ASANA_DEFAULTS_.workspace,
    name: 'Send Exec Network Details: ' + (ev ? eventLabelFor_(ev) : 'event') + ' (' + people.length + ')',
    notes: 'These guests came to ' + (ev ? eventLabelFor_(ev) : 'the event') + ' and weren\'t in the network. The Event Dash already added them to the Apollo Exec Network Members list (checked against the member list by email and name, the member survey and the Storm King Exclusion List).\n\n' +
      lines.join('\n') + '\n\nPlease send each the Exec Network Details email.' + (ev ? '\n\nRecap: ' + recapUrlFor_(ev) : ''),
    assignee: PropertiesService.getScriptProperties().getProperty('NEW_MEMBER_ASSIGNEE') || NEW_MEMBER_ASANA_.assignee,
    due_on: asanaDueOn_(),
    memberships: [{ project: NEW_MEMBER_ASANA_.project, section: NEW_MEMBER_ASANA_.section }, { project: NEW_MEMBER_ASANA_.sarahList }]
  });
  return r.ok ? { success: true, url: r.data.permalink_url || ('https://app.asana.com/0/0/' + r.data.gid) } : { success: false, error: 'Asana said no (' + r.code + ')' };
}

/** kind: 'add' (not in the network, add them) or 'check' (might already be a member, check first). */
function newMemberTaskFor_(ev, eventTitle, p, kind) {
  if (isTestMode_()) return { success: false, skipped: true, error: 'Test copy: not sent to Asana.' };
  if (!asanaToken_()) return { success: false, skipped: true, error: 'Asana isn\'t connected yet (ASANA_ACCESS_TOKEN).' };
  var check = kind === 'check';
  var who = reviewerDisplayName_(getReviewerEmail_());
  var data = {
    workspace: ASANA_DEFAULTS_.workspace,
    name: (check ? 'Check if in network: ' : '') + p.name,
    notes: (ev ? 'Attended ' + eventLabelFor_(ev) + '\n' : '') + [p.title, p.company].filter(Boolean).join(', ') + (p.email ? '\n' + p.email : '') + (p.linkedin ? '\n' + p.linkedin : '') +
      '\n\n' + (check ? 'Might already be in the Storm King network (' + p.why + '). Please check, and add them only if they aren\'t.'
        : 'Not in the Storm King network yet' + (p.why ? ' (' + p.why + ')' : '') + '.') +
      (p.note ? '\n\nNote: ' + p.note : '') +
      '\n\n' + (p.manual ? 'Sent from the Event Dash recap' + (who ? ' by ' + who : '') + '.' : 'Added by the Event Dash from door check-in.') + (ev ? ' Recap: ' + recapUrlFor_(ev) : ''),
    assignee: PropertiesService.getScriptProperties().getProperty('NEW_MEMBER_ASSIGNEE') || NEW_MEMBER_ASANA_.assignee,
    due_on: asanaDueOn_(),
    memberships: [{ project: NEW_MEMBER_ASANA_.project, section: NEW_MEMBER_ASANA_.section }, { project: NEW_MEMBER_ASANA_.sarahList }]
  };
  var r = asanaFetch_('post', '/tasks', data);
  if (!r.ok) { data.memberships = data.memberships.slice(0, 1); r = asanaFetch_('post', '/tasks', data); }
  if (!r.ok) return { success: false, error: 'Asana said no (' + r.code + ').' };
  return { success: true, url: r.data.permalink_url || ('https://app.asana.com/0/0/' + r.data.gid) };
}

/**
 * Stan, 11/6: the "might already be a member" check is ONE task per event for
 * Sarah, listing everyone to check, not a task per person. The first check for
 * an event creates "Check if in network: {event} ({n})"; later ones (the
 * morning-after run, a "Ask Sarah to check" click, a typed-in name) are added
 * to that same task as a comment while it's open. Anyone already listed in the
 * task is skipped. Adding someone as a new member is still one task per person,
 * as Sarah's member tasks are today.
 */
function sarahCheckLine_(p) {
  return '- ' + p.name + (p.title || p.company ? ' (' + [p.title, p.company].filter(Boolean).join(', ') + ')' : '') +
    (p.email ? ' · ' + p.email : '') + (p.linkedin ? ' · ' + p.linkedin : '') +
    (p.why ? '\n  ' + p.why : '') + (p.note ? '\n  Note: ' + p.note : '');
}
function sarahCheckTask_(ev, people) {
  if (isTestMode_()) return { success: false, skipped: true, error: 'Test copy: not sent to Asana.' };
  if (!asanaToken_()) return { success: false, skipped: true, error: 'Asana isn\'t connected yet (ASANA_ACCESS_TOKEN).' };
  people = (people || []).filter(function (p) { return p && p.name; });
  if (!people.length) return { success: true, added: 0 };
  var label = ev ? eventLabelFor_(ev) : 'recap names';
  var prefix = 'Check if in network: ' + label;
  // An open check task for this event?
  var found = null;
  var r = asanaFetch_('get', '/workspaces/' + ASANA_DEFAULTS_.workspace + '/tasks/search?projects.any=' + NEW_MEMBER_ASANA_.project +
    '&text=' + encodeURIComponent(prefix) + '&completed=false&opt_fields=name,notes,permalink_url&limit=10');
  if (r.ok && r.data) found = r.data.filter(function (t) { return String(t.name || '').indexOf(prefix) === 0; })[0] || null;
  var who = reviewerDisplayName_(getReviewerEmail_());
  if (found) {
    var already = String(found.notes || '');
    var stories = asanaFetch_('get', '/tasks/' + found.gid + '/stories?opt_fields=text&limit=100');
    if (stories.ok && stories.data) already += '\n' + stories.data.map(function (s) { return s.text || ''; }).join('\n');
    var lowerAlready = already.toLowerCase();
    var fresh = people.filter(function (p) {
      return !(p.email && lowerAlready.indexOf(p.email.toLowerCase()) !== -1) && lowerAlready.indexOf('- ' + p.name.toLowerCase() + ' ') === -1 && lowerAlready.indexOf('- ' + p.name.toLowerCase() + '\n') === -1;
    });
    if (!fresh.length) return { success: true, added: 0, url: found.permalink_url, already: true };
    var c = asanaFetch_('post', '/tasks/' + found.gid + '/stories', { text: (fresh.length === 1 ? 'One more to check' : fresh.length + ' more to check') +
      (who ? ' (from ' + who + ')' : '') + ':\n' + fresh.map(sarahCheckLine_).join('\n') });
    if (!c.ok) return { success: false, error: 'Asana said no (' + c.code + ').' };
    return { success: true, added: fresh.length, url: found.permalink_url };
  }
  var data = {
    workspace: ASANA_DEFAULTS_.workspace,
    name: prefix + ' (' + people.length + ')',
    notes: 'These guests might already be in the Storm King network, usually because they RSVP\'d with a different email than the one we have. ' +
      'For each one, check the member list and add them only if they aren\'t there yet.\n\n' + people.map(sarahCheckLine_).join('\n') +
      '\n\n' + (ev ? 'Recap: ' + recapUrlFor_(ev) + '\n' : '') + 'Made by the Event Dash' + (who ? ' (' + who + ')' : '') + '. More names for this event are added here as comments.',
    assignee: PropertiesService.getScriptProperties().getProperty('NEW_MEMBER_ASSIGNEE') || NEW_MEMBER_ASANA_.assignee,
    due_on: asanaDueOn_(),
    memberships: [{ project: NEW_MEMBER_ASANA_.project, section: NEW_MEMBER_ASANA_.section }, { project: NEW_MEMBER_ASANA_.sarahList }]
  };
  var t = asanaFetch_('post', '/tasks', data);
  if (!t.ok) { data.memberships = data.memberships.slice(0, 1); t = asanaFetch_('post', '/tasks', data); }
  if (!t.ok) return { success: false, error: 'Asana said no (' + t.code + ').' };
  return { success: true, added: people.length, url: t.data.permalink_url || ('https://app.asana.com/0/0/' + t.data.gid) };
}

function personKey_(p) {
  var basis = p.email || ('name:' + normName_(p.name) + '|' + p.row);
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, basis)).substring(0, 12);
}

/**
 * Automatic run (morning after) and "Send all": 'new' people get an add task,
 * 'possible' people get a "Check if in network" task. Members, the exclusion
 * list and anyone who already has a task are left alone.
 * onlyKeys limits it to those people (any status, from the recap buttons).
 */
function makeNewMemberTasks_(eventId, auto, onlyKeys, kindOverride) {
  var c = newMemberCandidates_(eventId);
  if (!c.recorded) return { success: false, error: 'Nobody is checked in for this event yet.' };
  if (auto && !c.apollo) return { success: true, made: 0, skipped: 'Apollo not connected' };
  var ev = getEventByIdLite_(eventId);
  var made = 0, errors = [], toCheck = [], added = [];
  var autoAdd = auto && !onlyKeys && !kindOverride && c.apollo && autoAddMembersOn_();
  c.people.forEach(function (p) {
    var picked = onlyKeys && onlyKeys.indexOf(personKey_(p)) !== -1;
    if (onlyKeys && !picked) return;
    if (!picked && p.status !== 'new' && p.status !== 'possible') return;
    if (p.status === 'task' && !picked) return;
    var kind = kindOverride || (p.status === 'possible' || p.status === 'member' ? 'check' : 'add');
    if (picked) p.manual = true;
    if (kind === 'check') { toCheck.push(p); return; }   // all checks go into one task, below
    if (autoAdd && p.status === 'new' && p.email) {      // 11/7: clear new members go straight onto the Apollo list
      var ap = { ok: false };
      try { ap = apolloAddMember_(p); } catch (ae) { ap = { ok: false, error: ae.message }; }
      if (ap.ok) { added.push(p); p.status = 'added'; p.why = 'added to the Apollo member list by the Dash'; return; }
      Logger.log('Auto-add ' + p.name + ': ' + ap.error);
    }
    var t = newMemberTaskFor_(ev, c.event.title, p, 'add');
    if (t.success) { made++; p.status = 'task'; p.taskUrl = t.url; p.why = 'sent to Sarah to add'; }
    else errors.push(p.name + ': ' + t.error);
  });
  if (added.length) {
    var dt = newMembersDetailsTask_(ev, added);
    added.forEach(function (p) { if (dt.success) p.taskUrl = dt.url; });
    if (!dt.success && dt.error) errors.push('Details task: ' + dt.error);
  }
  if (toCheck.length) {
    var ct = sarahCheckTask_(ev, toCheck);
    if (ct.success) {
      made += ct.added || 0;
      toCheck.forEach(function (p) { p.status = 'task'; p.taskUrl = ct.url; p.why = 'in Sarah\'s check task for this event'; });
    } else errors.push('Check task: ' + ct.error);
  }
  if (!c.people.some(function (p) { return p.status === 'new' || p.status === 'possible'; })) {  // checklist: nobody left to send
    try { PropertiesService.getScriptProperties().setProperty('NEWMEMBERS_DONE_' + eventId, new Date().toISOString()); } catch (pe) {}
  }
  return { success: true, made: made, added: added.length, errors: errors, people: c.people };
}

function publicPeople_(people) {
  return (people || []).map(function (p) {
    return { key: personKey_(p), name: p.name, title: p.title, company: p.company, linkedin: p.linkedin, status: p.status, why: p.why, taskUrl: p.taskUrl || '', hasEmail: !!p.email };
  });
}

/** Recap (staff): attendees and their network status. Emails stay server-side. */
function getNewMemberCandidates(eventId) {
  requireStaff_();
  var c = newMemberCandidates_(eventId);
  return { success: true, recorded: c.recorded, apollo: c.apollo, asana: c.asana, people: publicPeople_(c.people) };
}

/**
 * Recap (staff): send to Sarah. key = one person (any status, Stan 11/6:
 * "manually send a name to Sarah"); no key = everyone new or possible.
 * kind: 'add' | 'check' (optional; default from their status).
 */
function sendNewMembersToSarah(eventId, key, kind) {
  requireStaff_();
  var r = makeNewMemberTasks_(eventId, false, key ? [key] : null, kind === 'add' || kind === 'check' ? kind : null);
  if (key && r.success && !r.made && !(r.errors || []).length) return { success: false, error: 'Guest not found.' };
  if (r.people) r.people = publicPeople_(r.people);
  return r;
}

/**
 * Recap (staff): send any name to Sarah, someone not on the list (a +1, a
 * walk-in who wasn't logged, someone met at the event).
 * person = { name, email, title, company, linkedin, note }, kind 'add' | 'check'.
 */
function sendNameToSarah(eventId, person, kind) {
  requireStaff_();
  person = person || {};
  var p = {
    name: String(person.name || '').trim().substring(0, 120), email: String(person.email || '').trim().toLowerCase().substring(0, 200),
    title: String(person.title || '').trim().substring(0, 120), company: String(person.company || '').trim().substring(0, 120),
    linkedin: String(person.linkedin || '').trim().substring(0, 300), note: String(person.note || '').trim().substring(0, 1000), manual: true
  };
  if (!p.name) return { success: false, error: 'Add a name.' };
  if (p.email && !isValidEmail_(p.email)) return { success: false, error: 'Check the email address.' };
  if (p.linkedin && !/^https?:\/\//i.test(p.linkedin)) p.linkedin = 'https://' + p.linkedin.replace(/^\/+/, '');
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (p.email) {
    var existing = null;
    try { existing = newMemberAsanaTaskFor_(p.email); } catch (e) {}
    if (existing) return { success: true, already: true, url: existing, message: 'Sarah already has a task for ' + p.name + '.' };
  }
  var st = { status: 'new', why: '' };
  try { st = networkStatus_(p, memberSurveyCategories_() || {}, memberSurveyNames_() || {}); } catch (e2) {}
  if (st.status === 'excluded') return { success: false, error: p.name + ' is on the Storm King Exclusion List (' + st.why + '). Not sent.' };
  p.why = st.status === 'new' ? '' : st.why;
  var k = kind === 'add' || kind === 'check' ? kind : (st.status === 'member' || st.status === 'possible' ? 'check' : 'add');
  var t = k === 'check' ? sarahCheckTask_(ev, [p]) : newMemberTaskFor_(ev, ev ? (ev.externalEventName || ev.eventName) : '', p, k);
  if (!t.success) return t;
  if (k === 'check' && t.already) return { success: true, already: true, url: t.url, message: p.name + ' is already in Sarah\'s check task for this event.' };
  return { success: true, url: t.url, kind: k, status: st.status, why: st.why,
    message: (k === 'check' ? 'Added to Sarah\'s check task for this event' : 'Sent to Sarah to add') + (st.status === 'member' || st.status === 'possible' ? ' (' + st.why + ')' : '') + '.' };
}

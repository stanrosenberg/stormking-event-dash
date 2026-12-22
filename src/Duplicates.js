/**
 * Duplicates.gs · CODE_VERSION 75 · Flag likely duplicate RSVPs (Stan, 2026-10-23).
 *
 * submitRSVP already stops the same email from requesting twice. These are the
 * ones that get through: the same person under a second address, or a typo in
 * the address. Nothing is changed or blocked automatically. Rows are only
 * FLAGGED, in three places:
 *   - Approval Queue: a "Possible duplicate of …" line on the request, plus a
 *     banner listing any pairs already on the guest list (e.g. both approved on
 *     a no-approval event).
 *   - Slack new-request alert: a ⚠️ line naming the earlier RSVP.
 *   - Door check-in: a "Possible duplicate" tag so the door doesn't seat or
 *     count the same person twice.
 *
 * A pair is flagged when any of these hold (cancelled and declined rows are
 * ignored):
 *   1. same email (older sheets from before the submit check)
 *   2. same first + last name, different email
 *   3. an email one or two typing slips off: the domain (jane@glosier.com /
 *      jane@glossier.com), or the name before the @ when the guest's first or
 *      last name also matches (jdoe@ / jdoe1@)
 *   4. same email name before the @ at a different domain, with the same last
 *      name (jane.doe@glossier.com / jane.doe@gmail.com)
 *   5. same last name, same company and the first names start the same way
 *      (Jon Park / Jonathan Park at Tatcha)
 */

var DUP_IGNORE_STATUSES_ = { cancelled: true, declined: true };

function dupNorm_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Company name without legal suffixes, so "Tatcha, Inc." matches "Tatcha". */
function dupCompany_(s) {
  return dupNorm_(s).replace(/\b(inc|llc|ltd|co|corp|corporation|company|the|brands?|group)\b/g, '').replace(/\s+/g, ' ').trim();
}

/** Levenshtein distance, stopping early once it passes max. */
function dupDistance_(a, b, max) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  var prev = [], cur = [], i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    var rowMin = i;
    for (j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** One comparable record per sheet row (null for blank or ignored rows). */
function dupRecord_(row, idx, rowNum) {
  var status = idx.status >= 0 ? String(row[idx.status] || '').trim() : '';
  if (DUP_IGNORE_STATUSES_[status.toLowerCase()]) return null;
  var first = idx.first >= 0 ? String(row[idx.first] || '').trim() : '';
  var last = idx.last >= 0 ? String(row[idx.last] || '').trim() : '';
  if (!first && !last && idx.name >= 0) {
    var parts = String(row[idx.name] || '').trim().split(/\s+/);
    first = parts[0] || ''; last = parts.length > 1 ? parts[parts.length - 1] : '';
  }
  var email = idx.email >= 0 ? String(row[idx.email] || '').trim().toLowerCase() : '';
  if (!first && !last && !email) return null;
  var at = email.indexOf('@');
  return {
    row: rowNum,
    name: (first + ' ' + last).trim(),
    first: dupNorm_(first), last: dupNorm_(last),
    email: email, local: at > 0 ? email.substring(0, at) : '', domain: at > 0 ? email.substring(at + 1) : '',
    company: idx.org >= 0 ? dupCompany_(row[idx.org]) : '',
    status: status || 'Approved'
  };
}

/** Why a and b look like the same person, or '' if they don't. */
function dupReason_(a, b) {
  if (a.email && a.email === b.email) return 'same email';
  var fullA = (a.first + ' ' + a.last).trim(), fullB = (b.first + ' ' + b.last).trim();
  if (fullA && a.last && fullA === fullB) return 'same name, different email';
  // A typo, not a colleague: same name before the @ with a near-miss domain,
  // or a near-miss name before the @ at the same domain for someone whose
  // first or last name also matches (so jlee@ and jkee@ at one brand aren't merged).
  if (a.local && a.local === b.local && a.domain !== b.domain && dupDistance_(a.domain, b.domain, 2) <= 2) return 'email domain looks like a typo';
  if (a.local && b.local && a.domain === b.domain && a.local !== b.local && dupDistance_(a.local, b.local, 2) <= 2 &&
      ((a.last && a.last === b.last) || (a.first && a.first === b.first))) return 'email looks like a typo';
  if (a.local && a.local === b.local && a.domain !== b.domain && a.last && a.last === b.last) return 'same email name at a different domain';
  if (a.last && a.last === b.last && a.company && a.company === b.company && a.first && b.first &&
      (a.first.indexOf(b.first) === 0 || b.first.indexOf(a.first) === 0)) return 'same last name and company';
  return '';
}

/**
 * Every likely-duplicate pair in a response sheet's values (header row first).
 * Returns { byRow: {sheetRow: {row, name, email, status, reason}}, pairs: [...] }.
 * byRow points each row at the OTHER row it matches (the earliest one).
 */
function findRsvpDuplicates_(values) {
  var out = { byRow: {}, pairs: [] };
  if (!values || values.length < 3) return out;
  var idx = buildResponseHeaderIndex_(values[0]);
  var recs = [];
  for (var r = 1; r < values.length; r++) {
    var rec = dupRecord_(values[r], idx, r + 1);
    if (rec) recs.push(rec);
  }
  for (var i = 0; i < recs.length; i++) {
    for (var j = i + 1; j < recs.length; j++) {
      var why = dupReason_(recs[i], recs[j]);
      if (!why) continue;
      var a = recs[i], b = recs[j];
      out.pairs.push({
        a: { row: a.row, name: a.name, email: a.email, status: a.status },
        b: { row: b.row, name: b.name, email: b.email, status: b.status },
        reason: why
      });
      if (!out.byRow[b.row]) out.byRow[b.row] = { row: a.row, name: a.name, email: a.email, status: a.status, reason: why };
      if (!out.byRow[a.row]) out.byRow[a.row] = { row: b.row, name: b.name, email: b.email, status: b.status, reason: why };
    }
  }
  return out;
}

/** The earlier RSVP a just-written row duplicates, or null. Used by submitRSVP. */
function duplicateForRow_(sheet, sheetRow) {
  try {
    var hit = findRsvpDuplicates_(sheet.getDataRange().getValues()).byRow[sheetRow];
    return hit || null;
  } catch (e) {
    Logger.log('duplicateForRow_: ' + e.message);
    return null;
  }
}

/** One Slack/queue line: "Jane Doe (jane@x.com, Approved): same name, different email". */
function describeDuplicate_(d) {
  if (!d) return '';
  return (d.name || d.email || 'row ' + d.row) + (d.email && d.name ? ' (' + d.email + ', ' + d.status + ')' : ' (' + d.status + ')') + ': ' + d.reason;
}

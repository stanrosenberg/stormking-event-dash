/**
 * AttendeeBook.gs · CODE_VERSION 78 · "Who came": the Face Book, but only the
 * people marked as attended (Stan, 10/29).
 *
 * INTERNAL (staff recap): every checked-in guest with photo, name, title,
 * company, email, LinkedIn and the Face Book bio, grouped as on the recap
 * (brand-side, agency / consultant, sponsor and Storm King team). Copy as a
 * table or copy all emails. Photos come from the Face Book (Enrichment tab),
 * fetched a few at a time by sheet row, so file IDs never reach the page.
 *
 * EXTERNAL (sponsor recap link, PartnerRecap.gs): the same photos on each
 * guest's card. Emails only when that link was made with emails on.
 */

/** Checked-in guests with Face Book details. R = buildRecap_ output. */
function attendedPeople_(R, includeHostTeam) {
  if (!R || !R.success || !R.attendanceRecorded) return [];
  var enrich = {};
  try { enrich = getEnrichmentData_(R.event.internalName) || {}; } catch (e) {}
  var tag = function (list, group) {
    return (list || []).filter(function (p) { return p.checked; }).map(function (p) {
      var en = enrich[String(p.name || '').toLowerCase()] || {};
      return { row: p.row, name: p.name, title: p.title || '', company: p.company || '', email: p.email || '', group: group,
        seniority: p.seniority || '', linkedin: en.linkedinUrl || '', bio: en.bio || '', hasPhoto: !!en.photoFileId };
    });
  };
  var out = tag(R.attendees, 'Brand-side').concat(tag(R.others, 'Agency / consultant'));
  if (includeHostTeam) out = out.concat(tag(R.hostTeam, 'Sponsor / Storm King'));
  return out.sort(function (a, b) { return a.name.localeCompare(b.name); });
}

/** Staff: the internal "Who came" list, with emails. */
function getAttendeeBook(eventId) {
  requireStaff_();
  var R = buildRecap_(eventId);
  if (!R || !R.success) return { success: false, error: 'Event not found.' };
  return { success: true, recorded: !!R.attendanceRecorded, people: attendedPeople_(R, true) };
}

/** Rows → photo data URLs, for guests who are in the given list. */
function attendeePhotos_(R, allowedRows, rows) {
  var enrich = {};
  try { enrich = getEnrichmentData_(R.event.internalName) || {}; } catch (e) {}
  var byRow = {};
  [].concat(R.attendees || [], R.others || [], R.hostTeam || []).forEach(function (p) { byRow[p.row] = p; });
  var want = {}, ids = [];
  (rows || []).slice(0, 12).forEach(function (rw) {
    var n = parseInt(rw, 10), p = byRow[n];
    if (!p || allowedRows.indexOf(n) === -1) return;
    var en = enrich[String(p.name || '').toLowerCase()];
    if (en && en.photoFileId) { want[n] = en.photoFileId; if (ids.indexOf(en.photoFileId) === -1) ids.push(en.photoFileId); }
  });
  var got = ids.length ? (getPhotoBatch(ids) || {}) : {};
  var photos = {};
  Object.keys(want).forEach(function (n) { if (got[want[n]]) photos[n] = got[want[n]]; });
  return photos;
}

/** Staff: photos for the internal list. */
function getAttendeePhotos(eventId, rows) {
  requireStaff_();
  var R = buildRecap_(eventId);
  if (!R || !R.success) return { success: false, photos: {} };
  var allowed = attendedPeople_(R, true).map(function (p) { return p.row; });
  return { success: true, photos: attendeePhotos_(R, allowed, rows) };
}

/** Sponsor recap link: photos for the guests that page shows. */
function getPartnerRecapPhotos(eventId, key, rows) {
  if (!partnerLinkOk_(eventId, key)) return { success: false, photos: {} };
  var R = buildRecap_(eventId);
  if (!R || !R.success) return { success: false, photos: {} };
  var allowed = [].concat(R.attendees || [], R.others || []).filter(function (p) { return !R.attendanceRecorded || p.checked; }).map(function (p) { return p.row; });
  return { success: true, photos: attendeePhotos_(R, allowed, rows) };
}

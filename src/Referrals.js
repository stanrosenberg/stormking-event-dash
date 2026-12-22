/**
 * Referrals.gs · CODE_VERSION 75 · Partner share links + forwardable partner note (Stan, 2026-10-23).
 *
 * Give a partner (sponsor, vendor, host, member) their own link to an event's
 * landing page: {landing URL}&ref={partner-slug}. Anyone who requests a seat
 * through it is tagged in the response sheet's "Referred By" column, in the
 * Approval Queue ("via Bronco Run") and in the Slack alert. Every request is
 * still reviewed as usual.
 *
 * Named links are remembered per event in Script Properties
 * (REFLINKS_{slug}: JSON array of {name, ref}) so the editor can list them
 * with request counts even before anyone has used them.
 */

var REFERRAL_COL = 'Referred By';
var REFLINKS_PREFIX = 'REFLINKS_';

/** "Bronco Run (Ben)" → "bronco-run-ben". Max 40 chars. */
function referralSlug_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').substring(0, 40);
}

function refLinksFor_(slug) {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(REFLINKS_PREFIX + slug) || '[]'); }
  catch (e) { return []; }
}

/** Staff: list an event's partner links with how many requests each brought in. */
function getReferralLinks(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var links = refLinksFor_(slug);
  var counts = {};
  if (ev.responseSheetUrl) {
    try {
      var data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues();
      var h = data[0].map(function (x) { return String(x || '').trim().toLowerCase(); });
      var refIdx = h.indexOf(REFERRAL_COL.toLowerCase());
      var statusIdx = statusColIndexFromHeaders_(data[0]);
      if (refIdx >= 0) {
        for (var i = 1; i < data.length; i++) {
          var r = String(data[i][refIdx] || '').trim();
          if (!r) continue;
          counts[r] = counts[r] || { requests: 0, approved: 0 };
          counts[r].requests++;
          if (statusIdx >= 0 && String(data[i][statusIdx] || '').trim().toLowerCase() === 'approved') counts[r].approved++;
        }
      }
    } catch (e) { Logger.log('getReferralLinks: ' + e.message); }
  }
  // Include refs that arrived without a saved link (someone typed ?ref= by hand).
  Object.keys(counts).forEach(function (r) {
    if (!links.some(function (l) { return l.ref === r; })) links.push({ name: r, ref: r, adHoc: true });
  });
  var base = getWebAppUrl().split('?')[0] + '?view=landing&event=' + slug + '&ref=';
  return {
    success: true,
    links: links.map(function (l) {
      var c = counts[l.ref] || { requests: 0, approved: 0 };
      return { name: l.name, ref: l.ref, url: base + encodeURIComponent(l.ref), requests: c.requests, approved: c.approved, adHoc: !!l.adHoc };
    })
  };
}

/** Staff: create (or return) a named partner link. */
function addReferralLink(eventRow, name) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  var clean = String(name || '').trim().substring(0, 60);
  var ref = referralSlug_(clean);
  if (!ref) return { success: false, error: 'Add a partner name.' };
  var slug = checkinSlug_(ev.eventName);
  var links = refLinksFor_(slug);
  if (!links.some(function (l) { return l.ref === ref; })) {
    links.push({ name: clean, ref: ref });
    PropertiesService.getScriptProperties().setProperty(REFLINKS_PREFIX + slug, JSON.stringify(links));
  }
  return getReferralLinks(eventRow);
}

/** Staff: forget a link from the list (requests already tagged keep their tag). */
function removeReferralLink(eventRow, ref) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var links = refLinksFor_(slug).filter(function (l) { return l.ref !== ref; });
  PropertiesService.getScriptProperties().setProperty(REFLINKS_PREFIX + slug, JSON.stringify(links));
  return getReferralLinks(eventRow);
}

/**
 * Display name for a ref on a request (used by submitRSVP). Saved link name
 * when there is one, else the cleaned slug. '' for junk.
 */
function referralLabelFor_(eventName, ref) {
  var r = referralSlug_(ref);
  if (!r) return '';
  var hit = refLinksFor_(checkinSlug_(eventName)).filter(function (l) { return l.ref === r; })[0];
  return hit ? hit.ref : r;
}

function referralDisplayName_(eventName, ref) {
  var hit = refLinksFor_(checkinSlug_(eventName)).filter(function (l) { return l.ref === ref; })[0];
  return hit ? hit.name : ref;
}

// ───────────────────────────── CV75: partner note ─────────────────────────────

/**
 * Staff: a short, forwardable note a partner can paste into an email or Slack
 * (Slack 10/15: "something partners can forward"). Uses only what the public
 * landing page already shows: headline, date/time, place, who it's for, and
 * the brand names in "Confirmed so far". No guest names, titles or emails.
 * Pass a partner ref to put their tracked link in it; '' uses the plain link.
 */
function getPartnerNote(eventRow, ref) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  var slug = checkinSlug_(ev.eventName);
  var r = referralSlug_(ref);
  var url = getWebAppUrl().split('?')[0] + '?view=landing&event=' + slug + (r ? '&ref=' + encodeURIComponent(r) : '');
  var title = ev.externalEventName || ev.eventName;

  var when = '';
  try {
    var d = ev.eventDate instanceof Date ? ev.eventDate : new Date(String(ev.eventDate).substring(0, 10) + 'T12:00:00');
    if (!isNaN(d)) when = Utilities.formatDate(d, Session.getScriptTimeZone(), 'EEEE, MMMM d');
  } catch (e) {}
  var time = ev.startTime ? formatTimeForDisplay_(ev.startTime) : '';
  var venue = String(ev.venue || '').trim();
  var place = venue.toLowerCase() === 'virtual' ? 'Virtual' :
    [venue && venue.toUpperCase() !== 'TBD' ? venue : '', ev.city].filter(function (x) { return x; }).join(', ');

  var brands = [];
  try { brands = (computeLpRsvpBrands_(ev, false) || {}).names || []; } catch (e) {}
  var status = normalizeRegistrationStatus_(ev.registrationStatus);

  var lines = [title];
  var meta = [when, time].filter(function (x) { return x; }).join(' at ');
  if (meta || place) lines.push([meta, place].filter(function (x) { return x; }).join(' · '));
  lines.push('');
  if (ev.audience) lines.push('Who it\'s for: ' + ev.audience);
  if (brands.length >= 3) lines.push('Confirmed so far: leaders at ' + brands.slice(0, 5).join(', ') + (brands.length > 5 ? ' and more' : ''));
  if (ev.audience || brands.length >= 3) lines.push('');
  lines.push('Seats are limited and every request is reviewed. ' +
    (status === 'waitlist' ? 'We\'re running a waitlist now: ' : 'Request a seat here: ') + url);
  return { success: true, text: lines.join('\n'), url: url, closed: status === 'closed' };
}

/**
 * WebsiteFeed.gs · CODE_VERSION 74 · Events for stormkingconsulting.co.
 *
 * Stan, 2026-10-23: each event gets a "Publish to website" switch; published
 * upcoming events flow to the website's "What's coming up" section.
 *
 * Config columns (setupLandingPageColumns adds the headers):
 *   AW (49)  Publish to Website   Yes / blank. Off by default.
 *   AX (50)  Website Blurb        One or two sentences for the website card.
 *                                 Falls back to the sub-headline (Col L).
 *   AY (51)  Website Link         Optional override for the card's button,
 *                                 e.g. a tinyurl.com/sk-… link for tracking.
 *                                 Falls back to the landing page URL.
 *
 * Public feed: {WEB_APP_URL}?view=eventsfeed  → JSON, cached 15 minutes.
 * Contains only what the website card shows: no guest names, no emails.
 * The website can read it live on every visit (website-events-snippet.html),
 * so "weekly sync" becomes "always in sync" with no manual step.
 */

var WEBSITE_FEED_CACHE_KEY = 'websiteEventsFeed';
var WEBSITE_FEED_CACHE_SECS = 900;

function websiteFeedEventVisible_(ev, today) {
  var event = ev || {};
  if (!event.publishToWebsite) return false;
  if (!event.eventDate || event.eventDate < today) return false;
  if (event.archived) return false;
  if (typeof eventIsHiddenFromDirectory_ === 'function') {
    if (eventIsHiddenFromDirectory_(event, event)) return false;
  } else if (event.hiddenFromDirectory) {
    return false;
  }
  return true;
}

function buildWebsiteEvents_() {
  var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var base = getWebAppUrl().split('?')[0];
  var events = getEventsFromConfig_lite_().filter(function (ev) {
    return websiteFeedEventVisible_(ev, today);
  });
  events.sort(function (a, b) { return a.eventDate < b.eventDate ? -1 : a.eventDate > b.eventDate ? 1 : 0; });

  return events.map(function (ev) {
    var slug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(ev) : String(ev.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
    var d = new Date(ev.eventDate + 'T12:00:00');
    var time = '';
    if (ev.startTime) time = formatTimeForDisplay_(ev.startTime) + (ev.endTime ? '–' + formatTimeForDisplay_(ev.endTime) : '');
    if (time && ev.timezone) time += ' ' + ev.timezone;
    var brands = { names: [] };
    try { brands = getLpRsvpBrands_(ev); } catch (e) {}
    var virtual = String(ev.venue || '').toLowerCase() === 'virtual';
    return {
      id: slug,
      title: ev.externalEventName || ev.eventName,
      type: (ev.isMemberOnly && /roundtable/i.test(String(ev.eventType || ''))) ? 'Member-led roundtable' : (ev.eventType || ''),  // CV95
      date: ev.eventDate,
      dateLabel: Utilities.formatDate(d, Session.getScriptTimeZone(), 'EEE, MMM d'),
      dateLong: Utilities.formatDate(d, Session.getScriptTimeZone(), 'EEEE, MMMM d'),
      time: time,
      city: virtual ? 'Virtual' : (ev.city || ''),
      venue: virtual ? 'Virtual' : ((typeof hideVenueUntilConfirmed_ === 'function' && hideVenueUntilConfirmed_(ev, {})) ? (ev.city || '') : (ev.venue || '')),
      hosts: ev.isMemberOnly ? (ev.host || '') : [cleanSponsors_(ev.sponsors), ev.host].filter(function (x) { return x; }).join(' + '),
      audience: ev.audience || '',
      blurb: String(ev.websiteBlurb || ev.eventTopic || '').trim(),
      confirmed: (brands.names || []).slice(0, 3),
      status: ev.registrationStatus || 'open',
      url: ev.websiteLink || (base + '?view=landing&event=' + slug)
    };
  });
}

function serveEventsFeed_(e) {
  var cache = CacheService.getScriptCache();
  var body = cache.get(WEBSITE_FEED_CACHE_KEY);
  if (!body) {
    body = JSON.stringify({ updated: new Date().toISOString(), events: buildWebsiteEvents_() });
    try { cache.put(WEBSITE_FEED_CACHE_KEY, body, WEBSITE_FEED_CACHE_SECS); } catch (err) {}
  }
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/** Called after a publish change so the site picks it up right away. */
function clearWebsiteFeedCache_() {
  try { CacheService.getScriptCache().remove(WEBSITE_FEED_CACHE_KEY); } catch (e) {}
}

/** Editor/Dash helper: the feed URL to paste into the website snippet. */
function getWebsiteFeedUrl() {
  return getWebAppUrl().split('?')[0] + '?view=eventsfeed';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    websiteFeedEventVisible_: websiteFeedEventVisible_,
    buildWebsiteEvents_: buildWebsiteEvents_,
    clearWebsiteFeedCache_: clearWebsiteFeedCache_,
    WEBSITE_FEED_CACHE_KEY: WEBSITE_FEED_CACHE_KEY
  };
}

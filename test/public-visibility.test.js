/**
 * Unit tests for Hide from Public Directory.
 * Covers directory filtering, includeHidden cache keys, direct invite links,
 * Event Content overlay, website feed exclusion, and AdminApi wiring.
 * Run: node test/public-visibility.test.js
 */
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var api = require('../src/PublicApi.js');
var ux = require('../src/EventUx.js');
var slugs = require('../src/EventSlugs.js');
var pb = require('../src/PageBuilder.js');
var feed = require('../src/WebsiteFeed.js');
var admin = require('../src/AdminApi.js');

global.canonicalEventSlug_ = slugs.canonicalEventSlug_;
global.resolveEventFromList_ = slugs.resolveEventFromList_;
global.landingPublishStatus_ = pb.landingPublishStatus_;
global.eventHasSponsors_ = pb.eventHasSponsors_;
global.serializeTheme_ = ux.serializeTheme_;
global.publicHeroImageUrl_ = ux.publicHeroImageUrl_;
global.redactPublicVenue_ = ux.redactPublicVenue_;
global.eventIsArchived_ = ux.eventIsArchived_;
global.eventIsHiddenFromDirectory_ = ux.eventIsHiddenFromDirectory_;
global.overlayEventContentColumns_ = ux.overlayEventContentColumns_;

// --- Helper reads Config, Event Content, and boolean flags ---
assert.strictEqual(ux.eventIsHiddenFromDirectory_({ hiddenFromDirectory: true }, {}), true);
assert.strictEqual(ux.eventIsHiddenFromDirectory_({}, { 'Hide from Public Directory': 'Yes' }), true);
assert.strictEqual(ux.eventIsHiddenFromDirectory_({}, { hiddenFromDirectory: true }), true);
assert.strictEqual(ux.eventIsHiddenFromDirectory_({}, {}), false);
assert.strictEqual(ux.eventIsHiddenFromDirectory_({ hiddenFromDirectory: false }, { 'Hide from Public Directory': '' }), false);
assert.ok(ux.EVENT_UX_CONTENT_HEADERS_.indexOf('Hide from Public Directory') !== -1);

assert.deepStrictEqual(ux.normalizeSetEventHiddenArgs_(12, true), { row: 12, hidden: true });
assert.deepStrictEqual(ux.normalizeSetEventHiddenArgs_({ row: 8, hidden: false }), { row: 8, hidden: false });
assert.deepStrictEqual(ux.normalizeSetEventHiddenArgs_({ eventRow: 4, hiddenFromDirectory: 'Yes' }), { row: 4, hidden: 'Yes' });

var lite = ux.attachUxFieldsToLiteEvent_({}, ['', 'Yes'], ['Event Name', 'Hide from Public Directory']);
assert.strictEqual(lite.hiddenFromDirectory, true);
assert.strictEqual(lite.archived, false);
var liteBlank = ux.attachUxFieldsToLiteEvent_({}, ['Dinner'], ['Event Name']);
assert.strictEqual(liteBlank.hiddenFromDirectory, false);

// --- Event Content overlay ---
var overlaid = ux.overlayEventContentColumns_(
  { aboutEvent: 'Private dinner.' },
  ['Event Name', 'Content JSON', 'Hide from Public Directory'],
  ['Secret Dinner', '{}', 'Yes']
);
assert.strictEqual(overlaid['Hide from Public Directory'], true);
assert.strictEqual(overlaid.hiddenFromDirectory, true);
assert.strictEqual(overlaid.aboutEvent, 'Private dinner.');

var blankOverlay = ux.overlayEventContentColumns_(
  { aboutEvent: 'Open dinner.' },
  ['Event Name', 'Content JSON', 'Hide from Public Directory'],
  ['Open Dinner', '{}', '']
);
assert.strictEqual(blankOverlay.hiddenFromDirectory, undefined);
assert.strictEqual(ux.uxFieldsFromContent_(overlaid).hiddenFromDirectory, true);
assert.strictEqual(ux.eventContentUxColumnValues_({ hiddenFromDirectory: true })['Hide from Public Directory'], 'Yes');
assert.strictEqual(ux.eventContentUxColumnValues_({ hiddenFromDirectory: false })['Hide from Public Directory'], '');

var merged = ux.mergeUxFieldsIntoContent_({ aboutEvent: 'Keep' }, { hiddenFromDirectory: true });
assert.strictEqual(merged.hiddenFromDirectory, true);
assert.strictEqual(merged['Hide from Public Directory'], 'Yes');
assert.strictEqual(merged.aboutEvent, 'Keep');

var directoryFields = api.eventContentDirectoryFields_(overlaid);
assert.strictEqual(directoryFields.hiddenFromDirectory, true);
assert.strictEqual(api.eventContentDirectoryFields_({ aboutEvent: 'Open' }).hiddenFromDirectory, false);

var overlayMap = api.eventContentDirectoryMapFromValues_(
  [['Secret Dinner', JSON.stringify({ _lpStatus: 'published', aboutEvent: 'Invite only.' }), 'Yes']],
  ['Event Name', 'Content JSON', 'Hide from Public Directory']
);
assert.strictEqual(overlayMap['Secret Dinner'].hiddenFromDirectory, true);

// --- Directory filtering ---
var events = [
  { eventName: 'Live Dinner', slug: 'live-dinner', eventDate: '2027-03-01', city: 'NYC', venue: 'Benoit', sponsors: 'Acme', targetAttendees: 15 },
  { eventName: 'Secret Dinner', slug: 'secret-dinner', eventDate: '2027-04-01', city: 'LA', venue: 'AREA15', sponsors: '', targetAttendees: 20, hiddenFromDirectory: true },
  { eventName: 'Overlay Mixer', slug: 'overlay-mixer', eventDate: '2027-05-01', city: 'Chicago', venue: 'Loft', sponsors: '', targetAttendees: 12 }
];
var contentMap = {
  'Live Dinner': { _lpStatus: 'published', aboutEvent: 'Dinner downtown.' },
  'Secret Dinner': { _lpStatus: 'published', aboutEvent: 'Invite-only dinner.' },
  'Overlay Mixer': { _lpStatus: 'published', aboutEvent: 'Hidden via Event Content.', 'Hide from Public Directory': 'Yes' }
};

var list = api.buildPublicEventsList_(events, contentMap);
assert.strictEqual(list.ok, true);
assert.strictEqual(list.events.length, 1);
assert.strictEqual(list.events[0].slug, 'live-dinner');
assert.strictEqual(list.events[0].hiddenFromDirectory, false);
assert.ok(list.events.every(function (ev) { return ev.slug !== 'secret-dinner' && ev.slug !== 'overlay-mixer'; }));

var withHidden = api.buildPublicEventsList_(events, contentMap, { includeHidden: '1' });
assert.strictEqual(withHidden.events.length, 3);
var secret = withHidden.events.filter(function (ev) { return ev.slug === 'secret-dinner'; })[0];
assert.ok(secret);
assert.strictEqual(secret.hiddenFromDirectory, true);
var overlayItem = withHidden.events.filter(function (ev) { return ev.slug === 'overlay-mixer'; })[0];
assert.ok(overlayItem);
assert.strictEqual(overlayItem.hiddenFromDirectory, true);

assert.strictEqual(api.publicApiWantsHidden_({ includeHidden: 'true' }), true);
assert.strictEqual(api.publicApiWantsHidden_({ include_hidden: 'yes' }), true);
assert.strictEqual(api.publicApiWantsHidden_({}), false);
assert.strictEqual(api.publicEventsListCacheSuffix_(false, false), '');
assert.strictEqual(api.publicEventsListCacheSuffix_(true, false), '_all');
assert.strictEqual(api.publicEventsListCacheSuffix_(false, true), '_hidden');
assert.strictEqual(api.publicEventsListCacheSuffix_(true, true), '_all_hidden');

// --- Direct invite links still resolve hidden events ---
var hiddenDetail = api.buildPublicEventDetail_(
  { slug: 'secret-dinner' },
  events,
  function () {
    return {
      lpStatus: 'published',
      venue: 'AREA15',
      city: 'LA',
      aboutEvent: 'Invite-only dinner.',
      hiddenFromDirectory: true,
      'Hide from Public Directory': 'Yes'
    };
  }
);
assert.strictEqual(hiddenDetail.ok, true);
assert.strictEqual(hiddenDetail.canonicalSlug, 'secret-dinner');
assert.strictEqual(hiddenDetail.event.hiddenFromDirectory, true);
assert.strictEqual(hiddenDetail.event.aboutEvent, 'Invite-only dinner.');

var sanitizedHidden = api.sanitizePublicLanding_({
  lpStatus: 'published',
  aboutEvent: 'Invite-only dinner.',
  'Hide from Public Directory': 'Yes'
});
assert.strictEqual(sanitizedHidden.hiddenFromDirectory, true);

var openDetail = api.buildPublicEventDetail_(
  { slug: 'live-dinner' },
  events,
  function () { return { lpStatus: 'published', venue: 'Benoit', city: 'NYC', aboutEvent: 'Dinner downtown.' }; }
);
assert.strictEqual(openDetail.ok, true);
assert.strictEqual(openDetail.event.hiddenFromDirectory, false);

// --- Distinct production cache key when includeHidden is set ---
var cacheStore = {};
global.CacheService = {
  getScriptCache: function () {
    return {
      get: function (key) { return Object.prototype.hasOwnProperty.call(cacheStore, key) ? cacheStore[key] : null; },
      put: function (key, value) { cacheStore[key] = String(value); },
      remove: function (key) { delete cacheStore[key]; }
    };
  }
};
global.perfGen_ = function () { return 'vis1'; };
global.eventsLiteCached_ = function () { return events; };
global.CONFIG = { CONFIG_SHEET_ID: 'sheet-id' };
global.SpreadsheetApp = {
  openById: function () {
    return {
      getSheetByName: function (name) {
        if (name !== 'Event Content') return null;
        return {
          getLastRow: function () { return 4; },
          getLastColumn: function () { return 3; },
          getRange: function (row) {
            if (row === 1) {
              return { getValues: function () { return [['Event Name', 'Content JSON', 'Hide from Public Directory']]; } };
            }
            return {
              getValues: function () {
                return [
                  ['Live Dinner', JSON.stringify({ _lpStatus: 'published', aboutEvent: 'Dinner downtown.' }), ''],
                  ['Secret Dinner', JSON.stringify({ _lpStatus: 'published', aboutEvent: 'Invite-only dinner.' }), 'Yes'],
                  ['Overlay Mixer', JSON.stringify({ _lpStatus: 'published', aboutEvent: 'Hidden via Event Content.' }), 'Yes']
                ];
              }
            };
          }
        };
      }
    };
  }
};

api.resetPublicEventsListMemo_();
var live = api.buildPublicEventsList_();
assert.strictEqual(live.events.length, 1);
assert.strictEqual(live.events[0].slug, 'live-dinner');
assert.ok(cacheStore['pubEvents_vis1']);
assert.ok(!cacheStore['pubEvents_vis1_hidden']);

api.resetPublicEventsListMemo_();
var liveHidden = api.buildPublicEventsList_(null, null, { includeHidden: '1' });
assert.strictEqual(liveHidden.events.length, 3);
assert.ok(cacheStore['pubEvents_vis1_hidden']);
assert.ok(liveHidden.events.some(function (ev) { return ev.slug === 'secret-dinner' && ev.hiddenFromDirectory === true; }));

api.resetPublicEventsListMemo_();
var cachedDefault = api.buildPublicEventsList_();
assert.strictEqual(cachedDefault.events.length, 1);
assert.strictEqual(cachedDefault.generatedAt, live.generatedAt);

// --- Website feed exclusion ---
assert.strictEqual(feed.websiteFeedEventVisible_({
  publishToWebsite: true, eventDate: '2027-03-01', hiddenFromDirectory: false
}, '2026-12-22'), true);
assert.strictEqual(feed.websiteFeedEventVisible_({
  publishToWebsite: true, eventDate: '2027-03-01', hiddenFromDirectory: true
}, '2026-12-22'), false);
assert.strictEqual(feed.websiteFeedEventVisible_({
  publishToWebsite: true, eventDate: '2027-03-01', 'Hide from Public Directory': 'Yes'
}, '2026-12-22'), false);
assert.strictEqual(feed.websiteFeedEventVisible_({
  publishToWebsite: true, eventDate: '2027-03-01', archived: true
}, '2026-12-22'), false);
assert.strictEqual(feed.websiteFeedEventVisible_({
  publishToWebsite: false, eventDate: '2027-03-01'
}, '2026-12-22'), false);

global.Utilities = {
  formatDate: function (d, tz, fmt) {
    if (fmt === 'yyyy-MM-dd') return '2026-12-22';
    if (fmt === 'EEE, MMM d') return 'Mon, Mar 1';
    if (fmt === 'EEEE, MMMM d') return 'Monday, March 1';
    return String(d);
  }
};
global.Session = { getScriptTimeZone: function () { return 'America/New_York'; } };
global.getWebAppUrl = function () { return 'https://script.google.com/macros/s/example/exec'; };
global.formatTimeForDisplay_ = function (t) { return String(t || ''); };
global.getLpRsvpBrands_ = function () { return { names: [] }; };
global.cleanSponsors_ = function (s) { return s || ''; };
global.getEventsFromConfig_lite_ = function () {
  return [
    {
      eventName: 'Live Dinner', slug: 'live-dinner', externalEventName: 'Live Dinner',
      eventDate: '2027-03-01', city: 'NYC', venue: 'Benoit', publishToWebsite: true,
      websiteBlurb: 'Dinner downtown.', hiddenFromDirectory: false
    },
    {
      eventName: 'Secret Dinner', slug: 'secret-dinner', externalEventName: 'Secret Dinner',
      eventDate: '2027-04-01', city: 'LA', venue: 'AREA15', publishToWebsite: true,
      websiteBlurb: 'Invite only.', hiddenFromDirectory: true
    }
  ];
};
var websiteEvents = feed.buildWebsiteEvents_();
assert.strictEqual(websiteEvents.length, 1);
assert.strictEqual(websiteEvents[0].id, 'live-dinner');
assert.ok(websiteEvents.every(function (ev) { return ev.id !== 'secret-dinner'; }));

// --- setEventHidden_ writes both sheets and clears caches ---
var configWrites = [];
var contentWrites = [];
var cacheBusts = 0;
var feedClears = 0;
var dashRefreshes = 0;
var configHeaders = ['Event Name', 'Archived'];
var contentHeaders = ['Event Name', 'Content JSON', 'Archived'];
var configSheet = {
  getLastColumn: function () { return configHeaders.length; },
  getRange: function (row, col) {
    return {
      getValues: function () {
        if (row === 1) return [configHeaders.slice()];
        return [['Secret Dinner']];
      },
      setValue: function (value) {
        if (row === 1) {
          configHeaders[col - 1] = value;
          return this;
        }
        configWrites.push({ row: row, col: col, header: configHeaders[col - 1], value: value });
        return this;
      },
      setFontWeight: function () { return this; }
    };
  }
};
var contentSheet = {
  getLastColumn: function () { return contentHeaders.length; },
  getLastRow: function () { return 2; },
  getDataRange: function () {
    return {
      getValues: function () {
        return [
          contentHeaders.slice(),
          ['Secret Dinner', JSON.stringify({ aboutEvent: 'Invite-only dinner.' }), '']
        ];
      }
    };
  },
  getRange: function (row, col) {
    return {
      getValues: function () {
        if (row === 1) return [contentHeaders.slice()];
        return [['Secret Dinner']];
      },
      setValue: function (value) {
        if (row === 1) {
          contentHeaders[col - 1] = value;
          return this;
        }
        contentWrites.push({ row: row, col: col, header: contentHeaders[col - 1], value: value });
        return this;
      },
      setFontWeight: function () { return this; }
    };
  }
};
global.requireStaff_ = function () {};
global.getEventByRow_ = function (row) {
  return Number(row) === 5 ? { row: 5, eventName: 'Secret Dinner' } : null;
};
global.getEventContent_ = function () { return { aboutEvent: 'Invite-only dinner.' }; };
global.saveEventContent_ = function (name, content) {
  contentWrites.push({ saved: name, hiddenFromDirectory: !!content.hiddenFromDirectory });
};
global.SpreadsheetApp = {
  openById: function () {
    return {
      getSheetByName: function (name) {
        if (name === 'Config') return configSheet;
        if (name === 'Event Content') return contentSheet;
        return null;
      }
    };
  }
};
global.bustEventsCache_ = function () { cacheBusts++; };
global.clearWebsiteFeedCache_ = function () { feedClears++; };
global.refreshDashboardCache = function () { dashRefreshes++; };

var hiddenWrite = ux.setEventHidden_(5, true);
assert.strictEqual(hiddenWrite.success, true);
assert.strictEqual(hiddenWrite.hiddenFromDirectory, true);
assert.ok(configHeaders.indexOf('Hide from Public Directory') !== -1);
assert.ok(configWrites.some(function (w) { return w.header === 'Hide from Public Directory' && w.value === 'Yes'; }));
assert.ok(contentWrites.some(function (w) { return w.saved === 'Secret Dinner' && w.hiddenFromDirectory === true; }));
assert.ok(cacheBusts >= 1);
assert.strictEqual(feedClears, 1);
assert.strictEqual(dashRefreshes, 1);

var objectWrite = ux.setEventHidden_({ row: 5, hidden: false });
assert.strictEqual(objectWrite.success, true);
assert.strictEqual(objectWrite.hiddenFromDirectory, false);
assert.ok(configWrites.some(function (w) { return w.header === 'Hide from Public Directory' && w.value === ''; }));
assert.strictEqual(ux.setEventHidden_(99, true).success, false);

// saveEventUxFromEditor accepts hiddenFromDirectory through saveEventUxFields_.
var editorSave = ux.setEventHidden;
assert.strictEqual(typeof editorSave, 'function');
var uxSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'EventUx.js'), 'utf8');
assert.ok(uxSrc.indexOf('fields.hiddenFromDirectory !== undefined') !== -1);
assert.ok(uxSrc.indexOf('setEventHidden_(eventRow, fields.hiddenFromDirectory)') !== -1);
assert.ok(uxSrc.indexOf('fields.hiddenFromDirectory = eventIsHiddenFromDirectory_') !== -1);

// --- AdminApi wiring ---
assert.ok(admin.adminApiActionNames_().indexOf('setEventHidden') !== -1);
assert.ok(admin.adminApiActionNames_().indexOf('saveEventUxFromEditor') !== -1);
assert.ok(admin.adminApiActionNames_().indexOf('getDashboardData') !== -1);

var adminSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'AdminApi.js'), 'utf8');
assert.ok(adminSrc.indexOf("case 'setEventHidden': return setEventHidden.apply(null, list);") !== -1);

var seenHidden = null;
global.setEventHidden = function (row, hidden) {
  seenHidden = { row: row, hidden: hidden };
  return { success: true, hiddenFromDirectory: !!hidden, row: row };
};
var dispatched = admin.adminApiDispatch_('setEventHidden', [5, true]);
assert.strictEqual(dispatched.success, true);
assert.deepStrictEqual(seenHidden, { row: 5, hidden: true });

var seenEditor = null;
global.saveEventUxFromEditor = function (row, fields) {
  seenEditor = { row: row, fields: fields };
  return { success: true, fields: fields };
};
var editorOut = admin.adminApiDispatch_('saveEventUxFromEditor', [5, { hiddenFromDirectory: true }]);
assert.strictEqual(editorOut.success, true);
assert.strictEqual(seenEditor.row, 5);
assert.strictEqual(seenEditor.fields.hiddenFromDirectory, true);

global.getDashboardData = function () {
  return { events: [{ row: 5, eventName: 'Secret Dinner', hiddenFromDirectory: true, archived: false }] };
};
var dash = admin.adminApiDispatch_('getDashboardData', []);
assert.strictEqual(dash.events[0].hiddenFromDirectory, true);

var codeSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'Code.js'), 'utf8');
assert.ok(codeSrc.indexOf('payload.hiddenFromDirectory') !== -1);
assert.ok(codeSrc.indexOf('hiddenFromDirectory: !!src.hiddenFromDirectory') !== -1);

console.log('public-visibility tests passed');

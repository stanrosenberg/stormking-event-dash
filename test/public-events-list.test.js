/**
 * Unit tests for the cold-cache ?api=events directory.
 * Confirms one Event Content sheet read, no per-event Drive/Doc loaders,
 * draft exclusion, sponsor-free rows, and generation-keyed cache invalidation.
 * Run: node test/public-events-list.test.js
 */
var assert = require('assert');
var api = require('../src/PublicApi.js');
var slugs = require('../src/EventSlugs.js');
var pb = require('../src/PageBuilder.js');
var perf = require('../src/Perf.js');
var ux = require('../src/EventUx.js');

global.canonicalEventSlug_ = slugs.canonicalEventSlug_;
global.landingPublishStatus_ = pb.landingPublishStatus_;
global.eventHasSponsors_ = pb.eventHasSponsors_;
global.perfValueFitsCache_ = perf.perfValueFitsCache_;
global.serializeTheme_ = ux.serializeTheme_;
global.publicHeroImageUrl_ = ux.publicHeroImageUrl_;
global.redactPublicVenue_ = ux.redactPublicVenue_;
global.eventIsArchived_ = ux.eventIsArchived_;
global.overlayEventContentColumns_ = ux.overlayEventContentColumns_;

var driveCalls = 0;
function boom(name) {
  return function () {
    driveCalls++;
    throw new Error(name + ' must not run while building ?api=events');
  };
}
global.landingDataCached_ = boom('landingDataCached_');
global.getLandingData_ = boom('getLandingData_');
global.readLandingDocContent_ = boom('readLandingDocContent_');
global.getEventContent_ = boom('getEventContent_');
global.getConfirmedBrandsForEvent_ = boom('getConfirmedBrandsForEvent_');
global.openResponseSheet_ = boom('openResponseSheet_');
global.DriveApp = {
  getFileById: boom('DriveApp.getFileById'),
  getFolderById: boom('DriveApp.getFolderById')
};
global.DocumentApp = {
  openById: boom('DocumentApp.openById')
};

var events = [
  {
    row: 2,
    eventName: 'Acme NYC Dinner',
    slug: 'acme-nyc-dinner',
    externalEventName: 'Storm King Dinner',
    eventDate: '2026-06-01',
    city: 'NYC',
    venue: 'Benoit',
    sponsors: 'Acme',
    targetAttendees: 15,
    websiteBlurb: 'Dinner in NYC',
    lpConfig: { venueImageUrl: 'https://example.com/hero.jpg' }
  },
  {
    row: 3,
    eventName: 'Draft Party',
    slug: 'draft-party',
    eventDate: '2026-07-01',
    sponsors: '',
    targetAttendees: 20
  },
  {
    row: 4,
    eventName: 'Member Roundtable',
    slug: 'member-roundtable',
    eventDate: '2026-05-01',
    sponsors: 'None',
    targetAttendees: 12,
    city: 'Virtual',
    venue: 'Virtual'
  },
  {
    row: 5,
    eventName: 'Legacy Doc Dinner',
    slug: 'legacy-doc-dinner',
    eventDate: '2026-04-01',
    sponsors: 'Acme',
    targetAttendees: 10,
    eventTopic: 'Legacy topic',
    lpConfig: { venueImageUrl: 'https://example.com/legacy.jpg' }
  }
];

var sheetReads = 0;
var eventContentRows = [
  ['Acme NYC Dinner', JSON.stringify({
    _lpStatus: 'published',
    _lpPreviewToken: 'secret-preview',
    aboutEvent: 'A private dinner for senior marketers.',
    venueAddress: '123 Main St',
    emails: { invite1: { body: 'private copy' } }
  })],
  ['Draft Party', JSON.stringify({
    _lpStatus: 'draft',
    _lpPreviewToken: 'draft-secret',
    aboutEvent: 'Hidden draft copy'
  })],
  ['Member Roundtable', JSON.stringify({
    _lpStatus: 'published',
    aboutEvent: 'A sponsor-free roundtable.'
  })]
];

global.CONFIG = { CONFIG_SHEET_ID: 'sheet-id' };
global.SpreadsheetApp = {
  openById: function () {
    return {
      getSheetByName: function (name) {
        if (name !== 'Event Content') return null;
        sheetReads++;
        return {
          getLastRow: function () { return eventContentRows.length + 1; },
          getLastColumn: function () { return 2; },
          getRange: function (row) {
            if (row === 1) {
              return { getValues: function () { return [['Event Name', 'Content JSON']]; } };
            }
            return { getValues: function () { return eventContentRows; } };
          }
        };
      }
    };
  }
};

var cacheStore = {};
var cachePuts = [];
global.CacheService = {
  getScriptCache: function () {
    return {
      get: function (key) { return Object.prototype.hasOwnProperty.call(cacheStore, key) ? cacheStore[key] : null; },
      put: function (key, value) { cacheStore[key] = String(value); cachePuts.push(key); },
      remove: function (key) { delete cacheStore[key]; }
    };
  }
};

var gen = '111';
global.perfGen_ = function () { return gen; };
global.eventsLiteCached_ = function () { return events; };

function resetRuntime() {
  api.resetPublicEventsListMemo_();
  cacheStore = {};
  cachePuts = [];
  sheetReads = 0;
  driveCalls = 0;
}

// --- Batch map extraction keeps directory fields and drops private keys ---
var extracted = api.eventContentDirectoryMapFromValues_(eventContentRows);
assert.strictEqual(extracted['Acme NYC Dinner'].aboutEvent, 'A private dinner for senior marketers.');
assert.strictEqual(extracted['Acme NYC Dinner'].venueAddress, '123 Main St');
assert.strictEqual(extracted['Acme NYC Dinner']._lpStatus, 'published');
assert.strictEqual(extracted['Acme NYC Dinner']._lpPreviewToken, undefined);
assert.strictEqual(extracted['Acme NYC Dinner'].emails, undefined);
assert.strictEqual(extracted['Draft Party']._lpStatus, 'draft');
assert.ok(!JSON.stringify(extracted).includes('secret-preview'));
assert.ok(!JSON.stringify(extracted).includes('draft-secret'));

// --- Injected map path: no Drive, drafts out, sponsor-free, JSON shape ---
resetRuntime();
var injected = api.buildPublicEventsList_(events, extracted);
assert.strictEqual(injected.ok, true);
assert.ok(injected.generatedAt);
assert.deepStrictEqual(Object.keys(injected).sort(), ['events', 'generatedAt', 'ok']);
assert.strictEqual(injected.events.length, 3);
assert.ok(injected.events.every(function (ev) { return ev.slug !== 'draft-party'; }));
assert.ok(!JSON.stringify(injected).includes('secret-preview'));
assert.ok(!JSON.stringify(injected).includes('draft-secret'));
assert.ok(!JSON.stringify(injected).includes('private copy'));
assert.strictEqual(driveCalls, 0);
assert.strictEqual(sheetReads, 0);

var dinner = injected.events.filter(function (ev) { return ev.slug === 'acme-nyc-dinner'; })[0];
assert.ok(dinner);
assert.deepStrictEqual(Object.keys(dinner).sort(), [
  'archived', 'capacity', 'city', 'date', 'dateDisplay', 'displayName', 'eventKey',
  'heroImageUrl', 'hiddenFromDirectory', 'hideVenueUntilConfirmed', 'rsvpMode', 'slug', 'sponsorFree',
  'sponsors', 'summary', 'theme', 'time', 'venue', 'venueAddress'
]);
assert.strictEqual(dinner.archived, false);
assert.strictEqual(dinner.hiddenFromDirectory, false);
assert.strictEqual(dinner.hideVenueUntilConfirmed, false);
assert.ok(dinner.theme && dinner.theme.preset);
assert.strictEqual(dinner.heroImageUrl, 'https://example.com/hero.jpg');
assert.strictEqual(dinner.venueAddress, '123 Main St');
assert.strictEqual(dinner.sponsorFree, false);
assert.strictEqual(dinner.capacity, 15);
assert.strictEqual(dinner.displayName, 'Storm King Dinner');
assert.strictEqual(dinner.eventKey, 'Acme NYC Dinner');

var member = injected.events.filter(function (ev) { return ev.slug === 'member-roundtable'; })[0];
assert.ok(member);
assert.strictEqual(member.sponsorFree, true);
assert.strictEqual(member.sponsors, 'None');

var legacy = injected.events.filter(function (ev) { return ev.slug === 'legacy-doc-dinner'; })[0];
assert.ok(legacy);
assert.strictEqual(legacy.heroImageUrl, 'https://example.com/legacy.jpg');
assert.ok(/Legacy topic/.test(legacy.summary));

// --- Production path: one Event Content read, never Drive/Doc loaders ---
resetRuntime();
var live = api.buildPublicEventsList_();
assert.strictEqual(live.ok, true);
assert.strictEqual(live.events.length, 3);
assert.strictEqual(sheetReads, 1);
assert.strictEqual(driveCalls, 0);
assert.ok(live.events.every(function (ev) { return ev.slug !== 'draft-party'; }));
assert.ok(!JSON.stringify(live).includes('secret-preview'));

var liveMember = live.events.filter(function (ev) { return ev.slug === 'member-roundtable'; })[0];
assert.strictEqual(liveMember.sponsorFree, true);

// --- Cache hit skips the sheet; generation bump rebuilds ---
var firstGeneratedAt = live.generatedAt;
sheetReads = 0;
driveCalls = 0;
api.resetPublicEventsListMemo_();
var cached = api.buildPublicEventsList_();
assert.strictEqual(cached.generatedAt, firstGeneratedAt);
assert.strictEqual(sheetReads, 0);
assert.strictEqual(driveCalls, 0);
assert.strictEqual(api.publicEventsListCacheKey_('111'), 'pubEvents_111');
assert.ok(cacheStore['pubEvents_111']);

events = events.concat([{
  row: 6,
  eventName: 'New Published Mixer',
  slug: 'new-published-mixer',
  eventDate: '2026-08-01',
  sponsors: '',
  targetAttendees: 8
}]);
eventContentRows = eventContentRows.concat([[
  'New Published Mixer',
  JSON.stringify({ _lpStatus: 'published', aboutEvent: 'A new mixer.' })
]]);

api.resetPublicEventsListMemo_();
var stillCached = api.buildPublicEventsList_();
assert.strictEqual(stillCached.events.length, 3);
assert.strictEqual(sheetReads, 0);

gen = '222';
api.resetPublicEventsListMemo_();
var rebuilt = api.buildPublicEventsList_();
assert.strictEqual(rebuilt.events.length, 4);
assert.ok(rebuilt.events.some(function (ev) { return ev.slug === 'new-published-mixer'; }));
assert.strictEqual(sheetReads, 1);
assert.strictEqual(driveCalls, 0);
assert.ok(cacheStore['pubEvents_222']);
assert.notStrictEqual(api.publicEventsListCacheKey_(gen), api.publicEventsListCacheKey_('111'));

// --- Oversized payloads chunk under the CacheService entry limit ---
resetRuntime();
var huge = { ok: true, generatedAt: 'now', events: [], blob: 'x'.repeat(perf.PERF_CACHE_MAX_CHARS_ + 5000) };
assert.strictEqual(api.publicEventsListCachePut_('pubEvents_chunk', huge, 60), true);
assert.ok(cacheStore['pubEvents_chunk_n']);
assert.ok(!cacheStore['pubEvents_chunk']);
var roundTrip = api.publicEventsListCacheGet_('pubEvents_chunk');
assert.strictEqual(roundTrip.blob.length, huge.blob.length);
Object.keys(cacheStore).forEach(function (key) {
  assert.ok(cacheStore[key].length < perf.PERF_CACHE_MAX_CHARS_, key + ' exceeds cache entry limit');
});

console.log('public-events-list tests passed');

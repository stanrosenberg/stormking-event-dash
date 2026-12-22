/**
 * Unit tests for cover upload validation, guest triage helpers,
 * venue redaction, archiving, and theme serialization.
 * Run: node test/event-ux.test.js
 */
var assert = require('assert');
var ux = require('../src/EventUx.js');
var api = require('../src/PublicApi.js');
var slugs = require('../src/EventSlugs.js');
var pb = require('../src/PageBuilder.js');

global.canonicalEventSlug_ = slugs.canonicalEventSlug_;
global.resolveEventFromList_ = slugs.resolveEventFromList_;
global.landingPublishStatus_ = pb.landingPublishStatus_;
global.eventHasSponsors_ = pb.eventHasSponsors_;
global.serializeTheme_ = ux.serializeTheme_;
global.publicHeroImageUrl_ = ux.publicHeroImageUrl_;
global.redactPublicVenue_ = ux.redactPublicVenue_;
global.eventIsArchived_ = ux.eventIsArchived_;
global.overlayEventContentColumns_ = ux.overlayEventContentColumns_;

// --- Cover upload validation ---
var png = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00]);
var jpeg = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
var gif = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
assert.strictEqual(ux.sniffImageMime_(png, 'image/png'), 'image/png');
assert.strictEqual(ux.sniffImageMime_(jpeg, ''), 'image/jpeg');
assert.strictEqual(ux.validateCoverUpload_({ bytes: png, mimeType: 'image/png' }).ok, true);
assert.strictEqual(ux.validateCoverUpload_({ bytes: jpeg, mimeType: 'image/jpeg' }).extension, 'jpg');
assert.strictEqual(ux.validateCoverUpload_({ bytes: gif, mimeType: 'image/gif' }).ok, true);
assert.strictEqual(ux.validateCoverUpload_({ bytes: Buffer.from('not-an-image'), mimeType: 'text/plain' }).ok, false);
assert.strictEqual(ux.validateCoverUpload_({ bytes: [], mimeType: 'image/png' }).ok, false);
var huge = Buffer.alloc(ux.COVER_IMAGE_MAX_BYTES_ + 10, 0xFF);
huge[0] = 0xFF; huge[1] = 0xD8; huge[2] = 0xFF;
assert.strictEqual(ux.validateCoverUpload_({ bytes: huge, mimeType: 'image/jpeg' }).ok, false);
assert.strictEqual(ux.coverFileName_('ShopTalk Welcome Party', 'png'), 'shoptalk-welcome-party-cover.png');
assert.ok(ux.listBrandCovers_().some(function (c) { return c.id === 'flagship-party'; }));
assert.ok(ux.listBrandCovers_().some(function (c) { return c.id === 'cabana-pool-party' && c.label === 'Cabana Pool Party'; }));
assert.ok(/STORM KING/.test(ux.brandCoverSvg_('flagship-party')));
assert.ok(/Cabana Pool Party/.test(ux.brandCoverSvg_('cabana-pool-party')));
assert.ok(/#0B2D48/.test(ux.brandCoverSvg_('cabana-pool-party')));
assert.ok(/#E8D7B8/.test(ux.brandCoverSvg_('cabana-pool-party')));

var decoded = ux.validateCoverUpload_({
  base64Data: png.toString('base64'),
  mimeType: 'image/png'
});
assert.strictEqual(decoded.ok, true);
assert.strictEqual(decoded.mimeType, 'image/png');

// --- Theme validation / serialization ---
assert.strictEqual(ux.isValidHexColor_('#225C53'), true);
assert.strictEqual(ux.isValidHexColor_('#abc'), true);
assert.strictEqual(ux.isValidHexColor_('green'), false);
assert.strictEqual(ux.normalizeHexColor_('#abc'), '#AABBCC');
assert.strictEqual(ux.normalizeThemePreset_('Flagship Party'), 'flagship-party');
assert.strictEqual(ux.normalizeThemePreset_('Cabana Pool Party'), 'cabana-pool-party');
assert.strictEqual(ux.normalizeThemePreset_(''), 'classic');
assert.strictEqual(ux.isKnownThemePreset_('cabana-pool-party'), true);
assert.strictEqual(ux.isKnownThemePreset_('Cabana Pool Party'), true);
assert.strictEqual(ux.isKnownThemePreset_('neon-rave'), false);
assert.ok(ux.listThemePresets_().some(function (p) { return p.id === 'cabana-pool-party' && p.label === 'Cabana Pool Party'; }));
assert.strictEqual(ux.validateThemeFields_({ accentColor: '#FF4D2E', surfaceColor: '#0E0B12' }).ok, true);
assert.strictEqual(ux.validateThemeFields_({ accentColor: 'red' }).ok, false);
var theme = ux.serializeTheme_({
  themePreset: 'flagship-party',
  eyebrowBadge: 'SHOPTALK 2027 • WELCOME PARTY',
  ctaLabel: 'Claim Your Spot',
  vibeNote: 'Game on, ShopTalk'
}, {});
assert.strictEqual(theme.preset, 'flagship-party');
assert.strictEqual(theme.accentColor, '#FF4D2E');
assert.strictEqual(theme.eyebrowBadge, 'SHOPTALK 2027 • WELCOME PARTY');
assert.strictEqual(theme.ctaLabel, 'Claim Your Spot');
var custom = ux.serializeTheme_({ themePreset: 'custom', accentColor: '#112233', surfaceColor: '#fafafa' }, {});
assert.strictEqual(custom.accentColor, '#112233');
assert.strictEqual(custom.surfaceColor, '#FAFAFA');
var cabana = ux.serializeTheme_({ themePreset: 'cabana-pool-party' }, {});
assert.strictEqual(cabana.preset, 'cabana-pool-party');
assert.strictEqual(cabana.label, 'Cabana Pool Party');
assert.strictEqual(cabana.accentColor, '#0E7490');
assert.strictEqual(cabana.surfaceColor, '#F0F7FC');
assert.strictEqual(cabana.heroColor, '#0B2D48');
assert.strictEqual(cabana.sandColor, '#E8D7B8');
assert.strictEqual(cabana.cardColor, '#FFFFFF');
assert.strictEqual(ux.validateThemeFields_({ themePreset: 'cabana-pool-party' }).ok, true);
assert.strictEqual(ux.validateThemeFields_({ themePreset: 'neon-rave' }).ok, false);

// --- RSVP mode ---
assert.strictEqual(ux.normalizeRsvpMode_('Request to Attend'), 'request');
assert.strictEqual(ux.normalizeRsvpMode_('Auto-Waitlist at Capacity'), 'auto-waitlist');
assert.strictEqual(ux.normalizeRsvpMode_(''), 'open');

// --- Venue redaction ---
var hidden = ux.redactPublicVenue_({
  venue: 'AREA15',
  venueAddress: '3215 S Rancho Dr',
  city: 'Las Vegas',
  venueWebsiteUrl: 'https://area15.com',
  venueDescription: 'Immersive campus'
}, { city: 'Las Vegas' }, { hideVenueUntilConfirmed: true });
assert.strictEqual(hidden.hideVenueUntilConfirmed, true);
assert.strictEqual(hidden.venue, 'Las Vegas');
assert.strictEqual(hidden.venueAddress, '');
assert.strictEqual(hidden.venueWebsiteUrl, '');
assert.ok(!JSON.stringify(hidden).includes('AREA15'));
assert.ok(!JSON.stringify(hidden).includes('Rancho'));

var openVenue = ux.redactPublicVenue_({ venue: 'AREA15', venueAddress: '3215 S Rancho Dr', city: 'Las Vegas' }, {}, {});
assert.strictEqual(openVenue.venue, 'AREA15');
assert.strictEqual(openVenue.hideVenueUntilConfirmed, false);

// --- Archiving ---
assert.strictEqual(ux.eventIsPastByDate_('2026-01-01', '2026-12-22'), true);
assert.strictEqual(ux.eventIsPastByDate_('2026-12-22', '2026-12-22'), false);
assert.strictEqual(ux.eventIsArchived_({ archived: true }, {}), true);
assert.strictEqual(ux.eventIsArchived_({}, { Archived: 'Yes' }), true);
assert.strictEqual(ux.eventIsArchived_({}, {}), false);

var events = [
  { eventName: 'Live Dinner', slug: 'live-dinner', eventDate: '2027-03-01', city: 'NYC', venue: 'Benoit', sponsors: 'Acme', targetAttendees: 15 },
  { eventName: 'Old Party', slug: 'old-party', eventDate: '2026-01-10', city: 'LA', venue: 'AREA15', sponsors: '', targetAttendees: 20, archived: true }
];
var contentMap = {
  'Live Dinner': { _lpStatus: 'published', aboutEvent: 'Dinner downtown.', hideVenueUntilConfirmed: true, themePreset: 'warm-dinner' },
  'Old Party': { _lpStatus: 'published', aboutEvent: 'Past party.', Archived: 'Yes' }
};
var list = api.buildPublicEventsList_(events, contentMap);
assert.strictEqual(list.events.length, 1);
assert.strictEqual(list.events[0].slug, 'live-dinner');
assert.strictEqual(list.events[0].archived, false);
assert.strictEqual(list.events[0].hideVenueUntilConfirmed, true);
assert.strictEqual(list.events[0].venue, 'NYC');
assert.strictEqual(list.events[0].venueAddress, '');
assert.ok(list.events[0].theme && list.events[0].theme.preset === 'warm-dinner');

var withArchived = api.buildPublicEventsList_(events, contentMap, { includeArchived: '1' });
assert.strictEqual(withArchived.events.length, 2);
assert.ok(withArchived.events.some(function (ev) { return ev.slug === 'old-party' && ev.archived === true; }));
assert.strictEqual(api.publicApiWantsArchived_({ includeArchived: 'true' }), true);
assert.strictEqual(api.publicApiWantsArchived_({}), false);

var detailLanding = {
  lpStatus: 'published',
  venue: 'AREA15',
  venueAddress: '3215 S Rancho Dr',
  city: 'Las Vegas',
  hideVenueUntilConfirmed: true,
  themePreset: 'flagship-party',
  aboutEvent: 'Welcome party'
};
var sanitized = api.sanitizePublicLanding_(detailLanding);
assert.strictEqual(sanitized.venue, 'Las Vegas');
assert.strictEqual(sanitized.venueAddress, '');
assert.strictEqual(sanitized.theme.preset, 'flagship-party');
var cabanaLanding = api.sanitizePublicLanding_({
  lpStatus: 'published',
  themePreset: 'cabana-pool-party',
  aboutEvent: 'Poolside welcome'
});
assert.strictEqual(cabanaLanding.theme.preset, 'cabana-pool-party');
assert.strictEqual(cabanaLanding.theme.accentColor, '#0E7490');
assert.strictEqual(cabanaLanding.theme.surfaceColor, '#F0F7FC');

// Direct slug still resolves archived events.
var archivedDetail = api.buildPublicEventDetail_(
  { slug: 'old-party' },
  events,
  function () { return { lpStatus: 'published', venue: 'AREA15', city: 'LA', aboutEvent: 'Past party' }; }
);
assert.strictEqual(archivedDetail.ok, true);
assert.strictEqual(archivedDetail.canonicalSlug, 'old-party');

// --- Guest triage ---
assert.strictEqual(ux.normalizeTriageAction_('Confirm'), 'Approved');
assert.strictEqual(ux.normalizeTriageAction_('Move to Waitlist'), 'Waitlisted');
assert.strictEqual(ux.normalizeTriageAction_('Decline'), 'Declined');
assert.strictEqual(ux.classifyGuestSide_('CMO', 'Allbirds'), 'brand');
assert.strictEqual(ux.classifyGuestSide_('Account Director', 'Huge Agency'), 'vendor');

var guests = [
  { row: 2, name: 'Ada Lovelace', email: 'ada@brand.com', title: 'CMO', company: 'Allbirds', status: 'Pending', side: 'brand' },
  { row: 3, name: 'Grace Hopper', email: 'grace@agency.com', title: 'Director', company: 'Huge Agency', status: 'Waitlisted', side: 'vendor' },
  { row: 4, name: 'Alan Turing', email: 'alan@brand.com', title: 'VP', company: 'Nike', status: 'Approved', side: 'brand' }
];
var summary = ux.summarizeGuestTriage_(guests, 15);
assert.strictEqual(summary.total, 3);
assert.strictEqual(summary.confirmed, 1);
assert.strictEqual(summary.waitlisted, 1);
assert.strictEqual(summary.pending, 1);
assert.strictEqual(summary.brand, 2);
assert.strictEqual(summary.vendor, 1);
assert.strictEqual(summary.remainingCapacity, 14);

var filtered = ux.filterGuestTriageRows_(guests, 'ada', 'pending', 'brand');
assert.strictEqual(filtered.length, 1);
assert.strictEqual(filtered[0].name, 'Ada Lovelace');

var triaged = ux.applyTriageStatusInMemory_(guests, 2, 'confirm');
assert.strictEqual(triaged.ok, true);
assert.strictEqual(triaged.status, 'Approved');
assert.strictEqual(triaged.guest.status, 'Approved');
assert.strictEqual(guests[0].status, 'Pending');
assert.strictEqual(ux.applyTriageStatusInMemory_(guests, 99, 'confirm').ok, false);
assert.strictEqual(ux.applyTriageStatusInMemory_(guests, 2, 'explode').ok, false);

// --- Header-matched Event Content overlay stays blank-safe ---
var overlaid = ux.overlayEventContentColumns_(
  { aboutEvent: 'Hello' },
  ['Event Name', 'Content JSON', 'Last Updated', 'heroImageUrl', 'hideVenueUntilConfirmed', 'themePreset'],
  ['Dinner', '{}', '', 'https://example.com/cover.jpg', 'Yes', 'flagship-party']
);
assert.strictEqual(overlaid.heroImageUrl, 'https://example.com/cover.jpg');
assert.strictEqual(overlaid.hideVenueUntilConfirmed, true);
assert.strictEqual(overlaid.themePreset, 'flagship-party');
assert.strictEqual(overlaid.aboutEvent, 'Hello');

var blankOverlay = ux.overlayEventContentColumns_({ aboutEvent: 'Hello' }, ['Event Name', 'Content JSON'], ['Dinner', '{}']);
assert.strictEqual(blankOverlay.aboutEvent, 'Hello');
assert.strictEqual(blankOverlay.heroImageUrl, undefined);

var preview = ux.socialPreviewModel_(
  { externalEventName: 'Game on, ShopTalk', eventDate: '2027-03-21', city: 'Las Vegas' },
  { aboutEvent: 'Welcome party at AREA15.', heroImageUrl: 'https://example.com/cover.jpg', themePreset: 'flagship-party' }
);
assert.strictEqual(preview.title, 'Game on, ShopTalk');
assert.ok(/Las Vegas/.test(preview.meta));
assert.strictEqual(preview.image, 'https://example.com/cover.jpg');

// --- Optional highlight fields ---
assert.deepStrictEqual(ux.parsePerkChips_('Private Poolside Cabana, Craft Cocktails & Bites\nCurated Brand Leaders, Drop-In Between Sessions'), [
  'Private Poolside Cabana',
  'Craft Cocktails & Bites',
  'Curated Brand Leaders',
  'Drop-In Between Sessions'
]);
assert.deepStrictEqual(ux.parsePerkChips_('  ,  \n  '), []);
assert.deepStrictEqual(ux.parseInTheRoom_('Brand Founders, VPs of Ecommerce, Heads of Retention'), [
  'Brand Founders',
  'VPs of Ecommerce',
  'Heads of Retention'
]);
assert.deepStrictEqual(ux.parseTimelineStops_('11:00 AM | Cabana Opens\n1:00 PM | Poolside Bites\n3:00 PM | Sunset Toast\nnot a stop'), [
  { time: '11:00 AM', label: 'Cabana Opens' },
  { time: '1:00 PM', label: 'Poolside Bites' },
  { time: '3:00 PM', label: 'Sunset Toast' }
]);
assert.deepStrictEqual(ux.parseTimelineStops_(''), []);
assert.deepStrictEqual(ux.parseGalleryImageUrls_('https://cdn.example.com/a.jpg\nhttp://cdn.example.com/b.jpg\njavascript:alert(1)\nftp://files.example.com/c.jpg\nnot-a-url'), [
  'https://cdn.example.com/a.jpg',
  'http://cdn.example.com/b.jpg'
]);
assert.deepStrictEqual(ux.parseGalleryImageUrls_('https://a.example/1.jpg\nhttps://a.example/2.jpg\nhttps://a.example/3.jpg\nhttps://a.example/4.jpg').length, 3);
assert.strictEqual(ux.isPublicHttpUrl_('https://ok.example/x.png'), true);
assert.strictEqual(ux.isPublicHttpUrl_('data:image/png;base64,abc'), false);

var highlights = ux.parseHighlights_({
  perkChips: 'Private Poolside Cabana, Craft Cocktails & Bites',
  timelineStops: '11:00 AM | Cabana Opens',
  inTheRoom: 'Brand Founders',
  galleryImageUrls: 'https://cdn.example.com/cabana.jpg\nmailto:nope@example.com'
});
assert.deepStrictEqual(highlights.perkChips, ['Private Poolside Cabana', 'Craft Cocktails & Bites']);
assert.deepStrictEqual(highlights.timelineStops, [{ time: '11:00 AM', label: 'Cabana Opens' }]);
assert.deepStrictEqual(highlights.inTheRoom, ['Brand Founders']);
assert.deepStrictEqual(highlights.galleryImageUrls, ['https://cdn.example.com/cabana.jpg']);
assert.deepStrictEqual(ux.parseHighlights_({}), {
  perkChips: [],
  timelineStops: [],
  inTheRoom: [],
  galleryImageUrls: []
});

global.parseHighlights_ = ux.parseHighlights_;
var highlightDetail = api.sanitizePublicLanding_({
  lpStatus: 'published',
  perkChips: 'Private Poolside Cabana, Craft Cocktails & Bites',
  timelineStops: '11:00 AM | Cabana Opens\n3:00 PM | Sunset Toast',
  inTheRoom: 'Brand Founders, Heads of Retention',
  galleryImageUrls: 'https://cdn.example.com/1.jpg\nhttps://cdn.example.com/2.jpg'
});
assert.deepStrictEqual(highlightDetail.highlights.perkChips, ['Private Poolside Cabana', 'Craft Cocktails & Bites']);
assert.strictEqual(highlightDetail.highlights.timelineStops[1].label, 'Sunset Toast');
assert.deepStrictEqual(highlightDetail.highlights.inTheRoom, ['Brand Founders', 'Heads of Retention']);
assert.strictEqual(highlightDetail.highlights.galleryImageUrls.length, 2);

var blankHighlights = api.sanitizePublicLanding_({ lpStatus: 'published' });
assert.deepStrictEqual(blankHighlights.highlights, {
  perkChips: [],
  timelineStops: [],
  inTheRoom: [],
  galleryImageUrls: []
});

console.log('event-ux tests passed');

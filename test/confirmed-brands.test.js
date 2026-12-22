/**
 * Unit tests for the privacy-safe Confirmed Brands Attending feed.
 * Covers RSVP status filtering, vendor/sponsor/Storm King/test exclusion,
 * deduplication, showConfirmedBrands redaction, and no PII leakage.
 * Run: node test/confirmed-brands.test.js
 */
var assert = require('assert');
var brands = require('../src/ConfirmedBrands.js');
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
global.showConfirmedBrands_ = ux.showConfirmedBrands_;
global.sanitizeConfirmedBrandList_ = brands.sanitizeConfirmedBrandList_;
global.parseHighlights_ = ux.parseHighlights_;

var headers = [
  'Timestamp', 'First Name', 'Last Name', 'Email', 'Phone', 'Title',
  'Organization', 'RSVP Status', 'Brand/Vendor', 'Company Type', 'Role'
];

function row(first, last, email, phone, title, org, status, brandVendor, companyType, role) {
  return ['2026-12-01', first, last, email, phone, title, org, status, brandVendor, companyType, role];
}

var sheet = [
  headers,
  row('Ada', 'Lovelace', 'ada@allbirds.com', '555-0101', 'CMO', 'Allbirds', 'Approved', 'Brand', 'Brand', 'CMO'),
  row('Grace', 'Hopper', 'grace@brooklinen.com', '555-0102', 'VP', 'brooklinen', 'Confirmed', 'Brand', '', ''),
  row('Alan', 'Turing', 'alan@glossier.com', '555-0103', 'Director', 'GLOSSIER', 'Attending', '', 'Brand', ''),
  row('Wait', 'Listed', 'wait@nike.com', '555-0104', 'CMO', 'Nike', 'Waitlisted', 'Brand', 'Brand', ''),
  row('Dee', 'Clined', 'dee@away.com', '555-0105', 'VP', 'Away', 'Declined', 'Brand', 'Brand', ''),
  row('Can', 'Cel', 'cancel@rhone.com', '555-0106', 'CMO', 'Rhone', 'Cancelled', 'Brand', '', ''),
  row('No', 'Show', 'noshow@vuori.com', '555-0107', 'VP', 'Vuori', 'No-show', 'Brand', '', ''),
  row('Ven', 'Dor', 'vendor@huge.com', '555-0108', 'AE', 'Huge Agency', 'Approved', 'Vendor', 'Agency', ''),
  row('Ag', 'Ency', 'agency@media.com', '555-0109', 'Director', 'Media Co', 'Approved', '', 'Agency', ''),
  row('Tech', 'Person', 'tech@saas.com', '555-0110', 'CTO', 'SaaS Tools', 'Approved', 'Tech', '', ''),
  row('Serv', 'Ice', 'svc@provider.com', '555-0111', 'Lead', 'Print Provider', 'Approved', '', 'Service Provider', ''),
  row('Spon', 'Sor', 'sponsor@acme.com', '555-0112', 'CMO', 'Acme', 'Approved', 'Sponsor', '', ''),
  row('Part', 'Ner', 'partner@channel.com', '555-0113', 'VP', 'Channel Co', 'Approved', '', '', 'Partner'),
  row('Stan', 'King', 'stan@stormkingconsulting.co', '555-0114', 'Founder', 'Storm King Consulting', 'Approved', 'Brand', '', ''),
  row('Test', 'User', 'test@example.com', '555-0115', 'CMO', 'Test', 'Approved', 'Brand', '', ''),
  row('En', 'Ay', 'na@example.com', '555-0116', 'CMO', 'N/A', 'Approved', 'Brand', '', ''),
  row('No', 'Ne', 'none@example.com', '555-0117', 'CMO', 'None', 'Approved', 'Brand', '', ''),
  row('Open', 'Blank', 'blank@bombas.com', '555-0118', 'CMO', 'Bombas', '', 'Brand', 'Brand', ''),
  row('Dup', 'One', 'dup1@allbirds.com', '555-0119', 'VP', 'ALLBIRDS', 'Approved', 'Brand', '', ''),
  row('Dup', 'Two', 'dup2@allbirds.com', '555-0120', 'Director', '  Allbirds  ', 'Approved', 'Brand', '', '')
];

// --- Confirmed vs waitlisted / declined / cancelled / no-show ---
assert.strictEqual(brands.confirmedBrandStatusIncluded_('Approved', 'open'), true);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('Confirmed', 'request'), true);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('Attending', 'auto-waitlist'), true);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('Waitlisted', 'open'), false);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('Declined', 'open'), false);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('Cancelled', 'open'), false);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('No-show', 'open'), false);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('', 'open'), true);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('', 'request'), false);
assert.strictEqual(brands.confirmedBrandStatusIncluded_('Pending', 'request'), false);

var extracted = brands.extractConfirmedBrandsFromValues_(sheet, { rsvpMode: 'open', sponsors: 'Acme' });
assert.deepStrictEqual(extracted, ['Allbirds', 'Bombas', 'Brooklinen', 'Glossier']);

var requestMode = brands.extractConfirmedBrandsFromValues_(sheet, { rsvpMode: 'request' });
assert.ok(requestMode.indexOf('Bombas') === -1);
assert.ok(requestMode.indexOf('Allbirds') !== -1);

// --- Vendor / sponsor / Storm King / test exclusion ---
assert.strictEqual(brands.confirmedBrandTypeExcluded_('Vendor'), true);
assert.strictEqual(brands.confirmedBrandTypeExcluded_('Agency'), true);
assert.strictEqual(brands.confirmedBrandTypeExcluded_('Tech'), true);
assert.strictEqual(brands.confirmedBrandTypeExcluded_('Service Provider'), true);
assert.strictEqual(brands.confirmedBrandTypeExcluded_('Sponsor'), true);
assert.strictEqual(brands.confirmedBrandTypeExcluded_('Partner'), true);
assert.strictEqual(brands.confirmedBrandIsJunk_('Storm King'), true);
assert.strictEqual(brands.confirmedBrandIsJunk_('Storm King Consulting'), true);
assert.strictEqual(brands.confirmedBrandIsJunk_('Test'), true);
assert.strictEqual(brands.confirmedBrandIsJunk_('N/A'), true);
assert.strictEqual(brands.confirmedBrandIsJunk_('None'), true);
['Huge Agency', 'Nike', 'Away', 'Acme', 'Storm King Consulting', 'Test', 'N/A', 'None'].forEach(function (name) {
  assert.ok(extracted.indexOf(name) === -1, name + ' should be excluded');
});

// --- Dedup + clean capitalization ---
assert.strictEqual(extracted.filter(function (n) { return /allbirds/i.test(n); }).length, 1);
assert.strictEqual(brands.cleanConfirmedBrandName_('  ALLBIRDS  '), 'Allbirds');
assert.strictEqual(brands.cleanConfirmedBrandName_('Glossier, Inc.'), 'Glossier');
assert.deepStrictEqual(
  brands.sanitizeConfirmedBrandList_(['Glossier', 'glossier', 'Allbirds', 'ALLBIRDS']),
  ['Allbirds', 'Glossier']
);

// --- Cap ---
var many = [headers];
for (var i = 0; i < 20; i++) {
  many.push(row('G' + i, 'Uest', 'g' + i + '@brand.com', '555-02' + i, 'CMO', 'Brand ' + String.fromCharCode(65 + i), 'Approved', 'Brand', '', ''));
}
var capped = brands.extractConfirmedBrandsFromValues_(many, { rsvpMode: 'open' });
assert.strictEqual(capped.length, 16);
assert.strictEqual(capped[0], 'Brand A');
assert.strictEqual(capped[15], 'Brand P');

// --- No PII leakage ---
var leaked = JSON.stringify(extracted);
['Ada', 'Lovelace', 'ada@allbirds.com', '555-0101', 'CMO', 'Grace Hopper', 'grace@brooklinen.com'].forEach(function (pii) {
  assert.ok(leaked.indexOf(pii) === -1, 'PII leaked: ' + pii);
});
extracted.forEach(function (name) {
  assert.strictEqual(typeof name, 'string');
  assert.ok(name.indexOf('@') === -1);
});

// --- showConfirmedBrands default + redaction ---
assert.strictEqual(ux.showConfirmedBrands_({}, {}), true);
assert.strictEqual(ux.showConfirmedBrands_({}, { showConfirmedBrands: '' }), true);
assert.strictEqual(ux.showConfirmedBrands_({}, { showConfirmedBrands: false }), false);
assert.strictEqual(ux.showConfirmedBrands_({}, { showConfirmedBrands: 'No' }), false);
assert.strictEqual(ux.uxFieldsFromContent_({}).showConfirmedBrands, true);
assert.strictEqual(ux.uxFieldsFromContent_({ showConfirmedBrands: 'No' }).showConfirmedBrands, false);

var overlaidOff = ux.overlayEventContentColumns_(
  { aboutEvent: 'Hello' },
  ['Event Name', 'Content JSON', 'showConfirmedBrands'],
  ['Dinner', '{}', 'No']
);
assert.strictEqual(overlaidOff.showConfirmedBrands, false);
var overlaidBlank = ux.overlayEventContentColumns_(
  { aboutEvent: 'Hello' },
  ['Event Name', 'Content JSON', 'showConfirmedBrands'],
  ['Dinner', '{}', '']
);
assert.strictEqual(ux.showConfirmedBrands_({}, overlaidBlank), true);
assert.strictEqual(ux.eventContentUxColumnValues_({ showConfirmedBrands: false }).showConfirmedBrands, 'No');
assert.strictEqual(ux.eventContentUxColumnValues_({}).showConfirmedBrands, '');

var redacted = brands.publicConfirmedBrandsPayload_(false, extracted);
assert.strictEqual(redacted.showConfirmedBrands, false);
assert.deepStrictEqual(redacted.confirmedBrands, []);
var shown = brands.publicConfirmedBrandsPayload_(true, extracted);
assert.strictEqual(shown.showConfirmedBrands, true);
assert.deepStrictEqual(shown.confirmedBrands, extracted);

var sanitizedOn = api.sanitizePublicLanding_({
  lpStatus: 'published',
  showConfirmedBrands: true,
  confirmedBrands: extracted.concat([{ name: 'Ada Lovelace', email: 'ada@allbirds.com' }])
});
assert.strictEqual(sanitizedOn.showConfirmedBrands, true);
assert.deepStrictEqual(sanitizedOn.confirmedBrands, extracted);
assert.ok(JSON.stringify(sanitizedOn.confirmedBrands).indexOf('ada@') === -1);
assert.ok(JSON.stringify(sanitizedOn.confirmedBrands).indexOf('Ada Lovelace') === -1);

var sanitizedOff = api.sanitizePublicLanding_({
  lpStatus: 'published',
  showConfirmedBrands: false,
  confirmedBrands: extracted
});
assert.strictEqual(sanitizedOff.showConfirmedBrands, false);
assert.deepStrictEqual(sanitizedOff.confirmedBrands, []);

var detail = api.buildPublicEventDetail_(
  { slug: 'live-dinner' },
  [{ eventName: 'Live Dinner', slug: 'live-dinner', eventDate: '2027-03-01' }],
  function () {
    return {
      lpStatus: 'published',
      showConfirmedBrands: true,
      confirmedBrands: extracted,
      aboutEvent: 'Dinner downtown.'
    };
  }
);
assert.strictEqual(detail.ok, true);
assert.strictEqual(detail.event.showConfirmedBrands, true);
assert.deepStrictEqual(detail.event.confirmedBrands, extracted);
assert.ok(JSON.stringify(detail).indexOf('ada@allbirds.com') === -1);

var hiddenDetail = api.buildPublicEventDetail_(
  { slug: 'live-dinner' },
  [{ eventName: 'Live Dinner', slug: 'live-dinner', eventDate: '2027-03-01' }],
  function () {
    return {
      lpStatus: 'published',
      showConfirmedBrands: false,
      confirmedBrands: extracted
    };
  }
);
assert.strictEqual(hiddenDetail.event.showConfirmedBrands, false);
assert.deepStrictEqual(hiddenDetail.event.confirmedBrands, []);

// --- ?api=events stays sheet-only and does not load confirmed brands ---
var rsvpOpens = 0;
global.getConfirmedBrandsForEvent_ = function () {
  rsvpOpens++;
  throw new Error('getConfirmedBrandsForEvent_ must not run while building ?api=events');
};
global.openResponseSheet_ = function () {
  rsvpOpens++;
  throw new Error('openResponseSheet_ must not run while building ?api=events');
};
var list = api.buildPublicEventsList_(
  [{ eventName: 'Live Dinner', slug: 'live-dinner', eventDate: '2027-03-01', city: 'NYC', venue: 'Benoit', sponsors: '', targetAttendees: 15 }],
  { 'Live Dinner': { _lpStatus: 'published', aboutEvent: 'Dinner downtown.' } }
);
assert.strictEqual(list.ok, true);
assert.strictEqual(list.events.length, 1);
assert.strictEqual(list.events[0].confirmedBrands, undefined);
assert.strictEqual(list.events[0].showConfirmedBrands, undefined);
assert.strictEqual(rsvpOpens, 0);

assert.strictEqual(brands.confirmedBrandsCacheKey_({ eventName: 'Live Dinner' }).indexOf('confBrands_'), 0);

console.log('confirmed-brands tests passed');

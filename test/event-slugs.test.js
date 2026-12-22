/**
 * Unit tests for canonical slugs, legacy aliases, Pre-Launch QA slug checks,
 * and the public JSON API helpers.
 * Run: node test/event-slugs.test.js
 */
var assert = require('assert');
var slugs = require('../src/EventSlugs.js');
var api = require('../src/PublicApi.js');
var qa = require('../src/PreLaunchQA.js');
var pb = require('../src/PageBuilder.js');

global.generateEventSlug_ = slugs.generateEventSlug_;
global.isValidEventSlug_ = slugs.isValidEventSlug_;
global.parseLegacyAliases_ = slugs.parseLegacyAliases_;
global.resolveEventFromList_ = slugs.resolveEventFromList_;
global.canonicalEventSlug_ = slugs.canonicalEventSlug_;
global.landingPublishStatus_ = pb.landingPublishStatus_;
global.landingIsVisible_ = pb.landingIsVisible_;
global.eventHasSponsors_ = pb.eventHasSponsors_;

function findings(result, check) {
  return (result.findings || []).filter(function (f) { return f.check === check; });
}

function qaContext(extra) {
  return {
    rows: extra.rows || [],
    folderOwners: {},
    briefOwners: {},
    slugOwners: extra.slugOwners || {},
    allSponsors: extra.allSponsors || {},
    allCities: extra.allCities || {},
    eventContentMap: extra.eventContentMap || {}
  };
}

function baseEvent(overrides) {
  var ev = {
    row: 2,
    eventName: 'retail-summit',
    slug: 'retail-summit',
    configSlug: 'retail-summit',
    displayName: '',
    sponsors: 'Peec AI',
    city: 'NYC',
    formDescription: '',
    websiteBlurb: '',
    eventTopic: '',
    eventDate: '2026-06-01',
    targetAttendees: 0,
    driveFolderId: 'folder-for-this-event',
    briefingDocId: '',
    lpDocIdA: '',
    venue: '',
    eventType: 'Summit',
    legacyAliases: ''
  };
  Object.keys(overrides || {}).forEach(function (k) { ev[k] = overrides[k]; });
  return ev;
}

// --- Slug generation ---
assert.strictEqual(slugs.generateEventSlug_('ShopTalk Welcome Party'), 'shoptalk-welcome-party');
assert.strictEqual(slugs.generateEventSlug_('ShopTaklk Welcome Party'), 'shoptaklk-welcome-party');
assert.strictEqual(slugs.generateEventSlug_('  NYC / Dinner!! '), 'nyc-dinner');
assert.strictEqual(slugs.generateEventSlug_("Stan's Roundtable"), 'stans-roundtable');
assert.strictEqual(slugs.isValidEventSlug_('shoptalk-welcome-party'), true);
assert.strictEqual(slugs.isValidEventSlug_('ShopTalk'), false);
assert.strictEqual(slugs.isValidEventSlug_('shop_talk'), false);
assert.strictEqual(slugs.isValidEventSlug_(''), true);

assert.deepStrictEqual(slugs.parseLegacyAliases_(' ShopTaklk Welcome Party, shoptaklk-welcome-party, '), [
  'ShopTaklk Welcome Party',
  'shoptaklk-welcome-party'
]);
assert.strictEqual(
  slugs.appendLegacyAlias_('old-slug', 'ShopTaklk Welcome Party'),
  'old-slug, ShopTaklk Welcome Party'
);

var preserved = slugs.preserveLegacyAliasesOnChange_({
  oldSlug: 'shoptaklk-welcome-party',
  newSlug: 'shoptalk-welcome-party',
  oldName: 'ShopTaklk Welcome Party',
  newName: 'ShopTaklk Welcome Party',
  aliases: ''
});
assert.ok(/ShopTaklk Welcome Party/.test(preserved), preserved);
assert.ok(/shoptaklk-welcome-party/.test(preserved), preserved);
assert.ok(!/(^|, )shoptalk-welcome-party(,|$)/.test(preserved), preserved);

var renamed = slugs.preserveLegacyAliasesOnChange_({
  oldSlug: 'acme-nyc-dinner',
  newSlug: 'acme-nyc-dinner',
  oldName: 'Acme NYC Dinner',
  newName: 'Acme New York Dinner',
  aliases: ''
});
assert.ok(/Acme NYC Dinner/.test(renamed), renamed);

// Header-matched columns, including missing headers on old sheets.
assert.strictEqual(slugs.findConfigHeaderIndex_(['Event Name', 'Slug', 'Legacy Aliases'], ['slug']), 1);
assert.strictEqual(slugs.findConfigHeaderIndex_(['Event Name', 'Type'], ['slug']), -1);
var attached = slugs.attachEventSlugFields_(
  { eventName: 'ShopTaklk Welcome Party' },
  ['ShopTaklk Welcome Party', 'shoptalk-welcome-party', 'ShopTaklk Welcome Party'],
  ['Event Name', 'Slug', 'Legacy Aliases']
);
assert.strictEqual(attached.slug, 'shoptalk-welcome-party');
assert.strictEqual(attached.canonicalSlug, 'shoptalk-welcome-party');
var blankCols = slugs.attachEventSlugFields_(
  { eventName: 'ShopTaklk Welcome Party' },
  ['ShopTaklk Welcome Party'],
  ['Event Name']
);
assert.strictEqual(blankCols.slug, '');
assert.strictEqual(blankCols.canonicalSlug, 'shoptaklk-welcome-party');

// --- Resolver priority: Slug -> Legacy Aliases -> Column A ---
var rows = [
  {
    row: 2,
    eventName: 'ShopTaklk Welcome Party',
    slug: 'shoptalk-welcome-party',
    legacyAliases: 'ShopTaklk Welcome Party, shoptaklk-welcome-party'
  },
  {
    row: 3,
    eventName: 'Acme NYC Dinner',
    slug: '',
    legacyAliases: ''
  },
  {
    row: 4,
    eventName: 'Other Event',
    slug: 'other-event',
    legacyAliases: 'legacy-other'
  }
];

var bySlug = slugs.resolveEventFromList_(rows, 'ShopTalk-Welcome-Party');
assert.ok(bySlug);
assert.strictEqual(bySlug.event.row, 2);
assert.strictEqual(bySlug.match, 'slug');
assert.strictEqual(bySlug.canonicalSlug, 'shoptalk-welcome-party');
assert.strictEqual(bySlug.resolvedFromAlias, false);

var byAlias = slugs.resolveEventFromList_(rows, 'shoptaklk-welcome-party');
assert.strictEqual(byAlias.event.row, 2);
assert.strictEqual(byAlias.match, 'alias');
assert.strictEqual(byAlias.resolvedFromAlias, true);

var byAliasName = slugs.resolveEventFromList_(rows, 'ShopTaklk Welcome Party');
assert.strictEqual(byAliasName.event.row, 2);
assert.strictEqual(byAliasName.match, 'alias');

var byColA = slugs.resolveEventFromList_(rows, 'Acme NYC Dinner');
assert.strictEqual(byColA.event.row, 3);
assert.strictEqual(byColA.match, 'name');

var byDerived = slugs.resolveEventFromList_(rows, 'acme-nyc-dinner');
assert.strictEqual(byDerived.event.row, 3);
assert.ok(byDerived.match === 'derived' || byDerived.match === 'name');

var slugWins = slugs.resolveEventFromList_([
  { row: 2, eventName: 'Alpha', slug: 'shared-key', legacyAliases: '' },
  { row: 3, eventName: 'shared-key', slug: 'beta', legacyAliases: '' }
], 'shared-key');
assert.strictEqual(slugWins.event.row, 2);
assert.strictEqual(slugWins.match, 'slug');

assert.strictEqual(slugs.resolveEventFromList_(rows, 'missing-event'), null);

var clash = slugs.findSlugCollision_(rows, 'other-event', '', 2);
assert.ok(clash);
assert.strictEqual(clash.row, 4);

// --- QA: duplicates, invalid chars, typo suggestion ---
var dup = qa.evaluateEventQa_(baseEvent({
  slug: 'retail-summit',
  configSlug: 'retail-summit'
}), qaContext({
  slugOwners: { 'retail-summit': [2, 9] }
}), false);
assert.ok(findings(dup, 'slug').some(function (f) { return f.severity === 'FAIL' && /Duplicate URL slug/.test(f.message); }));

var invalid = qa.evaluateEventQa_(baseEvent({
  slug: 'Retail_Summit',
  configSlug: 'Retail_Summit'
}), qaContext({
  slugOwners: { 'retail_summit': [2] }
}), false);
assert.ok(findings(invalid, 'slug').some(function (f) { return f.severity === 'FAIL' && /invalid characters/.test(f.message); }), JSON.stringify(findings(invalid, 'slug')));

var overlap = qa.evaluateEventQa_(baseEvent({
  slug: 'retail-summit',
  configSlug: 'retail-summit',
  legacyAliases: 'old-retail'
}), qaContext({
  slugOwners: { 'retail-summit': [2], 'old-retail': [2, 8] }
}), false);
assert.ok(findings(overlap, 'slug').some(function (f) { return /Legacy alias/.test(f.message) && /8/.test(f.message); }), JSON.stringify(findings(overlap, 'slug')));

var typoEvent = baseEvent({
  eventName: 'ShopTaklk Welcome Party',
  slug: 'shoptaklk-welcome-party',
  configSlug: '',
  displayName: 'ShopTalk Welcome Party'
});
var typoQa = qa.evaluateEventQa_(typoEvent, qaContext({
  slugOwners: { 'shoptaklk-welcome-party': [2] }
}), false);
assert.ok(findings(typoQa, 'slug').some(function (f) { return /shoptaklk/.test(f.message); }), JSON.stringify(findings(typoQa, 'slug')));
assert.ok(findings(typoQa, 'slug').some(function (f) {
  return /Add a clean Slug "shoptalk-welcome-party"/.test(f.message) && /Legacy Aliases/.test(f.message);
}), JSON.stringify(findings(typoQa, 'slug')));
assert.strictEqual(qa.suggestCleanSlugFromTypo_('ShopTaklk Welcome Party', 'ShopTalk Welcome Party'), 'shoptalk-welcome-party');

// --- Public JSON API helpers ---
var publishedLanding = {
  lpStatus: 'published',
  lpPreviewToken: 'secret-preview',
  eventName: 'Acme NYC Dinner',
  externalEventName: 'Storm King Dinner',
  eventDate: '2026-06-01',
  timeDisplay: '6:30 PM',
  city: 'NYC',
  venue: 'Benoit',
  sponsors: 'Acme',
  aboutEvent: 'A private dinner for senior marketers.',
  venueImageUrl: 'https://example.com/hero.jpg',
  questions: [{ label: 'Email' }],
  ogTitle: 'Storm King Dinner',
  ogDescription: 'A private dinner',
  ogImage: 'https://example.com/hero.jpg',
  ogUrl: 'https://example.com/lp',
  rsvpToken: 'rsvp-token'
};
var draftLanding = Object.assign({}, publishedLanding, { lpStatus: 'draft', sponsors: '' });
var sponsorFreeLanding = Object.assign({}, publishedLanding, { sponsors: 'None' });

var events = [
  { row: 2, eventName: 'Acme NYC Dinner', slug: 'acme-nyc-dinner', legacyAliases: '', externalEventName: 'Storm King Dinner', eventDate: '2026-06-01', city: 'NYC', venue: 'Benoit', sponsors: 'Acme', targetAttendees: 15, websiteBlurb: 'Dinner in NYC', lpConfig: { venueImageUrl: 'https://example.com/hero.jpg' } },
  { row: 3, eventName: 'Draft Party', slug: 'draft-party', legacyAliases: 'old-draft', eventDate: '2026-07-01', sponsors: '', targetAttendees: 20 },
  { row: 4, eventName: 'Member Roundtable', slug: 'member-roundtable', legacyAliases: '', eventDate: '2026-05-01', sponsors: 'None', targetAttendees: 12, city: 'Virtual', venue: 'Virtual' }
];

function loadLanding(ev) {
  if (ev.eventName === 'Draft Party') return draftLanding;
  if (ev.eventName === 'Member Roundtable') return sponsorFreeLanding;
  return publishedLanding;
}

var contentMap = {
  'Acme NYC Dinner': {
    _lpStatus: 'published',
    _lpPreviewToken: 'secret-preview',
    aboutEvent: 'A private dinner for senior marketers.',
    venueImageUrl: 'https://example.com/hero.jpg'
  },
  'Draft Party': {
    _lpStatus: 'draft',
    _lpPreviewToken: 'secret-preview',
    aboutEvent: 'Hidden draft copy'
  },
  'Member Roundtable': {
    _lpStatus: 'published',
    aboutEvent: 'A sponsor-free roundtable.'
  }
};

var list = api.buildPublicEventsList_(events, contentMap);
assert.strictEqual(list.ok, true);
assert.ok(list.generatedAt);
assert.strictEqual(list.events.length, 2);
assert.ok(list.events.every(function (ev) { return ev.slug !== 'draft-party'; }));
assert.ok(!JSON.stringify(list).includes('secret-preview'));
assert.ok(!JSON.stringify(list).includes('old-draft'));
var member = list.events.filter(function (ev) { return ev.slug === 'member-roundtable'; })[0];
assert.ok(member);
assert.strictEqual(member.sponsorFree, true);
assert.strictEqual(member.eventKey, 'Member Roundtable');
var dinner = list.events.filter(function (ev) { return ev.slug === 'acme-nyc-dinner'; })[0];
assert.strictEqual(dinner.sponsorFree, false);
assert.strictEqual(dinner.heroImageUrl, 'https://example.com/hero.jpg');
assert.strictEqual(dinner.capacity, 15);
assert.strictEqual(dinner.displayName, 'Storm King Dinner');

var detail = api.buildPublicEventDetail_({ slug: 'acme-nyc-dinner' }, events, loadLanding);
assert.strictEqual(detail.ok, true);
assert.strictEqual(detail.canonicalSlug, 'acme-nyc-dinner');
assert.strictEqual(detail.resolvedFromAlias, false);
assert.strictEqual(detail.event.questions.length, 1);
assert.strictEqual(detail.event.ogTitle, 'Storm King Dinner');
assert.strictEqual(detail.event.sponsorFree, false);
assert.strictEqual(detail.event.lpPreviewToken, undefined);

var aliasDetail = api.buildPublicEventDetail_({ event: 'old-draft', preview: 'secret-preview' }, events, loadLanding);
assert.strictEqual(aliasDetail.ok, true);
assert.strictEqual(aliasDetail.canonicalSlug, 'draft-party');
assert.strictEqual(aliasDetail.resolvedFromAlias, true);

var draftBlocked = api.buildPublicEventDetail_({ slug: 'draft-party' }, events, loadLanding);
assert.deepStrictEqual(draftBlocked, { ok: false, error: 'draft' });

var missing = api.buildPublicEventDetail_({ slug: 'nope' }, events, loadLanding);
assert.deepStrictEqual(missing, { ok: false, error: 'not_found' });

var sponsorFreeDetail = api.buildPublicEventDetail_({ slug: 'member-roundtable' }, events, loadLanding);
assert.strictEqual(sponsorFreeDetail.ok, true);
assert.strictEqual(sponsorFreeDetail.event.sponsorFree, true);

assert.strictEqual(api.publicApiEventKeyFromParams_({ event: 'acme-nyc-dinner' }), 'acme-nyc-dinner');
assert.strictEqual(api.publicApiEventKeyFromParams_({ slug: 'from-slug', event: 'from-event' }), 'from-slug');

// --- JSON RSVP routing ---
assert.strictEqual(api.isPublicRsvpRequest_({ parameter: { api: 'rsvp' } }, {}), true);
assert.strictEqual(api.isPublicRsvpRequest_({ parameter: { action: 'rsvp' } }, {}), true);
assert.strictEqual(api.isPublicRsvpRequest_({ parameter: {} }, { api: 'rsvp', slug: 'acme-nyc-dinner' }), true);
assert.strictEqual(api.isPublicRsvpRequest_({ parameter: {} }, { action: 'list_events', key: 'abc' }), false);

var form = api.publicRsvpFormData_({
  email: 'guest@example.com',
  firstName: 'Ada',
  lastName: 'Lovelace',
  title: 'CMO',
  organization: 'Analytical Engines'
});
assert.strictEqual(form.emailValue, 'guest@example.com');
assert.ok(form.answers.some(function (a) { return a.label === 'First Name' && a.value === 'Ada'; }));

var passthrough = api.publicRsvpFormData_({
  formData: { emailValue: 'a@b.c', answers: [{ label: 'Email', value: 'a@b.c' }] }
});
assert.strictEqual(passthrough.emailValue, 'a@b.c');

console.log('event-slugs tests passed');

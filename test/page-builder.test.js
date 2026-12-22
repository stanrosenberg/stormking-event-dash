/**
 * Unit tests for Pre-Launch QA matching, safe clone stripping,
 * Draft/Published gating, and structured-vs-Doc landing copy.
 * Run: node test/page-builder.test.js
 */
var assert = require('assert');
var qa = require('../src/PreLaunchQA.js');
var pb = require('../src/PageBuilder.js');
var perf = require('../src/Perf.js');

function findings(result, check) {
  return (result.findings || []).filter(function (f) { return f.check === check; });
}

function qaContext(extra) {
  return {
    rows: [],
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
    eventType: 'Summit'
  };
  Object.keys(overrides || {}).forEach(function (k) { ev[k] = overrides[k]; });
  return ev;
}

// --- Sponsor identity: Peec.ai and Peec AI are the same sponsor ---
assert.strictEqual(qa.qaSponsorIdentity_('Peec.ai'), qa.qaSponsorIdentity_('Peec AI'));
assert.strictEqual(qa.sponsorMentionedInCopy_('Peec AI', 'Join us with Peec.ai next week.'), true);
assert.strictEqual(qa.sponsorMentionedInCopy_('Funnel', 'A full-funnel look at retail media.'), false);
assert.strictEqual(qa.sponsorMentionedInCopy_('Funnel', 'Funnel is hosting the dinner.'), true);

var sameSponsor = qa.evaluateEventQa_(baseEvent(), qaContext({
  slugOwners: { 'retail-summit': [2] },
  allSponsors: { 'peec.ai': 'Peec.ai', 'funnel': 'Funnel', 'braze': 'Braze' },
  allCities: { 'new york': 'New York', 'new york city': 'New York City', 'boston': 'Boston' },
  eventContentMap: {
    'retail-summit': { content: { aboutEvent: 'Peec.ai walks through a full-funnel program in New York City.' }, lastUpdated: null }
  }
}), false);
assert.strictEqual(findings(sameSponsor, 'leftover_copy').length, 0, JSON.stringify(sameSponsor.findings));
assert.strictEqual(findings(sameSponsor, 'slug').length, 0, JSON.stringify(findings(sameSponsor, 'slug')));

var foreignSponsor = qa.evaluateEventQa_(baseEvent(), qaContext({
  slugOwners: { 'retail-summit': [2] },
  allSponsors: { 'braze': 'Braze' },
  allCities: {},
  eventContentMap: {
    'retail-summit': { content: { aboutEvent: 'Braze will demo the stack.' }, lastUpdated: null }
  }
}), false);
assert.ok(findings(foreignSponsor, 'leftover_copy').some(function (f) { return f.severity === 'FAIL' && /Braze/.test(f.message); }));

// --- Slug typo: retail is not a typo for etail; a real one-letter edit still flags ---
assert.deepStrictEqual(qa.detectSlugTypos_('retail-summit', ''), []);
var typo = qa.detectSlugTypos_('etail-sumit', '');
assert.ok(typo.some(function (line) { return /sumit/.test(line) && /summit/.test(line); }), JSON.stringify(typo));

// --- City aliases ---
assert.strictEqual(qa.qaCitiesAreSame_('NYC', 'New York'), true);
assert.strictEqual(qa.qaCitiesAreSame_('nyc', 'New York City'), true);
assert.strictEqual(qa.qaCitiesAreSame_('SF', 'San Francisco'), true);
assert.strictEqual(qa.qaCitiesAreSame_('LA', 'Los Angeles'), true);
assert.strictEqual(qa.qaCitiesAreSame_('Vegas', 'Las Vegas'), true);
assert.strictEqual(qa.qaCitiesAreSame_('NYC', 'Boston'), false);

var otherCity = qa.evaluateEventQa_(baseEvent(), qaContext({
  slugOwners: { 'retail-summit': [2] },
  allSponsors: {},
  allCities: { 'boston': 'Boston' },
  eventContentMap: {
    'retail-summit': { content: { aboutEvent: 'Dinner in Boston.' }, lastUpdated: null }
  }
}), false);
assert.ok(findings(otherCity, 'leftover_copy').some(function (f) { return /Boston/.test(f.message); }));

// --- Draft / Published gating. Missing status stays public. ---
assert.strictEqual(pb.landingPublishStatus_(null), 'published');
assert.strictEqual(pb.landingPublishStatus_({}), 'published');
assert.strictEqual(pb.landingPublishStatus_({ _lpStatus: 'Published' }), 'published');
assert.strictEqual(pb.landingPublishStatus_({ _lpStatus: 'draft' }), 'draft');
assert.strictEqual(pb.landingIsVisible_({ aboutEvent: 'live' }, ''), true);
assert.strictEqual(pb.landingIsVisible_({ _lpStatus: 'draft', _lpPreviewToken: 'tok' }, ''), false);
assert.strictEqual(pb.landingIsVisible_({ _lpStatus: 'draft', _lpPreviewToken: 'tok' }, 'nope'), false);
assert.strictEqual(pb.landingIsVisible_({ _lpStatus: 'draft', _lpPreviewToken: 'tok' }, 'tok'), true);
assert.ok(/still a draft/i.test(pb.draftLandingGateHtml_()));

// --- Structured render vs Doc fallback ---
var doc = {
  about: 'FROM DOC',
  hostBio: 'HOST DOC',
  moderatorBio: 'MOD DOC',
  sponsorDescription: 'SPONSOR DOC',
  sponsorDescriptions: { 'Old Co': 'from the doc' }
};
var jsonOnly = { aboutEvent: 'FROM JSON', aboutHost: 'HOST JSON', aboutSponsor: 'SPONSOR JSON', aboutSponsors: { 'New Co': 'from json' } };
var fallback = pb.resolveLandingCopy_(jsonOnly, doc, 'a');
assert.strictEqual(fallback.source, 'doc');
assert.strictEqual(fallback.aboutEvent, 'FROM DOC');
assert.strictEqual(fallback.aboutHost, 'HOST DOC');
assert.strictEqual(fallback.sponsorDescriptions['Old Co'], 'from the doc');

var noDoc = pb.resolveLandingCopy_(jsonOnly, null, 'a');
assert.strictEqual(noDoc.source, 'content');
assert.strictEqual(noDoc.aboutEvent, 'FROM JSON');

var structured = Object.assign({ _lpSource: 'structured' }, jsonOnly);
var direct = pb.resolveLandingCopy_(structured, doc, 'a');
assert.strictEqual(direct.source, 'structured');
assert.strictEqual(direct.aboutEvent, 'FROM JSON');
assert.strictEqual(direct.aboutHost, 'HOST JSON');
assert.strictEqual(direct.sponsorDescription, 'SPONSOR JSON');
assert.strictEqual(direct.sponsorDescriptions['New Co'], 'from json');
assert.strictEqual(direct.sponsorDescriptions['Old Co'], undefined);

var variantB = pb.resolveLandingCopy_(Object.assign({ landingB: { aboutEvent: 'VARIANT B' } }, structured), doc, 'b');
assert.strictEqual(variantB.source, 'structured');
assert.strictEqual(variantB.aboutEvent, 'VARIANT B');

var variantBDoc = pb.resolveLandingCopy_(structured, doc, 'b');
assert.strictEqual(variantBDoc.source, 'doc');
assert.strictEqual(variantBDoc.aboutEvent, 'FROM DOC');

// --- Safe clone ---
var cloned = pb.sanitizeClonedEventContent_({
  aboutEvent: 'Join Peec.ai in NYC on March 21, 2026. Details: https://docs.google.com/document/d/abc123/edit',
  aboutSponsor: 'Peec AI hosts this dinner in New York.',
  aboutHost: 'A full-funnel operator, not the sponsor Funnel.',
  ctaLabel: 'Request a Seat',
  _internalNote: 'keep this note',
  _landingDocUrl_a: 'https://docs.google.com/document/d/OLDDOC/edit',
  _emailDocUrl: 'https://docs.google.com/document/d/EMAIL/edit',
  _rsvpFormEditUrl: 'https://docs.google.com/forms/d/FORM/edit',
  _postSurveyResponseSheetId: 'sheet-id-should-go',
  emails: {
    invite1: {
      body: 'Folder https://drive.google.com/drive/folders/FOLDER and sheet https://docs.google.com/spreadsheets/d/SHEET/edit'
    }
  }
}, {
  sponsors: ['Peec.ai', 'Funnel'],
  cities: ['NYC'],
  dates: ['March 21, 2026', '2026-03-21'],
  phrases: ['Peec AI NYC Dinner']
}, 'newtoken');

var flat = JSON.stringify(cloned);
assert.strictEqual(cloned._landingDocUrl_a, undefined);
assert.strictEqual(cloned._emailDocUrl, undefined);
assert.strictEqual(cloned._rsvpFormEditUrl, undefined);
assert.strictEqual(cloned._postSurveyResponseSheetId, undefined);
assert.strictEqual(cloned._internalNote, 'keep this note');
assert.strictEqual(cloned.ctaLabel, 'Request a Seat');
assert.strictEqual(cloned._lpSource, 'structured');
assert.strictEqual(cloned._lpStatus, 'draft');
assert.strictEqual(cloned._lpPreviewToken, 'newtoken');
assert.ok(!/peec/i.test(flat), flat);
assert.ok(!/docs\.google\.com|drive\.google\.com|forms\.google\.com/i.test(flat), flat);
assert.ok(!/\bNYC\b|\bNew York\b/.test(flat), flat);
assert.ok(!/March 21/.test(flat), flat);
assert.ok(/full-funnel/.test(cloned.aboutHost), cloned.aboutHost);
assert.ok(!/(^|[^A-Za-z0-9-])Funnel(?=[^A-Za-z0-9-]|$)/.test(cloned.aboutHost), cloned.aboutHost);

// --- Format presets ---
var presets = pb.listEventFormatPresets_();
['Dinner', 'Roundtable', 'Happy Hour', 'Suite Night', 'Summit'].forEach(function (id) {
  assert.ok(presets.some(function (p) { return p.id === id; }), id);
});
var dinner = pb.buildPresetLandingDraft_('Dinner', { eventType: 'Dinner' }, 'preset-token');
assert.strictEqual(dinner._lpSource, 'structured');
assert.strictEqual(dinner._lpStatus, 'draft');
assert.strictEqual(dinner._lpPreviewToken, 'preset-token');
assert.strictEqual(dinner.ctaLabel, 'Request a Seat');
assert.ok(dinner.aboutEvent.length > 40);
assert.strictEqual(dinner._landingDocUrl_a, undefined);
var suite = pb.buildPresetLandingDraft_('Suite Night', {}, 'suite-token');
assert.strictEqual(suite._lpStatus, 'draft');
assert.ok(/suite night/i.test(suite.aboutEvent));

// --- Sponsor-free events ---
assert.deepStrictEqual(pb.realSponsorNames_(''), []);
assert.deepStrictEqual(pb.realSponsorNames_('None'), []);
assert.deepStrictEqual(pb.realSponsorNames_('TBD'), []);
assert.deepStrictEqual(pb.realSponsorNames_('Storm King'), []);
assert.deepStrictEqual(pb.realSponsorNames_('TBD, Acme'), ['Acme']);
assert.strictEqual(pb.eventHasSponsors_('None'), false);
assert.strictEqual(pb.eventHasSponsors_('Acme & Focus'), true);
assert.strictEqual(pb.hostSponsorCredit_({ sponsors: '', host: '' }), '');
assert.strictEqual(pb.hostSponsorCredit_({ sponsors: 'TBD', host: 'Storm King' }), '');
assert.strictEqual(pb.hostSponsorCredit_({ sponsors: 'None', host: 'Ada Lovelace' }), 'Hosted by Ada Lovelace');
assert.strictEqual(pb.hostSponsorCredit_({ sponsors: 'Acme', host: 'Ada Lovelace' }), 'Sponsored by Acme and Co-hosted by Ada Lovelace');
assert.strictEqual(pb.lpCreditClauses_({ sponsors: '', host: 'Storm King', moderator: '' }), '');
assert.strictEqual(pb.cleanCreditLine_('Hosted by Storm King & '), '');
assert.strictEqual(pb.cleanCreditLine_('Presented by '), '');
assert.strictEqual(pb.cleanCreditLine_('Sponsored by TBD'), '');
assert.strictEqual(pb.cleanCreditLine_('Hosted by Ada Lovelace'), 'Hosted by Ada Lovelace');
assert.deepStrictEqual(pb.sponsorSetupMismatches_('', 'Brief', 'Storm King hosts.'), []);
assert.deepStrictEqual(pb.sponsorSetupMismatches_('None', 'Brief', ''), []);
assert.deepStrictEqual(pb.sponsorSetupMismatches_('TBD', '3/21 Dinner', 'No partner yet.'), []);
assert.strictEqual(pb.sponsorSetupMismatches_('Acme', 'Acme dinner', '').length, 0);
assert.strictEqual(pb.sponsorSetupMismatches_('Acme', 'Untitled', 'no partner named').length, 1);

var unknownTheme = qa.evaluateEventQa_(baseEvent({
  eventName: 'cabana-preview',
  slug: 'cabana-preview'
}), qaContext({
  slugOwners: { 'cabana-preview': [2] },
  eventContentMap: {
    'cabana-preview': { content: { themePreset: 'neon-rave', aboutEvent: 'Poolside welcome.' }, lastUpdated: null }
  }
}), false);
assert.ok(findings(unknownTheme, 'theme').some(function (f) { return /allowlist/.test(f.message); }));

var cabanaTheme = qa.evaluateEventQa_(baseEvent({
  eventName: 'cabana-ok',
  slug: 'cabana-ok'
}), qaContext({
  slugOwners: { 'cabana-ok': [2] },
  eventContentMap: {
    'cabana-ok': { content: { themePreset: 'cabana-pool-party', aboutEvent: 'Poolside welcome.', heroImageUrl: 'https://example.com/cabana.jpg' }, lastUpdated: null }
  }
}), false);
assert.strictEqual(findings(cabanaTheme, 'theme').length, 0, JSON.stringify(findings(cabanaTheme, 'theme')));

var sponsorless = qa.evaluateEventQa_(baseEvent({
  sponsors: '',
  eventName: 'sk-nyc-dinner',
  slug: 'sk-nyc-dinner',
  driveFolderId: 'own-folder'
}), qaContext({
  slugOwners: { 'sk-nyc-dinner': [2] },
  allSponsors: { funnel: 'Funnel' },
  allCities: { 'new york': 'New York', boston: 'Boston' },
  eventContentMap: {
    'sk-nyc-dinner': { content: { aboutEvent: 'Storm King is hosting this dinner in New York.' }, lastUpdated: null }
  }
}), false);
assert.strictEqual(findings(sponsorless, 'leftover_copy').length, 0, JSON.stringify(sponsorless.findings));

var presetBare = pb.buildPresetLandingDraft_('Dinner', { sponsors: '', eventType: 'Dinner' }, 'tok');
assert.strictEqual(pb.eventHasSponsors_(presetBare.aboutSponsor || ''), false);
assert.ok(!/sponsored by|presented by/i.test(presetBare.aboutEvent));

// --- Cache keys and invalidation ---
assert.strictEqual(perf.perfValueFitsCache_('x'.repeat(100)), true);
assert.strictEqual(perf.perfValueFitsCache_('x'.repeat(perf.PERF_CACHE_MAX_CHARS_)), false);
assert.strictEqual(perf.perfValueFitsCache_(''), false);
var keyA = perf.eventContentCacheKey_('NYC Dinner', '111');
var keyB = perf.eventContentCacheKey_('NYC Dinner', '222');
assert.notStrictEqual(keyA, keyB);
assert.strictEqual(perf.cacheKeyStaleForGeneration_(keyA, '222'), true);
assert.strictEqual(perf.cacheKeyStaleForGeneration_(keyA, '111'), false);
assert.notStrictEqual(perf.rsvpQuestionsCacheKey_('NYC Dinner', '111'), perf.rsvpQuestionsCacheKey_('NYC Dinner', '222'));
assert.strictEqual(pb.landingReadsDriveDoc_({ _lpSource: 'structured', aboutEvent: 'Hi' }, 'a'), false);
assert.strictEqual(pb.landingReadsDriveDoc_({ aboutEvent: 'Hi' }, 'a'), true);
assert.strictEqual(pb.landingReadsDriveDoc_({ _lpSource: 'structured' }, 'b'), true);
assert.strictEqual(pb.landingReadsDriveDoc_({ _lpSource: 'structured', landingB: { aboutEvent: 'B' } }, 'b'), false);

console.log('page-builder tests passed');

/**
 * PageBuilder.gs — Event wizard, safe clone, structured landing render,
 * and Draft / Published gating.
 *
 * Pure helpers at the top have no Apps Script dependencies so they can be
 * unit-tested under Node. The functions below them call the existing
 * addNewEvent / createEventFolder_ / createEventBriefingDoc_ /
 * validateEventSetupBeforeGenerate_ / getLandingData_ path.
 *
 * Render rule:
 *   Event Content with `_lpSource: "structured"` is what the public page
 *   renders. Events that have never saved structured fields keep the
 *   previous behavior: `_landingDocUrl_a` (or `_b`) wins, then JSON.
 * Publish rule:
 *   Missing `_lpStatus` means Published, so every event that is live today
 *   stays live. Only an explicit "draft" is hidden, and only from visitors
 *   who do not have that event's preview token.
 */

var PB_CITY_ALIASES_ = {
  'nyc': ['new york', 'new york city'],
  'ny': ['new york', 'new york city', 'nyc'],
  'new york': ['nyc', 'new york city', 'ny'],
  'new york city': ['nyc', 'new york', 'ny'],
  'sf': ['san francisco'],
  'san francisco': ['sf'],
  'la': ['los angeles'],
  'los angeles': ['la'],
  'vegas': ['las vegas'],
  'las vegas': ['vegas']
};

var EVENT_FORMAT_PRESETS_ = [
  {
    id: 'Dinner',
    label: 'Dinner',
    eventType: 'Dinner',
    target: 15,
    goal: 20,
    ctaTension: 'Small group by design',
    aboutEvent: 'A private dinner for senior leaders working through one shared question.\n\nThe room stays small on purpose. The evening is for what is changing in the work, and for what peers at the table have already tried.'
  },
  {
    id: 'Roundtable',
    label: 'Roundtable',
    eventType: 'Roundtable',
    target: 15,
    goal: 20,
    ctaTension: 'Curated peer group',
    aboutEvent: 'A virtual roundtable for senior leaders who want a working conversation, not a webinar.\n\nThe hour is for comparing what is actually happening inside teams right now, and for leaving with one next step worth trying.'
  },
  {
    id: 'Happy Hour',
    label: 'Happy Hour',
    eventType: 'Happy Hour',
    target: 25,
    goal: 35,
    ctaTension: 'Come as you are',
    aboutEvent: 'An evening for senior leaders to meet peers in the city without a formal agenda.\n\nThe room is a mix of operators in the middle of the same kinds of decisions. Stay for as long as the conversation is useful.'
  },
  {
    id: 'Suite Night',
    label: 'Suite Night',
    eventType: 'Suite Night',
    target: 20,
    goal: 30,
    ctaTension: 'A room built for conversation',
    aboutEvent: 'A suite night for senior leaders who want the game as the backdrop and the conversation as the point.\n\nThe guest list stays tight. Expect operators comparing notes between plays, not a program to sit through.'
  },
  {
    id: 'Summit',
    label: 'Summit',
    eventType: 'Summit',
    target: 100,
    goal: 125,
    ctaTension: 'A day with peers',
    aboutEvent: 'A summit for senior leaders who want a full day with peers working on the same problems.\n\nSessions stay practical. The value is the room: people who have already made the calls everyone else is still debating.'
  }
];

function listEventFormatPresets_() {
  var out = [];
  for (var i = 0; i < EVENT_FORMAT_PRESETS_.length; i++) {
    var p = EVENT_FORMAT_PRESETS_[i];
    out.push({
      id: p.id,
      label: p.label,
      eventType: p.eventType,
      target: p.target,
      goal: p.goal,
      ctaTension: p.ctaTension
    });
  }
  return out;
}

function getEventFormatPreset_(id) {
  var key = String(id || '').trim().toLowerCase();
  for (var i = 0; i < EVENT_FORMAT_PRESETS_.length; i++) {
    var p = EVENT_FORMAT_PRESETS_[i];
    if (p.id.toLowerCase() === key || p.eventType.toLowerCase() === key) return p;
  }
  return null;
}

function buildPresetLandingDraft_(presetId, eventFields, token) {
  var fields = eventFields || {};
  var preset = getEventFormatPreset_(presetId) || getEventFormatPreset_(fields.eventType);
  var about = preset ? preset.aboutEvent : (
    'A Storm King Exec Network ' + (fields.eventType || 'event') + ' for senior leaders.\n\nAdd the stakes, who the room is for, and what the group will work through.'
  );
  var draft = {
    aboutEvent: about,
    aboutHost: '',
    aboutModerator: '',
    aboutSponsor: '',
    aboutSponsors: {},
    ctaLabel: 'Request a Seat',
    ctaTension: preset ? preset.ctaTension : 'Small group by design',
    _lpSource: 'structured',
    _lpStatus: 'draft'
  };
  if (token) draft._lpPreviewToken = String(token);
  return draft;
}

var SPONSOR_PLACEHOLDER_RE_ = /^(tbd|tba|tbc|none|n\/?a|pending|-+|—|storm king|storm king consulting|storm king exec network|sken)$/i;

/** Real sponsor names only. Empty, "None", "TBD", and a bare "Storm King" are not sponsors. */
function realSponsorNames_(raw) {
  if (raw === null || raw === undefined) return [];
  var parts = String(raw).split(/\s*[,|]\s*|\s+&\s+/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var name = String(parts[i] || '').trim();
    if (!name || SPONSOR_PLACEHOLDER_RE_.test(name)) continue;
    out.push(name);
  }
  return out;
}

function eventHasSponsors_(raw) {
  return realSponsorNames_(raw).length > 0;
}

function displaySponsorJoin_(raw) {
  var names = realSponsorNames_(raw);
  if (!names.length) return '';
  return names.join(' & ');
}

/** A named member-host. "Storm King" alone is the network, not a co-host credit. */
function namedHost_(host) {
  var h = String(host || '').trim();
  if (!h || SPONSOR_PLACEHOLDER_RE_.test(h)) return '';
  return h;
}

/**
 * Public credit line. No sponsor and no named host returns '' so the page
 * omits the line instead of printing "Sponsored by TBD" or "Hosted by Storm King &".
 */
function hostSponsorCredit_(event) {
  var host = namedHost_(event && event.host);
  var sponsor = displaySponsorJoin_(event && event.sponsors);
  if (host && sponsor) return 'Sponsored by ' + sponsor + ' and Co-hosted by ' + host;
  if (host) return 'Hosted by ' + host;
  if (sponsor) return 'Sponsored by ' + sponsor;
  return '';
}

function lpCreditClauses_(event) {
  var host = namedHost_(event && event.host);
  var sponsor = displaySponsorJoin_(event && event.sponsors);
  var moderator = String(event && event.moderator || '').trim();
  var parts = [];
  if (sponsor) parts.push('Sponsored by ' + sponsor);
  if (host) parts.push((sponsor ? 'Co-hosted by ' : 'Hosted by ') + host);
  if (moderator) parts.push('Moderated by ' + moderator);
  return cleanCreditLine_(parts.join(' · '));
}

/** Drop a broken or placeholder credit ("Presented by", "Hosted by Storm King &"). */
function cleanCreditLine_(line) {
  var s = String(line || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s.replace(/(?:\s*[&·|]\s*)+$/g, '').trim();
  if (/^(sponsored by|presented by|hosted by|co-hosted by)(\s*[:\-]\s*)?(\s+(tbd|tba|none|n\/a|storm king))?\s*$/i.test(s)) return '';
  if (/^hosted by storm king(\s+consulting)?$/i.test(s)) return '';
  if (/^(sponsored by|presented by|hosted by|co-hosted by)\s+(&|and)?\s*$/i.test(s)) return '';
  return s;
}

/**
 * Pre-flight sponsor check. Intentionally sponsorless events pass.
 * Returns mismatch strings (empty when the brief is fine).
 */
function sponsorSetupMismatches_(sponsors, title, briefingText) {
  var names = realSponsorNames_(sponsors);
  if (!names.length) return [];
  var haystack = (String(title || '') + ' ' + String(briefingText || '')).toLowerCase();
  var found = false;
  for (var i = 0; i < names.length; i++) {
    var tok = names[i].toLowerCase();
    if (tok.length >= 2 && haystack.indexOf(tok) !== -1) { found = true; break; }
  }
  if (found) return [];
  return ['Briefing does not mention event sponsor(s): ' + names.join(', ') + '.'];
}

/**
 * True when the public landing render still has to open the Google Doc.
 * Structured Event Content (and a saved variant B) stays off DriveApp.
 */
function landingReadsDriveDoc_(content, variant) {
  variant = (variant === 'b') ? 'b' : 'a';
  if (!landingUsesStructured_(content)) return true;
  if (variant === 'b' && !(content && content.landingB)) return true;
  return false;
}

function landingUsesStructured_(content) {
  return !!(content && String(content._lpSource || '').toLowerCase() === 'structured');
}

function landingPublishStatus_(content) {
  var s = String(content && content._lpStatus || '').trim().toLowerCase();
  return s === 'draft' ? 'draft' : 'published';
}

function landingIsVisible_(content, previewParam) {
  if (landingPublishStatus_(content) !== 'draft') return true;
  var token = content && content._lpPreviewToken;
  if (!token) return false;
  return String(previewParam || '') === String(token);
}

function draftLandingGateHtml_() {
  return '<div style="font-family:Georgia,serif;text-align:center;padding:80px 20px">' +
    '<h1 style="color:#244d48">This page is still a draft</h1>' +
    '<p style="color:#3d5c57">It is not on the public link yet. Open the preview link from the landing page editor to review it.</p></div>';
}

/**
 * Pick the copy the public page should render.
 * Structured Event Content wins when `_lpSource` is "structured".
 * Otherwise the Google Doc wins when it has a section, then JSON.
 * Variant B keeps its own `landingB` object once that variant is saved;
 * until then a B doc still supplies B, so existing A/B tests are unchanged.
 */
function resolveLandingCopy_(content, docContent, variant) {
  content = content || {};
  variant = (variant === 'b') ? 'b' : 'a';
  var doc = docContent || null;

  function fromDocOrJson_(source) {
    var docMap = doc && doc.sponsorDescriptions;
    var hasDocMap = !!(docMap && Object.keys(docMap).length);
    return {
      source: source,
      aboutEvent: (doc && doc.about) || content.aboutEvent || '',
      aboutHost: (doc && doc.hostBio) || content.aboutHost || '',
      aboutModerator: (doc && doc.moderatorBio) || content.aboutModerator || '',
      aboutSponsor: content.aboutSponsor || '',
      sponsorDescription: (doc && doc.sponsorDescription) || content.aboutSponsor || '',
      sponsorDescriptions: hasDocMap ? docMap : (content.aboutSponsors || {})
    };
  }

  if (!landingUsesStructured_(content)) {
    return fromDocOrJson_(doc ? 'doc' : 'content');
  }

  if (variant === 'b' && content.landingB && typeof content.landingB === 'object') {
    var b = content.landingB;
    return {
      source: 'structured',
      aboutEvent: b.aboutEvent || '',
      aboutHost: b.aboutHost || '',
      aboutModerator: b.aboutModerator || '',
      aboutSponsor: b.aboutSponsor || '',
      sponsorDescription: b.sponsorDescription || b.aboutSponsor || '',
      sponsorDescriptions: b.aboutSponsors || {}
    };
  }

  if (variant === 'b' && doc && (doc.about || doc.hostBio || doc.moderatorBio || doc.sponsorDescription ||
      (doc.sponsorDescriptions && Object.keys(doc.sponsorDescriptions).length))) {
    return fromDocOrJson_('doc');
  }

  var map = content.aboutSponsors || content.sponsorDescriptions || {};
  return {
    source: 'structured',
    aboutEvent: content.aboutEvent || '',
    aboutHost: content.aboutHost || '',
    aboutModerator: content.aboutModerator || '',
    aboutSponsor: content.aboutSponsor || '',
    sponsorDescription: content.sponsorDescription || content.aboutSponsor || '',
    sponsorDescriptions: map
  };
}

function pbEscapeRegex_(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pbReplaceBounded_(text, phrase, replacement) {
  var raw = String(phrase || '').trim();
  if (!raw) return text;
  var body = pbEscapeRegex_(raw).replace(/\\?\s+/g, '\\s+');
  var re = new RegExp('(^|[^A-Za-z0-9\\-])(' + body + ')(?=[^A-Za-z0-9\\-]|$)', 'gi');
  return String(text).replace(re, function(_m, pre) { return pre + replacement; });
}

function pbSponsorForms_(name) {
  var raw = String(name || '').trim();
  if (raw.length < 2) return [];
  var forms = [raw];
  var spaced = raw.replace(/[.\-]+/g, ' ').replace(/\s+/g, ' ').trim();
  var dotted = raw.replace(/\s+/g, '.');
  var undotted = raw.replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  [spaced, dotted, undotted].forEach(function(form) {
    if (form && forms.indexOf(form) === -1) forms.push(form);
  });
  forms.sort(function(a, b) { return b.length - a.length; });
  return forms;
}

function expandCityScrubList_(cities) {
  var out = [];
  var seen = {};
  function add(value) {
    var text = String(value || '').trim();
    if (!text) return;
    var key = text.toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    out.push(text);
  }
  (cities || []).forEach(function(city) {
    add(city);
    var aliases = PB_CITY_ALIASES_[String(city || '').trim().toLowerCase()] || [];
    for (var i = 0; i < aliases.length; i++) add(aliases[i]);
  });
  out.sort(function(a, b) { return b.length - a.length; });
  return out;
}

function isGoogleFileUrl_(value) {
  return /https?:\/\/(?:[\w-]+\.)?(?:docs|drive|sheets|forms|script)\.google\.com\/\S+/i.test(String(value || ''));
}

function isCloneLinkKey_(key) {
  if (key === '_lpSource' || key === '_lpStatus' || key === '_lpPreviewToken') return false;
  return /url|sheetid|formid|docid|folderid|fileid/i.test(String(key || ''));
}

function dropCloneLinkKeys_(val) {
  if (Array.isArray(val)) {
    var arr = [];
    for (var i = 0; i < val.length; i++) arr.push(dropCloneLinkKeys_(val[i]));
    return arr;
  }
  if (!val || typeof val !== 'object') return val;
  var out = {};
  var keys = Object.keys(val);
  for (var k = 0; k < keys.length; k++) {
    var key = keys[k];
    if (isCloneLinkKey_(key)) continue;
    var child = val[key];
    if (typeof child === 'string' && isGoogleFileUrl_(child.trim()) && /\s/.test(child) === false) continue;
    out[key] = dropCloneLinkKeys_(child);
  }
  return out;
}

function scrubEventText_(text, scrub) {
  var out = String(text || '');
  out = out.replace(/https?:\/\/(?:[\w-]+\.)?(?:docs|drive|sheets|forms|script)\.google\.com\/[^\s)>"']+/gi, '');
  var phrases = ((scrub && scrub.phrases) || []).slice().sort(function(a, b) { return String(b).length - String(a).length; });
  for (var p = 0; p < phrases.length; p++) {
    if (String(phrases[p] || '').trim().length < 4) continue;
    out = pbReplaceBounded_(out, phrases[p], '');
  }
  var sponsors = (scrub && scrub.sponsors) || [];
  for (var s = 0; s < sponsors.length; s++) {
    var forms = pbSponsorForms_(sponsors[s]);
    for (var f = 0; f < forms.length; f++) out = pbReplaceBounded_(out, forms[f], '[Sponsor]');
  }
  var cities = expandCityScrubList_((scrub && scrub.cities) || []);
  for (var c = 0; c < cities.length; c++) out = pbReplaceBounded_(out, cities[c], '[City]');
  var dates = ((scrub && scrub.dates) || []).slice().sort(function(a, b) { return String(b).length - String(a).length; });
  for (var d = 0; d < dates.length; d++) {
    if (String(dates[d] || '').trim()) out = out.split(dates[d]).join('[Date]');
  }
  out = out.replace(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b/gi, '[Date]');
  out = out.replace(/\b\d{4}-\d{2}-\d{2}\b/g, '[Date]');
  out = out.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return out;
}

function scrubCloneValue_(val, scrub) {
  if (typeof val === 'string') return scrubEventText_(val, scrub);
  if (Array.isArray(val)) {
    var arr = [];
    for (var i = 0; i < val.length; i++) arr.push(scrubCloneValue_(val[i], scrub));
    return arr;
  }
  if (val && typeof val === 'object') {
    var out = {};
    var keys = Object.keys(val);
    for (var k = 0; k < keys.length; k++) out[keys[k]] = scrubCloneValue_(val[keys[k]], scrub);
    return out;
  }
  return val;
}

/**
 * Copy an event's content JSON without another event's sponsors, dates,
 * cities, or Drive / Doc / Sheet / Form URLs. Link keys are removed.
 * Other keys, including non-link `_` keys the caller still needs, stay.
 */
function sanitizeClonedEventContent_(content, scrub, token) {
  var clone = {};
  try { clone = content ? JSON.parse(JSON.stringify(content)) : {}; } catch (e) { clone = {}; }
  clone = dropCloneLinkKeys_(clone);
  clone = scrubCloneValue_(clone, scrub || {});
  delete clone._lpPreviewToken;
  clone._lpSource = 'structured';
  clone._lpStatus = 'draft';
  if (token) clone._lpPreviewToken = String(token);
  return clone;
}

function absorbDocIntoBucket_(bucket, docContent) {
  bucket = bucket || {};
  if (!docContent) return bucket;
  // The doc is what the page shows until the first structured save, so it
  // wins over older generated JSON for every section it actually has.
  if (docContent.about) bucket.aboutEvent = docContent.about;
  if (docContent.hostBio) bucket.aboutHost = docContent.hostBio;
  if (docContent.moderatorBio) bucket.aboutModerator = docContent.moderatorBio;
  if (docContent.sponsorDescription) bucket.aboutSponsor = docContent.sponsorDescription;
  if (docContent.sponsorDescriptions && Object.keys(docContent.sponsorDescriptions).length) {
    bucket.aboutSponsors = docContent.sponsorDescriptions;
  }
  return bucket;
}

function absorbDocIntoContent_(content, docContent) {
  if (!content || !docContent || String(content._lpSource || '').toLowerCase() === 'structured') return content;
  absorbDocIntoBucket_(content, docContent);
  return content;
}

function lpDocsForSave_(event, variant) {
  var out = { activeId: '', active: null, variantA: null };
  if (!event || typeof getLpConfigFields_ !== 'function' || typeof readLandingDocContent_ !== 'function') return out;
  var lpFields = getLpConfigFields_(event.row) || {};
  var docIdA = lpFields.lpDocIdA || '';
  var docIdB = lpFields.lpDocIdB || '';
  out.activeId = (variant === 'b' && docIdB) ? docIdB : docIdA;
  function read(id) {
    if (!id) return null;
    try { return readLandingDocContent_(id); } catch (e) { return null; }
  }
  out.variantA = read(docIdA);
  out.active = read(out.activeId);
  return out;
}

// =========================================================================
// Apps Script entry points
// =========================================================================

function pbPreviewToken_() {
  try {
    return Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  } catch (e) {
    return 'pv' + Math.floor(Math.random() * 1e12).toString(16);
  }
}

function saveStructuredLandingPatch_(eventName, variant, patch, docContent, docContentA) {
  var content = (typeof getEventContent_ === 'function' ? getEventContent_(eventName) : null) || {};
  variant = (variant === 'b') ? 'b' : 'a';
  if (String(content._lpSource || '').toLowerCase() !== 'structured') {
    absorbDocIntoContent_(content, variant === 'a' ? docContent : docContentA);
    if (variant === 'b' && docContent) content.landingB = absorbDocIntoBucket_(content.landingB || {}, docContent);
  }
  patch = patch || {};
  if (variant === 'b') {
    content.landingB = content.landingB && typeof content.landingB === 'object' ? content.landingB : {};
    var bKeys = Object.keys(patch);
    for (var b = 0; b < bKeys.length; b++) {
      if (bKeys[b] === 'aboutSponsors' && patch.aboutSponsors && typeof patch.aboutSponsors === 'object') {
        content.landingB.aboutSponsors = content.landingB.aboutSponsors || {};
        var bSponsors = Object.keys(patch.aboutSponsors);
        for (var bs = 0; bs < bSponsors.length; bs++) content.landingB.aboutSponsors[bSponsors[bs]] = patch.aboutSponsors[bSponsors[bs]];
      } else {
        content.landingB[bKeys[b]] = patch[bKeys[b]];
      }
    }
  } else {
    var keys = Object.keys(patch);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === 'aboutSponsors' && patch.aboutSponsors && typeof patch.aboutSponsors === 'object') {
        content.aboutSponsors = content.aboutSponsors || {};
        var sponsors = Object.keys(patch.aboutSponsors);
        for (var s = 0; s < sponsors.length; s++) content.aboutSponsors[sponsors[s]] = patch.aboutSponsors[sponsors[s]];
      } else {
        content[keys[i]] = patch[keys[i]];
      }
    }
  }
  content._lpSource = 'structured';
  if (!content._lpStatus) content._lpStatus = 'published';
  if (!content._lpPreviewToken) content._lpPreviewToken = pbPreviewToken_();
  saveEventContent_(eventName, content);
  return content;
}

function landingUrlsFor_(eventName, variant, content, event) {
  var webApp = (typeof CONFIG !== 'undefined' && CONFIG.WEB_APP_URL) ? CONFIG.WEB_APP_URL : '';
  var slug = '';
  if (event && typeof canonicalEventSlug_ === 'function') slug = canonicalEventSlug_(event);
  if (!slug && typeof generateEventSlug_ === 'function') slug = generateEventSlug_(eventName);
  if (!slug) slug = String(eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
  var publicUrl = webApp + '?view=landing&event=' + slug + (variant === 'b' ? '&v=b' : '');
  var token = content && content._lpPreviewToken;
  return {
    publicUrl: publicUrl,
    previewUrl: publicUrl + (token ? ('&preview=' + token) : '')
  };
}

/**
 * One flow: Config row, Drive folder, starter brief, and a structured
 * landing draft. Preset fills the draft from a format. Clone copies layout
 * only after sanitizeClonedEventContent_ strips the previous event.
 */
function createEventWithWizard(eventData) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  if (!eventData || !eventData.eventName || !eventData.eventDate) {
    return { success: false, error: 'Event Name and Event Date are required.' };
  }

  var mode = String(eventData.wizardMode || 'blank');
  if (mode !== 'preset' && mode !== 'clone') mode = 'blank';
  var preset = mode === 'preset' ? getEventFormatPreset_(eventData.presetId || eventData.eventType) : null;
  var source = null;
  var sourceContent = {};
  var scrub = { sponsors: [], cities: [], dates: [], phrases: [] };

  if (mode === 'clone') {
    if (eventData.cloneFromRow && typeof getEventByRow_ === 'function') source = getEventByRow_(eventData.cloneFromRow);
    if (!source && eventData.cloneFromName && typeof getEventByIdLite_ === 'function') source = getEventByIdLite_(eventData.cloneFromName);
    if (!source) return { success: false, error: 'Choose an event to clone.' };
    sourceContent = (typeof getEventContent_ === 'function' ? getEventContent_(source.eventName) : null) || {};
    scrub.sponsors = (typeof splitSponsors_ === 'function') ? splitSponsors_(source.sponsors) : pbSponsorForms_(source.sponsors).slice(0, 1);
    if (source.city) scrub.cities.push(source.city);
    if (source.eventDate) scrub.dates.push(source.eventDate);
    if (typeof formatDatePrefix_ === 'function') {
      var prefix = formatDatePrefix_(source.eventDate);
      if (prefix) scrub.dates.push(prefix);
    }
    if (source.eventName) scrub.phrases.push(source.eventName);
    if (source.externalEventName) scrub.phrases.push(source.externalEventName);
    if (source.venue && source.venue !== 'Virtual') scrub.phrases.push(source.venue);
  }

  var clean = {
    eventName: eventData.eventName,
    eventType: eventData.eventType || (preset ? preset.eventType : ''),
    sponsors: eventData.sponsors || '',
    group: eventData.group || '',
    eventDate: eventData.eventDate,
    targetAttendees: eventData.targetAttendees || (preset ? preset.target : ''),
    rsvpGoal: eventData.rsvpGoal || (preset ? preset.goal : ''),
    eventTopic: eventData.eventTopic || '',
    startTime: eventData.startTime || '',
    endTime: eventData.endTime || '',
    venue: eventData.venue || '',
    isPartner: !!eventData.isPartner,
    city: eventData.city || '',
    externalEventName: eventData.externalEventName || '',
    timezone: eventData.timezone || '',
    isMemberOnly: !!eventData.isMemberOnly,
    host: eventData.host || '',
    publishToWebsite: !!eventData.publishToWebsite,
    skipAutoCopy: mode === 'clone',
    slug: eventData.slug || '',
    legacyAliases: eventData.legacyAliases || ''
  };

  var created = addNewEvent(clean);
  if (!created || !created.success) return created || { success: false, error: 'Could not create the event.' };

  var token = pbPreviewToken_();
  var draft = (mode === 'clone')
    ? sanitizeClonedEventContent_(sourceContent, scrub, token)
    : buildPresetLandingDraft_(preset ? preset.id : clean.eventType, clean, token);
  if (typeof mergeUxFieldsIntoContent_ === 'function') {
    mergeUxFieldsIntoContent_(draft, {
      heroImageUrl: eventData.heroImageUrl || '',
      hideVenueUntilConfirmed: eventData.hideVenueUntilConfirmed,
      showConfirmedBrands: eventData.showConfirmedBrands,
      rsvpMode: eventData.rsvpMode,
      themePreset: eventData.themePreset,
      accentColor: eventData.accentColor,
      surfaceColor: eventData.surfaceColor,
      eyebrowBadge: eventData.eyebrowBadge,
      ctaLabel: eventData.ctaLabel,
      vibeNote: eventData.vibeNote
    });
  }
  saveEventContent_(clean.eventName, draft);
  if (eventData.heroImageUrl && created.row && typeof applyBrandCover === 'function' && /^brandcover:/i.test(String(eventData.heroImageUrl))) {
    try { applyBrandCover(created.row, String(eventData.heroImageUrl).replace(/^brandcover:/i, '')); } catch (coverErr) {}
  } else if (eventData.coverUpload && eventData.coverUpload.base64Data && created.row && typeof uploadEventCover === 'function') {
    try { uploadEventCover(created.row, eventData.coverUpload.base64Data, eventData.coverUpload.fileName, eventData.coverUpload.mimeType); } catch (upErr) {}
  }

  try {
    var existingQ = (typeof getRsvpQuestions_ === 'function') ? getRsvpQuestions_(clean.eventName) : [];
    if (!existingQ || !existingQ.length) {
      var questions = (typeof getDefaultQuestionTemplate === 'function')
        ? getDefaultQuestionTemplate(clean.eventTopic, clean.eventType)
        : [];
      if (mode === 'clone' && source && typeof getRsvpQuestions_ === 'function') {
        var srcQs = getRsvpQuestions_(source.eventName) || [];
        if (srcQs.length) {
          questions = [];
          for (var q = 0; q < srcQs.length; q++) {
            var copy = {};
            var qKeys = Object.keys(srcQs[q]);
            for (var qk = 0; qk < qKeys.length; qk++) copy[qKeys[qk]] = srcQs[q][qKeys[qk]];
            if (typeof copy.label === 'string') copy.label = scrubEventText_(copy.label, scrub);
            questions.push(copy);
          }
        }
      }
      if (questions.length && typeof saveRsvpQuestions === 'function') saveRsvpQuestions(clean.eventName, questions);
    }
  } catch (qErr) {
    Logger.log('createEventWithWizard questions: ' + qErr.message);
  }

  var event = (typeof getEventByRow_ === 'function') ? getEventByRow_(created.row) : null;
  var preflight = { mismatches: [], warnings: [] };
  try {
    var briefingText = '';
    if (event && event.briefingDocId && typeof DocumentApp !== 'undefined') {
      try { briefingText = DocumentApp.openById(event.briefingDocId).getBody().getText(); } catch (readErr) { briefingText = ''; }
    }
    if (typeof validateEventSetupBeforeGenerate_ === 'function') {
      preflight = validateEventSetupBeforeGenerate_(event, (event && event.briefingDocId) ? [event.briefingDocId] : [], briefingText);
    }
  } catch (pfErr) {
    preflight.warnings.push(pfErr.message);
  }

  var urls = landingUrlsFor_(clean.eventName, 'a', draft, event);
  var internal = (typeof getInternalBaseUrl === 'function') ? getInternalBaseUrl() : (CONFIG.WEB_APP_URL || '');
  var slug = (event && typeof canonicalEventSlug_ === 'function')
    ? canonicalEventSlug_(event)
    : ((typeof generateEventSlug_ === 'function') ? generateEventSlug_(clean.eventName) : String(clean.eventName).toLowerCase().replace(/[^a-z0-9]/g, '-'));
  return {
    success: true,
    row: created.row,
    copied: created.copied || [],
    wizardMode: mode,
    lpStatus: 'draft',
    lpSource: 'structured',
    editorUrl: internal + '?view=landingeditor&event=' + slug,
    previewUrl: urls.previewUrl,
    publicUrl: urls.publicUrl,
    preflight: preflight
  };
}

function setLandingPublishStatus(eventRow, status) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };
  var want = String(status || '').toLowerCase() === 'draft' ? 'draft' : 'published';
  var content = getEventContent_(event.eventName) || {};
  content._lpStatus = want;
  if (!content._lpPreviewToken) content._lpPreviewToken = pbPreviewToken_();
  saveEventContent_(event.eventName, content);
  try { bustEventsCache_(); } catch (e) {}
  var urls = landingUrlsFor_(event.eventName, 'a', content, event);
  return {
    success: true,
    lpStatus: landingPublishStatus_(content),
    lpPreviewToken: content._lpPreviewToken,
    previewUrl: urls.previewUrl,
    publicUrl: urls.publicUrl
  };
}

function exportLandingPageDoc(eventRow, variant) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  variant = (variant === 'b') ? 'b' : 'a';
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };
  var content = getEventContent_(event.eventName) || {};
  var bucket = (variant === 'b' && content.landingB) ? content.landingB : content;
  var lpFields = (typeof getLpConfigFields_ === 'function') ? (getLpConfigFields_(event.row) || {}) : {};
  var docId = (variant === 'b' && lpFields.lpDocIdB) ? lpFields.lpDocIdB : lpFields.lpDocIdA;
  var created = false;
  if (!docId) {
    if (typeof createLandingDoc_ !== 'function') return { success: false, error: 'Doc export is not available.' };
    var url = createLandingDoc_(event, bucket, variant);
    if (!url) return { success: false, error: 'Could not create a Google Doc. The event needs a Drive folder first.' };
    var match = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
    docId = match ? match[1] : '';
    created = true;
    content[variant === 'b' ? '_landingDocUrl_b' : '_landingDocUrl_a'] = url;
    saveEventContent_(event.eventName, content);
  }
  if (docId && typeof writeLandingDocSection_ === 'function') {
    try { if (bucket.aboutEvent) writeLandingDocSection_(docId, 'About', bucket.aboutEvent); } catch (e1) {}
    try { if (bucket.aboutHost) writeLandingDocSection_(docId, 'Host Bio', bucket.aboutHost); } catch (e2) {}
    try { if (bucket.aboutModerator) writeLandingDocSection_(docId, 'Moderator Bio', bucket.aboutModerator); } catch (e3) {}
    try { if (bucket.aboutSponsor) writeLandingDocSection_(docId, 'Sponsor Description', bucket.aboutSponsor); } catch (e4) {}
    var map = bucket.aboutSponsors || {};
    var names = Object.keys(map);
    for (var i = 0; i < names.length; i++) {
      try { writeLandingDocSection_(docId, 'Sponsor Description: ' + names[i], map[names[i]] || ''); } catch (e5) {}
    }
  }
  try { if (docId && typeof bustLandingDocCache_ === 'function') bustLandingDocCache_(docId); } catch (e6) {}
  return {
    success: !!docId,
    created: created,
    docId: docId || '',
    docUrl: docId ? ('https://docs.google.com/document/d/' + docId + '/edit') : '',
    error: docId ? '' : 'Could not export a Google Doc.'
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    listEventFormatPresets_: listEventFormatPresets_,
    getEventFormatPreset_: getEventFormatPreset_,
    buildPresetLandingDraft_: buildPresetLandingDraft_,
    realSponsorNames_: realSponsorNames_,
    eventHasSponsors_: eventHasSponsors_,
    displaySponsorJoin_: displaySponsorJoin_,
    namedHost_: namedHost_,
    hostSponsorCredit_: hostSponsorCredit_,
    lpCreditClauses_: lpCreditClauses_,
    cleanCreditLine_: cleanCreditLine_,
    sponsorSetupMismatches_: sponsorSetupMismatches_,
    landingReadsDriveDoc_: landingReadsDriveDoc_,
    landingUsesStructured_: landingUsesStructured_,
    landingPublishStatus_: landingPublishStatus_,
    landingIsVisible_: landingIsVisible_,
    draftLandingGateHtml_: draftLandingGateHtml_,
    resolveLandingCopy_: resolveLandingCopy_,
    sanitizeClonedEventContent_: sanitizeClonedEventContent_,
    scrubEventText_: scrubEventText_,
    expandCityScrubList_: expandCityScrubList_
  };
}

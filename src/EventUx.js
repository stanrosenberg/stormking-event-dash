/**
 * EventUx.gs · Cover picker, guest triage, archiving, directory visibility,
 * venue privacy, and per-event theme overrides for Event Dash.
 *
 * Pure helpers at the top have no Apps Script dependencies so they can be
 * unit-tested under Node. Sheet writes are header-matched: new columns are
 * created only when missing, and blank cells on existing rows stay valid.
 */

var EVENT_UX_CONTENT_HEADERS_ = [
  'heroImageUrl',
  'hideVenueUntilConfirmed',
  'rsvpMode',
  'themePreset',
  'accentColor',
  'surfaceColor',
  'eyebrowBadge',
  'ctaLabel',
  'vibeNote',
  'perkChips',
  'timelineStops',
  'inTheRoom',
  'galleryImageUrls',
  'Archived',
  'Hide from Public Directory',
  'showConfirmedBrands'
];

var EVENT_UX_CONFIG_HEADERS_ = ['Archived', 'Hide from Public Directory'];

var COVER_IMAGE_MAX_BYTES_ = 5 * 1024 * 1024;
var COVER_IMAGE_MIME_ = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

var RSVP_MODES_ = {
  open: 'open',
  request: 'request',
  'auto-waitlist': 'auto-waitlist'
};

var THEME_PRESETS_ = {
  classic: {
    id: 'classic',
    label: 'Storm King Classic',
    accentColor: '#225C53',
    surfaceColor: '#F3F4EE',
    heroColor: '#17453F',
    onHero: '#D3E3DF',
    eyebrow: ''
  },
  'flagship-party': {
    id: 'flagship-party',
    label: 'Flagship party',
    accentColor: '#FF4D2E',
    surfaceColor: '#0E0B12',
    heroColor: '#160E1C',
    onHero: '#FFE8D6',
    eyebrow: 'WELCOME PARTY'
  },
  'editorial-dark': {
    id: 'editorial-dark',
    label: 'Editorial dark',
    accentColor: '#C9A227',
    surfaceColor: '#121614',
    heroColor: '#0C100E',
    onHero: '#E8E2D2',
    eyebrow: ''
  },
  'warm-dinner': {
    id: 'warm-dinner',
    label: 'Warm dinner',
    accentColor: '#B85C38',
    surfaceColor: '#F6EFE6',
    heroColor: '#3D2A22',
    onHero: '#F6EFE6',
    eyebrow: ''
  },
  'cabana-pool-party': {
    id: 'cabana-pool-party',
    label: 'Cabana Pool Party',
    accentColor: '#0E7490',
    surfaceColor: '#F0F7FC',
    heroColor: '#0B2D48',
    onHero: '#F0F7FC',
    sandColor: '#E8D7B8',
    cardColor: '#FFFFFF',
    lineColor: '#C5D9E8',
    eyebrow: 'CABANA POOL PARTY'
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    accentColor: '#225C53',
    surfaceColor: '#F3F4EE',
    heroColor: '#17453F',
    onHero: '#D3E3DF',
    eyebrow: ''
  }
};

var BRAND_COVER_LIBRARY_ = [
  { id: 'classic-dinner', label: 'Classic dinner', preset: 'classic', accent: '#225C53', surface: '#17453F', ink: '#F3F4EE' },
  { id: 'flagship-party', label: 'Flagship party', preset: 'flagship-party', accent: '#FF4D2E', surface: '#160E1C', ink: '#FFE8D6' },
  { id: 'editorial-evening', label: 'Editorial evening', preset: 'editorial-dark', accent: '#C9A227', surface: '#0C100E', ink: '#E8E2D2' },
  { id: 'warm-table', label: 'Warm table', preset: 'warm-dinner', accent: '#B85C38', surface: '#3D2A22', ink: '#F6EFE6' },
  { id: 'city-night', label: 'City night', preset: 'editorial-dark', accent: '#7EB6FF', surface: '#101826', ink: '#E8F1FF' },
  { id: 'summit-day', label: 'Summit day', preset: 'classic', accent: '#9CA77E', surface: '#225C53', ink: '#F3F4EE' },
  { id: 'cabana-pool-party', label: 'Cabana Pool Party', preset: 'cabana-pool-party', accent: '#0E7490', surface: '#0B2D48', ink: '#F0F7FC', sand: '#E8D7B8', sky: '#1D6FA5' }
];

function normalizeUxHeader_(name) {
  if (typeof normalizeHeaderName_ === 'function') return normalizeHeaderName_(name);
  return String(name || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function findUxHeaderIndex_(headers, names) {
  if (typeof findConfigHeaderIndex_ === 'function') return findConfigHeaderIndex_(headers, names);
  var want = {};
  (names || []).forEach(function (n) { want[normalizeUxHeader_(n)] = true; });
  var list = headers || [];
  for (var i = 0; i < list.length; i++) {
    if (want[normalizeUxHeader_(list[i])]) return i;
  }
  return -1;
}

function truthyUxFlag_(value) {
  var s = String(value == null ? '' : value).trim().toLowerCase();
  return s === 'yes' || s === 'y' || s === 'true' || s === '1' || s === 'on' || s === 'archived';
}

function isValidHexColor_(value) {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(value || '').trim());
}

function normalizeHexColor_(value) {
  var s = String(value || '').trim();
  if (!isValidHexColor_(s)) return '';
  if (s.length === 4) {
    s = '#' + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2) + s.charAt(3) + s.charAt(3);
  }
  return s.toUpperCase();
}

function normalizeThemePreset_(value) {
  var s = String(value || '').trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (s === 'storm-king-classic' || s === 'stormking' || s === 'default') return 'classic';
  if (s === 'flagship' || s === 'party' || s === 'shoptalk') return 'flagship-party';
  if (s === 'editorial' || s === 'dark') return 'editorial-dark';
  if (s === 'warm' || s === 'dinner') return 'warm-dinner';
  if (s === 'cabana' || s === 'pool' || s === 'pool-party' || s === 'cabana-party' || s === 'cabana-pool') return 'cabana-pool-party';
  if (THEME_PRESETS_[s]) return s;
  return s ? 'custom' : 'classic';
}

function isKnownThemePreset_(value) {
  var raw = String(value || '').trim();
  if (!raw) return true;
  var normalized = normalizeThemePreset_(raw);
  if (normalized === 'custom' && raw.toLowerCase().replace(/[_\s]+/g, '-') !== 'custom') return false;
  return !!THEME_PRESETS_[normalized];
}

function normalizeRsvpMode_(value) {
  var s = String(value || '').trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (s === 'open-rsvp' || s === 'open' || s === '') return 'open';
  if (s === 'request-to-attend' || s === 'request' || s === 'approval') return 'request';
  if (s === 'auto-waitlist-at-capacity' || s === 'auto-waitlist' || s === 'autowaitlist' || s === 'capacity') return 'auto-waitlist';
  return RSVP_MODES_[s] || 'open';
}

function rsvpModeLabel_(mode) {
  var m = normalizeRsvpMode_(mode);
  if (m === 'request') return 'Request to Attend';
  if (m === 'auto-waitlist') return 'Auto-Waitlist at Capacity';
  return 'Open RSVP';
}

function serializeTheme_(content, event) {
  var c = content || {};
  var ev = event || {};
  var preset = normalizeThemePreset_(c.themePreset || ev.themePreset);
  var base = THEME_PRESETS_[preset] || THEME_PRESETS_.classic;
  var accent = normalizeHexColor_(c.accentColor || ev.accentColor) || base.accentColor;
  var surface = normalizeHexColor_(c.surfaceColor || ev.surfaceColor) || base.surfaceColor;
  if (preset !== 'custom') {
    if (!normalizeHexColor_(c.accentColor || ev.accentColor)) accent = base.accentColor;
    if (!normalizeHexColor_(c.surfaceColor || ev.surfaceColor)) surface = base.surfaceColor;
  }
  return {
    preset: preset,
    label: (THEME_PRESETS_[preset] || THEME_PRESETS_.custom).label,
    accentColor: accent,
    surfaceColor: surface,
    heroColor: base.heroColor,
    onHero: base.onHero,
    sandColor: base.sandColor || '',
    cardColor: base.cardColor || '#FFFFFF',
    lineColor: base.lineColor || '',
    eyebrowBadge: String(c.eyebrowBadge || ev.eyebrowBadge || '').trim(),
    ctaLabel: String(c.ctaLabel || ev.ctaLabel || '').trim(),
    vibeNote: String(c.vibeNote || ev.vibeNote || c.ctaTension || '').trim()
  };
}

function validateThemeFields_(fields) {
  var f = fields || {};
  var errors = [];
  if (f.accentColor != null && String(f.accentColor).trim() && !isValidHexColor_(f.accentColor)) {
    errors.push('Accent color must be a hex value like #225C53.');
  }
  if (f.surfaceColor != null && String(f.surfaceColor).trim() && !isValidHexColor_(f.surfaceColor)) {
    errors.push('Surface color must be a hex value like #F3F4EE.');
  }
  if (f.themePreset != null && String(f.themePreset).trim()) {
    var preset = normalizeThemePreset_(f.themePreset);
    if (!isKnownThemePreset_(f.themePreset)) errors.push('Unknown theme preset.');
  }
  return { ok: errors.length === 0, errors: errors };
}

function listThemePresets_() {
  return Object.keys(THEME_PRESETS_).map(function (id) {
    var p = THEME_PRESETS_[id];
    return {
      id: p.id,
      label: p.label,
      accentColor: p.accentColor,
      surfaceColor: p.surfaceColor,
      heroColor: p.heroColor,
      sandColor: p.sandColor || '',
      cardColor: p.cardColor || '#FFFFFF'
    };
  });
}

function listBrandCovers_() {
  return BRAND_COVER_LIBRARY_.map(function (c) {
    return {
      id: c.id,
      label: c.label,
      preset: c.preset,
      previewSvg: brandCoverSvg_(c.id)
    };
  });
}

function getBrandCover_(id) {
  var key = String(id || '').trim().toLowerCase();
  for (var i = 0; i < BRAND_COVER_LIBRARY_.length; i++) {
    if (BRAND_COVER_LIBRARY_[i].id === key) return BRAND_COVER_LIBRARY_[i];
  }
  return null;
}

function brandCoverSvg_(id) {
  var cover = getBrandCover_(id) || BRAND_COVER_LIBRARY_[0];
  var title = String(cover.label || 'Storm King').replace(/[<>&]/g, '');
  var layers = '';
  if (cover.sand || cover.sky) {
    layers =
      '<rect x="0" y="0" width="1200" height="630" fill="' + (cover.sky || cover.accent) + '" opacity="0.28"/>' +
      '<ellipse cx="860" cy="470" rx="420" ry="160" fill="' + cover.accent + '" opacity="0.35"/>' +
      '<rect x="0" y="548" width="1200" height="82" fill="' + (cover.sand || '#E8D7B8') + '" opacity="0.9"/>';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">' +
    '<rect width="1200" height="630" fill="' + cover.surface + '"/>' +
    layers +
    '<rect x="0" y="0" width="18" height="630" fill="' + cover.accent + '"/>' +
    '<circle cx="980" cy="120" r="180" fill="' + cover.accent + '" opacity="0.18"/>' +
    '<circle cx="1080" cy="520" r="140" fill="' + cover.accent + '" opacity="0.12"/>' +
    '<text x="72" y="120" fill="' + (cover.sand || cover.accent) + '" font-family="Georgia, serif" font-size="28" letter-spacing="4">STORM KING</text>' +
    '<text x="72" y="330" fill="' + cover.ink + '" font-family="Georgia, serif" font-size="64">' + title + '</text>' +
    '<text x="72" y="400" fill="' + cover.ink + '" font-family="Helvetica, Arial, sans-serif" font-size="24" opacity="0.8">Exec Network event cover</text>' +
    '</svg>';
}

function brandCoverDataUrl_(id) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(brandCoverSvg_(id));
}

function isBrandCoverUrl_(url) {
  return /^brandcover:/i.test(String(url || '').trim()) || /[?&]view=brandcover\b/i.test(String(url || ''));
}

function brandCoverIdFromUrl_(url) {
  var s = String(url || '').trim();
  var m = s.match(/^brandcover:([a-z0-9-]+)$/i);
  if (m) return m[1].toLowerCase();
  m = s.match(/[?&]preset=([a-z0-9-]+)/i);
  return m ? m[1].toLowerCase() : '';
}

function sniffImageMime_(bytes, declared) {
  var mime = String(declared || '').trim().toLowerCase();
  if (mime === 'image/jpg') mime = 'image/jpeg';
  if (!bytes || !bytes.length) return COVER_IMAGE_MIME_[mime] ? mime : '';
  var b0 = bytes[0] & 255, b1 = bytes[1] & 255, b2 = bytes[2] & 255, b3 = bytes[3] & 255;
  if (b0 === 0xFF && b1 === 0xD8 && b2 === 0xFF) return 'image/jpeg';
  if (b0 === 0x89 && b1 === 0x50 && b2 === 0x4E && b3 === 0x47) return 'image/png';
  if (b0 === 0x47 && b1 === 0x49 && b2 === 0x46) return 'image/gif';
  if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46 && bytes.length > 11 &&
      (bytes[8] & 255) === 0x57 && (bytes[9] & 255) === 0x45 && (bytes[10] & 255) === 0x42 && (bytes[11] & 255) === 0x50) {
    return 'image/webp';
  }
  return COVER_IMAGE_MIME_[mime] ? mime : '';
}

function decodeCoverBase64_(base64Data) {
  var raw = String(base64Data || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!raw) return { ok: false, error: 'Choose an image file to upload.' };
  var bytes;
  try {
    if (typeof Utilities !== 'undefined' && Utilities.base64Decode) {
      bytes = Utilities.base64Decode(raw);
    } else if (typeof Buffer !== 'undefined') {
      bytes = Array.prototype.slice.call(Buffer.from(raw, 'base64'));
    } else {
      return { ok: false, error: 'Could not decode the uploaded image.' };
    }
  } catch (e) {
    return { ok: false, error: 'Could not decode the uploaded image.' };
  }
  return { ok: true, bytes: bytes, raw: raw };
}

function validateCoverUpload_(opts) {
  var o = opts || {};
  var decoded = o.bytes ? { ok: true, bytes: o.bytes } : decodeCoverBase64_(o.base64Data);
  if (!decoded.ok) return decoded;
  var bytes = decoded.bytes || [];
  if (!bytes.length) return { ok: false, error: 'The uploaded file is empty.' };
  if (bytes.length > COVER_IMAGE_MAX_BYTES_) {
    return { ok: false, error: 'Cover images must be 5 MB or smaller.' };
  }
  var mime = sniffImageMime_(bytes, o.mimeType);
  if (!mime || !COVER_IMAGE_MIME_[mime]) {
    return { ok: false, error: 'Cover images must be JPG, PNG, WEBP, or GIF.' };
  }
  return {
    ok: true,
    mimeType: mime,
    extension: COVER_IMAGE_MIME_[mime],
    byteLength: bytes.length,
    bytes: bytes
  };
}

function coverFileName_(eventName, extension) {
  var slug = '';
  if (typeof generateEventSlug_ === 'function') slug = generateEventSlug_(eventName);
  if (!slug) slug = String(eventName || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!slug) slug = 'event';
  var ext = String(extension || 'jpg').replace(/^\./, '').toLowerCase();
  return slug + '-cover.' + ext;
}

function eventIsPastByDate_(eventDate, today) {
  var date = String(eventDate || '').substring(0, 10);
  var day = String(today || '').substring(0, 10);
  if (!date || !day) return false;
  return date < day;
}

function eventIsArchived_(event, content) {
  var ev = event || {};
  var c = content || {};
  if (truthyUxFlag_(ev.archived) || truthyUxFlag_(ev.Archived)) return true;
  if (truthyUxFlag_(c.archived) || truthyUxFlag_(c.Archived)) return true;
  return false;
}

function eventIsHiddenFromDirectory_(event, content) {
  var ev = event || {};
  var c = content || {};
  if (truthyUxFlag_(ev.hiddenFromDirectory) || truthyUxFlag_(ev['Hide from Public Directory'])) return true;
  if (truthyUxFlag_(c.hiddenFromDirectory) || truthyUxFlag_(c['Hide from Public Directory'])) return true;
  return false;
}

function normalizeSetEventHiddenArgs_(row, hidden) {
  if (row && typeof row === 'object' && hidden === undefined) {
    return {
      row: row.row != null ? row.row : row.eventRow,
      hidden: row.hidden != null ? row.hidden : (row.hiddenFromDirectory != null ? row.hiddenFromDirectory : row['Hide from Public Directory'])
    };
  }
  return { row: row, hidden: hidden };
}

function splitUxList_(raw) {
  return String(raw || '')
    .split(/[\n,]+/)
    .map(function (part) { return String(part || '').replace(/\s+/g, ' ').trim(); })
    .filter(Boolean);
}

function parsePerkChips_(raw) {
  var seen = {};
  var out = [];
  splitUxList_(raw).forEach(function (item) {
    var text = item.substring(0, 80);
    var key = text.toLowerCase();
    if (!text || seen[key]) return;
    seen[key] = true;
    out.push(text);
  });
  return out.slice(0, 12);
}

function parseInTheRoom_(raw) {
  return parsePerkChips_(raw);
}

function parseTimelineStops_(raw) {
  var out = [];
  String(raw || '').split(/\n+/).forEach(function (line) {
    var text = String(line || '').trim();
    if (!text) return;
    var sep = text.indexOf('|');
    if (sep < 0) return;
    var time = text.substring(0, sep).replace(/\s+/g, ' ').trim().substring(0, 40);
    var label = text.substring(sep + 1).replace(/\s+/g, ' ').trim().substring(0, 80);
    if (!time || !label) return;
    out.push({ time: time, label: label });
  });
  return out.slice(0, 12);
}

function isPublicHttpUrl_(value) {
  return /^https?:\/\/[^\s]+$/i.test(String(value || '').trim());
}

function parseGalleryImageUrls_(raw) {
  var seen = {};
  var out = [];
  String(raw || '').split(/[\n,]+/).forEach(function (part) {
    var url = String(part || '').trim();
    if (!isPublicHttpUrl_(url)) return;
    var key = url.toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    out.push(url);
  });
  return out.slice(0, 3);
}

function parseHighlights_(content) {
  var c = content || {};
  return {
    perkChips: parsePerkChips_(c.perkChips),
    timelineStops: parseTimelineStops_(c.timelineStops),
    inTheRoom: parseInTheRoom_(c.inTheRoom),
    galleryImageUrls: parseGalleryImageUrls_(c.galleryImageUrls)
  };
}

function hideVenueUntilConfirmed_(event, content) {
  var ev = event || {};
  var c = content || {};
  return truthyUxFlag_(ev.hideVenueUntilConfirmed) || truthyUxFlag_(c.hideVenueUntilConfirmed);
}

/** Blank / missing defaults to true so existing events show confirmed brands. */
function showConfirmedBrands_(event, content) {
  var ev = event || {};
  var c = content || {};
  var raw = (c.showConfirmedBrands !== undefined && c.showConfirmedBrands !== null && c.showConfirmedBrands !== '')
    ? c.showConfirmedBrands
    : ev.showConfirmedBrands;
  if (raw === undefined || raw === null || raw === '') return true;
  if (raw === true) return true;
  if (raw === false) return false;
  var s = String(raw).trim().toLowerCase();
  if (s === 'no' || s === 'n' || s === 'false' || s === '0' || s === 'off') return false;
  return true;
}

function publicVenueArea_(event, landing) {
  var city = String((event && event.city) || (landing && landing.city) || '').trim();
  if (city) return city;
  return 'Location shared after confirmation';
}

function redactPublicVenue_(payload, event, content) {
  var out = payload || {};
  if (!hideVenueUntilConfirmed_(event, content) && !truthyUxFlag_(out.hideVenueUntilConfirmed)) {
    out.hideVenueUntilConfirmed = false;
    return out;
  }
  var area = publicVenueArea_(event || out, out);
  out.hideVenueUntilConfirmed = true;
  out.venue = area;
  out.venueAddress = '';
  if (out.venueWebsiteUrl) out.venueWebsiteUrl = '';
  if (out.venueDescription) out.venueDescription = '';
  out.venueHiddenNote = 'Exact venue shared after confirmation';
  return out;
}

function uxFieldsFromContent_(content) {
  var c = content || {};
  return {
    heroImageUrl: String(c.heroImageUrl || c.venueImageUrl || '').trim(),
    hideVenueUntilConfirmed: hideVenueUntilConfirmed_({}, c),
    rsvpMode: normalizeRsvpMode_(c.rsvpMode),
    themePreset: normalizeThemePreset_(c.themePreset),
    accentColor: normalizeHexColor_(c.accentColor),
    surfaceColor: normalizeHexColor_(c.surfaceColor),
    eyebrowBadge: String(c.eyebrowBadge || '').trim(),
    ctaLabel: String(c.ctaLabel || '').trim(),
    vibeNote: String(c.vibeNote || '').trim(),
    perkChips: String(c.perkChips || '').trim(),
    timelineStops: String(c.timelineStops || '').trim(),
    inTheRoom: String(c.inTheRoom || '').trim(),
    galleryImageUrls: String(c.galleryImageUrls || '').trim(),
    archived: eventIsArchived_({}, c),
    hiddenFromDirectory: eventIsHiddenFromDirectory_({}, c),
    showConfirmedBrands: showConfirmedBrands_({}, c)
  };
}

function mergeUxFieldsIntoContent_(content, fields) {
  var next = content || {};
  var f = fields || {};
  if (f.heroImageUrl !== undefined) next.heroImageUrl = String(f.heroImageUrl || '').trim();
  if (f.hideVenueUntilConfirmed !== undefined) next.hideVenueUntilConfirmed = truthyUxFlag_(f.hideVenueUntilConfirmed);
  if (f.rsvpMode !== undefined) next.rsvpMode = normalizeRsvpMode_(f.rsvpMode);
  if (f.themePreset !== undefined) next.themePreset = normalizeThemePreset_(f.themePreset);
  if (f.accentColor !== undefined) next.accentColor = normalizeHexColor_(f.accentColor);
  if (f.surfaceColor !== undefined) next.surfaceColor = normalizeHexColor_(f.surfaceColor);
  if (f.eyebrowBadge !== undefined) next.eyebrowBadge = String(f.eyebrowBadge || '').trim();
  if (f.ctaLabel !== undefined) next.ctaLabel = String(f.ctaLabel || '').trim();
  if (f.vibeNote !== undefined) next.vibeNote = String(f.vibeNote || '').trim();
  if (f.perkChips !== undefined) next.perkChips = String(f.perkChips || '').trim();
  if (f.timelineStops !== undefined) next.timelineStops = String(f.timelineStops || '').trim();
  if (f.inTheRoom !== undefined) next.inTheRoom = String(f.inTheRoom || '').trim();
  if (f.galleryImageUrls !== undefined) next.galleryImageUrls = parseGalleryImageUrls_(f.galleryImageUrls).join('\n');
  if (f.archived !== undefined) next.Archived = truthyUxFlag_(f.archived) ? 'Yes' : '';
  if (f.hiddenFromDirectory !== undefined) {
    next['Hide from Public Directory'] = truthyUxFlag_(f.hiddenFromDirectory) ? 'Yes' : '';
    next.hiddenFromDirectory = truthyUxFlag_(f.hiddenFromDirectory);
  }
  if (f.showConfirmedBrands !== undefined) next.showConfirmedBrands = showConfirmedBrands_({}, { showConfirmedBrands: f.showConfirmedBrands });
  return next;
}

function overlayEventContentColumns_(content, headers, row) {
  var next = content || {};
  var list = headers || [];
  var values = row || [];
  EVENT_UX_CONTENT_HEADERS_.forEach(function (header) {
    var idx = findUxHeaderIndex_(list, [header]);
    if (idx < 0) return;
    var raw = values[idx];
    if (raw === '' || raw == null) return;
    if (header === 'hideVenueUntilConfirmed' || header === 'Archived' || header === 'Hide from Public Directory') {
      next[header] = truthyUxFlag_(raw);
      if (header === 'Archived') next.archived = next[header];
      if (header === 'Hide from Public Directory') next.hiddenFromDirectory = next[header];
    } else if (header === 'rsvpMode') {
      next.rsvpMode = normalizeRsvpMode_(raw);
    } else if (header === 'themePreset') {
      next.themePreset = normalizeThemePreset_(raw);
    } else if (header === 'showConfirmedBrands') {
      next.showConfirmedBrands = showConfirmedBrands_({}, { showConfirmedBrands: raw });
    } else {
      next[header] = String(raw).trim();
    }
  });
  return next;
}

function eventContentUxColumnValues_(content) {
  var c = uxFieldsFromContent_(content);
  return {
    heroImageUrl: c.heroImageUrl,
    hideVenueUntilConfirmed: c.hideVenueUntilConfirmed ? 'Yes' : '',
    rsvpMode: c.rsvpMode === 'open' ? '' : c.rsvpMode,
    themePreset: c.themePreset === 'classic' ? '' : c.themePreset,
    accentColor: c.accentColor,
    surfaceColor: c.surfaceColor,
    eyebrowBadge: c.eyebrowBadge,
    ctaLabel: c.ctaLabel,
    vibeNote: c.vibeNote,
    perkChips: c.perkChips,
    timelineStops: c.timelineStops,
    inTheRoom: c.inTheRoom,
    galleryImageUrls: c.galleryImageUrls,
    Archived: c.archived ? 'Yes' : '',
    'Hide from Public Directory': c.hiddenFromDirectory ? 'Yes' : '',
    showConfirmedBrands: c.showConfirmedBrands ? '' : 'No'
  };
}

function classifyGuestSide_(title, company) {
  if (typeof nonBrandReason_ === 'function') {
    var reason = nonBrandReason_(company, title, '', {}, []);
    return reason ? 'vendor' : 'brand';
  }
  var blob = String(title || '') + ' ' + String(company || '');
  if (/\b(agency|vendor|sponsor|consultant|consulting|freelance|fractional)\b/i.test(blob)) return 'vendor';
  return 'brand';
}

function normalizeTriageAction_(action) {
  var s = String(action || '').trim().toLowerCase();
  if (s === 'confirm' || s === 'approve' || s === 'approved') return 'Approved';
  if (s === 'waitlist' || s === 'waitlisted' || s === 'move to waitlist') return 'Waitlisted';
  if (s === 'decline' || s === 'declined' || s === 'deny') return 'Declined';
  if (s === 'pending') return 'Pending';
  return '';
}

function summarizeGuestTriage_(rows, capacity) {
  var list = rows || [];
  var counts = { total: 0, confirmed: 0, waitlisted: 0, pending: 0, declined: 0, brand: 0, vendor: 0 };
  for (var i = 0; i < list.length; i++) {
    var row = list[i] || {};
    counts.total++;
    var status = String(row.status || '').trim().toLowerCase();
    if (!status || status === 'approved') counts.confirmed++;
    else if (status === 'waitlisted') counts.waitlisted++;
    else if (status === 'pending') counts.pending++;
    else if (status === 'declined' || status === 'at capacity') counts.declined++;
    var side = row.side || classifyGuestSide_(row.title, row.company || row.org);
    if (side === 'vendor') counts.vendor++;
    else counts.brand++;
  }
  var cap = Number(capacity) || 0;
  counts.remainingCapacity = cap > 0 ? Math.max(cap - counts.confirmed, 0) : 0;
  counts.capacity = cap;
  return counts;
}

function filterGuestTriageRows_(rows, query, statusFilter, sideFilter) {
  var q = String(query || '').trim().toLowerCase();
  var status = String(statusFilter || '').trim().toLowerCase();
  var side = String(sideFilter || '').trim().toLowerCase();
  return (rows || []).filter(function (row) {
    if (status && String(row.status || '').toLowerCase() !== status) return false;
    if (side && String(row.side || '').toLowerCase() !== side) return false;
    if (!q) return true;
    var hay = [row.name, row.email, row.company, row.org, row.title, row.status].join(' ').toLowerCase();
    return hay.indexOf(q) !== -1;
  });
}

function applyTriageStatusInMemory_(rows, sheetRow, action) {
  var nextStatus = normalizeTriageAction_(action);
  if (!nextStatus) return { ok: false, error: 'Unknown triage action.' };
  var list = (rows || []).map(function (row) {
    var copy = {};
    Object.keys(row || {}).forEach(function (k) { copy[k] = row[k]; });
    return copy;
  });
  var hit = null;
  for (var i = 0; i < list.length; i++) {
    if (Number(list[i].row) === Number(sheetRow)) { hit = list[i]; break; }
  }
  if (!hit) return { ok: false, error: 'Guest row not found.' };
  hit.status = nextStatus;
  return { ok: true, status: nextStatus, rows: list, guest: hit };
}

function socialPreviewModel_(event, content) {
  var ev = event || {};
  var c = content || {};
  var theme = serializeTheme_(c, ev);
  var title = ev.externalEventName || ev.displayName || ev.eventName || 'Storm King Event';
  var date = ev.eventDate || '';
  var city = ev.city || '';
  var description = String(c.aboutEvent || ev.websiteBlurb || ev.eventTopic || '').replace(/\s+/g, ' ').trim();
  if (description.length > 160) description = description.substring(0, 157).replace(/\s+\S*$/, '') + '...';
  var image = c.heroImageUrl || ev.heroImageUrl || ev.venueImageUrl || '';
  if (isBrandCoverUrl_(image)) image = brandCoverDataUrl_(brandCoverIdFromUrl_(image));
  return {
    title: title,
    date: date,
    city: city,
    meta: [date, city].filter(Boolean).join(' · '),
    description: description || 'Private event for senior leaders, hosted by Storm King Exec Network.',
    image: image,
    theme: theme
  };
}

function publicHeroImageUrl_(event, landing) {
  var data = landing || {};
  var ev = event || {};
  var url = data.heroImageUrl || ev.heroImageUrl || data.venueImageUrl || ev.venueImageUrl || '';
  if (isBrandCoverUrl_(url)) {
    var id = brandCoverIdFromUrl_(url);
    var base = '';
    try { if (typeof CONFIG !== 'undefined' && CONFIG.WEB_APP_URL) base = String(CONFIG.WEB_APP_URL).split('?')[0]; } catch (e) { base = ''; }
    if (base && id) return base + '?view=brandcover&preset=' + encodeURIComponent(id);
    return brandCoverDataUrl_(id);
  }
  return url;
}

function attachUxFieldsToLiteEvent_(event, rowValues, headers) {
  var ev = event || {};
  var archivedIdx = findUxHeaderIndex_(headers, ['archived']);
  ev.archived = archivedIdx >= 0 ? truthyUxFlag_(rowValues[archivedIdx]) : false;
  var hiddenIdx = findUxHeaderIndex_(headers, ['hide from public directory']);
  ev.hiddenFromDirectory = hiddenIdx >= 0 ? truthyUxFlag_(rowValues[hiddenIdx]) : false;
  return ev;
}

function ensureSheetHeaders_(sheet, headerNames) {
  if (!sheet) return [];
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var created = [];
  (headerNames || []).forEach(function (name) {
    if (findUxHeaderIndex_(headers, [name]) >= 0) return;
    lastCol += 1;
    sheet.getRange(1, lastCol).setValue(name).setFontWeight('bold');
    headers.push(name);
    created.push(name);
  });
  return created;
}

function writeHeaderMatchedRow_(sheet, rowNum, valuesByHeader) {
  if (!sheet || !rowNum || !valuesByHeader) return;
  ensureSheetHeaders_(sheet, Object.keys(valuesByHeader));
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  Object.keys(valuesByHeader).forEach(function (header) {
    var idx = findUxHeaderIndex_(headers, [header]);
    if (idx < 0) return;
    sheet.getRange(rowNum, idx + 1).setValue(valuesByHeader[header]);
  });
}

function persistEventContentUxColumns_(eventName, content) {
  try {
    if (typeof SpreadsheetApp === 'undefined' || typeof CONFIG === 'undefined') return;
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Event Content');
    if (!sheet) return;
    ensureSheetHeaders_(sheet, EVENT_UX_CONTENT_HEADERS_);
    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0] || '') === String(eventName || '')) {
        writeHeaderMatchedRow_(sheet, i + 1, eventContentUxColumnValues_(content));
        return;
      }
    }
  } catch (e) {
    try { Logger.log('persistEventContentUxColumns_: ' + e.message); } catch (logErr) {}
  }
}

function readEventContentWithUxColumns_(eventName) {
  var content = (typeof getEventContent_ === 'function') ? (getEventContent_(eventName) || {}) : {};
  try {
    if (typeof SpreadsheetApp === 'undefined' || typeof CONFIG === 'undefined') return content;
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Event Content');
    if (!sheet || sheet.getLastRow() < 2) return content;
    var data = sheet.getDataRange().getValues();
    var headers = data[0] || [];
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0] || '') === String(eventName || '')) {
        return overlayEventContentColumns_(content, headers, data[i]);
      }
    }
  } catch (e) {}
  return content;
}

function saveEventUxFields_(eventRow, fields) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var event = (typeof getEventByRow_ === 'function') ? getEventByRow_(eventRow) : null;
  if (!event) return { success: false, error: 'Event not found.' };
  var check = validateThemeFields_(fields || {});
  if (!check.ok) return { success: false, error: check.errors[0] };
  var content = readEventContentWithUxColumns_(event.eventName);
  mergeUxFieldsIntoContent_(content, fields || {});
  if (typeof saveEventContent_ === 'function') saveEventContent_(event.eventName, content);
  persistEventContentUxColumns_(event.eventName, content);
  if (fields && fields.archived !== undefined) setEventArchived_(eventRow, fields.archived);
  if (fields && fields.hiddenFromDirectory !== undefined) setEventHidden_(eventRow, fields.hiddenFromDirectory);
  try { if (typeof bustEventsCache_ === 'function') bustEventsCache_(); } catch (e) {}
  return { success: true, fields: uxFieldsFromContent_(content), theme: serializeTheme_(content, event) };
}

function setEventArchived_(eventRow, archived) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var event = (typeof getEventByRow_ === 'function') ? getEventByRow_(eventRow) : null;
  if (!event) return { success: false, error: 'Event not found.' };
  var on = truthyUxFlag_(archived);
  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var config = ss.getSheetByName('Config');
    if (config) {
      ensureSheetHeaders_(config, EVENT_UX_CONFIG_HEADERS_);
      writeHeaderMatchedRow_(config, eventRow, { Archived: on ? 'Yes' : '' });
    }
  } catch (e) {
    return { success: false, error: e.message };
  }
  var content = readEventContentWithUxColumns_(event.eventName);
  content.Archived = on ? 'Yes' : '';
  content.archived = on;
  if (typeof saveEventContent_ === 'function') saveEventContent_(event.eventName, content);
  persistEventContentUxColumns_(event.eventName, content);
  try { if (typeof bustEventsCache_ === 'function') bustEventsCache_(); } catch (e2) {}
  try { if (typeof refreshDashboardCache === 'function') refreshDashboardCache(); } catch (e3) {}
  return { success: true, archived: on };
}

function archiveEvent(eventRow) { return setEventArchived_(eventRow, true); }
function unarchiveEvent(eventRow) { return setEventArchived_(eventRow, false); }

function setEventHidden_(row, hidden) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var args = normalizeSetEventHiddenArgs_(row, hidden);
  var eventRow = args.row;
  var event = (typeof getEventByRow_ === 'function') ? getEventByRow_(eventRow) : null;
  if (!event) return { success: false, error: 'Event not found.' };
  var on = truthyUxFlag_(args.hidden);
  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var config = ss.getSheetByName('Config');
    if (config) {
      ensureSheetHeaders_(config, EVENT_UX_CONFIG_HEADERS_);
      writeHeaderMatchedRow_(config, eventRow, { 'Hide from Public Directory': on ? 'Yes' : '' });
    }
  } catch (e) {
    return { success: false, error: e.message };
  }
  var content = readEventContentWithUxColumns_(event.eventName);
  content['Hide from Public Directory'] = on ? 'Yes' : '';
  content.hiddenFromDirectory = on;
  if (typeof saveEventContent_ === 'function') saveEventContent_(event.eventName, content);
  persistEventContentUxColumns_(event.eventName, content);
  try { if (typeof bustEventsCache_ === 'function') bustEventsCache_(); } catch (e2) {}
  try { if (typeof clearWebsiteFeedCache_ === 'function') clearWebsiteFeedCache_(); } catch (e3) {}
  try { if (typeof refreshDashboardCache === 'function') refreshDashboardCache(); } catch (e4) {}
  return { success: true, hiddenFromDirectory: on };
}

function setEventHidden(row, hidden) {
  return setEventHidden_(row, hidden);
}

function uploadEventCover(eventRow, base64Data, fileName, mimeType) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var event = (typeof getEventByRow_ === 'function') ? getEventByRow_(eventRow) : null;
  if (!event) return { success: false, error: 'Event not found.' };
  var valid = validateCoverUpload_({ base64Data: base64Data, mimeType: mimeType, fileName: fileName });
  if (!valid.ok) return { success: false, error: valid.error };

  try {
    var folder = null;
    if (event.driveFolderId) {
      try { folder = DriveApp.getFolderById(event.driveFolderId); } catch (e) { folder = null; }
    }
    if (!folder && typeof getOrCreatePhotoFolder_ === 'function') folder = getOrCreatePhotoFolder_();
    if (!folder) return { success: false, error: 'This event has no Drive folder yet.' };

    var safeName = coverFileName_(event.eventName, valid.extension);
    var blob = Utilities.newBlob(valid.bytes, valid.mimeType, safeName);
    var file = folder.createFile(blob);
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (shareErr) {
      Logger.log('uploadEventCover setSharing: ' + shareErr.message);
    }
    var publicUrl = 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w1600';

    try {
      var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
      var sheet = ss.getSheetByName('Config');
      if (sheet) {
        var curRaw = String(sheet.getRange(eventRow, 30).getValue() || '');
        var keep = curRaw.split('|').map(function (x) { return x.trim(); }).filter(Boolean);
        keep[0] = publicUrl;
        sheet.getRange(eventRow, 30).setValue(keep.join('|'));
      }
    } catch (cfgErr) {
      Logger.log('uploadEventCover config write: ' + cfgErr.message);
    }

    var content = readEventContentWithUxColumns_(event.eventName);
    content.heroImageUrl = publicUrl;
    if (typeof saveEventContent_ === 'function') saveEventContent_(event.eventName, content);
    persistEventContentUxColumns_(event.eventName, content);
    try { if (typeof bustEventsCache_ === 'function') bustEventsCache_(); } catch (e2) {}
    return { success: true, url: publicUrl, fileName: safeName, heroImageUrl: publicUrl };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function applyBrandCover(eventRow, coverId) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var event = (typeof getEventByRow_ === 'function') ? getEventByRow_(eventRow) : null;
  if (!event) return { success: false, error: 'Event not found.' };
  var cover = getBrandCover_(coverId);
  if (!cover) return { success: false, error: 'Unknown brand cover.' };

  var publicUrl = 'brandcover:' + cover.id;
  try {
    var folder = null;
    if (event.driveFolderId) {
      try { folder = DriveApp.getFolderById(event.driveFolderId); } catch (e) { folder = null; }
    }
    if (folder) {
      var svg = brandCoverSvg_(cover.id);
      var name = coverFileName_(event.eventName, 'svg');
      var blob = Utilities.newBlob(svg, 'image/svg+xml', name);
      var file = folder.createFile(blob);
      try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (shareErr) {}
    }
  } catch (driveErr) {
    Logger.log('applyBrandCover drive: ' + driveErr.message);
  }

  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    if (sheet) {
      var served = publicHeroImageUrl_({}, { heroImageUrl: publicUrl });
      var curRaw = String(sheet.getRange(eventRow, 30).getValue() || '');
      var keep = curRaw.split('|').map(function (x) { return x.trim(); }).filter(Boolean);
      keep[0] = served || publicUrl;
      sheet.getRange(eventRow, 30).setValue(keep.join('|'));
      publicUrl = keep[0];
    }
  } catch (cfgErr) {}

  var content = readEventContentWithUxColumns_(event.eventName);
  content.heroImageUrl = publicUrl;
  if (!content.themePreset) content.themePreset = cover.preset;
  if (typeof saveEventContent_ === 'function') saveEventContent_(event.eventName, content);
  persistEventContentUxColumns_(event.eventName, content);
  try { if (typeof bustEventsCache_ === 'function') bustEventsCache_(); } catch (e2) {}
  return { success: true, url: publicUrl, coverId: cover.id, themePreset: content.themePreset };
}

function getEventUxEditorData(eventRow) {
  var event = (typeof getEventByRow_ === 'function') ? getEventByRow_(eventRow) : null;
  if (!event) return { success: false, error: 'Event not found.' };
  var content = readEventContentWithUxColumns_(event.eventName);
  var fields = uxFieldsFromContent_(content);
  fields.archived = eventIsArchived_(event, content);
  fields.hiddenFromDirectory = eventIsHiddenFromDirectory_(event, content);
  fields.heroImageUrl = fields.heroImageUrl || ((event.lpConfig && event.lpConfig.venueImageUrl) || '');
  return {
    success: true,
    fields: fields,
    theme: serializeTheme_(content, event),
    covers: listBrandCovers_(),
    presets: listThemePresets_(),
    preview: socialPreviewModel_(event, content)
  };
}

function saveEventUxFromEditor(eventRow, fields) {
  return saveEventUxFields_(eventRow, fields || {});
}

function getGuestTriagePanel(eventRow) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var event = (typeof liteEventByRow_ === 'function') ? liteEventByRow_(eventRow) : ((typeof getEventByRow_ === 'function') ? getEventByRow_(eventRow) : null);
  if (!event) return { success: false, error: 'Event not found.' };
  var rows = [];
  try {
    var sheet = (typeof openResponseSheet_ === 'function') ? openResponseSheet_(event) : null;
    if (sheet) {
      var values = sheet.getDataRange().getValues();
      if (values.length >= 2) {
        var headers = values[0];
        var idx = (typeof buildResponseHeaderIndex_ === 'function') ? buildResponseHeaderIndex_(headers) : {};
        var statusIdx = (typeof statusColIndexFromHeaders_ === 'function') ? statusColIndexFromHeaders_(headers) : findUxHeaderIndex_(headers, ['rsvp status', 'status']);
        var tz = (typeof Session !== 'undefined') ? Session.getScriptTimeZone() : 'America/New_York';
        for (var r = 1; r < values.length; r++) {
          var row = values[r];
          var first = (idx.first >= 0) ? String(row[idx.first] || '').trim() : '';
          var last = (idx.last >= 0) ? String(row[idx.last] || '').trim() : '';
          var plain = (idx.name >= 0) ? String(row[idx.name] || '').trim() : '';
          var title = (idx.title >= 0) ? String(row[idx.title] || '').trim() : '';
          var org = (idx.org >= 0) ? String(row[idx.org] || '').trim() : '';
          var email = (idx.email >= 0) ? String(row[idx.email] || '').trim().toLowerCase() : '';
          var status = statusIdx >= 0 ? String(row[statusIdx] || '').trim() : '';
          if (!status) status = 'Approved';
          var ts = row[0];
          var when = '';
          try {
            when = (ts instanceof Date && typeof Utilities !== 'undefined')
              ? Utilities.formatDate(ts, tz, 'yyyy-MM-dd HH:mm')
              : String(ts || '');
          } catch (tsErr) { when = String(ts || ''); }
          rows.push({
            row: r + 1,
            name: (first + ' ' + last).trim() || plain,
            email: email,
            title: title,
            company: org,
            status: status,
            submittedAt: when,
            side: classifyGuestSide_(title, org)
          });
        }
      }
    }
  } catch (e) {
    return { success: false, error: e.message };
  }
  return {
    success: true,
    eventRow: event.row,
    eventName: event.eventName,
    title: event.externalEventName || event.eventName,
    capacity: Number(event.targetAttendees) || 0,
    counts: summarizeGuestTriage_(rows, event.targetAttendees),
    rows: rows
  };
}

function triageGuestRsvp(eventRow, sheetRow, action) {
  if (typeof requireStaff_ === 'function') requireStaff_();
  var status = normalizeTriageAction_(action);
  if (!status) return { success: false, error: 'Use Confirm, Waitlist, or Decline.' };
  if (typeof setRsvpStatus !== 'function') return { success: false, error: 'RSVP status updates are unavailable.' };
  var result = setRsvpStatus(eventRow, sheetRow, status, 'Guest list triage');
  if (!result || result.success === false) return result || { success: false, error: 'Could not update that RSVP.' };
  var panel = getGuestTriagePanel(eventRow);
  panel.updated = { row: sheetRow, status: result.status || status };
  return panel;
}

function applyRsvpModeOnSubmit_(event, sheet, status) {
  var content = {};
  try { content = readEventContentWithUxColumns_(event && event.eventName) || {}; } catch (e) { content = {}; }
  var mode = normalizeRsvpMode_(content.rsvpMode || (event && event.rsvpMode));
  var next = status;
  if (mode === 'request' && String(next).toLowerCase() === 'approved') next = 'Pending';
  if (mode === 'auto-waitlist') {
    var cap = Number(event && event.targetAttendees) || 0;
    var confirmed = 0;
    try {
      if (sheet && typeof countRsvpsByStatus_ === 'function') confirmed = (countRsvpsByStatus_(sheet) || {}).attending || 0;
    } catch (cErr) { confirmed = 0; }
    if (cap > 0 && confirmed >= cap) next = 'Waitlisted';
  }
  return next;
}

function serveBrandCover_(e) {
  var preset = (e && e.parameter && (e.parameter.preset || e.parameter.id)) || 'classic-dinner';
  var svg = brandCoverSvg_(preset);
  return ContentService.createTextOutput(svg).setMimeType(ContentService.MimeType.SVG);
}

function eventUxPublicFields_(event, content) {
  var ev = event || {};
  var c = content || {};
  var theme = serializeTheme_(c, ev);
  var archived = eventIsArchived_(ev, c);
  var hiddenFromDirectory = eventIsHiddenFromDirectory_(ev, c);
  return {
    archived: archived,
    hiddenFromDirectory: hiddenFromDirectory,
    isPast: false,
    hideVenueUntilConfirmed: hideVenueUntilConfirmed_(ev, c),
    rsvpMode: normalizeRsvpMode_(c.rsvpMode || ev.rsvpMode),
    showConfirmedBrands: showConfirmedBrands_(ev, c),
    theme: theme,
    heroImageUrl: publicHeroImageUrl_(ev, c),
    highlights: parseHighlights_(c)
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    COVER_IMAGE_MAX_BYTES_: COVER_IMAGE_MAX_BYTES_,
    EVENT_UX_CONTENT_HEADERS_: EVENT_UX_CONTENT_HEADERS_,
    isValidHexColor_: isValidHexColor_,
    normalizeHexColor_: normalizeHexColor_,
    normalizeThemePreset_: normalizeThemePreset_,
    isKnownThemePreset_: isKnownThemePreset_,
    normalizeRsvpMode_: normalizeRsvpMode_,
    serializeTheme_: serializeTheme_,
    validateThemeFields_: validateThemeFields_,
    listThemePresets_: listThemePresets_,
    listBrandCovers_: listBrandCovers_,
    brandCoverSvg_: brandCoverSvg_,
    brandCoverDataUrl_: brandCoverDataUrl_,
    isBrandCoverUrl_: isBrandCoverUrl_,
    brandCoverIdFromUrl_: brandCoverIdFromUrl_,
    sniffImageMime_: sniffImageMime_,
    validateCoverUpload_: validateCoverUpload_,
    coverFileName_: coverFileName_,
    eventIsPastByDate_: eventIsPastByDate_,
    eventIsArchived_: eventIsArchived_,
    eventIsHiddenFromDirectory_: eventIsHiddenFromDirectory_,
    normalizeSetEventHiddenArgs_: normalizeSetEventHiddenArgs_,
    attachUxFieldsToLiteEvent_: attachUxFieldsToLiteEvent_,
    setEventHidden_: setEventHidden_,
    setEventHidden: setEventHidden,
    parsePerkChips_: parsePerkChips_,
    parseInTheRoom_: parseInTheRoom_,
    parseTimelineStops_: parseTimelineStops_,
    parseGalleryImageUrls_: parseGalleryImageUrls_,
    parseHighlights_: parseHighlights_,
    isPublicHttpUrl_: isPublicHttpUrl_,
    hideVenueUntilConfirmed_: hideVenueUntilConfirmed_,
    showConfirmedBrands_: showConfirmedBrands_,
    redactPublicVenue_: redactPublicVenue_,
    uxFieldsFromContent_: uxFieldsFromContent_,
    mergeUxFieldsIntoContent_: mergeUxFieldsIntoContent_,
    overlayEventContentColumns_: overlayEventContentColumns_,
    eventContentUxColumnValues_: eventContentUxColumnValues_,
    classifyGuestSide_: classifyGuestSide_,
    normalizeTriageAction_: normalizeTriageAction_,
    summarizeGuestTriage_: summarizeGuestTriage_,
    filterGuestTriageRows_: filterGuestTriageRows_,
    applyTriageStatusInMemory_: applyTriageStatusInMemory_,
    socialPreviewModel_: socialPreviewModel_,
    publicHeroImageUrl_: publicHeroImageUrl_,
    eventUxPublicFields_: eventUxPublicFields_,
    truthyUxFlag_: truthyUxFlag_
  };
}

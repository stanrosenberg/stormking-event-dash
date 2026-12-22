/**
 * EventSlugs.gs · Canonical URL slugs, legacy aliases, and event lookup.
 *
 * Config Column A stays the internal event name. Public URLs use the
 * header-matched "Slug" column when it is filled, and still resolve old
 * TinyURL keys through "Legacy Aliases" and Column A.
 *
 * Lookup priority for an incoming ?event= / slug key:
 *   1. Exact case-insensitive match on Slug
 *   2. Exact case-insensitive match on any trimmed Legacy Aliases entry
 *   3. Exact / case-insensitive match on Column A, plus the historical
 *      derived slug (lowercase, non-alphanumerics to hyphens) so existing
 *      ?event= links keep working when Slug is blank.
 */

var EVENT_SLUG_HEADER_ = 'Slug';
var EVENT_LEGACY_ALIASES_HEADER_ = 'Legacy Aliases';
var EVENT_SLUG_RE_ = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normalizeHeaderName_(name) {
  return String(name || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function findConfigHeaderIndex_(headers, names) {
  var want = {};
  (names || []).forEach(function (n) { want[normalizeHeaderName_(n)] = true; });
  var list = headers || [];
  for (var i = 0; i < list.length; i++) {
    if (want[normalizeHeaderName_(list[i])]) return i;
  }
  return -1;
}

function eventSlugColumnIndexes_(headers) {
  return {
    slug: findConfigHeaderIndex_(headers, ['slug']),
    aliases: findConfigHeaderIndex_(headers, ['legacy aliases', 'legacy alias', 'aliases'])
  };
}

/** Historical URL key derived from Column A. Existing TinyURLs use this. */
function derivedEventSlug_(eventName) {
  return String(eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
}

/**
 * Clean kebab-case slug from a display name or internal name.
 * "ShopTalk Welcome Party" -> "shoptalk-welcome-party"
 */
function generateEventSlug_(name) {
  var s = String(name || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return s;
}

function normalizeEventSlug_(slug) {
  return generateEventSlug_(slug);
}

function isValidEventSlug_(slug) {
  var s = String(slug || '').trim();
  if (!s) return true;
  return EVENT_SLUG_RE_.test(s);
}

function parseLegacyAliases_(raw) {
  var out = [];
  var seen = {};
  String(raw || '').split(',').forEach(function (part) {
    var v = String(part || '').trim();
    if (!v) return;
    var key = v.toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    out.push(v);
  });
  return out;
}

function formatLegacyAliases_(list) {
  return parseLegacyAliases_((list || []).join(', ')).join(', ');
}

function appendLegacyAlias_(existing, oldValue) {
  var list = parseLegacyAliases_(existing);
  var add = String(oldValue || '').trim();
  if (!add) return formatLegacyAliases_(list);
  var key = add.toLowerCase();
  var already = list.some(function (v) { return v.toLowerCase() === key; });
  if (!already) list.push(add);
  return formatLegacyAliases_(list);
}

/**
 * When Slug or Column A changes, keep the previous public keys in
 * Legacy Aliases so shared TinyURLs still resolve.
 */
function preserveLegacyAliasesOnChange_(opts) {
  var o = opts || {};
  var aliases = formatLegacyAliases_(parseLegacyAliases_(o.aliases));
  var oldSlug = String(o.oldSlug || '').trim();
  var newSlug = String(o.newSlug || '').trim();
  var oldName = String(o.oldName || '').trim();
  var newName = String(o.newName || '').trim();
  var oldDerived = generateEventSlug_(oldName) || derivedEventSlug_(oldName);
  var newCanonical = newSlug || generateEventSlug_(newName || oldName) || derivedEventSlug_(newName || oldName);

  if (oldSlug && oldSlug.toLowerCase() !== String(newCanonical).toLowerCase()) {
    aliases = appendLegacyAlias_(aliases, oldSlug);
  }
  if (oldDerived && oldDerived.toLowerCase() !== String(newCanonical).toLowerCase()) {
    aliases = appendLegacyAlias_(aliases, oldDerived);
  }
  var oldHistorical = derivedEventSlug_(oldName);
  if (oldHistorical && oldHistorical.toLowerCase() !== String(newCanonical).toLowerCase()) {
    aliases = appendLegacyAlias_(aliases, oldHistorical);
  }
  if (oldName && oldName.toLowerCase() !== String(newCanonical).toLowerCase()) {
    aliases = appendLegacyAlias_(aliases, oldName);
  }
  if (oldName && newName && oldName.toLowerCase() !== newName.toLowerCase()) {
    aliases = appendLegacyAlias_(aliases, oldName);
    if (oldDerived) aliases = appendLegacyAlias_(aliases, oldDerived);
  }
  // Drop an alias that is now the canonical slug.
  aliases = formatLegacyAliases_(parseLegacyAliases_(aliases).filter(function (a) {
    return a.toLowerCase() !== String(newCanonical).toLowerCase();
  }));
  return aliases;
}

function attachEventSlugFields_(event, rowValues, headers) {
  var ev = event || {};
  var idx = eventSlugColumnIndexes_(headers);
  var slug = (idx.slug >= 0 && rowValues) ? String(rowValues[idx.slug] || '').trim() : '';
  var aliases = (idx.aliases >= 0 && rowValues) ? String(rowValues[idx.aliases] || '').trim() : '';
  ev.slug = slug;
  ev.legacyAliases = aliases;
  ev.canonicalSlug = canonicalEventSlug_(ev);
  return ev;
}

function canonicalEventSlug_(event) {
  var slug = String((event && event.slug) || '').trim();
  if (slug) return slug.toLowerCase();
  return derivedEventSlug_(event && event.eventName);
}

function eventLookupKeys_(event) {
  var ev = event || {};
  return {
    slug: String(ev.slug || '').trim().toLowerCase(),
    aliases: parseLegacyAliases_(ev.legacyAliases).map(function (a) { return a.toLowerCase(); }),
    name: String(ev.eventName || '').trim().toLowerCase(),
    derived: derivedEventSlug_(ev.eventName),
    clean: generateEventSlug_(ev.eventName)
  };
}

/**
 * Resolve an incoming event key against a list of event projections.
 * Returns { event, match, canonicalSlug, resolvedFromAlias } or null.
 */
function resolveEventFromList_(events, key) {
  var raw = String(key || '').trim();
  if (!raw) return null;
  var needle = raw.toLowerCase();
  var list = events || [];
  var i, ev, keys;

  for (i = 0; i < list.length; i++) {
    ev = list[i];
    keys = eventLookupKeys_(ev);
    if (keys.slug && keys.slug === needle) {
      return slugResolveHit_(ev, 'slug', raw);
    }
  }
  for (i = 0; i < list.length; i++) {
    ev = list[i];
    keys = eventLookupKeys_(ev);
    if (keys.aliases.indexOf(needle) !== -1) {
      return slugResolveHit_(ev, 'alias', raw);
    }
  }
  for (i = 0; i < list.length; i++) {
    ev = list[i];
    keys = eventLookupKeys_(ev);
    if (keys.name && keys.name === needle) {
      return slugResolveHit_(ev, 'name', raw);
    }
    if (keys.derived && keys.derived === needle) {
      return slugResolveHit_(ev, 'derived', raw);
    }
    if (keys.clean && keys.clean === needle) {
      return slugResolveHit_(ev, 'derived', raw);
    }
  }
  return null;
}

function slugResolveHit_(event, match, incoming) {
  var canonical = canonicalEventSlug_(event);
  var incomingKey = String(incoming || '').trim().toLowerCase();
  return {
    event: event,
    match: match,
    canonicalSlug: canonical,
    resolvedFromAlias: match === 'alias' || (incomingKey && incomingKey !== String(canonical).toLowerCase())
  };
}

function resolveEventKey_(key, events) {
  var list = events;
  if (!list) {
    if (typeof eventsLiteCached_ === 'function') list = eventsLiteCached_();
    else if (typeof getEventsFromConfig_lite_ === 'function') list = getEventsFromConfig_lite_();
    else list = [];
  }
  return resolveEventFromList_(list, key);
}

function findSlugCollision_(events, slug, aliases, exceptRow) {
  var needleSlug = String(slug || '').trim().toLowerCase();
  var aliasList = parseLegacyAliases_(aliases).map(function (a) { return a.toLowerCase(); });
  var list = events || [];
  for (var i = 0; i < list.length; i++) {
    var ev = list[i];
    if (exceptRow && ev.row === exceptRow) continue;
    var keys = eventLookupKeys_(ev);
    var owned = [];
    if (keys.slug) owned.push(keys.slug);
    owned = owned.concat(keys.aliases);
    if (keys.name) owned.push(keys.name);
    if (keys.derived) owned.push(keys.derived);
    if (keys.clean) owned.push(keys.clean);
    if (needleSlug && owned.indexOf(needleSlug) !== -1) {
      return { row: ev.row, eventName: ev.eventName, key: needleSlug };
    }
    for (var a = 0; a < aliasList.length; a++) {
      if (owned.indexOf(aliasList[a]) !== -1) {
        return { row: ev.row, eventName: ev.eventName, key: aliasList[a] };
      }
    }
  }
  return null;
}

/** Create Slug / Legacy Aliases headers if the Config sheet does not have them. */
function ensureEventSlugColumns_(sheet) {
  if (!sheet) return { slugCol: 0, aliasesCol: 0 };
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var idx = eventSlugColumnIndexes_(headers);
  var slugCol = idx.slug >= 0 ? idx.slug + 1 : 0;
  var aliasesCol = idx.aliases >= 0 ? idx.aliases + 1 : 0;
  if (!slugCol) {
    slugCol = lastCol + 1;
    if (sheet.getMaxColumns() < slugCol) sheet.insertColumnsAfter(sheet.getMaxColumns(), slugCol - sheet.getMaxColumns());
    sheet.getRange(1, slugCol).setValue(EVENT_SLUG_HEADER_);
    sheet.getRange(1, slugCol).setNote('Canonical public URL slug. Lowercase letters, numbers, and hyphens. Blank falls back to the Column A name.');
    lastCol = slugCol;
  }
  if (!aliasesCol) {
    aliasesCol = lastCol + 1;
    if (sheet.getMaxColumns() < aliasesCol) sheet.insertColumnsAfter(sheet.getMaxColumns(), aliasesCol - sheet.getMaxColumns());
    sheet.getRange(1, aliasesCol).setValue(EVENT_LEGACY_ALIASES_HEADER_);
    sheet.getRange(1, aliasesCol).setNote('Comma-separated old names or slugs that should still open this event.');
  }
  return { slugCol: slugCol, aliasesCol: aliasesCol };
}

function readEventSlugCells_(sheet, row) {
  var cols = ensureEventSlugColumns_(sheet);
  return {
    slug: String(sheet.getRange(row, cols.slugCol).getValue() || '').trim(),
    aliases: String(sheet.getRange(row, cols.aliasesCol).getValue() || '').trim(),
    slugCol: cols.slugCol,
    aliasesCol: cols.aliasesCol
  };
}

function writeEventSlugCells_(sheet, row, slug, aliases) {
  var cols = ensureEventSlugColumns_(sheet);
  sheet.getRange(row, cols.slugCol).setValue(String(slug || '').trim());
  sheet.getRange(row, cols.aliasesCol).setValue(formatLegacyAliases_(parseLegacyAliases_(aliases)));
}

function publicEventKey_(event) {
  if (typeof canonicalEventSlug_ === 'function') return canonicalEventSlug_(event);
  return derivedEventSlug_(event && event.eventName);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    normalizeHeaderName_: normalizeHeaderName_,
    findConfigHeaderIndex_: findConfigHeaderIndex_,
    eventSlugColumnIndexes_: eventSlugColumnIndexes_,
    derivedEventSlug_: derivedEventSlug_,
    generateEventSlug_: generateEventSlug_,
    normalizeEventSlug_: normalizeEventSlug_,
    isValidEventSlug_: isValidEventSlug_,
    parseLegacyAliases_: parseLegacyAliases_,
    formatLegacyAliases_: formatLegacyAliases_,
    appendLegacyAlias_: appendLegacyAlias_,
    preserveLegacyAliasesOnChange_: preserveLegacyAliasesOnChange_,
    attachEventSlugFields_: attachEventSlugFields_,
    canonicalEventSlug_: canonicalEventSlug_,
    resolveEventFromList_: resolveEventFromList_,
    findSlugCollision_: findSlugCollision_,
    publicEventKey_: publicEventKey_
  };
}

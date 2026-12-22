/**
 * AdminApi.gs · HMAC-signed bridge so dash.stormkingconsulting.co can call
 * Event Dash staff functions over POST without rewriting Sheets / Drive /
 * Docs / Calendar / Gmail logic.
 *
 * Apps Script web apps cannot read HTTP request headers, so the signature
 * travels in the JSON body:
 *   { api: "admin", action, args, actor, ts, nonce, sig }
 *
 * Secret: Script Property ADMIN_API_SECRET. Run makeAdminApiSecret() once
 * from the editor. Public responses never include the secret.
 *
 * Staff identity: the public /exec deployment leaves Session.getActiveUser()
 * empty. After the signature and allowlist check, ADMIN_ACTOR_EMAIL_ is set
 * for the duration of the call so isStaffViewer_() / getReviewerEmail_()
 * attribute writes to the real teammate.
 */

var ADMIN_ACTOR_EMAIL_ = null;

var ADMIN_API_MAX_SKEW_MS_ = 5 * 60 * 1000;
var ADMIN_API_NONCE_TTL_SEC_ = 600;
var ADMIN_API_DEFAULT_EMAILS_ = 'stan@stormkingconsulting.co,kristen@stormkingconsulting.co,grace@stormkingconsulting.co,hannah@stormkingconsulting.co,evin@stormkingconsulting.co,events@stormkingconsulting.co';

function adminApiJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function adminApiBytesToHex_(bytes) {
  var hex = '';
  var list = bytes || [];
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    hex += (h.length === 1 ? '0' : '') + h;
  }
  return hex;
}

function adminApiSha256Hex_(value) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value == null ? '' : value));
  return adminApiBytesToHex_(digest);
}

function adminApiHmacHex_(value, secret) {
  var sig = Utilities.computeHmacSha256Signature(String(value == null ? '' : value), String(secret || ''));
  return adminApiBytesToHex_(sig);
}

function adminApiConstantTimeEqual_(a, b) {
  var left = String(a || '');
  var right = String(b || '');
  var max = Math.max(left.length, right.length);
  var diff = left.length ^ right.length;
  for (var i = 0; i < max; i++) {
    var ca = i < left.length ? left.charCodeAt(i) : 0;
    var cb = i < right.length ? right.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function adminApiCanonicalString_(ts, nonce, actor, action, args) {
  return String(ts) + '\n' +
    String(nonce) + '\n' +
    String(actor || '').toLowerCase() + '\n' +
    String(action || '') + '\n' +
    adminApiSha256Hex_(JSON.stringify(args || []));
}

function adminApiAllowedEmails_() {
  var raw = '';
  try {
    raw = PropertiesService.getScriptProperties().getProperty('DASH_ALLOWED_EMAILS') || '';
  } catch (e) {
    raw = '';
  }
  if (!String(raw).trim()) raw = ADMIN_API_DEFAULT_EMAILS_;
  return String(raw).split(',').map(function (part) {
    return String(part || '').trim().toLowerCase();
  }).filter(Boolean);
}

function adminApiActorAllowed_(actor) {
  var email = String(actor || '').trim().toLowerCase();
  if (!/^[^\s@]+@stormkingconsulting\.co$/.test(email)) return false;
  return adminApiAllowedEmails_().indexOf(email) !== -1;
}

function adminApiNonceKey_(nonce) {
  return 'adminApiNonce_' + String(nonce || '');
}

function adminApiNonceSeen_(nonce) {
  try {
    return !!CacheService.getScriptCache().get(adminApiNonceKey_(nonce));
  } catch (e) {
    return false;
  }
}

function adminApiRememberNonce_(nonce) {
  try {
    CacheService.getScriptCache().put(adminApiNonceKey_(nonce), '1', ADMIN_API_NONCE_TTL_SEC_);
  } catch (e) {}
}

function adminApiSecret_() {
  try {
    return String(PropertiesService.getScriptProperties().getProperty('ADMIN_API_SECRET') || '').trim();
  } catch (e) {
    return '';
  }
}

function adminApiRandomHex_(byteCount) {
  var seed = '';
  var i;
  for (i = 0; i < 8; i++) seed += Utilities.getUuid();
  seed += ':' + String(Date.now()) + ':' + String(Math.random());
  var hex = '';
  var n = 0;
  while (hex.length < byteCount * 2) {
    hex += adminApiSha256Hex_(seed + ':' + n);
    n++;
  }
  return hex.substring(0, byteCount * 2);
}

/**
 * Run once from the Apps Script editor. Generates and stores a 32-byte hex
 * secret when ADMIN_API_SECRET is empty. Logs the secret so it can be copied
 * into the Netlify environment; the return value is only a confirmation.
 */
function makeAdminApiSecret() {
  var props = PropertiesService.getScriptProperties();
  var existing = String(props.getProperty('ADMIN_API_SECRET') || '').trim();
  if (existing) {
    Logger.log('ADMIN_API_SECRET is already set. Public responses never include it.');
    return 'already set';
  }
  var secret = adminApiRandomHex_(32);
  props.setProperty('ADMIN_API_SECRET', secret);
  Logger.log('ADMIN_API_SECRET saved. Copy it into the Netlify environment for dash.stormkingconsulting.co, and keep it out of Slack channels and docs:\n' + secret);
  return 'saved';
}

function adminApiFail_(error) {
  return { ok: false, error: error };
}

function adminApiVerify_(payload) {
  var body = payload || {};
  var secret = adminApiSecret_();
  if (!secret) return adminApiFail_('Admin API is not configured.');

  var ts = Number(body.ts);
  var nonce = String(body.nonce || '').trim();
  var actor = String(body.actor || '').trim();
  var action = String(body.action || '').trim();
  var sig = String(body.sig || '').trim().toLowerCase();
  var args = body.args;

  if (!isFinite(ts) || !nonce || !actor || !action || !sig) {
    return adminApiFail_('Not allowed.');
  }
  if (nonce.length > 80) return adminApiFail_('Not allowed.');
  if (Math.abs(Date.now() - ts) > ADMIN_API_MAX_SKEW_MS_) {
    return adminApiFail_('Request expired.');
  }
  if (!adminApiActorAllowed_(actor)) {
    return adminApiFail_('Not allowed.');
  }

  var expected = adminApiHmacHex_(adminApiCanonicalString_(ts, nonce, actor, action, args), secret);
  if (!adminApiConstantTimeEqual_(sig, expected)) {
    return adminApiFail_('Not allowed.');
  }
  if (adminApiNonceSeen_(nonce)) {
    return adminApiFail_('Replay rejected.');
  }
  adminApiRememberNonce_(nonce);

  if (args != null && !Array.isArray(args)) {
    return adminApiFail_('args must be an array.');
  }

  return {
    ok: true,
    actor: actor.toLowerCase(),
    action: action,
    args: args || []
  };
}

/**
 * Explicit allowlist. Never eval, never look up a global by request string.
 */
function adminApiDispatch_(action, args) {
  var list = Array.isArray(args) ? args : [];
  switch (action) {
    case 'getDashboardData': return getDashboardData.apply(null, list);
    case 'refreshDashboardCache': return refreshDashboardCache.apply(null, list);
    case 'findGuest': return findGuest.apply(null, list);
    case 'getChecklistStatus': return getChecklistStatus.apply(null, list);
    case 'getNeedsMe': return getNeedsMe.apply(null, list);
    case 'setNeedsItem': return setNeedsItem.apply(null, list);
    case 'updateEventTargets': return updateEventTargets.apply(null, list);
    case 'updateEventDate': return updateEventDate.apply(null, list);
    case 'getAddEventOptions': return getAddEventOptions.apply(null, list);
    case 'createEventWithWizard': return createEventWithWizard.apply(null, list);
    case 'archiveEvent': return archiveEvent.apply(null, list);
    case 'unarchiveEvent': return unarchiveEvent.apply(null, list);
    case 'setEventHidden': return setEventHidden.apply(null, list);
    case 'getDeleteEventInfo': return getDeleteEventInfo.apply(null, list);
    case 'deleteEvent': return deleteEvent.apply(null, list);

    case 'setRegistrationStatus': return setRegistrationStatus.apply(null, list);
    case 'saveLandingPageBasics': return saveLandingPageBasics.apply(null, list);
    case 'updateExternalEventName': return updateExternalEventName.apply(null, list);
    case 'updateEventSponsors': return updateEventSponsors.apply(null, list);
    case 'updateEventHost': return updateEventHost.apply(null, list);
    case 'updateEventCity': return updateEventCity.apply(null, list);
    case 'updateEventVenue': return updateEventVenue.apply(null, list);
    case 'updateEventTimezone': return updateEventTimezone.apply(null, list);
    case 'getEventRequiresApproval': return getEventRequiresApproval.apply(null, list);
    case 'updateEventRequiresApproval': return updateEventRequiresApproval.apply(null, list);
    case 'updateEventAutoApprove': return updateEventAutoApprove.apply(null, list);
    case 'saveBriefingDocUrl': return saveBriefingDocUrl.apply(null, list);
    case 'getSponsorBriefings': return getSponsorBriefings.apply(null, list);
    case 'saveSponsorBriefings': return saveSponsorBriefings.apply(null, list);
    case 'getEventDays': return getEventDays.apply(null, list);
    case 'saveEventDays': return saveEventDays.apply(null, list);
    case 'getEventSetupBundle': return getEventSetupBundle.apply(null, list);
    case 'saveRsvpQuestions': return saveRsvpQuestions.apply(null, list);
    case 'getDefaultQuestionTemplate': return getDefaultQuestionTemplate.apply(null, list);
    case 'publishRsvpForm': return publishRsvpForm.apply(null, list);
    case 'saveFormDescription': return saveFormDescription.apply(null, list);
    case 'useNameTagQuestion': return useNameTagQuestion.apply(null, list);

    case 'uploadEventCover': return uploadEventCover.apply(null, list);
    case 'applyBrandCover': return applyBrandCover.apply(null, list);
    case 'saveEventUxFromEditor': return saveEventUxFromEditor.apply(null, list);
    case 'getEventEditorData':
    case 'getLandingEditorPayload': return getLandingEditorPayload.apply(null, list);

    case 'getGuestTriagePanel': return getGuestTriagePanel.apply(null, list);
    case 'triageGuestRsvp': return triageGuestRsvp.apply(null, list);
    case 'getApprovalQueue': return getApprovalQueue.apply(null, list);
    case 'getApprovalQueueSummary': return getApprovalQueueSummary.apply(null, list);
    case 'getRsvpAnswers': return getRsvpAnswers.apply(null, list);
    case 'setRsvpStatus': return setRsvpStatus.apply(null, list);
    case 'bulkSetRsvpStatus': return bulkSetRsvpStatus.apply(null, list);

    case 'runPreLaunchQA': return runPreLaunchQA.apply(null, list);
    case 'runPreLaunchQAAll': return runPreLaunchQAAll.apply(null, list);
    case 'loadEventContent': return loadEventContent.apply(null, list);
    case 'generateSingleContent': return generateSingleContent.apply(null, list);
    case 'generateAllEventContent': return generateAllEventContent.apply(null, list);
    case 'deleteEventContent': return deleteEventContent.apply(null, list);
    case 'getLpShortLink': return getLpShortLink.apply(null, list);
    case 'getRsvpUrl': return getRsvpUrl.apply(null, list);
    case 'getShareUrl': return getShareUrl.apply(null, list);
    case 'createCalendarEvent': return createCalendarEvent.apply(null, list);
    case 'publishWebsiteNow': return publishWebsiteNow.apply(null, list);
    case 'markWebsitePosted': return markWebsitePosted.apply(null, list);

    default:
      throw new Error('Unknown action.');
  }
}

function adminApiActionNames_() {
  return [
    'getDashboardData', 'refreshDashboardCache', 'findGuest', 'getChecklistStatus',
    'getNeedsMe', 'setNeedsItem', 'updateEventTargets', 'updateEventDate',
    'getAddEventOptions', 'createEventWithWizard', 'archiveEvent', 'unarchiveEvent',
    'setEventHidden', 'getDeleteEventInfo', 'deleteEvent',
    'setRegistrationStatus', 'saveLandingPageBasics', 'updateExternalEventName',
    'updateEventSponsors', 'updateEventHost', 'updateEventCity', 'updateEventVenue',
    'updateEventTimezone', 'getEventRequiresApproval', 'updateEventRequiresApproval',
    'updateEventAutoApprove', 'saveBriefingDocUrl', 'getSponsorBriefings',
    'saveSponsorBriefings', 'getEventDays', 'saveEventDays', 'getEventSetupBundle',
    'saveRsvpQuestions', 'getDefaultQuestionTemplate', 'publishRsvpForm',
    'saveFormDescription', 'useNameTagQuestion',
    'uploadEventCover', 'applyBrandCover', 'saveEventUxFromEditor',
    'getEventEditorData', 'getLandingEditorPayload',
    'getGuestTriagePanel', 'triageGuestRsvp', 'getApprovalQueue',
    'getApprovalQueueSummary', 'getRsvpAnswers', 'setRsvpStatus', 'bulkSetRsvpStatus',
    'runPreLaunchQA', 'runPreLaunchQAAll', 'loadEventContent', 'generateSingleContent',
    'generateAllEventContent', 'deleteEventContent', 'getLpShortLink', 'getRsvpUrl',
    'getShareUrl', 'createCalendarEvent', 'publishWebsiteNow', 'markWebsitePosted'
  ];
}

function processAdminApiRequest_(payload) {
  var verified = adminApiVerify_(payload);
  if (!verified.ok) return verified;

  ADMIN_ACTOR_EMAIL_ = verified.actor;
  try {
    var data = adminApiDispatch_(verified.action, verified.args);
    Logger.log('AdminApi ' + verified.action + ' ok for ' + verified.actor);
    return { ok: true, data: data };
  } catch (err) {
    Logger.log('AdminApi error: ' + (err && err.message ? err.message : err));
    return { ok: false, error: (err && err.message) ? err.message : 'Admin API call failed.' };
  } finally {
    ADMIN_ACTOR_EMAIL_ = null;
  }
}

function handleAdminApiRequest_(payload) {
  return adminApiJson_(processAdminApiRequest_(payload));
}

function isAdminApiRequest_(payload) {
  return !!(payload && payload.api === 'admin');
}

function routeAdminPost_(e) {
  var raw = (e && e.postData && e.postData.contents) || '';
  var body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch (err) { return null; }
  if (!isAdminApiRequest_(body)) return null;
  return handleAdminApiRequest_(body);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ADMIN_API_DEFAULT_EMAILS_: ADMIN_API_DEFAULT_EMAILS_,
    ADMIN_API_MAX_SKEW_MS_: ADMIN_API_MAX_SKEW_MS_,
    ADMIN_API_NONCE_TTL_SEC_: ADMIN_API_NONCE_TTL_SEC_,
    getAdminActorEmail_: function () { return ADMIN_ACTOR_EMAIL_; },
    setAdminActorEmail_: function (email) { ADMIN_ACTOR_EMAIL_ = email; },
    adminApiBytesToHex_: adminApiBytesToHex_,
    adminApiSha256Hex_: adminApiSha256Hex_,
    adminApiHmacHex_: adminApiHmacHex_,
    adminApiConstantTimeEqual_: adminApiConstantTimeEqual_,
    adminApiCanonicalString_: adminApiCanonicalString_,
    adminApiAllowedEmails_: adminApiAllowedEmails_,
    adminApiActorAllowed_: adminApiActorAllowed_,
    adminApiVerify_: adminApiVerify_,
    adminApiDispatch_: adminApiDispatch_,
    adminApiActionNames_: adminApiActionNames_,
    processAdminApiRequest_: processAdminApiRequest_,
    handleAdminApiRequest_: handleAdminApiRequest_,
    isAdminApiRequest_: isAdminApiRequest_,
    routeAdminPost_: routeAdminPost_,
    makeAdminApiSecret: makeAdminApiSecret
  };
}

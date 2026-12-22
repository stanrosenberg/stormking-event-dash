/**
 * Unit tests for the HMAC-signed Admin API bridge.
 * Covers signature verification, expired timestamps, nonce replay,
 * disallowed actors, unknown actions, staff attribution + cleanup,
 * and allowlisted dispatch.
 * Run: node test/admin-api.test.js
 */
var assert = require('assert');
var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var SECRET = 'a'.repeat(64);
var ACTOR = 'stan@stormkingconsulting.co';

var props = {};
var cache = {};
var cachePuts = [];

function bytesFromNode(buf) {
  var out = [];
  for (var i = 0; i < buf.length; i++) {
    var b = buf[i];
    out.push(b > 127 ? b - 256 : b);
  }
  return out;
}

global.PropertiesService = {
  getScriptProperties: function () {
    return {
      getProperty: function (key) { return Object.prototype.hasOwnProperty.call(props, key) ? props[key] : null; },
      setProperty: function (key, value) { props[key] = String(value); }
    };
  }
};

global.CacheService = {
  getScriptCache: function () {
    return {
      get: function (key) { return Object.prototype.hasOwnProperty.call(cache, key) ? cache[key] : null; },
      put: function (key, value, ttl) {
        cache[key] = String(value);
        cachePuts.push({ key: key, value: String(value), ttl: ttl });
      }
    };
  }
};

global.Utilities = {
  DigestAlgorithm: { SHA_256: 'SHA_256' },
  computeDigest: function (alg, value) {
    return bytesFromNode(crypto.createHash('sha256').update(String(value), 'utf8').digest());
  },
  computeHmacSha256Signature: function (value, key) {
    return bytesFromNode(crypto.createHmac('sha256', String(key)).update(String(value), 'utf8').digest());
  },
  getUuid: function () { return crypto.randomUUID(); }
};

global.Logger = { log: function () {} };
global.ContentService = {
  MimeType: { JSON: 'application/json' },
  createTextOutput: function (text) {
    return {
      text: text,
      setMimeType: function () { return this; },
      getContent: function () { return this.text; }
    };
  }
};

var admin = require('../src/AdminApi.js');

function resetState() {
  props = { ADMIN_API_SECRET: SECRET };
  cache = {};
  cachePuts = [];
  admin.setAdminActorEmail_(null);
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function sign(payload, secret) {
  var args = payload.args || [];
  var canonical = String(payload.ts) + '\n' +
    String(payload.nonce) + '\n' +
    String(payload.actor || '').toLowerCase() + '\n' +
    String(payload.action || '') + '\n' +
    sha256Hex(JSON.stringify(args));
  return crypto.createHmac('sha256', secret || SECRET).update(canonical, 'utf8').digest('hex');
}

function signedPayload(overrides) {
  var payload = {
    api: 'admin',
    action: 'getDashboardData',
    args: [],
    actor: ACTOR,
    ts: Date.now(),
    nonce: crypto.randomUUID()
  };
  Object.keys(overrides || {}).forEach(function (k) { payload[k] = overrides[k]; });
  if (!payload.sig) payload.sig = sign(payload);
  return payload;
}

function stubActions(impl) {
  admin.adminApiActionNames_().forEach(function (name) {
    var real = name === 'getEventEditorData' ? 'getLandingEditorPayload' : name;
    global[real] = impl || function () { return { stub: real, args: Array.prototype.slice.call(arguments) }; };
  });
}

resetState();
stubActions();

// --- Canonical helpers ---
assert.strictEqual(admin.adminApiConstantTimeEqual_('abc', 'abc'), true);
assert.strictEqual(admin.adminApiConstantTimeEqual_('abc', 'abd'), false);
assert.strictEqual(admin.adminApiConstantTimeEqual_('abc', 'ab'), false);
assert.deepStrictEqual(
  admin.adminApiCanonicalString_(1, 'n', 'Stan@StormKingConsulting.co', 'getDashboardData', []),
  '1\nn\nstan@stormkingconsulting.co\ngetDashboardData\n' + sha256Hex('[]')
);

// --- Signature verification ---
resetState();
var good = signedPayload();
var verified = admin.adminApiVerify_(good);
assert.strictEqual(verified.ok, true);
assert.strictEqual(verified.actor, ACTOR);
assert.strictEqual(verified.action, 'getDashboardData');

resetState();
var badSig = signedPayload({ sig: '00' + sign(signedPayload()).slice(2) });
badSig.sig = '0'.repeat(64);
assert.strictEqual(admin.adminApiVerify_(badSig).ok, false);
assert.strictEqual(admin.processAdminApiRequest_(signedPayload({ sig: 'deadbeef' })).ok, false);

resetState();
props = {};
assert.strictEqual(admin.adminApiVerify_(signedPayload()).error, 'Admin API is not configured.');

// --- Expired timestamp ---
resetState();
var expired = signedPayload({ ts: Date.now() - (6 * 60 * 1000) });
expired.sig = sign(expired);
assert.strictEqual(admin.adminApiVerify_(expired).error, 'Request expired.');

resetState();
var future = signedPayload({ ts: Date.now() + (6 * 60 * 1000) });
future.sig = sign(future);
assert.strictEqual(admin.adminApiVerify_(future).error, 'Request expired.');

resetState();
var fresh = signedPayload({ ts: Date.now() - (4 * 60 * 1000) });
fresh.sig = sign(fresh);
assert.strictEqual(admin.adminApiVerify_(fresh).ok, true);

// --- Nonce replay ---
resetState();
var once = signedPayload();
assert.strictEqual(admin.processAdminApiRequest_(once).ok, true);
assert.strictEqual(cachePuts[0].ttl, 600);
assert.strictEqual(admin.processAdminApiRequest_(once).error, 'Replay rejected.');

resetState();
var replay = signedPayload();
assert.strictEqual(admin.adminApiVerify_(replay).ok, true);
assert.strictEqual(admin.adminApiVerify_(replay).error, 'Replay rejected.');

// --- Disallowed actor ---
resetState();
var outsider = signedPayload({ actor: 'guest@example.com' });
outsider.sig = sign(outsider);
assert.strictEqual(admin.adminApiVerify_(outsider).error, 'Not allowed.');

resetState();
var otherStaff = signedPayload({ actor: 'intern@stormkingconsulting.co' });
otherStaff.sig = sign(otherStaff);
assert.strictEqual(admin.adminApiVerify_(otherStaff).error, 'Not allowed.');

resetState();
props.DASH_ALLOWED_EMAILS = 'kristen@stormkingconsulting.co';
var stanBlocked = signedPayload({ actor: ACTOR });
stanBlocked.sig = sign(stanBlocked);
assert.strictEqual(admin.adminApiVerify_(stanBlocked).error, 'Not allowed.');
var kristen = signedPayload({ actor: 'Kristen@StormKingConsulting.co' });
kristen.sig = sign(kristen);
var kristenOk = admin.adminApiVerify_(kristen);
assert.strictEqual(kristenOk.ok, true);
assert.strictEqual(kristenOk.actor, 'kristen@stormkingconsulting.co');

// Default allowlist includes the six staff addresses.
resetState();
assert.deepStrictEqual(admin.adminApiAllowedEmails_(), [
  'stan@stormkingconsulting.co',
  'kristen@stormkingconsulting.co',
  'grace@stormkingconsulting.co',
  'hannah@stormkingconsulting.co',
  'evin@stormkingconsulting.co',
  'events@stormkingconsulting.co'
]);

// --- Unknown action ---
resetState();
stubActions();
var unknown = signedPayload({ action: 'eval' });
unknown.sig = sign(unknown);
var unknownOut = admin.processAdminApiRequest_(unknown);
assert.strictEqual(unknownOut.ok, false);
assert.strictEqual(unknownOut.error, 'Unknown action.');
assert.strictEqual(admin.getAdminActorEmail_(), null);

resetState();
var lookup = signedPayload({ action: 'makeAdminApiSecret' });
lookup.sig = sign(lookup);
assert.strictEqual(admin.processAdminApiRequest_(lookup).error, 'Unknown action.');

// --- Allowlisted dispatch ---
resetState();
var seen = [];
stubActions(function () {
  seen.push({ name: this && this.name, args: Array.prototype.slice.call(arguments) });
  return { called: true, args: Array.prototype.slice.call(arguments) };
});
global.getDashboardData = function () { return { events: [{ row: 2 }] }; };
global.setRsvpStatus = function (eventRow, sheetRow, status, note) {
  return {
    success: true,
    eventRow: eventRow,
    sheetRow: sheetRow,
    status: status,
    note: note,
    reviewer: (typeof getReviewerEmail_ === 'function') ? getReviewerEmail_() : admin.getAdminActorEmail_()
  };
};
global.getLandingEditorPayload = function (eventRow, variant) {
  return { eventRow: eventRow, variant: variant };
};

var dash = admin.processAdminApiRequest_(signedPayload({ action: 'getDashboardData', args: [] }));
assert.strictEqual(dash.ok, true);
assert.deepStrictEqual(dash.data, { events: [{ row: 2 }] });

var rsvpPayload = signedPayload({
  action: 'setRsvpStatus',
  args: [12, 4, 'Approved', 'Looks good'],
  actor: 'hannah@stormkingconsulting.co'
});
rsvpPayload.sig = sign(rsvpPayload);
var rsvp = admin.processAdminApiRequest_(rsvpPayload);
assert.strictEqual(rsvp.ok, true);
assert.strictEqual(rsvp.data.eventRow, 12);
assert.strictEqual(rsvp.data.sheetRow, 4);
assert.strictEqual(rsvp.data.status, 'Approved');

var editor = admin.processAdminApiRequest_(signedPayload({
  action: 'getEventEditorData',
  args: [8, 'b']
}));
assert.strictEqual(editor.ok, true);
assert.deepStrictEqual(editor.data, { eventRow: 8, variant: 'b' });

var landing = admin.processAdminApiRequest_(signedPayload({
  action: 'getLandingEditorPayload',
  args: [8, 'a']
}));
assert.strictEqual(landing.ok, true);
assert.strictEqual(landing.data.variant, 'a');

admin.adminApiActionNames_().forEach(function (name) {
  resetState();
  stubActions(function () { return { action: name }; });
  if (name === 'getEventEditorData' || name === 'getLandingEditorPayload') {
    global.getLandingEditorPayload = function () { return { action: name }; };
  } else {
    global[name] = function () { return { action: name }; };
  }
  var payload = signedPayload({ action: name, args: [] });
  var out = admin.processAdminApiRequest_(payload);
  assert.strictEqual(out.ok, true, name + ' should dispatch');
  assert.strictEqual(out.data.action, name);
});

// --- Staff context attribution + cleanup on error ---
var approvalsSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'Approvals.js'), 'utf8');
var settingsSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'LandingPageSettings.js'), 'utf8');
var staffCtx = {
  ADMIN_ACTOR_EMAIL_: null,
  Session: { getActiveUser: function () { return { getEmail: function () { return ''; } }; } },
  CONFIG: { APPROVER_DOMAIN: 'stormkingconsulting.co', APPROVAL_ALLOW_UNIDENTIFIED: false },
  Logger: { log: function () {} }
};
vm.createContext(staffCtx);
vm.runInContext(approvalsSrc, staffCtx);
vm.runInContext(settingsSrc, staffCtx);

assert.strictEqual(staffCtx.getReviewerEmail_(), '');
assert.strictEqual(staffCtx.isStaffViewer_(), false);

staffCtx.ADMIN_ACTOR_EMAIL_ = 'grace@stormkingconsulting.co';
assert.strictEqual(staffCtx.isStaffViewer_(), true);
assert.strictEqual(staffCtx.getReviewerEmail_(), 'grace@stormkingconsulting.co');
staffCtx.requireStaff_();

staffCtx.ADMIN_ACTOR_EMAIL_ = null;
assert.strictEqual(staffCtx.isStaffViewer_(), false);
assert.throws(function () { staffCtx.requireStaff_(); }, /internal Storm King link/);

resetState();
global.getReviewerEmail_ = staffCtx.getReviewerEmail_;
global.isStaffViewer_ = staffCtx.isStaffViewer_;
var captured = null;
global.triageGuestRsvp = function () {
  captured = {
    actor: admin.getAdminActorEmail_(),
    staff: staffCtx.isStaffViewer_(),
    reviewer: staffCtx.getReviewerEmail_()
  };
  // Mirror Apps Script globals during the request.
  staffCtx.ADMIN_ACTOR_EMAIL_ = admin.getAdminActorEmail_();
  captured.staff = staffCtx.isStaffViewer_();
  captured.reviewer = staffCtx.getReviewerEmail_();
  throw new Error('triage failed');
};
var boom = signedPayload({
  action: 'triageGuestRsvp',
  args: [3, 9, 'Confirm'],
  actor: 'grace@stormkingconsulting.co'
});
boom.sig = sign(boom);
var boomOut = admin.processAdminApiRequest_(boom);
assert.strictEqual(boomOut.ok, false);
assert.strictEqual(boomOut.error, 'triage failed');
assert.strictEqual(captured.actor, 'grace@stormkingconsulting.co');
assert.strictEqual(captured.staff, true);
assert.strictEqual(captured.reviewer, 'grace@stormkingconsulting.co');
assert.strictEqual(admin.getAdminActorEmail_(), null);
staffCtx.ADMIN_ACTOR_EMAIL_ = admin.getAdminActorEmail_();
assert.strictEqual(staffCtx.isStaffViewer_(), false);
assert.strictEqual(staffCtx.getReviewerEmail_(), '');

resetState();
global.setRsvpStatus = function () {
  staffCtx.ADMIN_ACTOR_EMAIL_ = admin.getAdminActorEmail_();
  return { reviewer: staffCtx.getReviewerEmail_(), staff: staffCtx.isStaffViewer_() };
};
var attributed = signedPayload({
  action: 'setRsvpStatus',
  args: [2, 5, 'Approved'],
  actor: 'evin@stormkingconsulting.co'
});
attributed.sig = sign(attributed);
var attributedOut = admin.processAdminApiRequest_(attributed);
assert.strictEqual(attributedOut.ok, true);
assert.strictEqual(attributedOut.data.reviewer, 'evin@stormkingconsulting.co');
assert.strictEqual(attributedOut.data.staff, true);
assert.strictEqual(admin.getAdminActorEmail_(), null);

// --- Routing helpers ---
assert.strictEqual(admin.isAdminApiRequest_({ api: 'admin' }), true);
assert.strictEqual(admin.isAdminApiRequest_({ api: 'rsvp' }), false);
assert.strictEqual(admin.routeAdminPost_({ postData: { contents: '{"api":"rsvp"}' } }), null);

resetState();
stubActions();
global.getDashboardData = function () { return { okDash: true }; };
var routed = admin.routeAdminPost_({
  postData: { contents: JSON.stringify(signedPayload({ action: 'getDashboardData', args: [] })) }
});
assert.ok(routed);
assert.deepStrictEqual(JSON.parse(routed.getContent()), { ok: true, data: { okDash: true } });

var dashApiSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'DashApi.js'), 'utf8');
var adminIdx = dashApiSrc.indexOf('routeAdminPost_');
var publicIdx = dashApiSrc.indexOf('routePublicPost_');
assert.ok(adminIdx !== -1 && publicIdx !== -1 && adminIdx < publicIdx, 'admin routing must run before public RSVP');

// --- Secret helper never returns the secret ---
resetState();
props = {};
var made = admin.makeAdminApiSecret();
assert.strictEqual(made, 'saved');
assert.ok(props.ADMIN_API_SECRET);
assert.strictEqual(props.ADMIN_API_SECRET.length, 64);
assert.notStrictEqual(made, props.ADMIN_API_SECRET);
assert.strictEqual(admin.makeAdminApiSecret(), 'already set');

// --- Source guards ---
var adminSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'AdminApi.js'), 'utf8');
assert.ok(adminSrc.indexOf('eval(') === -1);
assert.ok(adminSrc.indexOf('new Function') === -1);
assert.ok(!/\[\s*action\s*\]/.test(adminSrc));

var srcDir = path.join(__dirname, '..', 'src');
var srcText = fs.readdirSync(srcDir).filter(function (name) { return name.slice(-3) === '.js'; }).map(function (name) {
  return fs.readFileSync(path.join(srcDir, name), 'utf8');
}).join('\n');
admin.adminApiActionNames_().forEach(function (name) {
  if (name === 'getEventEditorData') {
    assert.ok(srcText.indexOf('function getLandingEditorPayload(') !== -1);
    return;
  }
  assert.ok(srcText.indexOf('function ' + name + '(') !== -1, name + ' must exist in src/');
});

var manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'appsscript.json'), 'utf8'));
assert.strictEqual(manifest.webapp.executeAs, 'USER_DEPLOYING');
assert.strictEqual(manifest.webapp.access, 'ANYONE_ANONYMOUS');

console.log('admin-api.test.js: all assertions passed');

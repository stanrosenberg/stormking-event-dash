/**
 * WebsitePublish.gs · CODE_VERSION 78 · A new version of stormkingconsulting.co
 * whenever the events change (Stan, 11/7: "write a new version of the website
 * to post whenever an event is added so we can keep that updated too").
 *
 * WHAT IT DOES. Every hour (from the follow-up sweep) the Dash compares the
 * events that should be on the site (upcoming, "Show on website" switched on)
 * with the last version it published. When they differ (an event was added,
 * changed, or its date passed) it:
 *   1. reads the live homepage (WEBSITE_URL, default stormkingconsulting.co),
 *   2. rewrites ONLY the events block between the two marker lines
 *        <!-- SK-EVENTS:START -->  …  <!-- SK-EVENTS:END -->
 *      (or the inside of <div id="sk-events">), leaving the rest untouched,
 *   3. saves the new index.html to a "Storm King website versions" Drive folder,
 *   4. if a Netlify token is saved, makes a Netlify DRAFT deploy (a private
 *      preview link, nothing public changes), and
 *   5. says so in the morning Slack digest and in What needs me on the Dash:
 *      Preview · Publish.
 * Publishing is one click (Publish on the Dash). With Netlify connected it makes
 * the draft live; without it, the Dash hands over the file to drag into Netlify
 * → Deploys, then "I've posted it". Script Property WEBSITE_AUTO_PUBLISH = on
 * skips the click.
 *
 * SAFETY. Nothing outside the marked events block changes. If the markers
 * aren't on the page, nothing is built (the Dash says to add them once). If the
 * Netlify site uses Netlify Functions, the API path is skipped (a file-only
 * deploy would drop them) and the file route is used instead.
 *
 * KEYS (Stan, via Setup → saveApiKeys): NETLIFY_TOKEN (a personal access token)
 * and NETLIFY_SITE_ID (Site configuration → Site ID). Optional.
 */

var WEBSITE_URL_DEFAULT_ = 'https://stormkingconsulting.co/';
var SKE_START_ = '<!-- SK-EVENTS:START -->';
var SKE_END_ = '<!-- SK-EVENTS:END -->';

function webProps_() { return PropertiesService.getScriptProperties(); }
function websiteUrl_() { return webProps_().getProperty('WEBSITE_URL') || WEBSITE_URL_DEFAULT_; }
function webEsc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/** One card, the same markup as the live snippet so the look matches the site. */
function websiteCardHtml_(ev) {
  var row = function (label, value) { return value ? '<dt style="font-weight: 800; color: #5E6B69;">' + label + '</dt><dd style="margin: 0;">' + webEsc_(value) + '</dd>' : ''; };
  var band = [ev.dateLabel, ev.city].filter(Boolean).join(' · ') + (ev.status === 'waitlist' ? ' · Waitlist' : '');
  var when = [ev.dateLong, ev.time].filter(Boolean).join(', ');
  var confirmed = (ev.confirmed && ev.confirmed.length >= 3)
    ? '<p style="margin: 0; background: #E8F1EF; border-radius: 10px; padding: 10px 14px; font-size: 14px; color: #225C53;"><strong>Confirmed:</strong> Leaders at ' + webEsc_(ev.confirmed.slice(0, 3).join(', ')) + ' &amp; more</p>' : '';
  var button = ev.status === 'closed'
    ? '<p style="margin-top: auto; font-size: 15px; font-weight: 800; color: #5E6B69;">Requests closed</p>'
    : '<a href="' + webEsc_(ev.url) + '" target="_blank" rel="noopener" style="align-self: flex-start; margin-top: auto; background: #225C53; color: #FFFFFF; text-decoration: none; font-weight: 800; font-size: 15px; padding: 14px 24px; border-radius: 30px;">' + (ev.status === 'waitlist' ? 'Join the waitlist' : 'Request a seat') + ' &rarr;</a>';
  return '<article style="background: #FFFFFF; border: 1px solid #DCE2D3; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column;">' +
    '<div style="background: #225C53; padding: 12px 26px; font-size: 13px; font-weight: 800; letter-spacing: 1.5px; text-transform: uppercase; color: #FFFFFF;">' + webEsc_(band) + '</div>' +
    '<div style="padding: 24px 26px 28px; display: flex; flex-direction: column; gap: 14px; flex: 1;">' +
      '<h3 style="margin: 0; font-size: 24px; font-weight: 800; color: #17453F;">' + webEsc_(ev.title) + '</h3>' +
      '<dl style="margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; font-size: 15px; line-height: 1.45;">' +
        row('When', when) + row('Where', ev.venue) + row('Hosts', ev.hosts) + row('For', ev.audience) + '</dl>' +
      (ev.blurb ? '<p style="margin: 0; font-size: 16px; line-height: 1.6; color: #3B4746;">' + webEsc_(ev.blurb) + '</p>' : '') +
      confirmed + button + '</div></article>';
}

function websiteSectionHtml_(events) {
  if (!events.length) return '<p style="font-size: 16px; color: #3B4746;">New dates are on the way. Members hear first, so <a href="mailto:stan@stormkingconsulting.co" style="color: #225C53; font-weight: 800;">drop us a line</a> to be on the list.</p>';
  return '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 22px;">' + events.map(websiteCardHtml_).join('') + '</div>';
}

/** Only what changes the page: titles, dates, places, links, status, the confirmed brands. */
function websiteFingerprint_(events) {
  var s = JSON.stringify(events.map(function (e) { return [e.id, e.title, e.date, e.time, e.venue, e.city, e.hosts, e.audience, e.blurb, e.status, e.url, (e.confirmed || []).join('|')]; }));
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
}

/** Swap the events block in a page. Returns null when neither marker style is there. */
function replaceEventsBlock_(page, section) {
  var a = page.indexOf(SKE_START_), b = page.indexOf(SKE_END_);
  if (a !== -1 && b > a) return page.substring(0, a + SKE_START_.length) + '\n' + section + '\n' + page.substring(b);
  var m = page.match(/<div[^>]*\bid=["']sk-events["'][^>]*>/i);
  if (!m) return null;
  var open = page.indexOf(m[0]) + m[0].length, depth = 1, i = open, re = /<\/?div\b[^>]*>/gi, t;
  re.lastIndex = open;
  while ((t = re.exec(page))) { depth += t[0].charAt(1) === '/' ? -1 : 1; if (!depth) { i = t.index; break; } }
  if (depth) return null;
  return page.substring(0, open) + '\n' + section + '\n' + page.substring(i);
}

function websiteSummary_(events) {
  return events.length ? events.map(function (e) { return e.dateLabel + ' ' + e.title; }).join('; ') : 'no published upcoming events';
}

/** Build the new page from the live one. { ok, html, events, fingerprint, error } */
function buildWebsiteVersion_() {
  var events = buildWebsiteEvents_();
  var res = UrlFetchApp.fetch(websiteUrl_(), { muteHttpExceptions: true, followRedirects: true, headers: { 'Cache-Control': 'no-cache' } });
  if (res.getResponseCode() !== 200) return { ok: false, error: 'Couldn\'t read ' + websiteUrl_() + ' (' + res.getResponseCode() + ').' };
  var page = res.getContentText('UTF-8');
  var out = replaceEventsBlock_(page, websiteSectionHtml_(events));
  if (out === null) return { ok: false, events: events, error: 'The site has no events markers yet. Add <!-- SK-EVENTS:START --> and <!-- SK-EVENTS:END --> around the "What\'s coming up" cards once (DEPLOY.md, "Website versions").' };
  return { ok: true, html: out, unchanged: out === page, events: events, fingerprint: websiteFingerprint_(events) };
}

function websiteFolder_() {
  var id = webProps_().getProperty('WEBSITE_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('Storm King website versions');
  webProps_().setProperty('WEBSITE_FOLDER_ID', f.getId());
  return f;
}

// ───────────────────────── Netlify (optional) ─────────────────────────

function netlifyFetch_(method, path, payload, raw) {
  var token = webProps_().getProperty('NETLIFY_TOKEN');
  var opts = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token } };
  if (raw !== undefined) { opts.contentType = 'application/octet-stream'; opts.payload = raw; }
  else if (payload) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(payload); }
  var r = UrlFetchApp.fetch('https://api.netlify.com/api/v1' + path, opts);
  var body = null; try { body = JSON.parse(r.getContentText() || 'null'); } catch (e) {}
  return { ok: r.getResponseCode() >= 200 && r.getResponseCode() < 300, code: r.getResponseCode(), data: body };
}
function netlifyOn_() { var p = webProps_(); return !!(p.getProperty('NETLIFY_TOKEN') && p.getProperty('NETLIFY_SITE_ID')); }
function sha1Hex_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, text, Utilities.Charset.UTF_8)
    .map(function (b) { var h = (b < 0 ? b + 256 : b).toString(16); return h.length === 1 ? '0' + h : h; }).join('');
}

/**
 * A draft deploy: every file of the live deploy, with index.html swapped.
 * Returns { ok, deployId, previewUrl, error, fallback }.
 */
function netlifyDraftDeploy_(html) {
  var site = webProps_().getProperty('NETLIFY_SITE_ID');
  var s = netlifyFetch_('get', '/sites/' + site);
  if (!s.ok || !s.data || !s.data.published_deploy) return { ok: false, fallback: true, error: 'Netlify said no (' + s.code + ') reading the site.' };
  var live = s.data.published_deploy;
  if ((live.available_functions || []).length || (live.functions || []).length) return { ok: false, fallback: true, error: 'The site uses Netlify Functions, so a file-only deploy could drop them. Use the file instead.' };
  var files = {};
  for (var page = 1; page <= 30; page++) {
    var f = netlifyFetch_('get', '/deploys/' + live.id + '/files?page=' + page + '&per_page=100');
    if (!f.ok) return { ok: false, fallback: true, error: 'Netlify said no (' + f.code + ') listing the live files.' };
    (f.data || []).forEach(function (x) { files[x.id || x.path] = x.sha; });
    if (!f.data || f.data.length < 100) break;
  }
  if (!files['/index.html']) return { ok: false, fallback: true, error: 'The live site has no /index.html.' };
  files['/index.html'] = sha1Hex_(html);
  var d = netlifyFetch_('post', '/sites/' + site + '/deploys', { files: files, draft: true, title: 'Event Dash: events update' });
  if (!d.ok || !d.data) return { ok: false, fallback: true, error: 'Netlify said no (' + d.code + ') to the draft deploy.' };
  if ((d.data.required || []).indexOf(files['/index.html']) !== -1) {
    var up = netlifyFetch_('put', '/deploys/' + d.data.id + '/files/index.html', null, Utilities.newBlob(html, 'text/html').getBytes());
    if (!up.ok) return { ok: false, fallback: true, error: 'Netlify said no (' + up.code + ') to the upload.' };
  }
  return { ok: true, deployId: d.data.id, previewUrl: d.data.deploy_ssl_url || d.data.deploy_url || '' };
}

// ───────────────────────── the hourly check ─────────────────────────

function websitePending_() { try { return JSON.parse(webProps_().getProperty('WEBSITE_PENDING') || 'null'); } catch (e) { return null; } }

/** Hourly (from sweepEventFollowUps). Makes a new version when the events changed. */
function checkWebsiteVersion_() {
  if (isTestMode_()) return 'test copy';
  var props = webProps_(), events = buildWebsiteEvents_(), fp = websiteFingerprint_(events);
  var pending = websitePending_();
  if (fp === props.getProperty('WEBSITE_PUBLISHED_FP') || (pending && pending.fingerprint === fp)) return 'up to date';
  var v = buildWebsiteVersion_();
  if (!v.ok) {
    if (props.getProperty('WEBSITE_LAST_ERROR') !== v.error) {
      props.setProperty('WEBSITE_LAST_ERROR', v.error);
      try { slackNote_({ text: 'Website: couldn\'t prepare a new version. ' + v.error, type: 'website' }); } catch (se) {}
    }
    return v.error;
  }
  props.deleteProperty('WEBSITE_LAST_ERROR');
  if (v.unchanged) { props.setProperty('WEBSITE_PUBLISHED_FP', fp); props.deleteProperty('WEBSITE_PENDING'); return 'site already shows these events'; }
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HHmm');
  var file = websiteFolder_().createFile('index ' + stamp + '.html', v.html, 'text/html');
  var rec = { fingerprint: fp, at: new Date().toISOString(), fileId: file.getId(), fileUrl: file.getUrl(), summary: websiteSummary_(v.events), count: v.events.length };
  if (netlifyOn_()) {
    var n = netlifyDraftDeploy_(v.html);
    if (n.ok) { rec.deployId = n.deployId; rec.previewUrl = n.previewUrl; } else rec.netlifyError = n.error;
  }
  props.setProperty('WEBSITE_PENDING', JSON.stringify(rec));
  if (props.getProperty('WEBSITE_AUTO_PUBLISH') === 'on' && rec.deployId) return publishWebsite_('Auto').message;
  try { slackNote_({ text: 'Website: a new version is ready. Preview and publish it on the Dash.', type: 'website' }); } catch (se2) {}
  return 'new version ready';
}

function publishWebsite_(by) {
  var props = webProps_(), rec = websitePending_();
  if (!rec) return { success: false, message: 'There\'s no new version waiting.' };
  if (rec.deployId && netlifyOn_()) {
    var r = netlifyFetch_('post', '/sites/' + props.getProperty('NETLIFY_SITE_ID') + '/deploys/' + rec.deployId + '/restore');
    if (!r.ok) return { success: false, message: 'Netlify said no (' + r.code + '). The draft is still there: ' + (rec.previewUrl || '') };
    props.setProperty('WEBSITE_PUBLISHED_FP', rec.fingerprint);
    props.deleteProperty('WEBSITE_PENDING');
    try { slackNote_({ text: 'Website updated' + (by ? ' by ' + by : '') + '.', type: 'website' }); } catch (se) {}
    return { success: true, live: true, message: 'Published. stormkingconsulting.co now shows ' + rec.count + ' event' + (rec.count === 1 ? '' : 's') + '.' };
  }
  return { success: true, live: false, fileUrl: rec.fileUrl, downloadUrl: 'https://drive.google.com/uc?export=download&id=' + rec.fileId,
           message: 'Download index.html and drag it into Netlify → Deploys (or replace index.html wherever the site lives), then click "I\'ve posted it".' };
}

// ───────────────────────── Dash ─────────────────────────

/** Staff (Dash): is a new website version waiting? */
function getWebsiteStatus() {
  requireStaff_();
  var rec = websitePending_(), err = webProps_().getProperty('WEBSITE_LAST_ERROR');
  return { success: true, pending: rec ? { summary: rec.summary, count: rec.count, at: rec.at, previewUrl: rec.previewUrl || '', fileUrl: rec.fileUrl, netlify: !!rec.deployId, netlifyError: rec.netlifyError || '' } : null,
           error: err || '', previewPage: getInternalBaseUrl() + '?view=websitepreview' };
}
/** Staff (Dash): publish the waiting version (Netlify) or get the file to post. */
function publishWebsiteNow() { requireStaff_(); return publishWebsite_(reviewerDisplayName_(getReviewerEmail_())); }
/** Staff (Dash): after posting the file by hand. */
function markWebsitePosted() {
  requireStaff_();
  var rec = websitePending_(); if (!rec) return { success: true };
  webProps_().setProperty('WEBSITE_PUBLISHED_FP', rec.fingerprint);
  webProps_().deleteProperty('WEBSITE_PENDING');
  return { success: true };
}
/** Staff (Dash): build now instead of waiting for the hourly check. */
function checkWebsiteNow() { requireStaff_(); var m = checkWebsiteVersion_(); return { success: true, message: m, status: getWebsiteStatus() }; }

/** ?view=websitepreview (staff): the waiting version, with the live site's images and styles. */
function doGetWebsitePreview_(e) {
  if (!isStaffViewer_()) return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:40px">Open this from the Event Dash on the internal link.</p>');
  var rec = websitePending_();
  if (!rec) return HtmlService.createHtmlOutput('<p style="font-family:sans-serif;padding:40px">No new website version is waiting. The site already shows the current events.</p>');
  var html = DriveApp.getFileById(rec.fileId).getBlob().getDataAsString('UTF-8');
  html = html.replace(/<head([^>]*)>/i, '<head$1><base href="' + websiteUrl_() + '">');
  return HtmlService.createHtmlOutput(html).setTitle('Website preview').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

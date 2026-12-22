/**
 * LinkedInPost.gs · CODE_VERSION 78 · LinkedIn post drafts for events
 * (Stan, 11/7: "create a LinkedIn post draft following the style of some of
 * our recent ones for events").
 *
 * STYLE: paste 3 to 5 recent Storm King event posts into one Google Doc, then
 * run setLinkedInExamplesDoc('<doc link or id>') once. Every draft is written
 * to match those posts. Until that doc is set, a short house style guide is
 * used (below), and the recap says so.
 *
 * WHAT GOES IN: event title, type, city, venue, date, sponsors, the attendance
 * count, the seniority mix, and any recap notes marked Summary or Highlight
 * that are switched into the sponsor version. Guest names are NEVER sent to the
 * model or put in a post. Brands in the room go in only when you tick
 * "Mention brands in the room" (off by default: guests didn't agree to be
 * named publicly).
 *
 * WHEN: the hourly follow-up sweep makes a draft once, 1 to 3 days after the
 * event, as soon as attendance is marked, and tells Slack. The recap's
 * "LinkedIn post" box shows it with Copy and Write another. Nothing is ever posted.
 * Needs CLAUDE_API_KEY (already used by the Dash's AI content).
 */

var LI_SHEET_ = 'Event LinkedIn Drafts';
var LI_HEADERS_ = ['Event', 'Draft', 'Made At', 'Made By', 'Brands Mentioned', 'Used Examples'];
var LI_STYLE_FALLBACK_ =
  '- First person, from Stan. Warm, casual, a little playful; short paragraphs, 80 to 180 words.\n' +
  '- Open with a hook about the room or the conversation, not "We hosted an event".\n' +
  '- Thank the sponsor(s) by name, once, as hosts and partners. Never sell their product.\n' +
  '- Say who was in the room by role and seniority (e.g. "CMOs and growth leads from DTC brands"), never by person.\n' +
  '- One line on what people talked about or took away, if the notes give it.\n' +
  '- End with a light line about the next one or an invite to reach out. 0 to 3 hashtags, no emoji walls.\n' +
  '- No em dashes. No corporate filler ("thrilled", "synergy", "game-changer").';

function liSheet_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sh = ss.getSheetByName(LI_SHEET_);
  if (!sh) {
    sh = ss.insertSheet(LI_SHEET_);
    sh.getRange(1, 1, 1, LI_HEADERS_.length).setValues([LI_HEADERS_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Run once from the editor with the Google Doc of example posts. */
function setLinkedInExamplesDoc(docLinkOrId) {
  var id = String(docLinkOrId || '').match(/[-\w]{25,}/);
  if (!id) return 'Paste the Google Doc link or id between the brackets: setLinkedInExamplesDoc("...")';
  var text = DocumentApp.openById(id[0]).getBody().getText();
  PropertiesService.getScriptProperties().setProperty('LINKEDIN_EXAMPLES_DOC_ID', id[0]);
  return 'Saved. ' + text.length + ' characters of example posts will guide every LinkedIn draft.';
}

function linkedInExamples_() {
  var id = PropertiesService.getScriptProperties().getProperty('LINKEDIN_EXAMPLES_DOC_ID');
  if (!id) return '';
  try { return DocumentApp.openById(id).getBody().getText().trim().substring(0, 8000); }
  catch (e) { Logger.log('linkedInExamples_: ' + e.message); return ''; }
}

/** The facts the model is allowed to use. No guest names, no emails. */
function linkedInFacts_(R, includeBrands) {
  var e = R.event || {};
  var came = R.attendanceRecorded ? (R.counts.checkedIn || 0) + (R.counts.walkIns || 0) : (R.counts.approved || 0);
  var facts = [
    'Event: ' + e.title,
    'Format: ' + (e.type || 'event'),
    'When: ' + String(e.date || '').substring(0, 10),
    'Where: ' + [e.venue, e.city].filter(Boolean).join(', '),
    'Sponsors / co-hosts: ' + (e.sponsors || 'none'),
    'Who it was for: ' + (e.audience || 'senior marketing and growth leaders at consumer brands'),
    'Brand-side guests ' + (R.attendanceRecorded ? 'who came' : 'approved') + ': ' + (R.attendees || []).length + ' (total in the room incl. hosts: ' + came + ')',
    'Seniority mix: ' + (R.seniority || []).filter(function (s) { return s.count; }).map(function (s) { return s.label + ' ' + s.count; }).join(', ')
  ];
  if (includeBrands && (R.brands || []).length) {
    facts.push('Brands in the room (OK to name): ' + R.brands.slice(0, 12).map(function (b) { return b.name; }).join(', '));
  }
  var notes = (R.notes || []).filter(function (n) { return n.share && (n.type === 'Summary' || n.type === 'Highlight') && n.text; });
  if (notes.length) facts.push('Team notes (paraphrase, never quote a guest by name):\n' + notes.map(function (n) { return '- ' + String(n.text).substring(0, 400); }).join('\n'));
  return facts.join('\n');
}

function linkedInPrompt_(R, examples, opts) {
  opts = opts || {};
  return 'You write LinkedIn posts for Stan, founder of Storm King, a network of senior marketing and growth leaders at consumer brands. ' +
    'Write ONE LinkedIn post recapping the event below.\n\n' +
    (examples ? 'Match the voice, length, structure and formatting of these recent Storm King event posts (style only; do not reuse their facts):\n<examples>\n' + examples + '\n</examples>\n\n'
              : 'House style:\n' + LI_STYLE_FALLBACK_ + '\n\n') +
    'Facts you may use (use nothing else, invent no numbers, quotes or names):\n<facts>\n' + linkedInFacts_(R, opts.includeBrands) + '\n</facts>\n\n' +
    'Rules: never name or describe an individual guest; ' + (opts.includeBrands ? 'you may name the brands listed; ' : 'do not name any guest\'s company; ') +
    'tag sponsors as plain names (Stan adds the @ tags); no em dashes.' +
    (opts.extra ? '\nAlso: ' + String(opts.extra).substring(0, 300) : '') +
    '\n\nReturn only the post text.';
}

function liSaveDraft_(slug, draft, includeBrands, usedExamples, by) {
  liSheet_().appendRow([slug, draft, new Date(), by || '', includeBrands ? 'Yes' : 'No', usedExamples ? 'Yes' : 'No']);
}

function liLatest_(slug) {
  var sh = liSheet_();
  if (sh.getLastRow() < 2) return null;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, LI_HEADERS_.length).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]) === slug) {
      return { draft: String(rows[i][1]), at: rows[i][2] instanceof Date ? Utilities.formatDate(rows[i][2], Session.getScriptTimeZone(), 'MMM d, h:mm a') : String(rows[i][2]),
               by: String(rows[i][3]), brands: String(rows[i][4]) === 'Yes', usedExamples: String(rows[i][5]) === 'Yes' };
    }
  }
  return null;
}

function liClean_(text) {
  return String(text || '').replace(/\s*[—–]\s*/g, ', ').replace(/^["\s]+|["\s]+$/g, '').trim();
}

function makeLinkedInDraft_(slug, opts, by) {
  var R = buildRecap_(slug);
  if (!R || !R.success) return { success: false, error: (R && R.error) || 'Event not found.' };
  var examples = linkedInExamples_();
  var draft = liClean_(callClaude_(linkedInPrompt_(R, examples, opts)));
  if (!draft) return { success: false, error: 'The AI came back empty. Try again.' };
  liSaveDraft_(slug, draft, !!(opts && opts.includeBrands), !!examples, by);
  return { success: true, draft: draft, usedExamples: !!examples };
}

/** Staff (recap): latest draft for this event. */
function getLinkedInDraft(eventId) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  var props = PropertiesService.getScriptProperties();
  return { success: true, latest: liLatest_(checkinSlug_(ev.eventName)),
           hasExamples: !!props.getProperty('LINKEDIN_EXAMPLES_DOC_ID'), hasKey: !!props.getProperty('CLAUDE_API_KEY') };
}

/** Staff (recap): write a new draft. opts: { includeBrands, extra } */
function generateLinkedInPost(eventId, opts) {
  requireStaff_();
  var ev = getEventByIdLite_(eventId);
  if (!ev) return { success: false, error: 'Event not found.' };
  try {
    return makeLinkedInDraft_(checkinSlug_(ev.eventName), opts || {}, reviewerDisplayName_(getReviewerEmail_()));
  } catch (e) { return { success: false, error: e.message }; }
}

/** Hourly (from sweepEventFollowUps): one auto draft per event, 1 to 3 days after, once attendance is marked. */
function autoLinkedInDrafts_() {
  if (!PropertiesService.getScriptProperties().getProperty('CLAUDE_API_KEY')) return 0;
  var tz = Session.getScriptTimeZone();
  var from = Utilities.formatDate(new Date(Date.now() - 3 * 86400000), tz, 'yyyy-MM-dd');
  var to = Utilities.formatDate(new Date(Date.now() - 86400000), tz, 'yyyy-MM-dd');
  var made = 0;
  getEventsFromConfig_lite_().forEach(function (ev) {
    var d = String(ev.eventDate || '').substring(0, 10);
    if (!d || d < from || d > to || made >= 2) return;
    var slug = checkinSlug_(ev.eventName);
    if (liLatest_(slug)) return;
    try {
      var R = buildRecap_(slug);
      if (!R || !R.success || !R.attendanceRecorded) return;
      var r = makeLinkedInDraft_(slug, {}, 'Auto');
      if (r.success) {
        made++;
        try { slackEventNote_(ev, 'LinkedIn post draft is ready on the <' + getInternalBaseUrl() + '?view=recap&event=' + slug + '|recap>.', 'linkedin'); } catch (se) {}
      }
    } catch (e) { Logger.log('autoLinkedInDrafts_ ' + ev.eventName + ': ' + e.message); }
  });
  return made;
}

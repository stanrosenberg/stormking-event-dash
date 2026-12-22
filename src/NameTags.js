/**
 * NameTags.gs · CODE_VERSION 80 · Name tags and the one-box name question.
 *
 * NAME TAGS (Kristen call 10/29: Evin and Grace are doing name tags).
 * ?view=nametags&event={slug} on the internal link, staff only. Every approved
 * guest, A–Z by last name, on Avery 5395 / 8395 badge sheets (8 per page,
 * 3⅜" × 2⅓"), plus blanks for walk-ins. The name printed is what the guest
 * typed in the new "First and Last Name as you would like it to be on your
 * name tag" box (Name Tag column), else First + Last. Company under it. Print
 * from Chrome at 100% scale, margins "None". "Copy list" gives a tab-separated
 * list for a mail merge or a label maker instead.
 *
 * CV80 LINKEDIN QR (Stan, 11/20): each tag whose guest has a LinkedIn link on
 * file gets a small QR code in the corner that opens their profile, so people
 * can connect at the table. The link comes from the event's Face Book data
 * (Enrichment tab), else a LinkedIn column on the RSVP sheet. No link, no code.
 * Codes are drawn in the browser (qrcode-generator from a CDN); "Hide QR codes"
 * in the bar, or &qr=0 on the link, prints without them.
 *
 * ONE NAME BOX FOR EVENTS ALREADY SET UP. New events get the one name box and
 * the optional consulting question by default (getDefaultQuestionTemplate).
 * useNameTagQuestion(eventRow) switches an existing event's form: First Name +
 * Last Name become the one box, and the consulting question is added after
 * Organization if it's missing. Guests who already answered keep their rows;
 * new answers still land in First Name / Last Name (split on submit), with the
 * name as typed in a new Name Tag column.
 */

/** Staff: link to the printable name tags for an event. */
function getNameTagsLink(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  return { success: true, url: getInternalBaseUrl() + '?view=nametags&event=' + checkinSlug_(ev.eventName) };
}

/** A LinkedIn profile link, cleaned to https://www.linkedin.com/..., or ''. */
function nameTagLinkedIn_(v) {
  var s = String(v || '').trim();
  if (!s) return '';
  if (/^(www\.)?linkedin\.com\//i.test(s)) s = 'https://' + s;
  if (/^\/?in\/[^\s\/]+/i.test(s)) s = 'https://www.linkedin.com/' + s.replace(/^\//, '');
  var m = s.match(/^https?:\/\/([a-z]{2,3}\.)?(www\.)?linkedin\.com\/(in|pub)\/[^\s?#]+/i);
  return m ? m[0].replace(/^https?:\/\/([a-z]{2,3}\.)?(www\.)?linkedin\.com/i, 'https://www.linkedin.com').replace(/\/+$/, '') : '';
}

/** Approved guests as { tag, first, last, company, title, linkedin }, A–Z by last name. */
function nameTagGuests_(ev) {
  if (!ev || !ev.responseSheetUrl) return [];
  var data = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0].getDataRange().getValues();
  if (data.length < 2) return [];
  var c = checkinCols_(data[0]);
  var h = data[0].map(function (x) { return String(x || '').trim().toLowerCase(); });
  var tagIdx = h.indexOf(NAME_TAG_COL.toLowerCase());
  var liIdx = -1; h.forEach(function (x, j) { if (liIdx < 0 && x.indexOf('linkedin') !== -1) liIdx = j; });
  var enrich = {}; try { enrich = getEnrichmentData_(ev.eventName) || {}; } catch (enErr) {}
  var statusIdx = statusColIndexFromHeaders_(data[0]);
  var seen = {}, out = [];
  for (var i = data.length - 1; i >= 1; i--) {  // newest row per guest wins
    var r = data[i];
    if (!rowIsAttending_(r, statusIdx)) continue;
    var first = c.first >= 0 ? String(r[c.first] || '').trim() : '';
    var last = c.last >= 0 ? String(r[c.last] || '').trim() : '';
    if (!first && c.name >= 0) { var sp = splitFullName_(r[c.name]); first = sp.first; last = sp.last; }
    var tag = tagIdx >= 0 ? String(r[tagIdx] || '').trim() : '';
    tag = tag || (first + ' ' + last).trim();
    if (!tag) continue;
    var email = c.email >= 0 ? String(r[c.email] || '').trim().toLowerCase() : '';
    var k = email || tag.toLowerCase();
    if (seen[k]) continue;
    seen[k] = 1;
    var en = enrich[(first + ' ' + last).trim().toLowerCase()] || enrich[tag.toLowerCase()] || {};
    var li = nameTagLinkedIn_(en.linkedinUrl) || (liIdx >= 0 ? nameTagLinkedIn_(r[liIdx]) : '');
    out.push({ tag: tag, first: first, last: last, company: c.org >= 0 ? cleanBrandName_(String(r[c.org] || '').trim()) || String(r[c.org] || '').trim() : '', title: c.title >= 0 ? String(r[c.title] || '').trim() : '', linkedin: li });
  }
  return out.sort(function (a, b) { return (a.last || a.tag).toLowerCase().localeCompare((b.last || b.tag).toLowerCase()) || a.tag.localeCompare(b.tag); });
}

function nameTagEsc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** ?view=nametags: staff only. Built as one page here; no template file. */
function doGetNameTags_(e, eventId) {
  var ev = eventId ? getEventByIdLite_(eventId) : null;
  if (!ev || !isStaffViewer_()) {
    return HtmlService.createHtmlOutput('<div style="font-family:Helvetica,Arial,sans-serif;text-align:center;padding:72px 20px;color:#17453F">' +
      '<h1 style="font-family:Georgia,serif;font-weight:600">' + (ev ? 'Sign in to print name tags' : 'Event not found') + '</h1>' +
      '<p style="color:#5E6B69">Open it from the Event Dash on the internal Storm King link.</p></div>');
  }
  var blanks = Math.max(0, Math.min(16, parseInt((e && e.parameter && e.parameter.blanks) || '4', 10) || 0));
  var guests = nameTagGuests_(ev);
  var title = ev.externalEventName || ev.eventName;
  var qrOff = !!(e && e.parameter && String(e.parameter.qr) === '0');
  var withLi = guests.filter(function (g) { return g.linkedin; }).length;
  var tags = guests.map(function (g) {
    var big = g.tag.length > 22 ? ' long' : '';
    var qr = g.linkedin ? '<div class="qr" data-u="' + nameTagEsc_(g.linkedin) + '" aria-label="LinkedIn QR code"><div class="qrc"></div><div class="qrl">LinkedIn</div></div>' : '';
    return '<div class="tag' + (g.linkedin ? ' hasqr' : '') + '"><div class="brand">Storm King</div><div class="nm' + big + '">' + nameTagEsc_(g.tag) + '</div><div class="co">' + nameTagEsc_(g.company) + '</div>' + qr + '</div>';
  });
  for (var b = 0; b < blanks; b++) tags.push('<div class="tag blank"><div class="brand">Storm King</div><div class="nm">&nbsp;</div><div class="co">&nbsp;</div></div>');
  // One .sheet per 8 tags so each printed page starts at the top of a new label sheet.
  var sheetsOf8 = '';
  for (var si = 0; si < tags.length; si += 8) sheetsOf8 += '<div class="sheet">' + tags.slice(si, si + 8).join('') + '</div>';
  var tsv = ['Name tag\tFirst\tLast\tCompany\tTitle\tLinkedIn'].concat(guests.map(function (g) {
    return [g.tag, g.first, g.last, g.company, g.title, g.linkedin].map(function (v) { return String(v).replace(/[\t\n]/g, ' '); }).join('\t');
  })).join('\n');
  var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Name tags · ' + nameTagEsc_(title) + '</title>' +
    '<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,600&family=Inter:wght@400;600;800&display=swap" rel="stylesheet">' +
    '<style>' +
    '*{box-sizing:border-box}body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;background:#F3F4EE;color:#3B4746}' +
    '.bar{position:sticky;top:0;background:#17453F;color:#fff;padding:14px 16px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;z-index:2}' +
    '.bar h1{font:600 20px Newsreader,Georgia,serif;margin:0;flex:1 1 240px}.bar small{display:block;font:400 13px Inter,sans-serif;color:#D3E3DF}' +
    '.bar button,.bar a{min-height:40px;padding:8px 16px;border-radius:999px;border:1.5px solid #C3CEA4;background:transparent;color:#fff;font:800 14px Inter,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '.bar button.primary{background:#C3CEA4;color:#17453F}' +
    '.sheet{width:8.5in;margin:16px auto;background:#fff;padding:.5in .6875in;display:grid;grid-template-columns:repeat(2,3.375in);grid-auto-rows:2.333in;column-gap:.375in;row-gap:0;box-shadow:0 2px 10px rgba(0,0,0,.08)}' +
    '.tag{border:1px dashed #DCE2D3;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:.2in;break-inside:avoid;position:relative}' +
    '.tag::before{content:"";position:absolute;left:0;right:0;top:0;height:.12in;background:#225C53}' +
    '.brand{font:800 9pt Inter,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#5F6C40;margin-bottom:.1in}' +
    '.nm{font:600 24pt/1.1 Newsreader,Georgia,serif;color:#17453F}.nm.long{font-size:19pt}.co{font:600 12pt Inter,sans-serif;color:#3B4746;margin-top:.08in}' +
    '.blank .nm{border-bottom:1px solid #DCE2D3;width:80%;height:.45in}' +
    '.hasqr{padding-bottom:.78in}.qr{position:absolute;right:.16in;bottom:.12in;width:.62in;text-align:center}.qrc{width:.62in;height:.62in}.qrc svg{display:block;width:100%;height:100%}' +
    '.qrl{font:600 6pt Inter,sans-serif;color:#5E6B69;margin-top:.02in;letter-spacing:.5px}body.noqr .qr{display:none}body.noqr .hasqr{padding-bottom:.2in}' +
    '@media screen and (max-width:900px){.sheet{width:auto;margin:12px;padding:12px;grid-template-columns:1fr;grid-auto-rows:auto;row-gap:10px}.tag{min-height:160px}}' +
    '@media print{body{background:#fff}.bar{display:none}.sheet{margin:0;box-shadow:none;height:10.9in;overflow:hidden;page-break-after:always;break-after:page}.sheet:last-of-type{page-break-after:auto;break-after:auto}.tag{border-color:transparent}@page{size:letter;margin:0}}' +
    '</style></head><body' + (qrOff ? ' class="noqr"' : '') + '>' +
    '<div class="bar"><h1>Name tags · ' + nameTagEsc_(title) + '<small>' + guests.length + ' approved guests + ' + blanks + ' blank · LinkedIn QR on ' + withLi + ' of ' + guests.length +
    ' <span id="qrnote"></span> · Avery 5395 / 8395, print at 100%, margins None</small></h1>' +
    (withLi ? '<button type="button" id="qrbtn" onclick="toggleQr()">' + (qrOff ? 'Show QR codes' : 'Hide QR codes') + '</button>' : '') +
    '<button type="button" onclick="copyList()">Copy list</button>' +
    '<button type="button" class="primary" onclick="window.print()">Print</button></div>' +
    (tags.length ? sheetsOf8 : '<div class="sheet"><p>No approved guests yet.</p></div>') +
    '<textarea id="tsv" style="position:fixed;left:-9999px" aria-hidden="true">' + nameTagEsc_(tsv) + '</textarea>' +
    // QR codes are drawn here from each tag's data-u (qrcode-generator; jsDelivr, then cdnjs if that fails).
    '<script>function drawQr(){if(typeof qrcode!=="function"){document.getElementById("qrnote").textContent="(QR codes couldn\'t load: check the connection)";return}' +
    'document.querySelectorAll(".qr[data-u]").forEach(function(el){var q=qrcode(0,"M");q.addData(el.getAttribute("data-u"));q.make();var n=q.getModuleCount(),p="";' +
    'for(var r=0;r<n;r++)for(var c=0;c<n;c++)if(q.isDark(r,c))p+="M"+c+","+r+"h1v1h-1z";' +
    'el.querySelector(".qrc").innerHTML=\'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 \'+n+" "+n+\'" shape-rendering="crispEdges"><path fill="#17453F" d="\'+p+\'"/></svg>\'})}' +
    'function loadQr(){var urls=["https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js","https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"],i=0;' +
    '(function next(){if(i>=urls.length){drawQr();return}var s=document.createElement("script");s.src=urls[i++];s.onload=drawQr;s.onerror=next;document.head.appendChild(s)})()}' +
    'function toggleQr(){var on=document.body.classList.toggle("noqr");document.getElementById("qrbtn").textContent=on?"Show QR codes":"Hide QR codes"}' +
    (withLi ? 'loadQr();' : '') + '</script>' +
    '<script>function copyList(){var t=document.getElementById("tsv");t.select();try{document.execCommand("copy");alert("List copied. Paste into Sheets.")}catch(e){alert("Copy blocked by the browser")}}</script>' +
    '</body></html>';
  return HtmlService.createHtmlOutput(html).setTitle('Name tags · ' + title)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Staff: switch an existing event's RSVP form to the one name box (+ consulting question). */
function useNameTagQuestion(eventRow) {
  requireStaff_();
  var ev = checkinEventByRow_(eventRow);
  if (!ev) return { success: false, error: 'Event not found.' };
  var qs = getRsvpQuestions_(ev.eventName);
  if (!qs.length) return { success: false, error: 'This event has no saved questions yet. New forms already use the one name box.' };
  var low = function (q) { return String(q.label || '').toLowerCase().trim(); };
  var changed = [];
  var firstIdx = -1;
  for (var i = 0; i < qs.length; i++) if (low(qs[i]) === 'first name') { firstIdx = i; break; }
  if (firstIdx >= 0) {
    qs[firstIdx] = { label: STANDARD_NAME_LABEL, type: 'text', options: [], required: true, sortOrder: qs[firstIdx].sortOrder, isCalendarEmail: false, scaleLabels: null };
    qs = qs.filter(function (q) { return low(q) !== 'last name'; });
    changed.push('one name box');
  } else if (!qs.some(function (q) { return isCombinedNameLabel_(q.label); })) {
    return { success: false, error: 'Couldn\'t find the First Name question to replace.' };
  }
  if (!qs.some(function (q) { return /consulting with/i.test(q.label || ''); })) {
    var orgIdx = -1;
    for (var j = 0; j < qs.length; j++) if (/^(organization|company)$/.test(low(qs[j]))) { orgIdx = j; break; }
    var cq = { label: CONSULTING_QUESTION_LABEL, type: 'text', options: [], required: false, sortOrder: 0, isCalendarEmail: false, scaleLabels: null };
    qs.splice(orgIdx >= 0 ? orgIdx + 1 : qs.length, 0, cq);
    changed.push('consulting question');
  }
  if (!changed.length) return { success: true, message: 'Already using the one name box and the consulting question.' };
  for (var k = 0; k < qs.length; k++) qs[k].sortOrder = k + 1;
  saveRsvpQuestions(ev.eventName, qs);
  return { success: true, message: 'Updated: ' + changed.join(' and ') + '.' };
}

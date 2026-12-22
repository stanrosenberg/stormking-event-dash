/**
 * CV100: Hide from Public Directory. Events can stay active in Event Dash and keep their direct /e/<slug> invite link while dropping out of ?api=events and the stormkingconsulting.co homepage feed. Header-matched Config / Event Content column "Hide from Public Directory" (Yes / blank). setEventHidden writes both sheets and clears public, website-feed, and dashboard caches. ?api=events&includeHidden=1 still lists hidden events; ?api=event&slug= returns hiddenFromDirectory: true.
 * CV99: HMAC-signed Admin API (AdminApi.gs) so dash.stormkingconsulting.co can POST allowlisted staff actions. Signature, timestamp, nonce, and actor travel in the JSON body because Apps Script web apps cannot read request headers. ADMIN_ACTOR_EMAIL_ attributes RSVP decisions and Slack logs to the signed-in teammate.
 * CV98: Privacy-safe Confirmed Brands Attending feed per event. ?api=event exposes showConfirmedBrands and confirmedBrands (brand names only). ?api=events stays sheet-only and never opens RSVP spreadsheets. Header-matched Event Content column showConfirmedBrands defaults to on when blank.
 * CV97: Cover picker, guest-list triage, archived events, hide-venue-until-confirmed, and per-event theme overrides. Public ?api=event / ?api=events expose theme, archived, and redacted venue fields. Header-matched Event Content / Config columns are created on write.
 * CV96: Public URL slugs are independent of Config Column A. Header-matched Slug and Legacy Aliases columns resolve ?event= / ?preview= / RSVP keys (Slug, then aliases, then Column A). The Event Wizard and Page basics can edit the slug and keep old keys as aliases. Read-only JSON: ?api=events, ?api=event, and POST api=rsvp for an external front-end.
 * CV95 (Stan, 2026-12-17): Member-led (Config Col Y) can hide sponsors on any event type; the "Member-led roundtable" label only shows on roundtables (LandingPage.html, WebsiteFeed.gs). refreshLandingPages() (MultiDay.gs) rebuilds landing pages after a direct sheet edit.
 * CV94 (Stan, 2026-12-17): multi-day events (MultiDay.gs, Event setup > Details > Event days): guests pick which days, capacity and waitlist per day, one calendar invite per day, per-day check-in. The RSVP Survey card lists the questions again with edit, move, delete and add, and saving questions refreshes the landing page.
 * CV90 (Stan, 2026-12-14): the LP editor has a "What's missing" list at the top (anything blank or hidden on the live page, High/Medium/Low, each linking to its card), and a sponsor logo upload that is the exact same image as a logo already on the event is stopped with an "Upload anyway" choice (uploadLpImage + lpFindDuplicateLogo_, LandingPageEditor.html).
 * CV89 (Stan, 2026-12-14): the LP editor says when the sponsor section is hidden on the live page (no sponsor names, or Member-led) with a button to the Sponsors field, and fixes or refuses sponsor website entries that are not web addresses (LandingPageEditor.html). CV88: calendar adds that failed at approval are retried (Approvals.gs).
 * Code.gs · last touched at CODE_VERSION 87 · Sponsor updates and sponsor slots (Stan, 2026-12-04). (1) Sponsor update Next up: the invites step counts as done once anyone has RSVPed (not only when an Apollo sequence is set), and the Sponsor updates panel has a Next up line the team can write; it replaces the automatic step in the weekly update and on the sponsor page until cleared (setSponsorUpdateNote). (2) The review page always offers Copy for Slack, Copy for email and Mark as sent, so a failed post to a partner channel isn't a dead end. (3) Sponsor slots: a Dash panel (header button) that reads the 2027 Event Interest Tracker and shows each event's sponsor cap, committed, soft holds, interested and open spots, with High/Medium/Low flags for over cap, lapsed or lapsing holds (Hold until column), more interest than open spots, category exclusivity clashes (Category column), duplicate rows and committed partners with no price. High and Medium flags show in What needs me (getSponsorSlots, sponsorSlotNeeds_ in SponsorUpdates.gs). Prior entry (CODE_VERSION 86): Sponsor update links and faster approvals (Stan, 2026-12-04). (1) Weekly sponsor update links didn't work when pasted by hand: the text used Slack's <url|words> form, which only links when a bot posts it, so a pasted copy carried "|event" on the end of the key and the page said the link wasn't active. sponsorUpdateText_ now writes the bare link, the review page has Copy for Slack and Copy for email (both turn older <url|words> rows into the bare link), and the previews link both forms (SponsorUpdates.gs). (2) Approvals: each decision and each new RSVP rebuilt the whole Dash (every upcoming response sheet) before answering; that now runs in the background about 15 seconds later (queueDashboardRefresh_, Perf.gs). The queue, answers and Face Book checks use the cached event list instead of a full Config + calendar read (liteEventByRow_), bulk decisions look the event up once, the approval summary is cached for 5 minutes and cleared on every change, and the queue panel updates itself after a decision instead of reloading, shows the last list and queue instantly while a fresh copy loads, and only greys out the row being saved (ApprovalQueue.html). Prior entry (CODE_VERSION 85): Merge (Stan, 2026-11-23): the CV80 package (sponsor updates, LinkedIn QR on name tags, one name box guest list fix) folded onto live CV84. Brought in: SponsorUpdates.gs (sponsor update page ?view=sponsorupdate, weekly Slack update with review ?view=sponsorpost), the doGet routes for both, the one name box readers (isCombinedNameLabel_, oneBoxCols_, oneBoxGuest_, repairOneBoxNameColumn) and column B fill on submit, NameTags.gs LinkedIn QR, the Slack Channel column on Partner Hub (PartnerHubServer.gs), the Sponsor updates Dash panel, and the CV79 sent-intro tracking in EventIntros.gs / Approvals.gs. Kept from live: the CV84 RSVP form safeguards (CV80 had its own Publish RSVP form version; live CV84 is used instead), the CV83 sponsor ICP picker, the 10/27 briefing-optional paths, the 11/7 More-shows-all toggle and the *Server.gs file names. Prior entry (CODE_VERSION 84): RSVP form safeguards (Stan, 2026-11-23). On the Zuma Shoptalk dinner (row 56) Generate All saved the RSVP questions but publishRsvpForm failed inside a try/catch that only wrote to the log, so the event had no response sheet and submitRSVP turned every landing page request away with "not yet accepting RSVPs" and kept nothing. Fixed by hand the same day. (1) Generate All and the single RSVP survey regen no longer swallow the failure: reportRsvpPublishFailure_ logs it and raises the new 'rsvpform' alert (Notify.gs, Slack right away by default), and the Dash shows it. (2) Dashboard RSVP Survey card gets a Publish RSVP form button whenever the event has questions but no response sheet (wires up the existing publishRsvp() that nothing called). (3) Daily check runRsvpFormCheck_ (Workflow.gs, from runEventAutomation) flags every upcoming event with questions and no response sheet, and What needs me shows it as a red RSVP form item. (4) getLandingData_ sends rsvpOpen; the landing page shows "Requests open soon" instead of a form that errors on submit. Prior entry (CODE_VERSION 83): Invite builder (Stan, 2026-11-11): pick the sponsor ICP the list is pulled on (either sponsor, both, or one sponsor only), and the builder says plainly it reads the ICP tab of Storm King Partner Contracts. Prior entry (CODE_VERSION 82): Merge (Stan, 2026-11-11): CV79 alerts and invites work (Notify.gs alert settings and threaded Slack, What needs me Done/Snooze/Hide, card health colors and event-day cards, InviteBuilder.gs, EventSequence.gs, IntroContacts.gs, IcpSheet.gs) folded onto live CV81, keeping the 10/27 briefing-optional hotfix (buildEventOnlyBrief_ and the no-briefing paths), the 11/7 More-shows-all-actions toggle on Dash cards, and the CheckInServer/PartnerHubServer/PartnerRecapServer file names. Prior entry (CODE_VERSION 81): see below.
 *
 * Code.gs · last touched at CODE_VERSION 81 · Merge (Stan, 2026-11-07): CV78 11/6–11/7 work (Partner Hub, website versions, Workflow, Digest, AsanaSync, survey sharing, event intros, LinkedIn drafts, new Dash layout) folded onto live CV80, keeping the 10/27 briefing-optional hotfix and the CheckInServer/PartnerRecapServer file names. Prior entry (CODE_VERSION 80): Merge (Stan, 2026-11-02): CV78 rounds 2–4 (10/30 speed and ease of use, 10/31 landing page speed, 11/1 reminders and event workflow: Ease.gs search, EventAutomation.gs, Setup.gs API keys, save pill, What needs me per person, door page home-screen tip, favicon, past events loaded after first paint) folded onto live CV79. Keeps the 10/27 briefing-optional hotfix (buildEventOnlyBrief_ and the no-briefing paths in generateQuestionsFromBriefing, generateAllEventContent and generateSingleContent; Dashboard keeps its optional-briefing prompts). Full notes: DEPLOY.md "What's new in CV78". Prior entry (CODE_VERSION 79): Merge (Stan, 2026-10-29): the 10/29 Asana + Kristen-sync release (below) combined with the 10/27 briefing-optional hotfix that was already live, so neither undoes the other. Version bumped to 79 so the Dash shows which code is running. Prior entry (CODE_VERSION 78b, 2026-10-29): Asana Event Dash requests and the Kristen sync (Stan, 2026-10-29). (1) RSVP form: new events ask one name box, "First and Last Name as you would like it to be on your name tag", split on submit into First Name / Last Name plus a Name Tag column (expandCombinedNameAnswers_), and an optional "If you're not currently full-time, what are some of the brands you're currently consulting with?"; existing events switch from the Dash (useNameTagQuestion, NameTags.gs). Regenerating questions on a saved form no longer drops the closing questions (Dashboard splitStandardQuestionBlocks). (2) Venue photo banner: Config AD/AM hold up to 8 photos, pipe-separated; the landing page hero crossfades between them; the editor adds, reorders and removes them (saveVenueImages); the first photo is still the share image. (3) Door check-in shows Face Book photos with initials fallback (getCheckinPhotos takes sheet rows, never file IDs); getPhotoBase64 now returns images only. (4) Recap: Fix attendance (setRecapAttended, addRecapAttendee), partner follow-up links (new PartnerRecap.gs/.html, ?view=partnerrecap, key per partner: High/Medium/Low, need help Yes/No with a Slack ping, notes; emails only when the link allows), Copy contacts for CRM (getRecapContacts), post-event emails in the Asana wording made as Gmail drafts only, never sent (new PostEventEmail.gs), follow-up requests from partners, the post-event survey and recap notes become Asana tasks for Stan (new AsanaTasks.gs, hourly installFollowUpSweep, needs ASANA_ACCESS_TOKEN), event photos and files on the recap and partner pages (new EventAssets.gs), thank-you and missed-you drafts made automatically the morning after (runMorningAfter, installMorningAfter), an "Open to an intro?" page linked from the missed-you email (new SponsorIntros.gs, ?view=intro), and attendees not yet in the network becoming Asana tasks for Sarah (new NewMembers.gs, Apollo Exec Network Members list via APOLLO_API_KEY). Speed (new Perf.gs): 30-second event list cache behind getEventByIdLite_ and a 60-second landing page data cache, both cleared by every save; the recap returns photos, follow-ups and its checklist in one call; the door page gets an 'unchanged' answer when nothing moved; big photos are resized in the browser before upload. UX: What needs me on the Dash (getNeedsMe), event tools grouped Before / On the day / After, an event-day bar on the recap, an after-the-event checklist (new Checklist.gs), and offline warnings on the door, recap and partner pages. Internal / external recap: the staff recap is the internal version (internal sections never print); each partner link is the external version with the sponsor-safe summary, shared photos and every attendee with Face Book photo and LinkedIn. Who came (new AttendeeBook.gs): the Face Book limited to people marked as attended, with emails, LinkedIn, photos and bios, copyable. (5) Weekly RSVP update to Slack and email, Mondays (new WeeklyDigest.gs, installWeeklyRsvpDigest). (6) New invites can come from another calendar such as events@ (useCalendarForNewEvents, NEW_EVENT_CALENDAR_ID); existing invites are found wherever they live. (7) Change short link in the LP editor (setLpShortAlias); old TinyURLs keep working. (8) Printable name tags, Avery 5395 (new NameTags.gs, ?view=nametags, staff only). Prior entry (CODE_VERSION 78a, live hotfix): Briefing doc is optional (Stan, 2026-10-27). Generate All, and regenerating one piece, now run from the event's own details (topic line, who it's for, type, sponsor, host, venue, city) when no briefing doc is given: buildEventOnlyBrief_ writes that stand-in brief and tells the model not to invent specifics. Multi-sponsor events with no readable briefings fall back the same way instead of erroring; partial briefings still work as before. Because Generate All always runs, the LP doc is always created, so the editor's About / bio saves work on every event. Guard: an event needs at least a topic line or a who-it's-for line, otherwise Generate All asks for one. The RSVP "Generate from briefing" questions button works the same way without a doc. Dashboard.html drops the "paste a Briefing Doc URL first" blocks and confirms instead, and no longer errors on multi-sponsor events, which have no single briefing box. Also folds in the test-copy fix: render() draws the Dash once data has loaded, even with zero events, so + Add Event shows on an empty Config sheet. Prior entry (CODE_VERSION 77): Event notes and a full mobile pass (Stan, 2026-10-23). (1) The recap's single notes box is now an Event Notes log (Recap.gs addEventNote / updateEventNote / deleteEventNote; new "Event Notes" tab on the Config sheet): typed notes (Summary, Highlight, Follow-up, Intro request, Feedback, Other), optionally about a guest, stamped with who wrote them and when, each switched in or out of the sponsor version, follow-ups tickable as done. Any teammate can add from a phone via a floating + Note button or a guest's row. A CV76 notes box moves into the log as a Summary the first time it's opened. (2) Mobile pass over every page, including the older RSVP form, post-event survey and both Face Book views: the Face Book drops its 40px phone side padding, shared BrandStyles gives footer links 40px targets and 16px fields on touch screens, LinkedIn links get 36px targets, and the RSVP form and post-event survey show "PT"/"ET" instead of "America/Los_Angeles". Prior entry (CODE_VERSION 76): Housekeeping, sponsor recap, no-shows and waitlist (Stan, 2026-10-23). (1) Staff-only writes: 37 older Dash, queue and editor functions (event edits, content generation, questions, delete, approval settings, the approval queue and RSVP answers, which carry guest emails) now start with requireStaff_(), so on the public link the Dash is view-only and shows a banner pointing to the internal sign-in link (getViewerContext). Guest-facing paths (RSVP, cancel, check-in, Face Book, post-event survey, triggers) were checked and reach none of them. (2) Test copy (new TestMode.gs): a copied project runs on its own Config sheet, deployment and calendar via Script Properties applied at the end of Config.gs; TEST_MODE sends every email to the tester with the real recipient in the subject and skips Slack; setupTestCopy builds it and refuses to run in the live project. (3) Sponsor recap (new Recap.gs + SponsorRecap.html, ?view=recap, staff only): attendance vs target, show rate, brands in the room, seniority mix, attendee list (names off by default), sponsor/Storm King staff and agency guests listed separately, internal no-show list, saved notes; prints to PDF and copies as text or a table. Dash: Recap tile on the card from event day to six weeks after, and a Sponsor recap button in Event Setup. (4) No-shows and waitlist (new Attendance.gs): an Attendance History tab rolled up from door check-in across past events (nightly via installAttendanceHistoryTrigger), shown in the queue as "No-show at N of M events" / "Attended N events"; the queue offers one tap to approve the longest-waiting waitlisted guest when approved is under target; a per-event "can't make it?" link (?view=release) for hand-sent reminders emails a guest their own release link without revealing who is on the list. Prior entry (CODE_VERSION 75): Door follow-ups, featured brands, calendar tidy-ups (Stan, 2026-10-23). (1) Door check-in (CheckIn.gs/.html): list sorts A–Z by first name, with Last name / Company toggles; a Nudge sheet per guest who hasn't arrived sends a Storm King email once (stamps a new Nudged At column) or opens the door phone's Messages with the text pre-filled; "Email everyone not here" skips anyone checked in, already nudged or who declined the calendar invite; guests show Declined invite / Emailed / Texted tags. Calendar replies are read with Calendar.Events.get (cached 5 min). (2) Confirmed-brands strip (LandingBrands.gs): the first three qualifying brands by RSVP order show automatically, then any brands staff tick in the editor (new Config col AZ Featured Brands); seniority no longer orders the list. (3) Calendar (Calendar.gs): new invites are titled "Storm King: {Col W headline}" instead of the internal name; editing the headline, venue or city from the Dash patches the existing invite's title and location with no guest email (syncCalendarDetails_), so a TBD location fixes itself once a venue is entered. (4) Dash Event Setup: "Who declined the invite?" (getCalendarDeclines) and "Copy partner note" (Referrals.gs getPartnerNote, also per partner in the editor), a forwardable note with headline, date, place, who it's for, confirmed brands and the tracked link, no guest names. (5) Likely duplicate RSVPs are flagged, never blocked (new Duplicates.gs): same name under a second email, an email typo, or the same last name and company. They show on the request in the Approval Queue, as a banner for pairs already on the guest list, as a warning line in the Slack new-request alert, and as a tag on the door check-in page. (6) Mobile QA pass at 320/375/430/768px: no sideways scrolling on any page; tap targets of 36-40px or more on the Dash card numbers, setup buttons, queue decision buttons (now a 2x2 grid on phones), check-in Nudge, editor jump bar and buttons, and landing page text links; form fields are 16px on touch screens so iPhones and iPads don't zoom in when a field is tapped. Prior entry (CODE_VERSION 74): Brand-side screening, door check-in, website feed, partner links (Stan, 2026-10-23). New files CheckIn.gs + CheckIn.html (?view=checkin, key-protected door page), WebsiteFeed.gs (?view=eventsfeed JSON for stormkingconsulting.co; Config AW Publish to Website, AX Website Blurb, AY Website Link read into both event loaders), Referrals.gs (partner ?ref= links; submitRSVP writes "Referred By" and passes it to the Slack alert). LandingBrands.gs now screens out agencies/consultants/fractional and orders by seniority. New editor/Dash writes are staff-only (isStaffViewer_ in LandingPageSettings.gs) and the Dash opens editing tools on CONFIG.INTERNAL_DASHBOARD_URL. Prior entry (CODE_VERSION 73): Landing page settings (Stan, 2026-10-23). New Config cols AU (Who It's For) and AV (Registration Status: Open/Waitlist/Closed), read into both event loaders as event.audience / event.registrationStatus and sent to the LP. submitRSVP: Closed turns requests away; Waitlist records every new request as Waitlisted and sends the existing waitlist email (returns status 'pending' + waitlisted:true so the standalone RSVP form still shows its neutral card). getLandingEditorData_ now carries a settings block (LandingPageSettings.gs) so the LP Editor can edit every part of the page. Prior entry (CODE_VERSION 72): LandingPage.html redesigned to the stormkingconsulting.co brand with Luma-style event layout (see the LandingPage.html header); no server changes beyond this version bump. Prior entry (CODE_VERSION 71): Mobile pass + RSVP brand strip (Stan, 2026-10-23). (1) doGet is now a thin wrapper around doGetRoute_ that adds the viewport meta tag via HtmlOutput.addMetaTag on every route except ogimage. Apps Script strips the viewport tag written inside HTML files, so before this every page rendered at desktop width on phones and none of the mobile @media rules fired. (2) getLandingData_ now returns rsvpBrands ({names, total}) from getLpRsvpBrands_ in the new LandingBrands.gs: company names of approved RSVPs, sponsors/Storm King excluded, hidden below 3 brands, cached 10 min, per-event off switch in Config Col AS and hide list in Col AT. LandingPage renders it as a names-only strip under the hero. Dashboard and LandingPage got a CSS mobile pass. Prior entry (CODE_VERSION 70): Follow-ups from the 10/20 Miami host's notes (Camila, 2026-10-06). (1) Sponsor placeholders: cleanSponsors_ makes "TBD", "N/A", "None" and similar in Config Col C read as no sponsor in both config readers, so the landing page hides "Sponsored by" and the sponsor section, the AI prompts stop writing "alongside TBD", and new calendar descriptions skip the Sponsors line (Calendar.gs). generateQuestionsFromBriefing no longer feeds the model a literal TBD. (2) Release-seat link: only the default confirmation template gets it appended now. An event with its own confirmation doc controls it with {{cancel_link}}, and leaving the token out drops the link. (3) readEmailDocContent_ splits Shift+Enter line breaks into separate lines, so a doc typed that way keeps its spacing. (4) The default confirmation shows the date as "Tuesday, October 20, 2026". Also found: Miami's confirmation doc existed in its Drive folder but its Event Content row had lost _confirmationDocUrl, so guests got the default email; relinked by a one-off editor function, since removed. Prior entry (CODE_VERSION 69): RSVP answers land in the right columns, and finalize stops reporting success it did not have. On 2026-10-06 Andres Modak (10/20 TBD Miami Dinner) had no confirmation email and no calendar seat, and neither did the seven guests before him. The event's questions had been edited in RSVP Questions to one "First & Last Name" field with the two topic questions removed, but submitRSVP wrote answers by position, so every answer slid left and the email column held job titles. finalizeRsvpRow_ then tried to email and calendar-add "partner", both failures were caught and logged, the row was stamped Finalized At anyway, and Slack said "Calendar invite sent." Fixes: (1) submitRSVP lays answers out by header label through buildResponseRowByHeader_ (Approvals.gs). A combined name question fills First Name and Last Name, and an unrecognised question gets its own new column instead of landing in a neighbour's. (2) readGuestFromRow_ only reads the guest's own email column and only accepts a value that is an address. (3) finalizeRsvpRow_ prefers the address typed into the form, refuses to run without a valid address, and stamps Finalized At only once the confirmation email has gone. Any miss is written to a new Finalize Error column (created only when needed) and the 10-minute sweep retries unstamped rows. sendRsvpConfirmationEmail_ now throws when both GmailApp and MailApp fail instead of swallowing it. (4) The auto-approve Slack post reports what happened instead of a fixed line. The eight Miami rows were realigned and finalized the same day by a one-off editor function, since removed. Prior entry (CODE_VERSION 68): Approval queue links in Slack (request posts, pending digest) and the approver email now point at the domain-restricted deployment via CONFIG.INTERNAL_DASHBOARD_URL and getInternalDashboardUrl_ (Approvals.gs). They used getWebAppUrl(), the public "Anyone" deployment, where the reviewer resolves to empty and CV67 refuses the approval with "is not on the approver list". Hit by Stan on 2026-10-05. Guest-facing links unchanged. Head had drifted back to V196 (CV66) code with a DOMAIN manifest after V197 was cut; CV68 is rebuilt on V197. Prior entry (CODE_VERSION 67): Unidentified approvals refused: CONFIG.APPROVAL_ALLOW_UNIDENTIFIED is now false, because the team uses the domain-restricted deployment (version 194) and every Slack approval since 9/15 names its reviewer. Approval wording corrected: guests are added to the event calendar and get the confirmation email, there is no separate Google invite (ApprovalQueue.html). Deployed by updating both existing deployments to one new version, not a new deployment. Prior entry (CODE_VERSION 66): LP CTA shortened to "Request a Seat" (was "Request to Reserve Your Seat") on the hero button, sticky chip and form heading, requested by the 10/20 host via Kristen. LandingPage.txt carries the visible change; the AI prompt ctaLabel strings and fallback here match it. Submit button stays "Submit Request". Prior entry (CODE_VERSION 65): Upcoming events render as one date-sorted grid instead of a collapsible section per group. Dashboard.txt only; no server change. The page was building a section per Config Col D value, each with its own header bar and aggregate progress, which on 2026-09-11 meant SIX full-width sections for EIGHT upcoming events, five of them holding a single event. Every one of those sections painted a header and then left three of its four grid columns empty. The card grid was never the constraint: it was already repeat(auto-fill, minmax(380px, 1fr)) and would flow four across given the cards to fill it. The aggregate bar was the only thing a section earned its space with, and Evin confirmed it goes unused, because events are run independently even when they share a conference. So grouping survives as a tag on the card, sharing the muted line under the title with the event type, and date order governs. Past events keep the old section treatment: there are 37 of them behind a collapse, where grouping still helps. buildSections and renderGroupSection are now past-only. Prior entry (CODE_VERSION 64): Event card header rebuilt: date, the name guests actually see, the event type, and a Sponsors sub-line. Dashboard.txt only. The card used to print Col A, the internal event name, which drifts and cannot safely be corrected: the 9/30 Shoptalk breakfast is still called "Dataships & InterMedia Agency Nashville Dinner" in Col A, which is what Stan was looking at when he asked why the dash said Dinner. Renaming Col A is not available as a fix, because the landing page slug is derived from it in fifteen places, so the tinyurl Kristen shared into two partner channels, the guest list share, the RSVP form link and any cancel links already emailed would all stop resolving. The card now prefers externalEventName (Col W) and falls back to Col A. Two guards handle the overlap between the two names: the date prefix is skipped when the external name already starts with it, and the event type is appended only when the name does not already contain that word, so it stays useful on a mislabelled event and silent on a correct one. CONSEQUENCE WORTH KNOWING: any event whose Col W holds a placeholder now shows that placeholder. The KC Chiefs test row reads "TEST EVENT". Fix or blank Col W on those rows. Prior entry (CODE_VERSION 63): Three new event types, and approval decisions attributed to the person who made them. Breakfast, Brunch and Happy Hour join CONFIG.DEFAULTS, which is enough for the dashboard's Add Event modal since getAddEventOptions reads its keys, but NOT enough for the Config sheet: the Col B dropdown is data validation already sitting on the live sheet. Run updateEventTypeDropdown once after deploying. It changes that one rule and nothing else, because setupConfigSheet also rewrites headers, column widths and two other validations and is far too blunt for a live sheet. Targets and goals for the three are an opening guess, Happy Hour's especially at 25/35 on the theory that a stand-up format holds more people; all are editable inline on the card.
 *
 * Two things the event types touch beyond the list. The dietary-restrictions question keys off event type and now fires for all three, since every one of them serves food. And both AI prompt builders hardcoded "Private Dinner" for anything that was not a Roundtable, so a 7am breakfast would have had every generated email, landing page and run of show calling it a private dinner. eventTypeLabel_ now derives the label from the type itself.
 *
 * ATTRIBUTION. getReviewerEmail_ used to fall back to Session.getEffectiveUser() when the active user was empty, and that is the script owner, so every decision in the sheet read as Evin no matter who clicked. The fallback is gone: an unidentified reviewer records as unidentified, which is visible rather than quietly wrong. Reviewed By and the Slack decision post now carry a display name via reviewerDisplayName_, from CONFIG.TEAM_NAMES with a fallback to the capitalised local part of the address, so a new colleague reads as a first name with no edit.
 *
 * That only produces real names once staff use a deployment that requires sign-in: Session.getActiveUser() returns nothing on a deployment set to "Anyone", which is what the public one is. Add a second deployment restricted to the company domain, keep Execute as "me" so the confirmation email still sends from Stan's alias, and have the team use that URL. Until then decisions record as unidentified, and approvals keep working because isApprover_ still admits that case while CONFIG.APPROVAL_ALLOW_UNIDENTIFIED is true. Evin's call 2026-09-11: the open dashboard URL is accepted, so that flag stays true. Prior entry (CODE_VERSION 62): RSVP approval flow. An RSVP no longer confirms itself: submitRSVP records the request with a status and stops, and a separate finalizer owns the calendar add and the confirmation email, running only once a row reads Approved. Six statuses live in lazily-created columns on each event's response sheet (Pending, Approved, Waitlisted, At Capacity, Declined, Cancelled). A BLANK STATUS COUNTS AS APPROVED, which is why this needs no migration: every pre-CV62 event and response sheet keeps working untouched. The finalizer refuses to run twice, guarded by a Finalized At stamp, and a 10-minute sweep picks up anything approved outside the dashboard, so approving from the queue, from Slack, or by typing in the sheet are all equivalent and none of them can double-invite. New files: Approvals.gs (the whole flow) and ApprovalQueue.html (the review UI). RSVPForm.html replaced. New ?view=cancel page lets an approved guest release a seat, and never acts on the GET, because link-preview crawlers would otherwise cancel people.
 *
 * SHIPPED DORMANT. CONFIG.REQUIRES_APPROVAL defaults every event type to false, against the patch notes, which had Dinner/Roundtable/Lunch/Experience true and would have switched approvals on for all 8 upcoming events the moment this deployed, five days before the 9/16 Chord & RSU dinner. Turn it on per event with Config Col AQ, then flip the type defaults once the loop has been run end to end.
 *
 * RECONCILING STAN'S PATCH SET AGAINST THE SAME MORNING'S THREE DEPLOYS. The set was written against CV58; 9 of its 14 pairs applied unchanged. Patch 8 was rewritten: its second half anchored on the .ics block CV59 deleted and would have put the attachment back, so the cancel link now uses CV59's token pattern instead and renders as a "Release my seat" anchor in the HTML body and a labelled URL in the plain-text one. Patch 12 was dropped entirely: it taught the day-before reminder to skip unapproved guests and CV60 deleted that reminder. Patch 5 is applied in BOTH payload builders, as its own prose instructs. LandingPage L1 was skipped because the file already closes </html> and applying it would have emitted the tag twice, which is a reminder that a matching anchor is not the same as a needed change. The shipped Approvals.gs and ApprovalQueue.html disagreed with each other: the HTML called getRsvpAnswers and the .gs never defined it, so rev2 A1 and A2 are folded in here and A3 was already present in the HTML.
 *
 * safeJsonQuoted_ is new and REQUIRED, not optional: the replaced RSVPForm.html injects its payload inside a single-quoted string literal, and safeJsonStringify_ only escapes <, so the first apostrophe in any value ("Victor's") would break out of the string. doGet's rsvp case uses the new one.
 *
 * ONE PLANNED CHANGE DELIBERATELY NOT MADE. The intent was to have approval fire a real Google invitation via Calendar.Events.patch with sendUpdates 'all'. The API has no "new guests only" option: 'all' notifies EVERY attendee, so approving the twelfth guest would email an update to the eleven already seated and a 15-person dinner would spam the table once per approval. The silent add stays, documented at addGuestToEventCalendar_. Being added as an attendee puts the event on the guest's calendar by itself, and CV59's confirmation email links straight to it.
 *
 * setSlackWebhook no longer carries a live webhook URL. That value reached a chat transcript on 2026-09-11 and needs rotating; two more are still hardcoded at ChaseAlerts.gs:7 and QBOverdue.gs:7. Prior entry (CODE_VERSION 61): The backup Google Form RSVP path is retired. Nobody sends those forms any more (Evin, 2026-09-11): every guest arrives through the landing page or the branded RSVP form, both of which post to submitRSVP and add the calendar guest themselves. So publishRsvpForm no longer installs a form-submit trigger, and Calendar.gs loses onRsvpFormSubmit, findCalEventForForm_, installFormTrigger and installAllFormTriggers. Two editor-run helpers replace them: removeAllFormSubmitTriggers for the one-time purge and auditTriggers for a general inventory against the cap. CORRECTING AN EARLIER DIAGNOSIS IN THIS FILE'S HISTORY: the trigger pile-up was not duplicates on the same form. publishRsvpForm calls FormApp.create on every publish, so each republish mints a NEW form, installs a trigger for it, and orphans the previous one. The audit on 2026-09-11 found 16 triggers on 16 distinct forms plus exactly one true duplicate, and none of those 16 form ids appear anywhere in the Config sheet. They had filled the Apps Script cap of 20 per user per script, so publishRsvpForm's install call had been throwing inside its own try/catch and failing silently, leaving all 8 then-upcoming events with a form and no trigger. Nothing broke visibly: an orphan could never resolve a calendar event through findCalEventForForm_, so every one of them fired into nothing. Dashboard.txt changes with it. The "RSVP Survey" button copied the standalone ?view=rsvp URL, which is a stripped-down version of the landing page with no About, venue, sponsor or host sections, sitting one row below Copy LP Link. Anyone reaching for it was handing guests the worse page. It is now a FALLBACK, rendered only when the event has no LP doc in Col AK. Verified 2026-09-11: all 8 upcoming events have Col AK set, so the button renders nowhere today. It stays for the window between creating an event and running Generate All, which is the only time the card has no LP link to offer. The RSVP Survey setup card's "Open Sheet" button pointed at _rsvpFormEditUrl, the backup form's editor rather than a sheet at all; it now opens the response sheet it always claimed to. The ?view=rsvp route and RSVPForm.txt both stay, since the approval flow replaces that file, and Col R keeps being written. Prior entry (CODE_VERSION 60): The automated reminder email is gone. Storm King sends event reminders by hand so they can be customised per room, so the scheduled version was doing nothing anyone wanted and had not been sending at all. Removed the whole AUTOMATED REMINDER EMAILS section (calculateReminderDate_, getConfirmedGuests_, scheduleReminderTrigger_, sendEventReminder, cleanupReminderTrigger_, scheduleAllMissingReminders) plus the scheduling call at the end of publishRsvpForm and the Slack post that announced how many reminders went out. The reminder COPY stays: createReminderDoc_, the reminder and rsvpReminder content types, and both Dashboard rows still generate their Google Docs, because the docs are what gets copied into a hand-sent email. Dashboard.txt's "RSVP Reminder Email" row loses its "Auto-sent 3 biz days before" subtitle, which was describing a thing that no longer happens. Before pasting this, delete any existing sendEventReminder triggers in the editor's Triggers page: a time-based trigger pointing at a function that no longer exists fires anyway and mails the owner a failure every time. Leftover reminder_event_ and reminder_trigger_ Script Properties are harmless orphans. Prior entry (CODE_VERSION 59): RSVP confirmation links to the calendar event instead of attaching an .ics. The confirmation email now sends as HTML with a hyperlinked "Calendar Event" in the body copy, and the .ics attachment is gone. The attachment was never the right mechanism for two reasons: submitRSVP already adds the guest to the Google Calendar event, so Google sends its own invitation separately, and the attachment only offered a download that opened a native calendar app on the recipient's machine. The link comes from Config Col V (the event htmlLink Calendar.gs writes at creation time), falling back to the base64 eid getEventsFromConfig_ already builds. Verified 2026-09-11: all 8 upcoming events have Col V populated; the 27 blank rows are past events. Copy carries a [CALENDAR LINK] token that the sender renders as the anchor, so the default template embeds it directly, and the one per-event confirmation doc written before CV59 gets its "a calendar invite is attached" sentence swapped for the link rather than leaving the email promising something it no longer sends. New helpers buildCalendarEventUrl_, escHtml_ and buildConfirmationHtml_. buildIcsInvite_ stays in the file but nothing calls it now. The confirmation rules in buildSingleContentPrompt_ ask for the token instead of mentioning an attachment, so regenerated copy stays consistent. This is also the first HTML email the project sends; every other path stays plain text. Folds in an unstamped fix from the same morning: buildIcsInvite_'s blob mime type moved from text/calendar to application/ics, because Gmail was reading text/calendar as an invitation and swallowing the file instead of showing it as an attachment. That fix is moot now that nothing attaches, and it stays for whenever the builder gets called again. Prior entry (CODE_VERSION 58): LP seat-request copy. Every guest-facing CTA on the Event Landing Page now reads "Request to Reserve Your Seat" instead of "Reserve Your Seat" (hero CTA, sticky desktop chip, RSVP form section heading), the form submit button reads "Submit Request" instead of "Confirm RSVP", and the post-submit card reads "Request received, {Name}" with a follow-up-to-confirm line instead of "You're confirmed, {Name}!". A submitted RSVP is a request against a curated guest list, not a granted seat, and the old wording promised the seat twice. All four strings are hardcoded in LandingPage.txt and d.ctaLabel is still ignored (as since CV32), so every already-published LP picks the new wording up on next page load with no regeneration and no per-event edit. The confirmation card also dropped its "you will receive a reminder at {email} the day before" sentence, which the app does not deliver; it now mentions only the calendar invitation. Code.gs side is copy-consistency only: the ctaLabel instruction in both prompt builders now pins the exact canonical string, and getLandingData_'s fallback moved off "Save Your Seat". Not applied to the standalone ?view=rsvp form (RSVPForm.txt), which keeps "Confirm RSVP" by decision. Prior entry (CODE_VERSION 57): LP hero sub-headline renders with white-space: pre-line so a hard line break in Config Col L stacks as a second line. Prior entry (CODE_VERSION 56): The two generated topic-specific RSVP questions are now ALWAYS OPTIONAL. Previously the scale question came out required, because all three prompt JSON shapes told Claude to set "required": true and every merge site passed gq.required straight through. A required scale question is a qualification gate on a peer conversation, which the CV54 marketing standard forbids. Forced in code at all four merge sites (buildRsvpQuestionsFromContent_ in Code.gs, plus the three map sites in Dashboard.txt: both Generate-from-Briefing branches and mergeGeneratedQuestions) so prompt output cannot override it, and the three prompt shapes now show "required": false with an explicit instruction. Standardized questions keep their own flags from getDefaultQuestionTemplate and are unchanged (First/Last/Email/Title/Organization required, topics + industry-friends optional, who-invited-you + dietary required). Already-saved question sets are NOT retroactively updated: on events published before CV56, untick Required on the generated scale question by hand. Prior entry (CODE_VERSION 55): Added the "HOW TO READ THE BRIEFING DOCUMENT" quarantine block to buildPromptPreamble_(), plus a condensed mirror in generateQuestionsFromBriefing. Root-cause fix for the sponsor-centered-copy problem CV54 addressed from the output side: the Drive briefing template ("*TEMPLATE* Dinner Brief" / "Storm King Roundtables: Brief Template") asks the sponsor directly for their commercial objective, for what attendees should "learn", and for "Discovery Questions" — so the briefing arrives carrying exactly the framings the CV54 marketing standard bans, and sponsors are answering those questions faithfully (the Opensend roundtable brief's objective field literally reads "Position Opensend as a thought leader..."). The new block quarantines those fields BY NAME as internal-only context, tells the model where the real business tension usually hides (Topic Description / Discussion Description / Dinner Theme, typically wrapped in a sales frame, with a worked extraction example), covers the thin-briefing and missing-audience cases without licensing invented specifics, bans target-account/prospect/brand-tier language from ever surfacing, and states explicitly that the briefing is not a voice model (briefings routinely contain "thought leader", "no sales pitches", "moved the needle"). Keep this block even after the Drive template is reworded: old events keep their old briefings and sponsors go off-script. Prior entry (CODE_VERSION 54): Two changes. (1) COPY POSITIONING: added the "STORM KING EVENT MARKETING STANDARD" block to buildPromptPreamble_(), adopted from Kristen's "Storm King Event Marketing & Messaging Guide" (2026-07-27). Core rule is market the problem before the solution, make the conversation the product, let the sponsor be the host rather than the subject. This is a positioning rule set, distinct from the phrase bans that follow it — copy could pass every AI-tell ban and still read like a vendor webinar invite, which was the real gap Kristen was working around by drafting in ChatGPT. Includes the failure-mode list, lead-with-the-tension examples, audience-width rule (do not narrow the room to one persona), sponsor-as-host positioning, the sponsor promise, per-surface application notes for LP / RSVP survey / emails / LinkedIn+Slack / follow-ups, banned product-pitch shapes, preferred framings, and an explicit precedence note that the standard does NOT override the email topic-density caps. Six new positioning self-checks (11)-(16) appended to the preamble's FINAL SELF-CHECK: sponsor-as-subject, pitch, persona-width, attribution, RSVP-question, house-voice. The two prompt builders that do not call the shared preamble (generateQuestionsFromBriefing, buildHostBioPrompt_) got condensed inline copies. LP guidance in buildEventContentPrompt_ + the aboutSponsor / aboutSponsors instructions were tightened to reference it. (2) RSVP QUESTIONS: topic-specific generated questions capped at exactly two, one scale then one textarea (was 3). Enforced in code in both buildRsvpQuestionsFromContent_ (Code.gs) and orderGeneratedQuestions() (Dashboard.txt) via .slice(0,1) on each type partition, plus all three question prompts updated to ask for exactly two. All standardized questions unchanged. Prior entry (CODE_VERSION 53): Added saveLpAboutEvent(eventRow, variant, aboutText), writing the LP doc's "About" heading via writeLandingDocSection_, plus a new "About the Event" card on the LP Editor (LandingPageEditor.txt) with its own textarea + "Save About copy" button. Lets Kristen/Evin edit the LP's lead copy block directly in the editor instead of opening the LP Google Doc. Mirrors the existing saveLpRoleBio / saveLpSponsorDescription doc-write pattern; per-card save button kept (not a page-wide "Save All") since the app is mid-sunset and a unified save would be a bigger UX rework — see MEMORY.md CV53 entry. Prior entry (CODE_VERSION 52): Added updateEventSponsors(eventRow, sponsors), writing Config Col C, plus a new "Sponsor(s)" input on the Dashboard's Event Setup panel (Dashboard.txt) wired through saveSetupField. Lets Kristen/Evin add or edit sponsors on an event that's already been created — previously the multi-sponsor "+ Add another sponsor" UI only existed in the Add Event modal at creation time, so the only path for an existing event was editing Col C directly in the Config sheet. Prior entry (CODE_VERSION 51): LandingPage.txt's renderVenue() no longer hard-gates the Venue section on the venue name (Col O) being set — it now shows if ANY of name/image/description/website is populated, hiding only for Virtual events or when all four are empty. Fixes a silent-failure bug found on the Funnel Atlanta dinner: venue image/website/description were saved via the LP Editor but the venue name was never set on the Dashboard, so the whole section vanished with no warning. Prior entry (CODE_VERSION 50): LP credit line + host/sponsor card order flipped so the sponsor reads first: buildHostSponsorLine_ and buildLpCreditLine_ now emit "Sponsored by X and/·  Co-hosted by Y" (was "Hosted by X and/· Sponsored by Y"), falling back to plain "Hosted by X" for sponsor-less Member-Led events. LandingPage.txt's sponsor card section + renderSponsor() call now render above the Host/Moderator cards, and the host card's "Your Host" label becomes "Your Co-host" whenever a sponsor is present. Global default for all events, not event-specific. Prior entry (CODE_VERSION 35): LP hero hyperlinks (venue + sponsor names rendered as <a> when URLs are set in Cols AE / AJ) + uploadLpImage now wraps setSharing in try/catch so Workspace tenants with restrictive sharing policies don't fail the whole upload + new LP venue section that renders venue image / name / description / website link between hero and About the Event + sponsor card names get a subtle cream underline when linked, and the logo-case name-below-logo is now also wrapped in an anchor so it's clickable too + readLandingDocContent_ now normalizes line-break conventions (handles both separate paragraph elements and in-paragraph soft breaks via `\r`, plus Windows CRLF and Mac classic CR-only) into consistent `\n\n` paragraph separators so the LP renderer correctly splits paragraphs regardless of how the source doc's line breaks happen to be encoded by Google Docs. LP renderer also splits on `\r\r` style separators as defense in depth.
 *
 * Storm King Event RSVP Dashboard — main server-side logic
 *
 * This is a Google Apps Script web app that:
 * 1. Reads event config from a Config sheet
 * 2. Pulls live RSVP counts from Google Form response sheets
 * 3. Serves a polished dashboard UI
 * 4. Provides Face Book editing and sponsor share views
 * 5. Renders the public Event Landing Page (LP) and editor (LP plumbing in Phase 1, content gen in Phase 3, public page in Phase 4, internal editor in Phase 5)
 */

// Version stamp -- helps verify the deployed version matches the editor version.
// Increment this every time you deploy a new version.
var CODE_VERSION = 100;

// Re-seed the Slack webhook into Script Properties. The live value is already
// stored there; this is only for re-setting it. The URL is a secret and must not
// sit in source, so it is blank here: paste it between the quotes, run once, then
// clear it again. Mirrors setTinyUrlToken's pattern.
//
// CV62: the real URL used to be hardcoded on the line below, which is how it
// ended up in a chat transcript on 2026-09-11. Rotate that webhook. Two more
// still sit in source at ChaseAlerts.gs:7 and QBOverdue.gs:7.
function setSlackWebhook() {
  var url = 'PASTE_WEBHOOK_URL_HERE';
  if (!url || url === 'PASTE_WEBHOOK_URL_HERE') {
    Logger.log('Paste the webhook URL into the url variable first, then run again.');
    return;
  }
  PropertiesService.getScriptProperties().setProperty('SLACK_WEBHOOK_URL', url.trim());
  Logger.log('SLACK_WEBHOOK_URL saved. Now clear the value from this function.');
}

// ===========================================
// LP (Landing Page) one-time setup helpers
// Run once from the GAS editor; safe to re-run (idempotent).
// ===========================================

/**
 * One-time Config sheet column setup for the Landing Page feature.
 * Adds headers in cols AD–AP. Idempotent: skips columns whose header is already
 * the expected value, warns + leaves as-is if a different non-empty header is
 * present, writes only into empty cells.
 *
 * (Public name — no trailing underscore — so it's visible in the GAS Run dropdown.)
 *
 * Run from GAS editor:  Run > setupLpColumns
 *
 * Schema (extends the buffer cols AA/AB/AC; old code ignores these new cols):
 *   AD  Venue Image URL                  (Variant A / shared default)
 *   AE  Venue Website URL
 *   AF  Venue Description
 *   AG  Host Headshot URL
 *   AH  Host LinkedIn URL
 *   AI  Sponsor Logo URLs                (pipe-separated for multi-sponsor)
 *   AJ  Sponsor Website URLs             (pipe-separated, parallel to AI)
 *   AK  LP Doc ID (Variant A)            (auto-populated by Generate All)
 *   AL  LP Doc ID (Variant B)            (created on demand)
 *   AM  Venue Image URL (Variant B)
 *   AN  Moderator Name
 *   AO  Moderator Headshot URL
 *   AP  Moderator LinkedIn URL
 */
function setupLpColumns() {
  var schema = [
    { col: 30, header: 'Venue Image URL' },              // AD
    { col: 31, header: 'Venue Website URL' },            // AE
    { col: 32, header: 'Venue Description' },            // AF
    { col: 33, header: 'Host Headshot URL' },            // AG
    { col: 34, header: 'Host LinkedIn URL' },            // AH
    { col: 35, header: 'Sponsor Logo URLs' },            // AI
    { col: 36, header: 'Sponsor Website URLs' },         // AJ
    { col: 37, header: 'LP Doc ID (Variant A)' },        // AK
    { col: 38, header: 'LP Doc ID (Variant B)' },        // AL
    { col: 39, header: 'Venue Image URL (Variant B)' },  // AM
    { col: 40, header: 'Moderator Name' },               // AN
    { col: 41, header: 'Moderator Headshot URL' },       // AO
    { col: 42, header: 'Moderator LinkedIn URL' }        // AP
  ];

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) {
    Logger.log('setupLpColumns_: Config sheet not found');
    return;
  }

  var maxCol = 42;
  if (sheet.getMaxColumns() < maxCol) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), maxCol - sheet.getMaxColumns());
  }

  var headerRange = sheet.getRange(1, 1, 1, maxCol);
  var headers = headerRange.getValues()[0];
  var added = 0;
  var alreadyOk = 0;
  var conflicts = 0;

  for (var i = 0; i < schema.length; i++) {
    var spec = schema[i];
    var current = (headers[spec.col - 1] || '').toString();
    if (current === spec.header) {
      alreadyOk++;
      continue;
    }
    if (current && current !== spec.header) {
      Logger.log('setupLpColumns_: WARNING col ' + spec.col + ' already has header "' + current +
                 '" (expected "' + spec.header + '") — leaving as-is');
      conflicts++;
      continue;
    }
    sheet.getRange(1, spec.col).setValue(spec.header);
    added++;
  }

  Logger.log('setupLpColumns: added=' + added + ' alreadyOk=' + alreadyOk + ' conflicts=' + conflicts);
}

/**
 * Symmetric rollback for setupLpColumns. Clears LP column header cells (AD–AP).
 * NOT run automatically — only invoke if you need to roll back the schema add.
 * Does NOT delete the columns themselves (sheet structure preserved); just clears headers.
 *
 * Run from GAS editor:  Run > teardownLpColumns
 */
function teardownLpColumns() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) {
    Logger.log('teardownLpColumns: Config sheet not found');
    return;
  }
  var firstCol = 30; // AD
  var lastCol = 42;  // AP
  if (sheet.getMaxColumns() < firstCol) {
    Logger.log('teardownLpColumns: nothing to clear (sheet has fewer than ' + firstCol + ' columns)');
    return;
  }
  var endCol = Math.min(sheet.getMaxColumns(), lastCol);
  sheet.getRange(1, firstCol, 1, endCol - firstCol + 1).clearContent();
  Logger.log('teardownLpColumns: cleared headers cols ' + firstCol + '–' + endCol);
}

/**
 * One-time Config sheet column setup for the Multi-Sponsor feature (CV34).
 * Stamps a header on Col AA so the multi-sponsor briefing-doc JSON map has a
 * documented home. AA / AB / AC were intentionally left as buffer cols when the
 * pre-LP schema was settled (see CLAUDE.md "Buffer column convention"); CV34
 * consumes AA for sponsor briefings, leaving AB / AC still buffer for future use.
 *
 * Idempotent: skips if AA already has the expected header, warns + leaves as-is
 * if AA already has a different non-empty value, writes only into an empty cell.
 *
 * Run from the GAS editor (no trailing underscore so it appears in the Run dropdown):
 *   Run > setupSponsorBriefingsColumn
 */
function setupSponsorBriefingsColumn() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) {
    Logger.log('setupSponsorBriefingsColumn: Config sheet not found');
    return;
  }
  var col = 27; // AA
  var expected = 'Sponsor Briefings JSON';
  if (sheet.getMaxColumns() < col) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), col - sheet.getMaxColumns());
  }
  var current = (sheet.getRange(1, col).getValue() || '').toString();
  if (current === expected) {
    Logger.log('setupSponsorBriefingsColumn: already ok (Col AA = "' + expected + '")');
    return;
  }
  if (current && current !== expected) {
    Logger.log('setupSponsorBriefingsColumn: WARNING Col AA already has header "' + current +
               '" (expected "' + expected + '") — leaving as-is. Manually clear it if you intended to use AA for sponsor briefings.');
    return;
  }
  sheet.getRange(1, col).setValue(expected);
  Logger.log('setupSponsorBriefingsColumn: stamped Col AA header to "' + expected + '"');
}

/**
 * Symmetric rollback — clears the Col AA header. Doesn't touch row data.
 * Run only if you need to roll back the schema add.
 */
function teardownSponsorBriefingsColumn() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return;
  if (sheet.getMaxColumns() < 27) return;
  sheet.getRange(1, 27).clearContent();
  Logger.log('teardownSponsorBriefingsColumn: cleared Col AA header');
}

/**
 * Split a raw sponsor string from Col C into an array of sponsor names.
 * Splits on `,` `|` or ` & ` (with surrounding whitespace), trims each name,
 * drops empties. Mirrors the LandingPage.txt client-side splitter so server +
 * client agree on the parsed list.
 *
 *   "Opensend, Channable"   → ["Opensend", "Channable"]
 *   "Opensend & Channable"  → ["Opensend", "Channable"]
 *   "Opensend|Channable"    → ["Opensend", "Channable"]
 *   "Opensend"              → ["Opensend"]
 *   ""                      → []
 *
 * @param {string} rawSponsorString
 * @returns {string[]}
 */
/**
 * CV70: Config Col C sometimes holds a placeholder ("TBD", "N/A", "None")
 * while a sponsor is being lined up. Every surface treated that as a sponsor
 * name, so the 10/20 Miami landing page said "Sponsored by TBD" and the AI
 * outreach copy said "alongside TBD". Placeholders now read as no sponsor,
 * which hides the sponsor line and section the same way an empty cell does.
 */
function cleanSponsors_(raw) {
  var s = String(raw === null || raw === undefined ? '' : raw).trim();
  if (!s) return '';
  // Drop placeholder tokens (TBD, None, a bare "Storm King") and keep real names.
  if (typeof realSponsorNames_ === 'function') return realSponsorNames_(s).join(', ');
  if (/^(tbd|tba|tbc|n\/?a|none|pending|-+|—)$/i.test(s)) return '';
  return s;
}

function splitSponsors_(rawSponsorString) {
  if (!rawSponsorString) return [];
  var parts = String(rawSponsorString).split(/\s*[,|]\s*|\s+&\s+/);
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var p = (parts[i] || '').trim();
    if (p) out.push(p);
  }
  return out;
}

/**
 * Render a sponsor list for human-facing prose. Per Evin (CV34, after first
 * Opensend & Channable regen test): co-sponsors are joined with " & " on
 * every surface, at any list length. The pipe ("|") tested first looked
 * fine on the LP but read awkwardly in email prose ("Opensend | Channable
 * are hosting…"), so we use ampersand everywhere for consistency. The
 * Add Event modal already auto-generates the event NAME with " & " so
 * the credit line and the event name read in the same voice.
 *
 *   ""               → ""
 *   "A"              → "A"
 *   "A, B"           → "A & B"
 *   "A | B"          → "A & B"
 *   "A, B, C"        → "A & B & C"
 *
 * Caller must still escape via esc()/escHTML() when rendering to HTML.
 *
 * @param {string} rawSponsorString
 * @returns {string}
 */
function joinSponsorsForDisplay_(rawSponsorString) {
  var names = splitSponsors_(rawSponsorString);
  if (names.length === 0) return '';
  return names.join(' & ');
}

/**
 * Read the per-sponsor Briefing Doc URL map from Col AA for one event.
 * Returns an object keyed by sponsor name (exact match against Col C names),
 * with values being briefing-doc URLs. Empty `{}` if unset, malformed, or for
 * legacy rows whose AA cell is empty.
 *
 *   AA cell:  '{"Opensend":"https://docs.google.com/...","Channable":"https://docs.google.com/..."}'
 *   →  { Opensend: 'https://docs.google.com/...', Channable: 'https://docs.google.com/...' }
 *
 * Single-sponsor events keep using Col S (briefingDocId) — this map is for the
 * multi-sponsor flow only, populated by Event Setup's per-sponsor inputs.
 *
 * @param {number} row - 1-indexed Config row
 * @returns {Object}
 */
function getSponsorBriefings_(row) {
  if (!row) return {};
  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    if (!sheet) return {};
    if (sheet.getMaxColumns() < 27) return {};
    var raw = (sheet.getRange(row, 27).getValue() || '').toString();
    if (!raw) return {};
    var parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed;
    return {};
  } catch (e) {
    Logger.log('getSponsorBriefings_ row=' + row + ' parse error: ' + e.message);
    return {};
  }
}

/**
 * Public wrapper for the Dashboard's Event Setup card to fetch the per-sponsor
 * briefing map. No trailing underscore so google.script.run can call it.
 * Returns an empty `{}` rather than null so the client doesn't have to
 * defensively check for null.
 *
 * @param {number} eventRow
 * @returns {Object}
 */
function getSponsorBriefings(eventRow) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  return getSponsorBriefings_(eventRow);
}

/**
 * Save the per-sponsor Briefing Doc URL map to Col AA for one event.
 * Caller passes a sponsor-name → URL map. Empty values are kept (lets the user
 * blank a previously-set URL) but the whole map is JSON-serialized to AA.
 *
 * Side effect: ALSO writes the doc ID of the FIRST mapped briefing back into
 * Col S (briefingDocId) so the existing single-briefing code paths (e.g.
 * generateSingleContent's briefing-doc reader) keep working without a refactor.
 * Multi-sponsor Generate All reads each per-sponsor doc separately from this
 * map; single-sponsor Generate All reads only Col S as before.
 *
 * @param {number} eventRow
 * @param {Object} briefingMap - { sponsorName: docUrl, ... }
 * @returns {Object} { success, briefings } or { success:false, error }
 */
function saveSponsorBriefings(eventRow, briefingMap) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  if (!eventRow) return { success: false, error: 'Missing eventRow.' };
  if (!briefingMap || typeof briefingMap !== 'object') {
    return { success: false, error: 'briefingMap must be an object.' };
  }
  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    if (!sheet) return { success: false, error: 'Config sheet not found.' };

    if (sheet.getMaxColumns() < 27) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), 27 - sheet.getMaxColumns());
    }

    // Normalize: strip empty/whitespace-only keys and values.
    var clean = {};
    var keys = Object.keys(briefingMap);
    for (var i = 0; i < keys.length; i++) {
      var k = String(keys[i] || '').trim();
      var v = String(briefingMap[keys[i]] || '').trim();
      if (k) clean[k] = v;
    }
    sheet.getRange(eventRow, 27).setValue(JSON.stringify(clean));

    // Mirror the first non-empty briefing's doc ID into Col S so legacy
    // single-briefing-reader code paths still see something reasonable.
    var firstDocId = '';
    for (var j = 0; j < keys.length; j++) {
      var url = String(briefingMap[keys[j]] || '').trim();
      var m = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (m) { firstDocId = m[1]; break; }
    }
    if (firstDocId) {
      sheet.getRange(eventRow, 19).setValue(firstDocId); // S
    }

    return { success: true, briefings: clean };
  } catch (e) {
    Logger.log('saveSponsorBriefings error: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Shorten a URL using TinyURL's authenticated v2 API (api.tinyurl.com).
 * Caches the result in Script Properties keyed by a stable hash of the input
 * URL so we don't burn an API call on every regen. Falls back to the long
 * URL on any failure (missing token, network error, non-2xx response, or
 * unexpected response body).
 *
 * CV45: switched from the anonymous legacy endpoint
 * (tinyurl.com/api-create.php) to the authenticated v2 API. TinyURL
 * deprecated the anonymous endpoint and now routes every link minted through
 * it to an interstitial ad/preview page (tinyurl.com/preview/deprecated/...)
 * with an 8-second redirect delay — terrible for exec-facing LP links. Links
 * minted via the authenticated API redirect instantly and appear in the
 * TinyURL account dashboard (logged in as evin@stormkingconsulting.co).
 * Requires Script Property TINYURL_API_TOKEN (created at tinyurl.com under
 * Settings > API). Cache key prefix bumped shortUrl2_ -> shortUrl3_ so every
 * event re-mints a clean link on next use; deprecated-endpoint links cached
 * under shortUrl2_ are abandoned. NOTE: TinyURL aliases already baked into
 * generated Email Sequence docs are immutable — those docs need a Regenerate
 * to pick up clean links (same cleanup shape as CV42).
 *
 * Used for surfaces that can't render an inline hyperlink (notably the
 * LinkedIn 1st-degree DM) so the message doesn't carry a 200-character GAS
 * exec URL inline. Slack supports inline hyperlinks via mrkdwn so it doesn't
 * need this — it gets the long URL inside Slack's `<URL|text>` syntax.
 *
 * CV46: optional aliasHint param. When provided, we ask TinyURL for a
 * readable custom alias (e.g. tinyurl.com/sk-opensend-nyc-dinner) instead of
 * a random one. Aliases are GLOBAL across all of TinyURL, so the hint may be
 * taken: attempt order is (1) sanitized hint, (2) hint + 4-char hash suffix,
 * (3) no alias (random). Any alias-level rejection falls through to the next
 * attempt, so callers never see a failure they wouldn't have seen before.
 * Cached result is whatever attempt succeeded; cache key is unchanged
 * (hash of longUrl) so alias hints don't double-mint.
 *
 * @param {string} longUrl
 * @param {string=} aliasHint optional readable alias request (sanitized here)
 * @returns {string} short URL or the original longUrl if shortening fails
 */
function getShortenedUrl_(longUrl, aliasHint) {
  if (!longUrl) return '';
  try {
    var props = PropertiesService.getScriptProperties();
    var token = String(props.getProperty('TINYURL_API_TOKEN') || '').trim();
    if (!token) {
      Logger.log('TINYURL_API_TOKEN missing from Script Properties — falling back to long URL');
      return longUrl;
    }
    // Cache key MUST be derived from a hash of the full URL, not a prefix.
    // CV41 and earlier used substring(0, 50) of base64(URL), which collides
    // across every LP URL: every LP shares a ~130-char prefix (GAS exec base
    // + "?view=landing&event="), and the differentiating slug sits past the
    // 50-char cutoff. Symptom: first event shortened wins; every subsequent
    // event gets that same TinyURL handed back from cache, so all LP short
    // links resolve to whichever event was shortened first. Fixed CV42 by
    // hashing the full URL with MD5. Prefix history: shortUrl_ (CV41,
    // collision-poisoned) -> shortUrl2_ (CV42) -> shortUrl3_ (CV45, abandons
    // deprecated-endpoint links that hit TinyURL's interstitial page).
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, longUrl);
    var hex = '';
    for (var di = 0; di < digest.length; di++) {
      var b = digest[di] & 0xff;
      hex += (b < 16 ? '0' : '') + b.toString(16);
    }
    var key = 'shortUrl3_' + hex;
    var cached = props.getProperty(key);
    if (cached) return cached;

    // Build the attempt list: sanitized alias hint -> hint + hash suffix ->
    // no alias (random). TinyURL aliases must be 5-30 chars, [a-z0-9_-].
    var attempts = [];
    if (aliasHint) {
      var alias = String(aliasHint).toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '')
        .substring(0, 30)
        .replace(/-+$/, '');
      if (alias.length >= 5) {
        attempts.push(alias);
        attempts.push((alias.substring(0, 25).replace(/-+$/, '')) + '-' + hex.substring(0, 4));
      }
    }
    attempts.push('');

    for (var ai = 0; ai < attempts.length; ai++) {
      var payload = { url: longUrl, domain: 'tinyurl.com' };
      if (attempts[ai]) payload.alias = attempts[ai];
      var resp = UrlFetchApp.fetch('https://api.tinyurl.com/create', {
        method: 'post',
        contentType: 'application/json',
        headers: { 'Authorization': 'Bearer ' + token },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });
      var code = resp.getResponseCode();
      if (code < 200 || code >= 300) {
        if (attempts[ai]) {
          // Alias likely taken or rejected — log and try the next attempt.
          Logger.log('TinyURL rejected alias "' + attempts[ai] + '" (' + code + '): ' + resp.getContentText() + ' — trying next.');
          continue;
        }
        Logger.log('TinyURL API returned ' + code + ' for ' + longUrl + ': ' + resp.getContentText() + ' — falling back to long URL');
        return longUrl;
      }
      var shortUrl = '';
      try {
        var parsed = JSON.parse(resp.getContentText());
        shortUrl = (parsed && parsed.data && parsed.data.tiny_url) ? String(parsed.data.tiny_url).trim() : '';
      } catch (pe) {
        Logger.log('TinyURL API returned unparseable body — falling back to long URL');
        return longUrl;
      }
      if (!shortUrl || shortUrl.indexOf('http') !== 0) {
        Logger.log('TinyURL API returned unexpected tiny_url: "' + shortUrl + '" — falling back to long URL');
        return longUrl;
      }
      try { props.setProperty(key, shortUrl); } catch (e) { /* swallow */ }
      return shortUrl;
    }
    return longUrl;
  } catch (e) {
    Logger.log('Shortener fetch failed: ' + e.message + ' — using long URL');
    return longUrl;
  }
}

/**
 * Public wrapper called by the Dashboard "Copy LP Link" button and the LP
 * Editor "Copy public link" button. Builds the deterministic LP URL for the
 * given (event, variant) and returns its TinyURL form so Stan/Kristen can
 * paste a clean tinyurl.com/... into emails or LinkedIn DMs without the
 * 200-char GAS exec URL trailing along.
 *
 * First call per (event, variant) does a TinyURL round trip (~500ms);
 * subsequent calls hit getShortenedUrl_'s Script Properties cache and return
 * instantly. Falls back to the long URL on any shortener failure so the
 * button never produces a broken link.
 *
 * Returns { success, url, isShort, error? }. `isShort` lets the client
 * tweak the toast copy ("Short link copied!" vs "Link copied (full URL)")
 * if it cares; the URL is always safe to paste either way.
 *
 * @param {number} eventRow
 * @param {string} variant 'a' | 'b' (defaults to 'a')
 */
function getLpShortLink(eventRow, variant) {
  try {
    var event = getEventByRow_(eventRow);
    if (!event) return { success: false, error: 'Event not found.' };
    var v = (variant === 'b') ? 'b' : 'a';
    var slug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : String(event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
    var longUrl = (CONFIG.WEB_APP_URL || '') + '?view=landing&event=' + slug + (v === 'b' ? '&v=b' : '');
    // CV46: readable alias hint (tinyurl.com/sk-{slug}); falls back to a
    // hash-suffixed or random alias inside getShortenedUrl_ if taken.
    var shortUrl = getShortenedUrl_(longUrl, 'sk-' + slug + (v === 'b' ? '-b' : ''));
    return {
      success: true,
      url: shortUrl,
      isShort: (shortUrl !== longUrl)
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * One-off setter for the TinyURL API token — same pattern as setSlackWebhook.
 * The Project Settings > Script Properties UI sometimes silently fails to
 * save (observed CV45: added rows + deletions reverted on next page load),
 * so set it via code instead. PASTE the token between the quotes below, run
 * from the GAS editor (Run > setTinyUrlToken), confirm the log says saved,
 * THEN REMOVE THE TOKEN FROM THIS FILE so it doesn't live in source.
 */
function setTinyUrlToken() {
  var token = 'PASTE_TOKEN_HERE';
  if (!token || token === 'PASTE_TOKEN_HERE') {
    Logger.log('Paste your TinyURL API token into the token variable first.');
    return;
  }
  PropertiesService.getScriptProperties().setProperty('TINYURL_API_TOKEN', token.trim());
  Logger.log('TINYURL_API_TOKEN saved (' + token.trim().length + ' chars). Now delete the token from this function and run testShortener to verify.');
}

/**
 * One-off cleanup: deletes all legacy short-link cache entries (shortUrl_
 * and shortUrl2_ prefixes) from Script Properties via code, since the
 * settings UI wasn't persisting manual deletions. Leaves shortUrl3_ (CV45)
 * entries and everything else untouched. Run from the GAS editor; safe to
 * re-run.
 */
function cleanupOldShortUrlCache() {
  var props = PropertiesService.getScriptProperties();
  var keys = props.getKeys();
  var deleted = 0;
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k.indexOf('shortUrl_') === 0 || k.indexOf('shortUrl2_') === 0) {
      props.deleteProperty(k);
      deleted++;
    }
  }
  Logger.log('Deleted ' + deleted + ' legacy shortUrl cache entries.');
}

/**
 * One-off diagnostic for the CV45 TinyURL authenticated-API switch. Run from
 * the GAS editor (Run > testShortener) and read the execution log. Checks,
 * in order: (1) the TINYURL_API_TOKEN Script Property exists and has no
 * stray whitespace, (2) a live API call succeeds, (3) prints the raw
 * response code + body on failure so the exact rejection reason is visible.
 * Safe to run repeatedly; uses example.com so it never caches over a real
 * LP entry. Delete after debugging if desired.
 */
function testShortener() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TINYURL_API_TOKEN');
  if (!token) {
    Logger.log('FAIL: TINYURL_API_TOKEN not found in Script Properties. Check the property name for typos (must be exactly TINYURL_API_TOKEN).');
    return;
  }
  if (token !== token.trim()) {
    Logger.log('WARN: token has leading/trailing whitespace (length ' + token.length + ', trimmed ' + token.trim().length + '). Re-save the property without spaces/newlines.');
  }
  Logger.log('Token found, length ' + token.length + ', starts with "' + token.substring(0, 4) + '...".');

  var resp = UrlFetchApp.fetch('https://api.tinyurl.com/create', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'Authorization': 'Bearer ' + token.trim() },
    payload: JSON.stringify({ url: 'https://www.example.com/?t=' + Date.now(), domain: 'tinyurl.com' }),
    muteHttpExceptions: true
  });
  var code = resp.getResponseCode();
  var body = resp.getContentText();
  Logger.log('Response code: ' + code);
  Logger.log('Response body: ' + body);
  if (code >= 200 && code < 300) {
    try {
      var parsed = JSON.parse(body);
      Logger.log('SUCCESS: minted ' + (parsed && parsed.data && parsed.data.tiny_url));
    } catch (e) {
      Logger.log('FAIL: 2xx but unparseable body.');
    }
  } else if (code === 401) {
    Logger.log('FAIL: 401 Unauthorized — the token is wrong or was revoked. Re-create it at tinyurl.com Settings > API and re-save the Script Property.');
  } else {
    Logger.log('FAIL: see body above for the reason.');
  }
}

/**
 * Stamps the V1 LP_ABOUT_SKEN paragraph (Candidate 2 from the plan) into Script Properties.
 * Read at LP serve time; falls back to a hardcoded default if missing.
 * Editable later by changing the Script Property directly in any GAS Script Properties UI.
 *
 * Run once from the GAS editor:  Run > setLpAboutSkenDefault
 */
function setLpAboutSkenDefault() {
  // V3 copy (CV34): refined brand list (Macy's / Theory / Supergoop! / Mint
  // Mobile — pulled from the active member roster for stronger recognition
  // spread across legacy retail, premium fashion, DTC beauty, and consumer
  // telecom). Tightened body ("intros" not "introductions," dropped "thriving"
  // soft-adjective). Closing rewritten to pay off the "two intros away" opener
  // — "the intro they didn't know they needed" closes the degrees-of-separation
  // loop. Run from GAS editor's Run dropdown after pasting Code.gs over;
  // bypasses the Script Properties UI when its save button flakes.
  var copy = "Most senior marketing, eCommerce, and growth leaders are two intros away " +
             "from the peer who's already solved the problem they're staring at. Storm " +
             "King Exec Network is built to close those degrees of separation. We're a " +
             "community of 1,200+ members from brands like Macy's, Theory, Supergoop!, and " +
             "Mint Mobile, connected through a private Slack channel and a calendar of " +
             "private exec experiences and virtual roundtables. Most members leave a " +
             "dinner with the intro they didn't know they needed.";
  PropertiesService.getScriptProperties().setProperty('LP_ABOUT_SKEN', copy);
  Logger.log('LP_ABOUT_SKEN saved (' + copy.length + ' chars).');
}

/**
 * CV36 Phase 9 — seed the OG fallback image URL.
 *
 * Initializes Script Property `LP_OG_FALLBACK_URL` with the Storm King logo
 * URL (lh3-hosted, w1200 hint) as a placeholder until a proper 1200x630
 * branded OG image PNG is created in Canva. Once the proper PNG exists,
 * upload it to Drive, share publicly, and call this function with the new
 * URL OR set the Script Property directly.
 *
 * Used by getLandingData_ when an event has no venueImageUrl set (Col AD).
 *
 * Run once from the GAS editor: Run > setupLpOgFallback
 */
function setupLpOgFallback() {
  var placeholderUrl = 'https://lh3.googleusercontent.com/d/1Tm0qQQ2n5qBAFFk-7eWy8mqE_fzO-GDc=w1200';
  PropertiesService.getScriptProperties().setProperty('LP_OG_FALLBACK_URL', placeholderUrl);
  Logger.log('LP_OG_FALLBACK_URL saved: ' + placeholderUrl);
  Logger.log('Placeholder will display the Storm King logo. Replace with a 1200x630 branded image (deep-green bg, logo, "STORM KING EXEC NETWORK" wordmark, "Private events and roundtables for senior marketing execs" tagline) when ready.');
}

/**
 * Read the OG fallback image URL from Script Properties. Returns empty
 * string if not set — caller should treat that as "no fallback" and use
 * whatever event-specific image it has, or render no og:image at all.
 */
function getLpOgFallbackUrl_() {
  try {
    return PropertiesService.getScriptProperties().getProperty('LP_OG_FALLBACK_URL') || '';
  } catch (e) {
    return '';
  }
}

// ===========================================
// WEB APP ENTRY POINT
// ===========================================

/**
 * Include another HTML file's content inline.
 * Use in templated pages via: <?!= include_('BrandStyles') ?>
 * Filename is without extension (GAS stores HTML files without .html in the editor).
 */
function include_(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * CV71 (mobile pass): web app entry point. Thin wrapper around doGetRoute_.
 *
 * Apps Script serves every web app page inside a sandboxed iframe and strips
 * any <meta name="viewport"> written in the HTML file itself. Without
 * HtmlOutput.addMetaTag('viewport', ...) the outer page has no viewport, so
 * phones lay every page out at ~980px desktop width and shrink it, and none of
 * the @media (max-width: ...) rules in Dashboard / LandingPage / RSVPForm etc.
 * ever fire. Adding the tag here covers every route (including error and
 * cancel pages) in one place, without touching the parse-sensitive
 * doGetLanding_ / doGetLandingEditor_ functions (lesson #8).
 * The ogimage route is skipped on purpose: it renders at a fixed 1200px width.
 */
function doGet(e) {
  var api = e && e.parameter && e.parameter.api;
  if (api) return doGetRoute_(e);
  var out = doGetRoute_(e);
  var view = (e && e.parameter && e.parameter.view) || ((e && e.parameter && e.parameter.page) ? e.parameter.page : 'dashboard');
  if (view !== 'ogimage' && out && typeof out.addMetaTag === 'function') {
    try {
      out.addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
    } catch (vpErr) {
      Logger.log('viewport meta not added: ' + vpErr.message);
    }
    // CV78 UX: the door page can be added to a phone's home screen and opens
    // full-screen like an app. Only the door page: it needs no Google sign-in,
    // which a full-screen page can't hand off to. Optional tab/home icon from
    // Script Property FAVICON_URL (a public .png or .ico).
    if (view === 'checkin') {
      try { out.addMetaTag('apple-mobile-web-app-capable', 'yes'); out.addMetaTag('mobile-web-app-capable', 'yes'); } catch (appErr) { Logger.log('app meta not added: ' + appErr.message); }
    }
    try {
      var fav = PropertiesService.getScriptProperties().getProperty('FAVICON_URL');
      if (fav && typeof out.setFaviconUrl === 'function') out.setFaviconUrl(fav);
    } catch (favErr) { Logger.log('favicon not set: ' + favErr.message); }
  }
  return out;
}

function doGetRoute_(e) {
  if (e && e.parameter && e.parameter.api && typeof servePublicApiGet_ === 'function') {
    return servePublicApiGet_(e);
  }
  var view = (e && e.parameter && (e.parameter.view || e.parameter.page)) || 'dashboard';
  var eventId = e && e.parameter && e.parameter.event;
  var token = e && e.parameter && e.parameter.token;

  switch (view) {
    case 'dashboard':
      var dashTpl = HtmlService.createTemplateFromFile('Dashboard');
      // Inject dashboard data at serve time so page renders instantly
      try {
        dashTpl.injectedData = safeJsonStringify_(dashboardFirstPaint_(getDashboardData()));  // CV78: past events load just after (Perf.gs)
      } catch (err) {
        dashTpl.injectedData = 'null';
      }
      // Inject base URL so links render correctly on first paint (before async getWebAppUrl call resolves)
      dashTpl.injectedBaseUrl = CONFIG.WEB_APP_URL || '';
      return dashTpl.evaluate()
        .setTitle('Storm King Event RSVP Dashboard')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

    case 'facebook':
      var fbTpl = HtmlService.createTemplateFromFile('FaceBook');
      // Resolve event: prefer slug lookup (stable across row shifts), fall back to row number for old bookmarks
      var fbEvent = null;
      if (eventId) {
        fbEvent = getEventByIdLite_(eventId) || getEventByRow_(eventId);
      }
      if (fbEvent) {
        try {
          fbTpl.injectedData = safeJsonStringify_(getFaceBookData(fbEvent.row));
        } catch (err) {
          fbTpl.injectedData = 'null';
        }
        fbTpl.injectedEventRow = String(fbEvent.row);
      } else {
        fbTpl.injectedData = 'null';
        fbTpl.injectedEventRow = '';
      }
      return fbTpl.evaluate()
        .setTitle('Guest List Editor -- Storm King')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

    case 'rsvp':
      // Custom branded RSVP form — single Config sheet open for all data
      var rsvpEvent = eventId ? getEventByIdLite_(eventId) : null;
      if (!eventId || !token || !rsvpEvent || !rsvpEvent.rsvpToken || rsvpEvent.rsvpToken !== token) {
        return HtmlService.createHtmlOutput(
          '<div style="font-family:Inter,sans-serif;text-align:center;padding:80px 20px">' +
          '<h1 style="color:#1a3d32">Access Denied</h1>' +
          '<p style="color:#64748b">This RSVP link is invalid or has expired.</p></div>'
        );
      }
      if (rsvpEvent.eventDate) {
        var today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
        if (rsvpEvent.eventDate < today) {
          return HtmlService.createHtmlOutput(
            '<div style="font-family:Inter,sans-serif;text-align:center;padding:80px 20px">' +
            '<h1 style="color:#1a3d32">Event Has Passed</h1>' +
            '<p style="color:#64748b">This event has already occurred. Thank you for your interest.</p></div>'
          );
        }
      }
      var rsvpTpl = HtmlService.createTemplateFromFile('RSVPForm');
      try {
        var rsvpFormData = buildRsvpFormData_(rsvpEvent, eventId, token);
        // CV62: RSVPForm uses the quoted-payload pattern, so this must be
        // safeJsonQuoted_, NOT safeJsonStringify_. See safeJsonQuoted_'s note.
        rsvpTpl.injectedData = safeJsonQuoted_(rsvpFormData);
      } catch (err) {
        rsvpTpl.injectedData = 'null';
      }
      rsvpTpl.injectedEventId = eventId;
      rsvpTpl.injectedToken = token;
      return rsvpTpl.evaluate()
        .setTitle(rsvpEvent.eventName + ' -- Storm King Consulting')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

    case 'postevent':
      // Branded post-event thank-you + feedback survey page
      if (!eventId || !token || !validateRsvpToken_(eventId, token)) {
        return HtmlService.createHtmlOutput(
          '<div style="font-family:Inter,sans-serif;text-align:center;padding:80px 20px">' +
          '<h1 style="color:#1a3d32">Access Denied</h1>' +
          '<p style="color:#64748b">This link is invalid or has expired.</p></div>'
        );
      }
      var postEventTpl = HtmlService.createTemplateFromFile('PostEvent');
      try {
        var postEventFormData = getPostEventFormData_(eventId, token);
        postEventTpl.injectedData = safeJsonStringify_(postEventFormData);
      } catch (err) {
        postEventTpl.injectedData = 'null';
      }
      postEventTpl.injectedEventId = eventId;
      postEventTpl.injectedToken = token;
      var postEventTitle = '';
      var postEvt = getEventById_(eventId);
      if (postEvt) postEventTitle = postEvt.eventName;
      return postEventTpl.evaluate()
        .setTitle((postEventTitle || 'Post-Event Survey') + ' -- Storm King Consulting')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

    case 'facebook-share':
      // Sponsor-facing read-only Guest List — single Config sheet open
      var shareEvent = eventId ? getEventByIdLite_(eventId) : null;
      if (!eventId || !token || !shareEvent || !shareEvent.shareToken || shareEvent.shareToken !== token) {
        return HtmlService.createHtmlOutput('<h1>Access Denied</h1><p>Invalid or expired link.</p>');
      }
      var shareTpl = HtmlService.createTemplateFromFile('FaceBookShare');
      try {
        var shareData = getShareFaceBookDataCached_(shareEvent, eventId);
        shareTpl.injectedData = safeJsonStringify_(shareData);
      } catch (err) {
        shareTpl.injectedData = 'null';
      }
      shareTpl.injectedEventId = eventId;
      shareTpl.injectedToken = token;
      return shareTpl.evaluate()
        .setTitle('Guest List -- Storm King Consulting')
        .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

    case 'cancel':
      // CV59: guest-facing "release my seat" page. Renders a confirm button
      // rather than acting on the GET — Slack/Gmail/LinkedIn all fetch link
      // previews, and a GET that cancels would let a crawler drop a seat.
      return renderCancelPage_(e, eventId);

    case 'landing':
      return doGetLanding_(e, eventId);

    case 'landingeditor':
      return doGetLandingEditor_(e, eventId);

    case 'checkin':
      // CV74: door check-in (CheckIn.gs). Key-protected, no sign-in needed.
      return doGetCheckin_(e, eventId);

    case 'eventsfeed':
      // CV74: public JSON of events switched on for the website (WebsiteFeed.gs).
      return serveEventsFeed_(e);

    case 'release':
      // CV76: one "can't make it?" link per event for hand-sent reminders (Attendance.gs).
      return renderReleaseRequestPage_(e, eventId);

    case 'recap':
      // CV76: post-event sponsor recap (Recap.gs). Staff only, internal link.
      return doGetRecap_(e, eventId);

    case 'intro':
      // CV78: "Open to an intro?" link in the missed-you email (SponsorIntros.gs).
      return renderIntroRequestPage_(e, eventId);

    case 'partnerrecap':
      // CV78: partner follow-up page (PartnerRecap.gs). Key-protected, no sign-in.
      return doGetPartnerRecap_(e, eventId);

    case 'partnerhub':
      // Stan 11/6: everyone a partner met across their events + logged intros (PartnerHub.gs).
      return doGetPartnerHub_(e);

    case 'sponsorupdate':
      // CV80: the sponsor's event update page (SponsorUpdates.gs). Key-protected, no sign-in.
      return doGetSponsorUpdate_(e, eventId);

    case 'sponsorpost':
      // CV80: review and post a weekly sponsor update (SponsorUpdates.gs). Staff only, internal link.
      return doGetSponsorPost_(e);

    case 'nametags':
      // CV78: printable name tags (NameTags.gs). Staff only, internal link.
      return doGetNameTags_(e, eventId);

    case 'websitepreview':
      // 11/7: the next version of stormkingconsulting.co (WebsitePublish.gs). Staff only.
      return doGetWebsitePreview_(e);

    case 'runsheet':
      // 11/7: day-of run sheet (Workflow.gs). Staff only, internal link.
      return doGetRunSheet_(e, eventId);

    case 'brandcover':
      if (typeof serveBrandCover_ === 'function') return serveBrandCover_(e);
      return HtmlService.createHtmlOutput('Cover not found');

    case 'ogimage':
      // Fallback OG image renderer (Phase 1 stub — final output ships in Phase 9).
      // ?view=ogimage&event={slug}
      var ogEvent = eventId ? getEventByIdLite_(eventId) : null;
      var ogTitle = ogEvent ? (ogEvent.eventName || 'Storm King Event') : 'Storm King Event';
      return HtmlService.createHtmlOutput(
        '<!doctype html><html><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=1200,initial-scale=1">' +
        '<title>' + ogTitle + '</title></head>' +
        '<body style="margin:0;padding:0;background:#244d48;width:1200px;height:627px;' +
        'display:flex;align-items:center;justify-content:center;font-family:Georgia,serif">' +
        '<h1 style="color:#e6e2d8;font-size:64px;text-align:center;padding:0 80px;margin:0">' + ogTitle + '</h1>' +
        '</body></html>'
      ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);

    default:
      return HtmlService.createHtmlOutput('<h1>Not Found</h1>');
  }
}

/**
 * Get share data WITHOUT photos — page renders instantly, photos loaded lazily.
 */
/**
 * Render the public Event Landing Page. Extracted from doGet's switch
 * because GAS V8 was throwing a SyntaxError on the inline case body
 * even though the source parsed cleanly in standalone V8 — moving the
 * logic into its own function side-steps whatever the parser was choking on.
 */
function doGetLanding_(e, eventId) {
  var landingVariant = (e && e.parameter && e.parameter.v) || 'a';
  if (landingVariant !== 'a' && landingVariant !== 'b') landingVariant = 'a';

  var landingEvent = eventId ? getEventByIdLite_(eventId) : null;
  if (!eventId || !landingEvent) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:Georgia,serif;text-align:center;padding:80px 20px">' +
      '<h1 style="color:#244d48">Landing Page Not Found</h1>' +
      '<p style="color:#3d5c57">No event matched that link.</p></div>'
    );
  }

  // One cached payload per view. Draft gating reads lpStatus off that payload
  // so a warm landing page does not open Event Content or Drive again.
  var landingPreview = (e && e.parameter && e.parameter.preview) || '';
  var landingData = null;
  try { landingData = landingDataCached_(landingEvent, landingVariant); } catch (gateErr) { landingData = null; }
  var gateContent = landingData ? { _lpStatus: landingData.lpStatus, _lpPreviewToken: landingData.lpPreviewToken } : null;
  if (typeof landingIsVisible_ === 'function' && !landingIsVisible_(gateContent, landingPreview)) {
    return HtmlService.createHtmlOutput(draftLandingGateHtml_());
  }

  var landingTpl = HtmlService.createTemplateFromFile('LandingPage');
  try {
    landingTpl.injectedData = landingData ? safeJsonStringify_(landingData) : 'null';
  } catch (err) {
    landingTpl.injectedData = 'null';
  }
  landingTpl.injectedEventId = eventId;
  landingTpl.injectedVariant = landingVariant;
  return landingTpl.evaluate()
    .setTitle((landingEvent.eventName || 'Event') + ' -- Storm King Consulting')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Render the internal LP editor (Phase 5). Mirrors doGetLanding_ — extracted
 * to its own function partly for symmetry, partly because the same kind of
 * GAS V8 parse-error gremlin that bit Phase 4b's inline switch case is best
 * avoided by keeping each render path in its own function scope.
 *
 * URL: ?view=landingeditor&event={slug}&v={a|b}  (v defaults to 'a')
 *
 * The editor lets internal users (Evin/Stan) populate the asset fields that
 * the public LP renders — venue image/website/description, host/moderator
 * headshot + LinkedIn, sponsor logo/website URLs — and trigger Host Bio
 * and Moderator Bio generation against the event's LP doc.
 */
function doGetLandingEditor_(e, eventId) {
  var editorVariant = (e && e.parameter && e.parameter.v) || 'a';
  if (editorVariant !== 'a' && editorVariant !== 'b') editorVariant = 'a';

  var editorEvent = eventId ? getEventByIdLite_(eventId) : null;
  if (!eventId || !editorEvent) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:Georgia,serif;text-align:center;padding:80px 20px">' +
      '<h1 style="color:#244d48">Editor Not Found</h1>' +
      '<p style="color:#3d5c57">No event matched that link.</p></div>'
    );
  }

  // GAS V8 PARSE-ERROR WORKAROUND v2 (see MEMORY.md lesson #4):
  // The real threshold is TOTAL property assignments before `return tpl.evaluate()`,
  // not the inside/outside-try split. doGetLanding_ has 3 (works); CODE_VERSION 22's
  // editor had 4 (broken at line 380); CODE_VERSION 23's "2 inside / 2 after" still
  // had 4 total (broken at line 387). 4 is past whatever GAS V8's quirk threshold is.
  //
  // Fix: drop injectedEventRow entirely. getLandingEditorData_ already exposes
  // eventRow inside its payload, so the editor template reads INJECTED_DATA.eventRow
  // client-side instead of pulling from a separate scriptlet variable. We end up
  // with 3 assignments — the same shape as the known-good doGetLanding_.
  var editorTpl = HtmlService.createTemplateFromFile('LandingPageEditor');
  try {
    editorTpl.injectedData = safeJsonStringify_(getLandingEditorData_(editorEvent, editorVariant));
  } catch (err) {
    editorTpl.injectedData = 'null';
  }
  editorTpl.injectedEventId = eventId;
  editorTpl.injectedVariant = editorVariant;
  return editorTpl.evaluate()
    .setTitle('LP Editor -- ' + (editorEvent.eventName || 'Event') + ' -- Storm King Consulting')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * SUPERSEDED at CV36 by the payload-fold approach. NOT CURRENTLY CALLED.
 *
 * Phase 9 replaced this scriptlet-var pattern with a payload-fold pattern
 * that parses injectedData server-side inside LandingPage.txt's <head>:
 *   - getLandingData_ now returns ogTitle / ogDescription / ogImage / ogUrl
 *     directly in its payload (precomputed before the return statement).
 *   - LandingPage.txt's <head> contains a scriptlet block that does
 *     JSON.parse(injectedData) and emits <meta property="og:*"> tags.
 *
 * This sidesteps the GAS V8 parse-error threshold (lesson #8 — adding 4+
 * `tpl.X = …` assignments before `return tpl.evaluate()` breaks
 * doGetLanding_, which already sits at 3). Kept here only as a tombstone
 * pointer so future grep-finders see the breadcrumb. Do NOT call.
 *
 * Original failure history: Phase 4b tried setting these four scriptlet vars
 * inline in doGet, then inline in doGetLanding_, then via this helper. All
 * three threw `SyntaxError: Unexpected token ';'` at the
 * `return tpl.evaluate()` line in GAS V8.
 */
function applyLpOgMeta_(tpl, event, data) {
  var title = (event && event.eventName) || 'Storm King Event';
  var description = '';
  var image = '';
  var url = '';
  if (data) {
    title = data.externalEventName || data.eventTopic || data.eventName || title;
    var raw = String(data.aboutEvent || '').replace(/\s+/g, ' ').trim();
    if (raw.length > 160) {
      description = raw.substring(0, 157).replace(/\s+\S*$/, '') + '…';
    } else {
      description = raw;
    }
    image = data.venueImageUrl || data.ogFallbackImageUrl || '';
    url = data.landingUrl || '';
  }
  tpl.injectedOgTitle = title;
  tpl.injectedOgDescription = description;
  tpl.injectedOgImage = image;
  tpl.injectedOgUrl = url;
}

function getShareFaceBookDataWithPhotos_(eventId, token) {
  var data = getShareFaceBookData(eventId, token);
  if (!data || !data.guests) return data;
  // Don't pre-load photos — they'll be lazy-loaded by the client
  return data;
}

/**
 * Get a batch of photo base64 strings by file IDs.
 * Uses a PropertiesService cache to avoid re-processing photos.
 * Called by external share page for parallel photo loading.
 */
function getPhotoBatch(fileIds) {
  var cache = CacheService.getScriptCache();
  var results = {};

  for (var i = 0; i < fileIds.length; i++) {
    var fileId = fileIds[i];
    if (!fileId) continue;

    // Check CacheService first (6hr TTL, 25MB total — much better for base64 photos)
    var cacheKey = 'photo_' + fileId;
    try {
      var cached = cache.get(cacheKey);
      if (cached) {
        results[fileId] = cached;
        continue;
      }
    } catch (e) {}

    // Not cached — fetch and cache
    try {
      var base64 = getPhotoBase64(fileId);
      if (base64) {
        results[fileId] = base64;
        try {
          // CacheService max TTL = 21600s (6 hours), max value size = 100KB
          if (base64.length < 100000) {
            cache.put(cacheKey, base64, 21600);
          }
        } catch (e) {
          Logger.log('Could not cache photo ' + fileId + ': ' + e.message);
        }
      }
    } catch (e) {
      Logger.log('getPhotoBatch error for ' + fileId + ': ' + e.message);
    }
  }

  return results;
}


// ===========================================
// DATA FETCHING -- called from client via google.script.run
// ===========================================

/**
 * Get dashboard data -- tries cache first, falls back to live compute.
 * Always returns a well-formed object with version stamp for debugging.
 */
function getDashboardData() {
  try {
    var props = PropertiesService.getScriptProperties();

    // Try reading from split cache (upcoming + past stored separately to stay under 9KB/property limit)
    var cachedUpcoming = props.getProperty('dashboardCache_upcoming');
    var cachedPast = props.getProperty('dashboardCache_past');
    if (cachedUpcoming) {
      var upcomingData = JSON.parse(cachedUpcoming);
      var pastEvents = cachedPast ? JSON.parse(cachedPast) : [];
      if (upcomingData && upcomingData.events && upcomingData.events.length > 0) {
        upcomingData.events = upcomingData.events.concat(pastEvents);
        upcomingData.codeVersion = CODE_VERSION;
        upcomingData.source = 'cache';
        return upcomingData;
      }
    }

    // Fall back to legacy monolithic cache (first run after deploy)
    var cached = props.getProperty('dashboardCache');
    if (cached) {
      var data = JSON.parse(cached);
      if (data && data.events && data.events.length > 0) {
        data.codeVersion = CODE_VERSION;
        data.source = 'cache';
        return data;
      }
    }

    // Cache empty or invalid -- compute live
    var liveData = refreshDashboardCache();
    liveData.codeVersion = CODE_VERSION;
    liveData.source = 'live';
    return liveData;

  } catch (e) {
    Logger.log('getDashboardData ERROR: ' + e.message);
    // Last resort -- return a safe empty structure with error info
    return {
      events: [],
      rsvps7Day: 0,
      rsvpsMTD: 0,
      lastUpdated: new Date().toISOString(),
      codeVersion: CODE_VERSION,
      source: 'error',
      error: e.message
    };
  }
}

/**
 * Background cache refresh -- run via time-driven trigger every 5 minutes.
 * Opens all response sheets, counts RSVPs and tallies, stores result
 * in PropertiesService so getDashboardData() returns instantly.
 */
function refreshDashboardCache() {
  bustEventsCache_();  // CV78: every Dash edit ends here, so the short caches (Perf.gs) refresh too
  // One-time cleanup: purge photo base64 from Script Properties (migrated to CacheService).
  // These were the primary quota hog (~50-100KB each, easily filling 500KB total).
  try {
    var allProps = PropertiesService.getScriptProperties().getProperties();
    var photoPurged = 0;
    for (var pk in allProps) {
      if (pk.indexOf('photo_') === 0) {
        PropertiesService.getScriptProperties().deleteProperty(pk);
        photoPurged++;
      }
    }
    if (photoPurged > 0) Logger.log('Purged ' + photoPurged + ' photo cache entries from Script Properties');
  } catch (e) {
    Logger.log('Photo cache cleanup error: ' + e.message);
  }

  var events = getEventsFromConfig_();
  var now = new Date();
  var tz = Session.getScriptTimeZone();
  var todayStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');

  // Cutoff dates for RSVP tallies
  var sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  var monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  // Previous week = most recent completed Mon-Sun
  var dayOfWeek = now.getDay(); // 0=Sun, 1=Mon, ...
  var daysSinceMonday = (dayOfWeek === 0) ? 6 : dayOfWeek - 1; // days since this Monday
  var thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday);
  var prevWeekStart = new Date(thisMonday.getTime() - 7 * 24 * 60 * 60 * 1000); // previous Monday 00:00
  var prevWeekEnd = new Date(thisMonday.getTime() - 1); // previous Sunday 23:59:59.999

  var rsvps7Day = 0;
  var rsvpsMTD = 0;
  var rsvpsPrevWeek = 0;

  // Load cached past event data (so we don't re-scan past response sheets)
  var props = PropertiesService.getScriptProperties();
  var pastEventCache = {};
  try {
    var pastCacheJson = props.getProperty('pastEventCache');
    if (pastCacheJson) pastEventCache = JSON.parse(pastCacheJson);
  } catch (e) {
    Logger.log('Could not load past event cache: ' + e.message);
  }

  Logger.log('RSVP Tally Debug -- now: ' + now.toISOString() + ', 7dAgo: ' + sevenDaysAgo.toISOString() + ', MTD: ' + monthStart.toISOString());

  // Only scan upcoming events — use cached data for past events
  events.forEach(function(ev) {
    var isUpcoming = ev.eventDate && ev.eventDate >= todayStr;
    ev.isPast = !isUpcoming;

    // Past events: use cached RSVP count, no need to re-scan
    if (!isUpcoming) {
      var cacheKey = ev.eventName.toLowerCase().replace(/[^a-z0-9]/g, '-');
      if (pastEventCache[cacheKey]) {
        ev.rsvpCount = pastEventCache[cacheKey].rsvpCount;
        ev.pctToGoal = pastEventCache[cacheKey].pctToGoal;
      } else if (ev.responseSheetUrl) {
        // First time seeing this past event — scan once and cache
        try {
          var sheetId = extractSheetId_(ev.responseSheetUrl);
          if (sheetId) {
            var ss = SpreadsheetApp.openById(sheetId);
            var sheet = ss.getSheets()[0];
            ev.rsvpCount = countRsvpsByStatus_(sheet).attending;
            if (ev.rsvpCount !== null && ev.rsvpGoal > 0) {
              ev.pctToGoal = Math.round((ev.rsvpCount / ev.rsvpGoal) * 100);
            }
            pastEventCache[cacheKey] = { rsvpCount: ev.rsvpCount, pctToGoal: ev.pctToGoal };
            Logger.log('  Cached past event: ' + ev.eventName + ' (' + ev.rsvpCount + ' RSVPs)');
          }
        } catch (e) {
          Logger.log('Error reading past event ' + ev.eventName + ': ' + e.message);
        }
      }
      return; // skip to next event
    }

    // Upcoming events: scan response sheet live
    if (!ev.responseSheetUrl) {
      ev.rsvpCount = null;
      ev.pctToGoal = null;
      return;
    }

    try {
      var sheetId = extractSheetId_(ev.responseSheetUrl);
      if (!sheetId) {
        Logger.log('  [!] Could not extract sheet ID for ' + ev.eventName);
        ev.rsvpCount = null;
        return;
      }
      var ss = SpreadsheetApp.openById(sheetId);
      var sheet = ss.getSheets()[0];
      var lastRow = sheet.getLastRow();

      Logger.log('  Event: ' + ev.eventName + ', sheetId: ' + sheetId + ', lastRow: ' + lastRow);

      // Count recent RSVP timestamps for 7-day/MTD tallies
      if (lastRow > 1) {
        var timestamps = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        var ev7 = 0, evMTD = 0;
        for (var t = 0; t < timestamps.length; t++) {
          var raw = timestamps[t][0];
          var ts;

          if (raw instanceof Date) {
            ts = raw;
          } else if (raw && typeof raw === 'string') {
            ts = new Date(raw);
          } else if (raw && typeof raw === 'number') {
            ts = new Date(raw);
          } else {
            continue;
          }

          if (isNaN(ts.getTime())) continue;

          if (ts >= sevenDaysAgo) { rsvps7Day++; ev7++; }
          if (ts >= monthStart) { rsvpsMTD++; evMTD++; }
          if (ts >= prevWeekStart && ts <= prevWeekEnd) rsvpsPrevWeek++;
        }
        Logger.log('    -> ' + ev.eventName + ': ' + timestamps.length + ' total RSVPs, ' + ev7 + ' in 7d, ' + evMTD + ' MTD');
      }

      // CV59: percent-to-goal has to count the room, not the inbox. A sheet
      // with no status column reports every row as attending, so pre-CV59
      // events read identically.
      var statusCounts = countRsvpsByStatus_(sheet);
      ev.rsvpCount = statusCounts.attending;
      ev.pendingCount = statusCounts.pending;
      ev.waitlistedCount = statusCounts.waitlisted;
      ev.requestCount = statusCounts.total;

      // Phase 7: bucket RSVPs by LP variant when Variant B exists for the event
      // (Config Col AL populated). Reads the "LP Variant" column on the response
      // sheet and tallies 'a' vs 'b'. Skipped for events without a Variant B since
      // there's nothing to break down. The column itself is only created lazily
      // by submitRSVP, so missing-column is the normal early state.
      if (ev.lpDocIdB && lastRow > 1) {
        try {
          var lastCol = sheet.getLastColumn();
          if (lastCol > 0) {
            var hdrs = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
            var lpVarIdx = -1;
            for (var hh = 0; hh < hdrs.length; hh++) {
              if (String(hdrs[hh] || '').trim().toLowerCase() === 'lp variant') {
                lpVarIdx = hh;
                break;
              }
            }
            if (lpVarIdx >= 0) {
              var lpVarValues = sheet.getRange(2, lpVarIdx + 1, lastRow - 1, 1).getValues();
              var aCount = 0, bCount = 0;
              for (var v = 0; v < lpVarValues.length; v++) {
                var val = String(lpVarValues[v][0] || '').trim().toLowerCase();
                if (val === 'a') aCount++;
                else if (val === 'b') bCount++;
              }
              ev.variantCounts = { a: aCount, b: bCount };
            }
          }
        } catch (vErr) {
          Logger.log('Variant tally failed for ' + ev.eventName + ': ' + vErr.message);
        }
      }
    } catch (e) {
      Logger.log('Error reading response sheet for ' + ev.eventName + ': ' + e.message);
      ev.rsvpCount = null;
    }

    if (ev.rsvpCount !== null && ev.rsvpGoal > 0) {
      ev.pctToGoal = Math.round((ev.rsvpCount / ev.rsvpGoal) * 100);
    } else {
      ev.pctToGoal = null;
    }
  });

  // Save past event cache
  try {
    props.setProperty('pastEventCache', JSON.stringify(pastEventCache));
  } catch (e) {
    Logger.log('[!] Failed to save past event cache: ' + e.message);
  }

  Logger.log('RSVP Tally Totals -- 7d: ' + rsvps7Day + ', MTD: ' + rsvpsMTD + ', prevWeek: ' + rsvpsPrevWeek);

  // Also pre-compute Face Book guest data for each upcoming event
  // Written as per-event properties (faceBookCache_{eventId}) to stay under the
  // PropertiesService 9KB-per-property / 500KB-total quota.
  var faceBookEventIds = []; // track which events we cached, for cleanup
  events.forEach(function(ev) {
    var isUpcoming = ev.eventDate && ev.eventDate >= todayStr;
    if (isUpcoming && ev.responseSheetUrl) {
      try {
        var guests = [];
        var sheetId = extractSheetId_(ev.responseSheetUrl);
        var ss = SpreadsheetApp.openById(sheetId);
        var sheet = ss.getSheets()[0];
        var data = sheet.getDataRange().getValues();

        // Deduplicate by name (case-insensitive) — keep last entry (most recent RSVP)
        // New custom form:    Timestamp, First Name, Last Name, Email, Title, Organization, ...
        // Hybrid Google Form: Timestamp, Name, Title, Company, <email question>, ...  (separate cols)
        // Legacy Google Form: Timestamp, Name, Title + Org (combined), Email, ...
        // Detect format from header row instead of rsvpToken (sheet may predate dashboard setup)
        var headerB = String(data[0][1] || '').trim().toLowerCase();
        var headerC = String(data[0][2] || '').trim().toLowerCase();
        var headerD = String(data[0][3] || '').trim().toLowerCase();
        var isNewFormat = (headerB === 'first name');
        var isHybridFormat = (headerB === 'name' && headerC === 'title' &&
                              (headerD === 'company' || headerD === 'organization' || headerD === 'org'));
        var oneBox = isCombinedNameLabel_(data[0][1]) ? oneBoxCols_(data[0]) : null;  // CV80: one name box forms
        // For hybrid layout, find the email column by header lookup (Google Form question text varies)
        var emailColIdx = -1;
        if (isHybridFormat) {
          for (var hh = 0; hh < data[0].length; hh++) {
            var hv = String(data[0][hh] || '').trim().toLowerCase();
            if (hv === 'email') { emailColIdx = hh; break; }
          }
          if (emailColIdx === -1) {
            for (var hh2 = 0; hh2 < data[0].length; hh2++) {
              var hv2 = String(data[0][hh2] || '').trim().toLowerCase();
              if (hv2.indexOf('email') !== -1) { emailColIdx = hh2; break; }
            }
          }
        }
        // CV59: same status filter as getFaceBookData — see the note there.
        var fbStatusIdx = statusColIndexFromHeaders_(data[0]);
        var seen = {};
        for (var i = 1; i < data.length; i++) {
          if (!rowIsAttending_(data[i], fbStatusIdx)) continue;
          var guestName, titleOrg, email;
          if (isNewFormat) {
            var firstName = String(data[i][1] || '').trim();
            var lastName = String(data[i][2] || '').trim();
            guestName = (firstName + ' ' + lastName).trim();
            email = String(data[i][3] || '').trim();
            var title = String(data[i][4] || '').trim();
            var org = String(data[i][5] || '').trim();
            titleOrg = title && org ? title + ', ' + org : title || org;
          } else if (isHybridFormat) {
            guestName = String(data[i][1] || '').trim();
            var hyTitle = String(data[i][2] || '').trim();
            var hyOrg = String(data[i][3] || '').trim();
            titleOrg = hyTitle && hyOrg ? hyTitle + ', ' + hyOrg : hyTitle || hyOrg;
            email = emailColIdx >= 0 ? String(data[i][emailColIdx] || '').trim() : '';
          } else if (oneBox) {
            var ob1 = oneBoxGuest_(oneBox, data[i]); guestName = ob1.name; titleOrg = ob1.titleOrg; email = ob1.email;
          } else {
            guestName = String(data[i][1] || '').trim();
            titleOrg = String(data[i][2] || '');
            email = String(data[i][3] || '');
          }
          if (!guestName) continue;
          var gKey = guestName.toLowerCase();
          seen[gKey] = {
            name: guestName,
            titleOrg: titleOrg,
            email: email,
            linkedinUrl: '',
            photoUrl: '',
            photoFileId: '',
            bio: '',
            notApproved: false,
            row: i + 1
          };
        }
        for (var k in seen) {
          guests.push(seen[k]);
        }

        // Merge enrichment (lightweight -- no base64 photos)
        var enrichment = getEnrichmentData_(ev.eventName);
        guests.forEach(function(guest) {
          var key = guest.name.toLowerCase().trim();
          if (enrichment[key]) {
            guest.linkedinUrl = enrichment[key].linkedinUrl || '';
            guest.photoFileId = enrichment[key].photoFileId || '';
            guest.bio = enrichment[key].bio || '';
            guest.notApproved = enrichment[key].notApproved || false;
            guest.sponsorFeedback = enrichment[key].sponsorFeedback || '';
            // photoUrl intentionally left empty -- loaded lazily by client
          }
        });

        // Sort alphabetically by first name, not-approved at end
        guests.sort(function(a, b) {
          var aNA = a.notApproved ? 1 : 0;
          var bNA = b.notApproved ? 1 : 0;
          if (aNA !== bNA) return aNA - bNA;
          var aName = (a.name || '').toLowerCase();
          var bName = (b.name || '').toLowerCase();
          return aName < bName ? -1 : aName > bName ? 1 : 0;
        });

        var eventId = ev.eventName.toLowerCase().replace(/[^a-z0-9]/g, '-');
        faceBookEventIds.push(eventId);
        try {
          props.setProperty('faceBookCache_' + eventId, JSON.stringify({ event: ev, guests: guests }));
        } catch (fbWriteErr) {
          Logger.log('[!] Failed to write faceBookCache_' + eventId + ': ' + fbWriteErr.message);
        }
      } catch (e) {
        Logger.log('Error caching Face Book for ' + ev.eventName + ': ' + e.message);
      }
    }
  });

  // Sort: upcoming first (ascending), then past (descending/most recent first)
  events.sort(function(a, b) {
    var aUp = !a.isPast, bUp = !b.isPast;
    if (aUp !== bUp) return aUp ? -1 : 1;            // upcoming before past
    if (aUp) return new Date(a.eventDate) - new Date(b.eventDate);  // upcoming: soonest first
    return new Date(b.eventDate) - new Date(a.eventDate);           // past: most recent first
  });

  var result = {
    events: events,
    rsvps7Day: rsvps7Day,
    rsvpsMTD: rsvpsMTD,
    rsvpsPrevWeek: rsvpsPrevWeek,
    lastUpdated: now.toISOString()
  };

  // Store in PropertiesService split across two keys to stay under the 9KB/property limit.
  // upcoming events are small and always needed; past events are larger and stored separately.
  try {
    var props = PropertiesService.getScriptProperties();

    var upcomingEvents = result.events.filter(function(ev) { return !ev.isPast; });
    var pastEvents = result.events.filter(function(ev) { return ev.isPast; });

    // Strip non-essential fields from past events to keep the past cache small
    pastEvents.forEach(function(ev) {
      delete ev.responseSheetUrl;
      delete ev.calendarEventId;
      delete ev.calendarEid;
    });

    var upcomingPayload = {
      events: upcomingEvents,
      rsvps7Day: result.rsvps7Day,
      rsvpsMTD: result.rsvpsMTD,
      rsvpsPrevWeek: result.rsvpsPrevWeek,
      lastUpdated: result.lastUpdated
    };
    var pastPayload = pastEvents;

    var upcomingJson = JSON.stringify(upcomingPayload);
    var pastJson = JSON.stringify(pastPayload);
    Logger.log('Dashboard cache -- upcoming: ' + upcomingJson.length + 'b, past: ' + pastJson.length + 'b');

    props.setProperty('dashboardCache_upcoming', upcomingJson);
    props.setProperty('dashboardCache_past', pastJson);
    // Clean up legacy monolithic cache key if present
    props.deleteProperty('dashboardCache');
  } catch (e) {
    Logger.log('[!] Failed to write dashboard cache: ' + e.message);
  }

  // Store the list of cached event IDs so we can clean up stale ones
  try {
    props.setProperty('faceBookCacheIndex', JSON.stringify(faceBookEventIds));
    // Remove legacy monolithic cache if present
    props.deleteProperty('faceBookCache');
  } catch (e) {
    Logger.log('[!] Failed to write faceBookCacheIndex: ' + e.message);
  }

  // Clean up per-event cache entries for events no longer upcoming
  try {
    var allProps = props.getProperties();
    for (var propKey in allProps) {
      if (propKey.indexOf('faceBookCache_') === 0) {
        var cachedId = propKey.replace('faceBookCache_', '');
        if (faceBookEventIds.indexOf(cachedId) === -1) {
          props.deleteProperty(propKey);
        }
      }
    }
  } catch (e) {
    Logger.log('[!] Failed to clean up stale faceBook cache entries: ' + e.message);
  }

  var upcomingCount = events.filter(function(e) { return !e.isPast; }).length;
  var pastCount = events.filter(function(e) { return e.isPast; }).length;
  Logger.log('Dashboard cache refreshed: ' + upcomingCount + ' upcoming + ' + pastCount + ' past events, ' +
    rsvps7Day + ' RSVPs (7d), ' + rsvpsMTD + ' RSVPs (MTD), ' + rsvpsPrevWeek + ' RSVPs (prevWeek)');

  return result;
}

/**
 * Get Face Book guest list for a specific event (internal view).
 */
function getFaceBookData(eventRow) {
  var config = getEventByRow_(eventRow);
  if (!config) return null;

  var guests = [];
  if (config.responseSheetUrl) {
    try {
      var sheetId = extractSheetId_(config.responseSheetUrl);
      var ss = SpreadsheetApp.openById(sheetId);
      var sheet = ss.getSheets()[0];
      var data = sheet.getDataRange().getValues();

      // Deduplicate by name (case-insensitive) — keep last entry (most recent RSVP)
      // New custom form:    Timestamp, First Name, Last Name, Email, Title, Organization, ...
      // Hybrid Google Form: Timestamp, Name, Title, Company, <email question>, ...  (separate cols)
      // Legacy Google Form: Timestamp, Name, Title + Org (combined), Email, ...
      // Detect format from header row instead of rsvpToken (sheet may predate dashboard setup)
      var headerB = String(data[0][1] || '').trim().toLowerCase();
      var headerC = String(data[0][2] || '').trim().toLowerCase();
      var headerD = String(data[0][3] || '').trim().toLowerCase();
      var isNewFormat = (headerB === 'first name');
      var isHybridFormat = (headerB === 'name' && headerC === 'title' &&
                            (headerD === 'company' || headerD === 'organization' || headerD === 'org'));
      var oneBox = isCombinedNameLabel_(data[0][1]) ? oneBoxCols_(data[0]) : null;  // CV80: one name box forms
      // For hybrid layout, find the email column by header lookup (Google Form question text varies)
      var emailColIdx = -1;
      if (isHybridFormat) {
        for (var hh = 0; hh < data[0].length; hh++) {
          var hv = String(data[0][hh] || '').trim().toLowerCase();
          if (hv === 'email') { emailColIdx = hh; break; }
        }
        if (emailColIdx === -1) {
          for (var hh2 = 0; hh2 < data[0].length; hh2++) {
            var hv2 = String(data[0][hh2] || '').trim().toLowerCase();
            if (hv2.indexOf('email') !== -1) { emailColIdx = hh2; break; }
          }
        }
      }
      // CV59: skip anyone not in the room. Blank status counts as attending,
      // so every pre-CV59 sheet reads exactly as it did before.
      var statusIdx = statusColIndexFromHeaders_(data[0]);
      var seen = {};
      for (var i = 1; i < data.length; i++) {
        if (!rowIsAttending_(data[i], statusIdx)) continue;
        var guestName, titleOrg, email;
        if (isNewFormat) {
          var firstName = String(data[i][1] || '').trim();
          var lastName = String(data[i][2] || '').trim();
          guestName = (firstName + ' ' + lastName).trim();
          email = String(data[i][3] || '').trim();
          var title = String(data[i][4] || '').trim();
          var org = String(data[i][5] || '').trim();
          titleOrg = title && org ? title + ', ' + org : title || org;
        } else if (isHybridFormat) {
          guestName = String(data[i][1] || '').trim();
          var hyTitle = String(data[i][2] || '').trim();
          var hyOrg = String(data[i][3] || '').trim();
          titleOrg = hyTitle && hyOrg ? hyTitle + ', ' + hyOrg : hyTitle || hyOrg;
          email = emailColIdx >= 0 ? String(data[i][emailColIdx] || '').trim() : '';
        } else if (oneBox) {
          var ob2 = oneBoxGuest_(oneBox, data[i]); guestName = ob2.name; titleOrg = ob2.titleOrg; email = ob2.email;
        } else {
          guestName = String(data[i][1] || '').trim();
          titleOrg = String(data[i][2] || '');
          email = String(data[i][3] || '');
        }
        if (!guestName) continue;
        var key = guestName.toLowerCase();
        seen[key] = {
          name: guestName,
          titleOrg: titleOrg,
          email: email,
          linkedinUrl: '',
          photoUrl: '',
          photoFileId: '',
          bio: '',
          notApproved: false,
          row: i + 1
        };
      }
      // Convert map to array (preserves last-seen order)
      for (var k in seen) {
        guests.push(seen[k]);
      }
    } catch (e) {
      Logger.log('Error reading guests: ' + e.message);
    }
  }

  // Merge enrichment data (lightweight -- no base64 photos)
  var enrichment = getEnrichmentData_(config.eventName);
  guests.forEach(function(guest) {
    var key = guest.name.toLowerCase().trim();
    if (enrichment[key]) {
      guest.linkedinUrl = enrichment[key].linkedinUrl || '';
      guest.photoFileId = enrichment[key].photoFileId || '';
      guest.bio = enrichment[key].bio || '';
      guest.notApproved = enrichment[key].notApproved || false;
      guest.sponsorFeedback = enrichment[key].sponsorFeedback || '';
      // photoUrl intentionally left empty -- loaded lazily by client
    }
  });

  // Sort alphabetically by first name, not-approved at end
  guests.sort(function(a, b) {
    var aNA = a.notApproved ? 1 : 0;
    var bNA = b.notApproved ? 1 : 0;
    if (aNA !== bNA) return aNA - bNA;
    var aName = (a.name || '').toLowerCase();
    var bName = (b.name || '').toLowerCase();
    return aName < bName ? -1 : aName > bName ? 1 : 0;
  });

  return {
    event: config,
    guests: guests
  };
}

/**
 * Get Face Book data for sponsor share view (read-only).
 * Reads from pre-computed cache for instant loading.
 */
function getShareFaceBookData(eventId, token) {
  if (!validateShareToken_(eventId, token)) return null;

  // Try per-event cached data first (pre-computed by refreshDashboardCache)
  var props = PropertiesService.getScriptProperties();
  var fbCached = props.getProperty('faceBookCache_' + eventId);
  if (fbCached) {
    var fb = JSON.parse(fbCached);
    // Strip internal fields for sponsor view
    fb.guests.forEach(function(g) {
      delete g.email;
      delete g.row;
    });
    // Add last-updated timestamp
    var dashCached = props.getProperty('dashboardCache_upcoming');
    if (dashCached) {
      fb.lastUpdated = JSON.parse(dashCached).lastUpdated || null;
    }
    return fb;
  }

  // Fallback to live fetch if not in cache
  var config = getEventById_(eventId);
  if (!config) return null;

  var fb = getFaceBookData(config.row);
  if (!fb) return null;

  fb.guests.forEach(function(g) {
    delete g.email;
    delete g.row;
  });

  fb.lastUpdated = new Date().toISOString();
  return fb;
}

/**
 * Save LinkedIn enrichment data for a guest.
 * Called from the Face Book editing view.
 */
function saveEnrichment(eventName, guestName, data) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Enrichment');

  if (!sheet) {
    sheet = ss.insertSheet('Enrichment');
    sheet.appendRow(['Event', 'Guest Name', 'LinkedIn URL', 'Photo File ID', 'Bio', 'Updated', 'Not Approved', 'Sponsor Feedback']);
    sheet.getRange(1, 1, 1, 8).setFontWeight('bold');
  }

  var dataRange = sheet.getDataRange().getValues();
  var matchRow = -1;
  var key = guestName.toLowerCase().trim();

  for (var i = 1; i < dataRange.length; i++) {
    if (dataRange[i][0] === eventName && dataRange[i][1].toLowerCase().trim() === key) {
      matchRow = i + 1;
      break;
    }
  }

  // Preserve existing notApproved value if not explicitly provided
  var existingNotApproved = '';
  if (matchRow > 0 && data.notApproved === undefined) {
    existingNotApproved = dataRange[matchRow - 1][6] || '';
  }

  // Preserve existing sponsorFeedback value if not explicitly provided
  var existingSponsorFeedback = '';
  if (matchRow > 0 && data.sponsorFeedback === undefined) {
    existingSponsorFeedback = dataRange[matchRow - 1][7] || '';
  }

  var row = [
    eventName,
    guestName,
    data.linkedinUrl || '',
    data.photoFileId || '',
    data.bio || '',
    new Date(),
    data.notApproved !== undefined ? String(data.notApproved) : existingNotApproved,
    data.sponsorFeedback !== undefined ? String(data.sponsorFeedback) : existingSponsorFeedback
  ];

  if (matchRow > 0) {
    sheet.getRange(matchRow, 1, 1, 8).setValues([row]);
  } else {
    sheet.appendRow(row);
  }

  return { success: true };
}

/**
 * Save sponsor feedback for a guest from the share view.
 * Validates share token for authentication.
 * Sends notification email to the team.
 */
function saveSponsorFeedback(eventId, token, guestName, status) {
  // Validate the share token
  if (!validateShareToken_(eventId, token)) {
    return { success: false, error: 'Invalid or expired link.' };
  }

  var event = getEventById_(eventId);
  if (!event) return { success: false, error: 'Event not found.' };

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Enrichment');
  if (!sheet) return { success: false, error: 'Enrichment sheet not found.' };

  var dataRange = sheet.getDataRange().getValues();
  var matchRow = -1;
  var key = guestName.toLowerCase().trim();

  for (var i = 1; i < dataRange.length; i++) {
    if (dataRange[i][0] === event.eventName && dataRange[i][1].toLowerCase().trim() === key) {
      matchRow = i + 1;
      break;
    }
  }

  if (matchRow > 0) {
    // Update column H (index 8) — Sponsor Feedback
    sheet.getRange(matchRow, 8).setValue(String(status));
  } else {
    // Create a new enrichment row with just the sponsor feedback
    sheet.appendRow([event.eventName, guestName, '', '', '', new Date(), '', String(status)]);
  }

  // Surgical cache patch — update just this guest's sponsorFeedback in the
  // per-event faceBookCache property. Avoids full refreshDashboardCache()
  // (which rebuilds every event and takes seconds), eliminating the race
  // window where a poll could fetch stale cached data during a save.
  try {
    var props = PropertiesService.getScriptProperties();
    var fbJson = props.getProperty('faceBookCache_' + eventId);
    if (fbJson) {
      var fbEntry = JSON.parse(fbJson);
      if (fbEntry && fbEntry.guests) {
        var patched = false;
        var gkey = guestName.toLowerCase().trim();
        for (var j = 0; j < fbEntry.guests.length; j++) {
          var gg = fbEntry.guests[j];
          if (gg.name && gg.name.toLowerCase().trim() === gkey) {
            gg.sponsorFeedback = String(status);
            patched = true;
            break;
          }
        }
        if (patched) {
          props.setProperty('faceBookCache_' + eventId, JSON.stringify(fbEntry));
        } else {
          refreshDashboardCache();
        }
      } else {
        refreshDashboardCache();
      }
    } else {
      refreshDashboardCache();
    }
  } catch (e) {
    Logger.log('Cache patch after sponsor feedback failed: ' + e.message);
    try { refreshDashboardCache(); } catch (e2) {}
  }

  // Send notification email to Evin
  try {
    var subject = 'Sponsor Note on ' + guestName + ' — ' + event.eventName;
    var body = 'New sponsor note for ' + event.eventName + ':\n\n' +
      'Guest: ' + guestName + '\n' +
      'Note: ' + (status || '(cleared)') + '\n\n' +
      'View the guest list: ' + getWebAppUrl() + '?view=facebook&event=' + event.row;
    var routedE = testModeRoute_('evin@stormkingconsulting.co', subject);  // CV76
    MailApp.sendEmail(routedE.to, routedE.subject, body);
  } catch (e) {
    Logger.log('Sponsor feedback notification email failed: ' + e.message);
  }

  return { success: true, status: status };
}

/**
 * Toggle the "Not Approved" status for a guest.
 * Called from the Face Book editing view.
 */
function toggleNotApproved(eventName, guestName, notApproved) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Enrichment');

  if (!sheet) {
    sheet = ss.insertSheet('Enrichment');
    sheet.appendRow(['Event', 'Guest Name', 'LinkedIn URL', 'Photo File ID', 'Bio', 'Updated', 'Not Approved', 'Sponsor Feedback']);
    sheet.getRange(1, 1, 1, 8).setFontWeight('bold');
  }

  var dataRange = sheet.getDataRange().getValues();
  var matchRow = -1;
  var key = guestName.toLowerCase().trim();

  for (var i = 1; i < dataRange.length; i++) {
    if (dataRange[i][0] === eventName && dataRange[i][1].toLowerCase().trim() === key) {
      matchRow = i + 1;
      break;
    }
  }

  if (matchRow > 0) {
    // Update just the Not Approved column (G = column 7)
    sheet.getRange(matchRow, 7).setValue(String(notApproved));
  } else {
    // Create a new enrichment row with just the notApproved flag
    sheet.appendRow([eventName, guestName, '', '', '', new Date(), String(notApproved)]);
  }

  return { success: true, notApproved: notApproved };
}

/**
 * Get guest list with bio status for the Bio Generator panel.
 * Returns { eventName, guests: [{ name, titleOrg, hasBio, bioSnippet }] }
 */
function getGuestsForBioPanel(eventRow) {
  var config = getEventByRow_(eventRow);
  if (!config) return null;

  var guests = [];
  if (config.responseSheetUrl) {
    try {
      var sheetId = extractSheetId_(config.responseSheetUrl);
      var ss = SpreadsheetApp.openById(sheetId);
      var sheet = ss.getSheets()[0];
      var data = sheet.getDataRange().getValues();
      var bioOneBox = data.length && isCombinedNameLabel_(data[0][1]) ? oneBoxCols_(data[0]) : null;  // CV80

      for (var i = 1; i < data.length; i++) {
        if (bioOneBox) { var bg = oneBoxGuest_(bioOneBox, data[i]); if (bg.name) guests.push({ name: bg.name, titleOrg: bg.titleOrg }); continue; }
        guests.push({
          name: (data[i][1] || '').toString().trim(),
          titleOrg: (data[i][2] || '').toString().trim()
        });
      }
    } catch (e) {
      Logger.log('Error reading guests for bio panel: ' + e.message);
    }
  }

  // Merge enrichment to get bio status
  var enrichment = getEnrichmentData_(config.eventName);
  guests.forEach(function(g) {
    var key = g.name.toLowerCase().trim();
    if (enrichment[key] && enrichment[key].bio) {
      g.hasBio = true;
      g.bioSnippet = enrichment[key].bio.length > 80
        ? enrichment[key].bio.substring(0, 80) + '...'
        : enrichment[key].bio;
      g.fullBio = enrichment[key].bio;
    } else {
      g.hasBio = false;
      g.bioSnippet = '';
      g.fullBio = '';
    }
  });

  // Sort: no-bio first, then alphabetical
  guests.sort(function(a, b) {
    if (a.hasBio !== b.hasBio) return a.hasBio ? 1 : -1;
    return a.name.localeCompare(b.name);
  });

  return {
    eventName: config.eventName,
    eventRow: eventRow,
    guests: guests,
    totalWithBio: guests.filter(function(g) { return g.hasBio; }).length
  };
}

/**
 * Generate a bio from a LinkedIn profile PDF using Claude.
 * Receives base64-encoded PDF, sends to Claude multimodal API,
 * saves result to Enrichment sheet, returns the generated bio.
 */
function generateBioFromPDF(eventName, guestName, pdfBase64) {
  var prompt = CONFIG.BIO_PROMPT.replace('{{PROFILE_TEXT}}', '(see attached LinkedIn profile PDF)');
  var bio = callClaudeWithPDF_(prompt, pdfBase64);

  // Clean up: remove any markdown formatting Claude might add
  bio = bio.replace(/^\s*#+\s*/gm, '').replace(/\*\*/g, '').trim();

  // Save to enrichment sheet (preserve existing LinkedIn URL and photo)
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Enrichment');

  if (!sheet) {
    sheet = ss.insertSheet('Enrichment');
    sheet.appendRow(['Event', 'Guest Name', 'LinkedIn URL', 'Photo File ID', 'Bio', 'Updated', 'Not Approved', 'Sponsor Feedback']);
    sheet.getRange(1, 1, 1, 8).setFontWeight('bold');
  }

  var dataRange = sheet.getDataRange().getValues();
  var matchRow = -1;
  var key = guestName.toLowerCase().trim();

  for (var i = 1; i < dataRange.length; i++) {
    if (dataRange[i][0] === eventName && dataRange[i][1].toLowerCase().trim() === key) {
      matchRow = i + 1;
      break;
    }
  }

  if (matchRow > 0) {
    // Update bio and timestamp, preserve other fields
    sheet.getRange(matchRow, 5).setValue(bio);
    sheet.getRange(matchRow, 6).setValue(new Date());
  } else {
    sheet.appendRow([eventName, guestName, '', '', bio, new Date()]);
  }

  return { success: true, bio: bio };
}

/**
 * Upload a photo to Google Drive for a guest's Face Book entry.
 * Returns the file ID only. The client uses its own local base64 for
 * immediate display, then lazy-loads from server for future visits.
 */
function uploadGuestPhoto(base64Data, fileName, mimeType) {
  var folder = getOrCreatePhotoFolder_();
  var blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    fileId: file.getId()
  };
}

/**
 * Get a guest photo as a base64 data URL from Drive file ID.
 * Called lazily by the client for each guest with a photo.
 * Returns a resized thumbnail to stay under google.script.run's ~256KB limit.
 */
function getPhotoBase64(fileId) {
  try {
    var file = DriveApp.getFileById(fileId);
    // CV78: images only. This is callable from public pages (sponsor share,
    // check-in), so it must never hand back a doc or sheet by ID.
    if (String(file.getMimeType() || '').indexOf('image/') !== 0) return '';
    var blob = file.getBlob();

    // Resize to thumbnail (max 200px) to keep under size limit
    var contentType = blob.getContentType();
    if (contentType && contentType.indexOf('image') === 0) {
      try {
        var resized = blob.getAs('image/jpeg');
        // Use Drive thumbnail API for smaller size
        var thumbUrl = 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w200';
        var response = UrlFetchApp.fetch(thumbUrl, {
          headers: { 'Authorization': 'Bearer ' + ScriptApp.getOAuthToken() },
          muteHttpExceptions: true
        });
        if (response.getResponseCode() === 200) {
          var thumbBlob = response.getBlob();
          var base64 = Utilities.base64Encode(thumbBlob.getBytes());
          return 'data:image/jpeg;base64,' + base64;
        }
      } catch (e) {
        Logger.log('Thumbnail resize failed, using original: ' + e.message);
      }
    }

    // Fallback: use original blob
    var base64 = Utilities.base64Encode(blob.getBytes());
    return 'data:' + blob.getContentType() + ';base64,' + base64;
  } catch (e) {
    Logger.log('getPhotoBase64 error for ' + fileId + ': ' + e.message);
    return '';
  }
}


// ===========================================
// CONFIG SHEET READING
// ===========================================

/**
 * Read all events from the Config sheet.
 * Config columns: A=Event Name, B=Event Type, C=Sponsor(s), D=Group,
 *   E=Event Date, F=Response Sheet URL, G=Target Attendees, H=RSVP Goal,
 *   I=Calendar Event ID, J=Share Token, K=RSVP Token, L=Event Topic,
 *   M=Start Time, N=End Time, O=Venue, P=Partner, Q=Drive Folder ID,
 *   R=Backup Form URL, S=Briefing Doc ID, T=Form Description,
 *   U=City, V=Calendar HTML Link, W=External Event Name, X=Timezone
 */
/**
 * Lightweight version of getEventsFromConfig_ that skips calendar resolution.
 * Used by RSVP and share pages where calendarEid is not needed.
 * Saves ~1s per call by skipping getOrCreateCalendar_().
 */
/** Map one Config row (0-based values) to the AD–AP landing fields. */
function lpConfigFromRowValues_(values) {
  var v = values || [];
  var splitPipes = function(s) {
    if (!s) return [];
    return String(s).split('|').map(function(x) { return String(x || '').trim(); }).filter(function(x) { return x; });
  };
  var images = splitPipes(v[29]);
  var imagesB = splitPipes(v[38]);
  return {
    venueImageUrl: images[0] || '',
    venueImages: images,
    venueWebsiteUrl: v[30] || '',
    venueDescription: v[31] || '',
    hostHeadshotUrl: v[32] || '',
    hostLinkedinUrl: v[33] || '',
    sponsorLogoUrls: splitPipes(v[34]),
    sponsorWebsiteUrls: splitPipes(v[35]),
    lpDocIdA: v[36] || '',
    lpDocIdB: v[37] || '',
    venueImageUrlB: imagesB[0] || '',
    venueImagesB: imagesB,
    moderatorName: v[39] || '',
    moderatorHeadshotUrl: v[40] || '',
    moderatorLinkedinUrl: v[41] || ''
  };
}

function getEventsFromConfig_lite_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return [];

  var data = sheet.getDataRange().getValues();
  var events = [];
  var headers = data[0] || [];

  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;

    var formattedDate = data[i][4] ? Utilities.formatDate(new Date(data[i][4]), Session.getScriptTimeZone(), 'yyyy-MM-dd') : null;

    var liteEvent = {
      row: i + 1,
      eventName: data[i][0],
      eventType: data[i][1],
      sponsors: cleanSponsors_(data[i][2]),
      group: data[i][3],
      eventDate: formattedDate,
      datePrefix: formatDatePrefix_(formattedDate),
      responseSheetUrl: data[i][5],
      targetAttendees: data[i][6] || CONFIG.DEFAULTS[data[i][1]] && CONFIG.DEFAULTS[data[i][1]].target || 15,
      rsvpGoal: data[i][7] || CONFIG.DEFAULTS[data[i][1]] && CONFIG.DEFAULTS[data[i][1]].goal || 20,
      calendarEventId: data[i][8],
      shareToken: data[i][9],
      rsvpToken: data[i][10] || '',
      eventTopic: data[i][11] || '',
      startTime: data[i][12] || '',
      endTime: data[i][13] || '',
      venue: data[i][14] || '',
      isPartner: (data[i][15] || '').toString().toLowerCase() === 'yes',
      driveFolderId: data[i][16] || '',
      backupFormUrl: data[i][17] || '',
      briefingDocId: data[i][18] || '',
      formDescription: data[i][19] || '',
      city: data[i][20] || '',
      externalEventName: data[i][22] || '',
      timezone: data[i][23] || '',
      isMemberOnly: (data[i][24] || '').toString().toLowerCase() === 'yes',
      host: data[i][25] || '',
      // CV59 approval flow. Raw cell values — eventRequiresApproval_ applies
      // the Event Type default when AQ is blank.
      requiresApprovalRaw: data[i][42] || '',  // AQ
      autoApproveList: data[i][43] || '',      // AR
      // CV73 landing page settings (LandingPageSettings.gs)
      audience: data[i][46] || '',             // AU
      registrationStatus: normalizeRegistrationStatus_(data[i][47]),  // AV
      // CV74 website publishing (WebsiteFeed.gs)
      publishToWebsite: /^(yes|y|true|on)$/i.test(String(data[i][48] || '').trim()),  // AW
      websiteBlurb: data[i][49] || '',         // AX
      websiteLink: data[i][50] || '',          // AY
      // Landing columns AD–AP, so getLandingData_ does not open Config again.
      lpConfig: lpConfigFromRowValues_(data[i])
    };
    if (typeof attachEventSlugFields_ === 'function') attachEventSlugFields_(liteEvent, data[i], headers);
    if (typeof attachUxFieldsToLiteEvent_ === 'function') attachUxFieldsToLiteEvent_(liteEvent, data[i], headers);
    events.push(liteEvent);
  }

  return events;
}

function getEventByIdLite_(eventId) {
  var events = eventsLiteCached_();  // CV78: 30-second cache (Perf.gs)
  if (typeof resolveEventFromList_ === 'function') {
    var hit = resolveEventFromList_(events, eventId);
    return hit ? hit.event : null;
  }
  return events.find(function(e) {
    return e.eventName.toLowerCase().replace(/[^a-z0-9]/g, '-') === eventId;
  }) || null;
}

/**
 * Build RSVP form data from a pre-loaded event object.
 * Used by doGet to avoid redundant Config sheet opens.
 */
function buildRsvpFormData_(event, eventId, token) {
  var questions = getRsvpQuestions_(event.eventName);

  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
  } else if (event.startTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime);
  }

  return {
    eventId: eventId,
    token: token,
    eventName: event.eventName,
    eventType: event.eventType,
    eventTopic: event.eventTopic,
    externalEventName: event.externalEventName,
    sponsors: event.sponsors,
    host: event.host || '',
    hostSponsorLine: buildHostSponsorLine_(event),
    eventDate: event.eventDate,
    startTime: event.startTime,
    endTime: event.endTime,
    timeDisplay: timeDisplay,
    venue: event.venue,
    city: event.city,
    timezone: event.timezone,
    formDescription: event.formDescription,
    questions: questions,
    // CV59: resolved server-side so the form never has to know the
    // AQ-beats-type-default precedence. Drives the button label, the review
    // notice, and which result card renders.
    requiresApproval: eventRequiresApproval_(event)
  };
}

/**
 * Get share Face Book data for a pre-validated event — skips re-validation and
 * redundant Config sheet open. Used by doGet share path.
 */
function getShareFaceBookDataCached_(event, eventId) {
  var props = PropertiesService.getScriptProperties();
  var fbCached = props.getProperty('faceBookCache_' + eventId);
  if (fbCached) {
    var fb = JSON.parse(fbCached);
    fb.guests.forEach(function(g) {
      delete g.email;
      delete g.row;
    });
    var dashCached = props.getProperty('dashboardCache_upcoming');
    if (dashCached) {
      fb.lastUpdated = JSON.parse(dashCached).lastUpdated || null;
    }
    return fb;
  }

  // Fallback to live fetch
  var fb = getFaceBookData(event.row);
  if (!fb) return null;
  fb.guests.forEach(function(g) {
    delete g.email;
    delete g.row;
  });
  fb.lastUpdated = new Date().toISOString();
  return fb;
}

function getEventsFromConfig_() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return [];

  var data = sheet.getDataRange().getValues();
  var events = [];
  var headers = data[0] || [];

  // Resolve the calendar ID once for building event URLs
  var calendarId = '';
  try {
    var cal = getOrCreateCalendar_();
    if (cal) calendarId = cal.getId();
  } catch (err) {
    Logger.log('Could not resolve calendar ID: ' + err.message);
  }

  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue; // Skip empty rows

    // Build base64 eid for Google Calendar event URL (format: "eventId calendarId")
    var calEventId = data[i][8];
    var calendarEid = '';
    if (calEventId && calendarId) {
      // Strip @google.com suffix from event ID if present
      var bareId = calEventId.replace(/@google\.com$/, '');
      calendarEid = Utilities.base64Encode(bareId + ' ' + calendarId);
    }

    var formattedDate = data[i][4] ? Utilities.formatDate(new Date(data[i][4]), Session.getScriptTimeZone(), 'yyyy-MM-dd') : null;

    var fullEvent = {
      row: i + 1,
      eventName: data[i][0],
      eventType: data[i][1],
      sponsors: cleanSponsors_(data[i][2]),
      group: data[i][3],
      eventDate: formattedDate,
      datePrefix: formatDatePrefix_(formattedDate),
      responseSheetUrl: data[i][5],
      targetAttendees: data[i][6] || CONFIG.DEFAULTS[data[i][1]] && CONFIG.DEFAULTS[data[i][1]].target || 15,
      rsvpGoal: data[i][7] || CONFIG.DEFAULTS[data[i][1]] && CONFIG.DEFAULTS[data[i][1]].goal || 20,
      calendarEventId: data[i][8],
      calendarEid: calendarEid,
      calendarHtmlLink: data[i][21] || '',
      shareToken: data[i][9],
      // Columns K-T:
      rsvpToken: data[i][10] || '',
      eventTopic: data[i][11] || '',
      startTime: data[i][12] || '',
      endTime: data[i][13] || '',
      venue: data[i][14] || '',
      isPartner: (data[i][15] || '').toString().toLowerCase() === 'yes',
      driveFolderId: data[i][16] || '',
      backupFormUrl: data[i][17] || '',
      briefingDocId: data[i][18] || '',
      formDescription: data[i][19] || '',
      // New columns U, W (V=calendarHtmlLink stays at index 21):
      city: data[i][20] || '',
      externalEventName: data[i][22] || '',
      timezone: data[i][23] || '',
      isMemberOnly: (data[i][24] || '').toString().toLowerCase() === 'yes',
      host: data[i][25] || '',
      // LP doc IDs (Cols AK / AL — Phase 6 surfaces these for the dashboard's
      // View/Edit LP buttons and variant breakdown). Reading directly from the
      // pre-loaded data range; see getLpConfigFields_ for the full AD–AP mapping.
      lpDocIdA: data[i][36] || '',  // AK
      lpDocIdB: data[i][37] || '',  // AL
      // CV59 approval flow (see getEventsFromConfig_lite_ for the note)
      requiresApprovalRaw: data[i][42] || '',  // AQ
      autoApproveList: data[i][43] || '',      // AR
      // CV73 landing page settings (LandingPageSettings.gs)
      audience: data[i][46] || '',             // AU
      registrationStatus: normalizeRegistrationStatus_(data[i][47]),  // AV
      // CV74 website publishing (WebsiteFeed.gs)
      publishToWebsite: /^(yes|y|true|on)$/i.test(String(data[i][48] || '').trim()),  // AW
      websiteBlurb: data[i][49] || '',         // AX
      websiteLink: data[i][50] || '',          // AY
      // These get populated later:
      rsvpCount: null,
      pendingCount: null,
      pctToGoal: null,
      variantCounts: null,
      isPast: false
    };
    if (typeof attachEventSlugFields_ === 'function') attachEventSlugFields_(fullEvent, data[i], headers);
    if (typeof attachUxFieldsToLiteEvent_ === 'function') attachUxFieldsToLiteEvent_(fullEvent, data[i], headers);
    events.push(fullEvent);
  }

  return events;
}

function getEventByRow_(row) {
  var rowNum = typeof row === 'string' ? parseInt(row, 10) : row;
  var events = getEventsFromConfig_();
  return events.find(function(e) { return e.row === rowNum; }) || null;
}

function getEventById_(eventId) {
  var events = getEventsFromConfig_();
  if (typeof resolveEventFromList_ === 'function') {
    var hit = resolveEventFromList_(events, eventId);
    return hit ? hit.event : null;
  }
  return events.find(function(e) {
    return e.eventName.toLowerCase().replace(/[^a-z0-9]/g, '-') === eventId;
  }) || null;
}


// ===========================================
// EVENT INLINE EDITING
// ===========================================

/**
 * Update External Event Name (Column W) for an event.
 */
function updateExternalEventName(eventRow, name) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  sheet.getRange(eventRow, 23).setValue((name || '').trim()); // W = column 23
  // CV75: keep the calendar invite's title/location in step (no guest email).
  try { syncCalendarDetails_(eventRow); } catch (calErr) { Logger.log('syncCalendarDetails_: ' + calErr.message); }
  try { clearWebsiteFeedCache_(); } catch (e) {}
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true };
}

/**
 * Update City (Column U) for an event.
 */
function updateEventCity(eventRow, city) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  sheet.getRange(eventRow, 21).setValue((city || '').trim()); // U = column 21
  // CV75: keep the calendar invite's title/location in step (no guest email).
  try { syncCalendarDetails_(eventRow); } catch (calErr) { Logger.log('syncCalendarDetails_: ' + calErr.message); }
  try { clearWebsiteFeedCache_(); } catch (e) {}
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true };
}

/**
 * Update Timezone (Column X) for an event.
 */
function updateEventTimezone(eventRow, tz) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  sheet.getRange(eventRow, 24).setValue((tz || '').trim()); // X = column 24
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true };
}

/**
 * Update Venue (Column O) for an event.
 */
function updateEventVenue(eventRow, venue) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  sheet.getRange(eventRow, 15).setValue((venue || '').trim()); // O = column 15
  // CV75: keep the calendar invite's title/location in step (no guest email).
  try { syncCalendarDetails_(eventRow); } catch (calErr) { Logger.log('syncCalendarDetails_: ' + calErr.message); }
  try { clearWebsiteFeedCache_(); } catch (e) {}
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true };
}

/**
 * Update Sponsor(s) (Column C) for an event.
 * CV52: added after Kristen asked (Slack DM, 2026-07-13) how to add an
 * additional sponsor to an event that's already been created — previously
 * the "+ Add another sponsor" multi-row UI only existed in the Add Event
 * modal (creation time), so the only path for an existing event was editing
 * Col C directly in the Config sheet. Accepts the same free-form formats
 * splitSponsors_ already parses elsewhere (comma, pipe, or " & "), e.g.
 * "Funnel, Focus" or "Funnel & Focus". Renders on the LP, RSVP form, and
 * every other surface that reads event.sponsors immediately on next load —
 * no regeneration needed. Does NOT create logo/website/description assets
 * for a newly-added sponsor; that's still done via the LP Editor's Sponsors
 * card after the name is saved here.
 */
function updateEventSponsors(eventRow, sponsors) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  sheet.getRange(eventRow, 3).setValue((sponsors || '').trim()); // C = column 3
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true };
}

/**
 * Update Host (Column Z) for an event.
 * Host shows on RSVP form, post-event survey, Guest List, and sponsor share page.
 * Empty Host falls back to "Sponsored by ..." only (legacy behavior).
 */
function updateEventHost(eventRow, host) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };
  sheet.getRange(eventRow, 26).setValue((host || '').trim()); // Z = column 26
  // refreshDashboardCache() rebuilds both the dashboard cache and per-event
  // faceBookCache_{eventId} entries, so the sponsor share page picks up the
  // change on its next 30-second poll.
  try { refreshDashboardCache(); } catch (e) {}
  return { success: true };
}

/**
 * Update event date in Config sheet and optionally sync to Google Calendar.
 * @param {number} eventRow - Config sheet row number
 * @param {string} newDate - Date in 'yyyy-MM-dd' format
 */
function updateEventDate(eventRow, newDate) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };

  // Validate date format
  if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
    return { success: false, error: 'Invalid date format. Use YYYY-MM-DD.' };
  }

  // Update Config sheet column E (5)
  sheet.getRange(eventRow, 5).setValue(new Date(newDate + 'T12:00:00'));

  // Auto-sync to Google Calendar
  var calEventId = sheet.getRange(eventRow, 9).getValue(); // Column I
  if (calEventId) {
    try {
      updateCalendarEventDate_(calEventId, newDate);
    } catch (e) {
      Logger.log('Calendar sync failed: ' + e.message);
      // Don't fail the whole operation — date was saved to sheet
    }
  }

  // Refresh cache so dashboard shows updated date
  refreshDashboardCache();

  return { success: true };
}

/**
 * Update event name in Config sheet and cascade to Enrichment and Event Content sheets.
 * @param {number} eventRow - Config sheet row number
 * @param {string} newName - New event name
 */
function updateEventName(eventRow, newName) {
  if (!newName || !newName.trim()) {
    return { success: false, error: 'Event name cannot be empty.' };
  }
  newName = newName.trim();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    return { success: false, error: 'Could not acquire lock. Try again.' };
  }

  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var configSheet = ss.getSheetByName('Config');
    if (!configSheet) return { success: false, error: 'Config sheet not found.' };

    var oldName = configSheet.getRange(eventRow, 1).getValue();
    if (oldName === newName) return { success: true };

    // 1. Update Config sheet column A
    configSheet.getRange(eventRow, 1).setValue(newName);

    // 2. Cascade to Enrichment sheet
    var enrichSheet = ss.getSheetByName('Enrichment');
    if (enrichSheet) {
      var eData = enrichSheet.getDataRange().getValues();
      for (var i = 1; i < eData.length; i++) {
        if (eData[i][0] === oldName) {
          enrichSheet.getRange(i + 1, 1).setValue(newName);
        }
      }
    }

    // 3. Cascade to Event Content sheet
    var contentSheet = ss.getSheetByName('Event Content');
    if (contentSheet) {
      var cData = contentSheet.getDataRange().getValues();
      for (var i = 1; i < cData.length; i++) {
        if (cData[i][0] === oldName) {
          contentSheet.getRange(i + 1, 1).setValue(newName);
        }
      }
    }

    // 4. Cascade to RSVP Questions sheet
    var rsvpSheet = ss.getSheetByName('RSVP Questions');
    if (rsvpSheet) {
      var rData = rsvpSheet.getDataRange().getValues();
      for (var i = 1; i < rData.length; i++) {
        if (rData[i][0] === oldName) {
          rsvpSheet.getRange(i + 1, 1).setValue(newName);
        }
      }
    }

    // 5. Refresh cache
    refreshDashboardCache();

    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

// ===========================================
// EVENT DELETION
// ===========================================

/**
 * Delete an event and its associated resources.
 * @param {number} eventRow - Config sheet row number
 * @param {Object} deletions - Which assets to delete: { enrichment, content, calendar, driveFolder }
 */
function deleteEvent(eventRow, deletions) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  deletions = deletions || {};
  var warnings = [];
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);

  // 1. Delete generated content docs and Event Content row
  if (deletions.content) {
    var content = getEventContent_(event.eventName);
    if (content) {
      var docUrlKeys = ['_emailDocUrl', '_reminderDocUrl', '_postEventDocUrl',
                        '_runOfShowDocUrl', '_rsvpFormEditUrl', '_postSurveyEditUrl'];
      for (var d = 0; d < docUrlKeys.length; d++) {
        if (content[docUrlKeys[d]]) {
          try {
            var match = content[docUrlKeys[d]].match(/\/d\/([a-zA-Z0-9_-]+)/);
            if (match) DriveApp.getFileById(match[1]).setTrashed(true);
          } catch (e) {
            warnings.push('Could not trash doc (' + docUrlKeys[d] + '): ' + e.message);
          }
        }
      }
    }
    // Delete Event Content sheet row
    var contentSheet = ss.getSheetByName('Event Content');
    if (contentSheet) {
      var cData = contentSheet.getDataRange().getValues();
      for (var c = cData.length - 1; c >= 1; c--) {
        if (cData[c][0] === event.eventName) {
          contentSheet.deleteRow(c + 1);
        }
      }
    }
  }

  // 2. Delete Enrichment rows
  if (deletions.enrichment) {
    var enrichSheet = ss.getSheetByName('Enrichment');
    if (enrichSheet) {
      var eData = enrichSheet.getDataRange().getValues();
      for (var e = eData.length - 1; e >= 1; e--) {
        if (eData[e][0] === event.eventName) {
          enrichSheet.deleteRow(e + 1);
        }
      }
    }
  }

  // 3. Delete Calendar event
  if (deletions.calendar && event.calendarEventId) {
    try {
      var calEvent = findCalendarEvent_(event.calendarEventId);  // CV78: whichever calendar it's on
      if (calEvent) calEvent.deleteEvent();
    } catch (e) {
      warnings.push('Calendar event not found or already deleted');
    }
  }

  // 4. Trash Drive folder
  if (deletions.driveFolder && event.driveFolderId) {
    try {
      DriveApp.getFolderById(event.driveFolderId).setTrashed(true);
    } catch (e) {
      warnings.push('Drive folder not found or already trashed');
    }
  }

  // 5. Get Form URL before deleting config row (for manual cleanup info)
  var formUrl = '';
  if (event.backupFormUrl) {
    formUrl = event.backupFormUrl;
  }

  // 6. Delete Config sheet row (LAST)
  var configSheet = ss.getSheetByName('Config');
  configSheet.deleteRow(eventRow);

  // 7. Refresh cache
  refreshDashboardCache();

  return { success: true, warnings: warnings, formUrl: formUrl };
}

/**
 * Get summary info for the delete confirmation modal.
 */
function getDeleteEventInfo(eventRow) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  // Count enrichment rows
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var enrichCount = 0;
  var enrichSheet = ss.getSheetByName('Enrichment');
  if (enrichSheet) {
    var eData = enrichSheet.getDataRange().getValues();
    for (var i = 1; i < eData.length; i++) {
      if (eData[i][0] === event.eventName) enrichCount++;
    }
  }

  // Check if content exists
  var content = getEventContent_(event.eventName);
  var hasContent = content && Object.keys(content).length > 0;

  return {
    success: true,
    eventName: event.eventName,
    enrichCount: enrichCount,
    hasContent: hasContent,
    hasCalendar: !!event.calendarEventId,
    hasDriveFolder: !!event.driveFolderId,
    formUrl: event.backupFormUrl || ''
  };
}

// ===========================================
// ENRICHMENT DATA
// ===========================================

/**
 * Get enrichment data for an event.
 * Returns lightweight data -- NO base64 photo embedding.
 * Photos are loaded lazily by the client via getPhotoBase64().
 */
function getEnrichmentData_(eventName) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Enrichment');
  if (!sheet) return {};

  var data = sheet.getDataRange().getValues();
  var result = {};

  for (var i = 1; i < data.length; i++) {
    if (data[i][0] === eventName) {
      var key = data[i][1].toLowerCase().trim();
      var existing = result[key] || { linkedinUrl: '', photoFileId: '', bio: '', notApproved: false, sponsorFeedback: '' };
      result[key] = {
        linkedinUrl: data[i][2] || existing.linkedinUrl || '',
        photoFileId: data[i][3] || existing.photoFileId || '',
        bio: data[i][4] || existing.bio || '',
        notApproved: (data[i][6] || '').toString().toLowerCase() === 'true' || existing.notApproved,
        sponsorFeedback: data[i][7] || existing.sponsorFeedback || ''
      };
    }
  }

  return result;
}


// ===========================================
// SHARE TOKEN VALIDATION
// ===========================================

function validateShareToken_(eventId, token) {
  var event = getEventById_(eventId);
  return event && event.shareToken && event.shareToken === token;
}

/**
 * Generate a new share token for an event and write it to the Config sheet.
 */
function generateShareToken(eventRow) {
  var token = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  sheet.getRange(eventRow, 10).setValue(token); // Column J = Share Token
  return token;
}

/**
 * Get the shareable URL for an event's Face Book.
 */
function getShareUrl(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event) return null;

  var token = event.shareToken;
  if (!token) {
    token = generateShareToken(eventRow);
  }

  var eventId = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : event.eventName.toLowerCase().replace(/[^a-z0-9]/g, '-');
  var baseUrl = CONFIG.WEB_APP_URL || ScriptApp.getService().getUrl();
  return baseUrl + '?view=facebook-share&event=' + eventId + '&token=' + token;
}


// ===========================================
// RSVP FORM -- token validation, form data, submission
// ===========================================

/**
 * Validate an RSVP token for a given event ID.
 */
function validateRsvpToken_(eventId, token) {
  var event = getEventById_(eventId);
  return event && event.rsvpToken && event.rsvpToken === token;
}

/**
 * Generate a new RSVP token for an event and write it to the Config sheet.
 */
function generateRsvpToken(eventRow) {
  var token = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  sheet.getRange(eventRow, 11).setValue(token); // Column K = RSVP Token
  return token;
}

/**
 * Get the RSVP form URL for an event.
 * Auto-generates RSVP token if none exists.
 */
function getRsvpUrl(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event) return null;

  var token = event.rsvpToken;
  if (!token) {
    token = generateRsvpToken(eventRow);
  }

  var eventId = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : event.eventName.toLowerCase().replace(/[^a-z0-9]/g, '-');
  var baseUrl = CONFIG.WEB_APP_URL || ScriptApp.getService().getUrl();
  return baseUrl + '?view=rsvp&event=' + eventId + '&token=' + token;
}

/**
 * Get the form data needed to render the RSVP form (event details + questions).
 * Called at serve time to inject into RSVPForm.html.
 */
function getRsvpFormData_(eventId, token) {
  var event = getEventById_(eventId);
  if (!event) return null;

  // Get questions for this event
  var questions = getRsvpQuestions_(event.eventName);

  // Format start/end time for display
  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
  } else if (event.startTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime);
  }

  return {
    eventId: eventId,
    token: token,
    eventName: event.eventName,
    eventType: event.eventType,
    eventTopic: event.eventTopic,
    externalEventName: event.externalEventName,
    sponsors: event.sponsors,
    host: event.host || '',
    hostSponsorLine: buildHostSponsorLine_(event),
    eventDate: event.eventDate,
    startTime: event.startTime,
    endTime: event.endTime,
    timeDisplay: timeDisplay,
    venue: event.venue,
    city: event.city,
    timezone: event.timezone,
    formDescription: event.formDescription,
    questions: questions,
    // CV59: resolved server-side so the form never has to know the
    // AQ-beats-type-default precedence. Drives the button label, the review
    // notice, and which result card renders.
    requiresApproval: eventRequiresApproval_(event)
  };
}

/**
 * Format a date string as a short M/DD prefix (e.g., "4/22").
 * Returns empty string if no date provided.
 */
function formatDatePrefix_(dateStr) {
  if (!dateStr) return '';
  var m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return parseInt(m[2], 10) + '/' + parseInt(m[3], 10);
  var d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'M/d');
}

/**
 * Build the "Sponsored by X and Co-hosted by Y" attribution line for an event.
 * Four cases:
 *   Host + Sponsor -> "Sponsored by {sponsor} and Co-hosted by {host}"
 *     (CV50: sponsor leads and the host reads as "Co-hosted by" so neither
 *     name outsizes the other — Evin/Kristen decision, 2026-07-07, prompted
 *     by the RSU dinner where Laura hosting shouldn't outweigh the RSU
 *     sponsor credit. Applies as the new default for all events.)
 *   Host only      -> "Hosted by {host}"  (Member-Led pattern — no sponsor to
 *     share billing with, so this stays "Hosted by", not "Co-hosted by")
 *   Sponsor only   -> "Sponsored by {sponsor}"  (default/legacy)
 *   Neither        -> ""  (caller hides the line)
 *
 * Returns a plain string; clients must pass it through their esc()/escHTML()
 * helper before rendering into HTML.
 */
function buildHostSponsorLine_(event) {
  if (typeof hostSponsorCredit_ === 'function') return hostSponsorCredit_(event);
  var host = (event && event.host) ? String(event.host).trim() : '';
  var sponsorRaw = (event && event.sponsors) ? String(event.sponsors).trim() : '';
  var sponsor = sponsorRaw ? joinSponsorsForDisplay_(sponsorRaw) : '';
  if (host && sponsor) return 'Sponsored by ' + sponsor + ' and Co-hosted by ' + host;
  if (host) return 'Hosted by ' + host;
  if (sponsor) return 'Sponsored by ' + sponsor;
  return '';
}

/**
 * Build the LP-specific credit subtitle.
 * Editorial dinner-program style with three optional clauses joined by ' · ':
 *   "Sponsored by {sponsor} · Co-hosted by {host} · Moderated by {moderator}"
 *
 * Each clause renders only when its corresponding field is set. Returns '' when
 * none are present so the LP can hide the whole line.
 *
 * CV50: sponsor clause now leads (was Host · Sponsored · Moderated), and the
 * host clause reads "Co-hosted by" whenever a sponsor is also present, so the
 * sponsor doesn't visually cede top billing to the host. Decided with Kristen
 * 2026-07-07 after the RSU dinner made this concrete (Laura hosting, RSU
 * sponsoring — RSU needed to read as the lead credit). Applies globally, not
 * just to that event. Member-Led events (no sponsor) keep "Hosted by" as-is —
 * there's no one to co-host with.
 *
 * Member-Led events: caller is expected to pass the same event projection used
 * elsewhere; no special-casing here. If the event is Member-Led with no sponsor,
 * the Sponsored clause naturally drops out because event.sponsors is empty, and
 * the host clause falls back to "Hosted by" (see CV50 note above).
 *
 * Distinct from buildHostSponsorLine_ on purpose:
 *   - LP credit line uses '·' separator (not 'and') because it can have 3 clauses.
 *   - LP credit line includes the Moderator clause, which other surfaces don't.
 *   - Other surfaces (RSVP form, briefing doc, sponsor share) keep their existing
 *     'and'-joined two-clause line via buildHostSponsorLine_ (also updated CV50
 *     to lead with Sponsored / Co-hosted).
 *
 * Caller must pass result through esc()/escHTML() before rendering.
 *
 * @param {Object} event - Event projection. Reads event.host, event.sponsors, event.moderator.
 *                          (event.moderator is populated by getLandingData_ from Config Col AN.)
 * @returns {string}
 */
function buildLpCreditLine_(event) {
  if (typeof lpCreditClauses_ === 'function') return lpCreditClauses_(event);
  var host = (event && event.host) ? String(event.host).trim() : '';
  var sponsorRaw = (event && event.sponsors) ? String(event.sponsors).trim() : '';
  var moderator = (event && event.moderator) ? String(event.moderator).trim() : '';
  var sponsor = sponsorRaw ? joinSponsorsForDisplay_(sponsorRaw) : '';
  var parts = [];
  if (sponsor) parts.push('Sponsored by ' + sponsor);
  if (host) parts.push((sponsor ? 'Co-hosted by ' : 'Hosted by ') + host);
  if (moderator) parts.push('Moderated by ' + moderator);
  return parts.join(' · ');
}

/**
 * Build a HOST / SPONSOR prompt guidance block for AI content generation.
 * Returns a deterministic instruction block that teaches the model to
 * distinguish host (network member) from sponsor (paying partner) and use
 * the canonical combined phrasing verbatim where appropriate.
 *
 * Always returns a non-empty guidance block so the 4 cases (Host+Sponsor,
 * Host-only, Sponsor-only, Neither) are handled explicitly — no ambiguity.
 */
function buildHostSponsorPromptGuidance_(event) {
  var host = (event && event.host) ? String(event.host).trim() : '';
  var sponsorRaw = (event && event.sponsors) ? String(event.sponsors).trim() : '';
  var sponsorList = (typeof realSponsorNames_ === 'function') ? realSponsorNames_(sponsorRaw) : splitSponsors_(sponsorRaw);
  var sponsorDisplay = sponsorList.join(' & ');
  var multi = sponsorList.length > 1;

  // CV34 (post-second-regen-feedback) host/sponsor model:
  //   - Storm King is the collective host. Voice is "we" (not "I"), even
  //     though Stan is the sender. The "we" is the network speaking.
  //   - Sponsors are framed with "alongside" / "in partnership with", not
  //     "sponsored by". They're co-presenting the evening, not just
  //     underwriting it. The visual difference: "alongside" reads as
  //     collaborators around one table; "sponsored by" reads as paying for
  //     someone else's event. Evin prefers the former.
  //   - A Member-Host (Col Z) joins the "we" — "Sarah Chen and the Storm
  //     King team are hosting…" or "we're hosting alongside Sarah Chen…".
  //   - Sponsors still don't pitch. The "alongside" framing doesn't change
  //     that — it just elevates them from sponsor-credit to co-host.
  var out = 'HOST / SPONSOR MODEL (IMPORTANT — follow exactly):\n' +
    '- Voice: PLURAL "we" — the Storm King network speaking. Not "I". Stan is the sender, but the voice is the collective. Examples that work: "We\'re hosting a private exec dinner at [Venue] on [Date], alongside [Sponsors]." "We\'ve got a small dinner coming up…". "Hope you can join us." Even though it\'s a 1:1 email, the collective voice is right because the dinner is a Storm King + sponsor production, not Stan\'s personal dinner party.\n' +
    '- Sponsors are framed as CO-HOSTS, not as separate underwriters. Use "alongside" / "in partnership with" / "with [Sponsors]" — NOT "sponsored by [X]" inside email body prose. The sponsors are at the table as collaborators, not behind the scenes.\n' +
    '- Sponsors do NOT pitch and do NOT sales-pitch at the table. The dinner is peer conversation. Even though they\'re framed as co-hosts, mentioning them is a one-sentence credit, not a CTA.\n';

  if (sponsorList.length) {
    if (multi) {
      out += '- Sponsors (co-equal, mention all of them — never pick a "primary"): ' + sponsorList.join(', ') + '. Canonical render in prose: "' + sponsorDisplay + '".\n';
      out += '- Use the canonical render ("' + sponsorDisplay + '") whenever you list sponsors in prose. Do NOT drop any sponsor in any output.\n';
      out += '- Canonical opening shape: "We\'re hosting a private exec dinner at [Venue] on [Date], alongside ' + sponsorDisplay + '." or close variants ("with ' + sponsorDisplay + '", "in partnership with ' + sponsorDisplay + '"). Vary across emails so they don\'t all open the same way.\n';
    } else {
      out += '- Sponsor: ' + sponsorList[0] + ' (paying partner — but framed as a co-host in the prose, NOT as a behind-the-scenes underwriter).\n';
      out += '- Canonical opening shape: "We\'re hosting a private exec dinner at [Venue] on [Date], alongside ' + sponsorList[0] + '." or close variants ("with ' + sponsorList[0] + '", "in partnership with ' + sponsorList[0] + '").\n';
    }
  } else {
    out += '- No sponsor is set. Do NOT invent or reference one. Storm King hosts solo. "We\'re hosting a private exec dinner at [Venue] on [Date]."\n';
  }

  if (host) {
    out += '- Member-Host (Col Z): ' + host + '. A network member is personally hosting this event alongside Storm King and ' + (sponsorList.length ? 'the sponsor' + (multi ? 's' : '') : 'the network') + '. Reference them in the first email and the formDescription. Sample shape: "' + host + ' is hosting this one with us at [Venue]" or "We\'re hosting alongside ' + host + (sponsorList.length ? ' and ' + sponsorDisplay : '') + '." The voice stays plural ("we"), and ' + host + ' is named explicitly.\n';
  } else if (sponsorList.length) {
    out += '- No Member-Host is set. Storm King and the sponsor host together. Stay in plural-"we" voice.\n';
  } else {
    out += '- No Member-Host and no sponsor. Storm King hosts. Stay in plural-"we" voice and do not add a sponsor credit, "Sponsored by", or "Presented by".\n';
  }

  // Moderator (Col AN) is LP-only.
  out += '- Moderators (when present) are an additional optional role for some dinners. They show up on the LP credit line; they\'re generally NOT mentioned in cold-invite emails unless the briefing makes them central to the topic.\n';

  return out + '\n';
}

/**
 * The event-type label the AI copy prompts should use.
 *
 * Both prompt builders used to hardcode "Private Dinner" for anything that was
 * not a Roundtable, which was fine while Dinner was the only in-person type. It
 * stopped being fine when Breakfast was added on 2026-09-11: every generated
 * email, landing page and run of show would have called a 7am breakfast a
 * private dinner.
 *
 * Roundtables keep their existing label because "Virtual Roundtable" carries the
 * format, not just the meal. Everything else is "Private <type>".
 *
 * @param {Object} event - Event projection; reads event.eventType
 * @param {boolean} isRoundtable
 * @returns {string}
 */
function eventTypeLabel_(event, isRoundtable) {
  if (isRoundtable) return 'Virtual Roundtable';
  var t = (event && event.eventType) ? String(event.eventType).trim() : '';
  if (!t) return 'Private Dinner';
  if (t.toLowerCase() === 'experience') return 'Private Experience';
  return 'Private ' + t.charAt(0).toUpperCase() + t.slice(1);
}


/**
 * Format a time value for display (handles Date objects and strings).
 */
function formatTimeForDisplay_(timeVal) {
  if (!timeVal) return '';
  if (timeVal instanceof Date) {
    return Utilities.formatDate(timeVal, Session.getScriptTimeZone(), 'h:mm a');
  }
  return String(timeVal);
}

/**
 * Submit an RSVP form response.
 *
 * CV59: this function RECORDS, it does not confirm. It validates, writes the
 * row with a status, emails the guest either "request received" or the full
 * confirmation, and returns which of those happened. The calendar add and the
 * .ics confirmation live in finalizeRsvpRow_ (Approvals.gs) and only run once
 * the row reads Approved — immediately for a no-approval event or an
 * auto-approved address, later when a human decides.
 *
 * @param {string} eventId - Event identifier (slug)
 * @param {string} token - RSVP token
 * @param {Object} formData - { answers: [{ label, value }], emailValue, lpVariant }
 * @returns {Object} { success: true, status: 'pending' | 'confirmed' }
 *                   or { success: false, error: string }
 */
/**
 * CV78: the RSVP form asks for one name box ("First and Last Name as you would
 * like it to be on your name tag", Asana "New Event Dash Requests"). Everything
 * downstream (response sheet columns, check-in, Face Book, duplicate checks,
 * Slack, emails) still reads First Name and Last Name, so the single answer is
 * split here, before the row is built. The name exactly as typed is kept in a
 * "Name Tag" column for printing name tags.
 *
 * Split rule: the last word is the last name, plus any particle in front of it
 * (de, van, von, la...) and any suffix after it (Jr., III). "Mary Ann Smith"
 * becomes Mary Ann / Smith. One word becomes a first name only.
 *
 * Forms that still ask First Name and Last Name separately pass through as is.
 */
var NAME_TAG_COL = 'Name Tag';
function isCombinedNameLabel_(label) {
  var k = String(label || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!k || k === 'first name' || k === 'last name') return false;
  return /first\s*(&|and|\+|\/)\s*last\s*name/.test(k) || /^(full name|your name|name)$/.test(k) || /name tag/.test(k);
}
function splitFullName_(full) {
  var parts = String(full || '').replace(/\s+/g, ' ').trim().split(' ');
  if (!parts[0]) return { first: '', last: '' };
  if (parts.length === 1) return { first: parts[0], last: '' };
  var suffix = [];
  while (parts.length > 2 && /^(jr\.?|sr\.?|ii|iii|iv|phd|md|mba|esq\.?)$/i.test(parts[parts.length - 1].replace(/,$/, ''))) {
    suffix.unshift(parts.pop());
  }
  var last = [parts.pop()];
  while (parts.length > 1 && /^(de|da|del|della|di|du|van|von|der|den|la|le|st\.?|bin|al|el|mc)$/i.test(parts[parts.length - 1])) {
    last.unshift(parts.pop());
  }
  return { first: parts.join(' '), last: last.concat(suffix).join(' ').replace(/,\s*$/, '') };
}
/**
 * CV80 (Stan's client, 11/23): forms with the one name box ("First and Last Name
 * as you would like it to be on your name tag") have that question in column B,
 * but the name was being saved into First Name / Last Name / Name Tag columns at
 * the far right, leaving column B empty. The guest list (Face Book) read names
 * from column B by position, so those guests didn't show at all. These read the
 * sheet by header instead: name as typed, else Name Tag, else First + Last.
 */
function oneBoxCols_(headers) {
  var h = headers.map(function (x) { return String(x || '').trim().toLowerCase(); });
  var find = function (names) { for (var i = 0; i < names.length; i++) { var j = h.indexOf(names[i]); if (j !== -1) return j; } return -1; };
  var has = function (part) { for (var i = 0; i < h.length; i++) if (h[i].indexOf(part) !== -1) return i; return -1; };
  var em = find(['email', 'work email']);
  return { box: 1, tag: find([NAME_TAG_COL.toLowerCase()]), first: find(['first name']), last: find(['last name']),
    email: em >= 0 ? em : has('email'), title: find(['title', 'job title', 'role']), org: find(['organization', 'company', 'org', 'company name']) };
}
function oneBoxGuest_(c, row) {
  var v = function (i) { return i >= 0 ? String(row[i] || '').trim() : ''; };
  var name = v(c.box) || v(c.tag) || (v(c.first) + ' ' + v(c.last)).trim();
  var title = v(c.title), org = v(c.org);
  return { name: name, email: v(c.email), titleOrg: title && org ? title + ', ' + org : title || org };
}

/**
 * Staff, run once from the editor after deploying CV80: fills the empty name
 * column on one-name-box response sheets from the Name Tag / First + Last columns,
 * so the sheet reads normally. Only blank cells in column B are touched.
 */
function repairOneBoxNameColumn() {
  var fixed = [];
  getEventsFromConfig_lite_().forEach(function (ev) {
    if (!ev.responseSheetUrl) return;
    try {
      var sh = SpreadsheetApp.openById(extractSheetId_(ev.responseSheetUrl)).getSheets()[0];
      var data = sh.getDataRange().getValues();
      if (data.length < 2 || !isCombinedNameLabel_(data[0][1])) return;
      var c = oneBoxCols_(data[0]), n = 0;
      for (var i = 1; i < data.length; i++) {
        if (String(data[i][1] || '').trim()) continue;
        var nm = oneBoxGuest_({ box: -1, tag: c.tag, first: c.first, last: c.last, email: -1, title: -1, org: -1 }, data[i]).name;
        if (nm) { sh.getRange(i + 1, 2).setValue(nm); n++; }
      }
      if (n) fixed.push((ev.externalEventName || ev.eventName) + ': ' + n);
    } catch (e) { Logger.log('repairOneBoxNameColumn ' + ev.eventName + ': ' + e.message); }
  });
  try { refreshDashboardCache(); } catch (e2) {}
  Logger.log(fixed.length ? 'Filled names: ' + fixed.join('; ') : 'Nothing to fill.');
  return fixed;
}

function expandCombinedNameAnswers_(answers) {
  answers = answers || [];
  var hasFirst = answers.some(function (a) { return String(a.label || '').toLowerCase().trim() === 'first name'; });
  if (hasFirst) return answers;
  var out = [];
  var done = false;
  for (var i = 0; i < answers.length; i++) {
    var a = answers[i];
    if (!done && isCombinedNameLabel_(a.label)) {
      var typed = String(a.value || '').replace(/\s+/g, ' ').trim();
      var nm = splitFullName_(typed);
      out.push({ label: 'First Name', value: nm.first });
      out.push({ label: 'Last Name', value: nm.last });
      out.push({ label: NAME_TAG_COL, value: typed });
      out.push({ label: a.label, value: typed });  // CV80: keep the name in its own column too (column B on these forms)
      done = true;
      continue;
    }
    out.push(a);
  }
  return out;
}

function submitRSVP(eventId, token, formData) {
  // Validate token (defense in depth)
  if (!validateRsvpToken_(eventId, token)) {
    return { success: false, error: 'Invalid or expired RSVP link.' };
  }

  var event = getEventById_(eventId);
  if (!event) {
    return { success: false, error: 'Event not found.' };
  }

  if (!event.responseSheetUrl) {
    return { success: false, error: 'This event is not yet accepting RSVPs. Please try again later.' };
  }

  // CV73: registration switch (Config Col AV, LandingPageSettings.gs).
  var regStatus = event.registrationStatus || 'open';
  if (regStatus === 'closed') {
    return { success: false, closed: true, error: 'Requests for this event are closed. Thanks for your interest.' };
  }

  // Acquire lock to prevent race conditions
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000); // Wait up to 10 seconds
  } catch (e) {
    return { success: false, error: 'Server is busy. Please try again in a moment.' };
  }

  try {
    var sheetId = extractSheetId_(event.responseSheetUrl);
    var ss = SpreadsheetApp.openById(sheetId);
    var sheet = ss.getSheets()[0];

    var guestEmail = (formData.emailValue || '').trim().toLowerCase();

    // CV59: duplicate handling changed. Pre-CV59 a second submission got a
    // hard error telling them to email us. Now we return the status they
    // already have, so re-opening the link shows the right card instead of a
    // scolding — and so a declined guest who resubmits sees the neutral
    // pending card rather than learning they were declined.
    if (guestEmail) {
      var existingRow = findRsvpRowByEmail_(sheet, guestEmail);
      if (existingRow > 1) {
        var existingStatus = getRowStatus_(sheet, existingRow);
        if (String(existingStatus).trim().toLowerCase() !== 'cancelled') {
          return {
            success: true,
            duplicate: true,
            status: isAttendingStatus_(existingStatus) ? 'confirmed' : 'pending',
            waitlisted: String(existingStatus).trim().toLowerCase() === 'waitlisted'
          };
        }
        // Cancelled: fall through and let them request a seat again.
      }
    }

    // CV78: one name box on new forms. Split it into First / Last / Name Tag.
    var answers = expandCombinedNameAnswers_(formData.answers || []);

    // Detect sheet format from existing headers (may have been set by old Google Form)
    var lastRow = sheet.getLastRow();
    var existingHeaders = lastRow > 0 ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : [];
    var headerB = String(existingHeaders[1] || '').trim().toLowerCase();
    var isLegacySheet = lastRow > 0 && headerB === 'name';

    // Extract answer values by label for flexible mapping
    var answerMap = {};
    for (var a = 0; a < answers.length; a++) {
      answerMap[(answers[a].label || '').toLowerCase().trim()] = answers[a].value || '';
    }
    var ansFirstName = answerMap['first name'] || '';
    var ansLastName  = answerMap['last name']  || '';
    var ansTitle     = answerMap['title'] || answerMap['job title'] || answerMap['role'] || '';
    var ansOrg       = answerMap['organization'] || answerMap['company'] || answerMap['org'] || '';
    var ansTitleOrg  = ansTitle && ansOrg ? ansTitle + ', ' + ansOrg : ansTitle || ansOrg;

    // Build the row
    var row = [new Date()];
    if (isLegacySheet) {
      // Legacy sheet: Name | Title & Company | Email | custom questions
      // Combine first+last name so it lands in the Name column correctly
      var fullName = (ansFirstName + ' ' + ansLastName).trim();
      // If questions don't have separate first/last, fall through to raw answer order
      if (fullName) {
        row.push(fullName);
        row.push(ansTitleOrg);
        row.push(guestEmail);
        // Append any remaining answers that aren't name/last/title/org/email fields
        var skipLabels = { 'first name': true, 'last name': true, 'title': true, 'job title': true,
          'role': true, 'organization': true, 'company': true, 'org': true, 'email': true,
          'email address': true };
        for (var a2 = 0; a2 < answers.length; a2++) {
          var lbl2 = (answers[a2].label || '').toLowerCase().trim();
          if (!skipLabels[lbl2] && lbl2.indexOf('email') === -1) {
            row.push(answers[a2].value || '');
          }
        }
      } else {
        // No separate first/last fields — just append in order
        for (var a3 = 0; a3 < answers.length; a3++) {
          row.push(answers[a3].value || '');
        }
      }
    } else if (lastRow === 0) {
      // Empty sheet: the header row is written from these same answers just
      // below, so question order and column order match by construction.
      for (var a4 = 0; a4 < answers.length; a4++) {
        row.push(answers[a4].value || '');
      }
    } else {
      // CV69: match answers to columns by header label, never by position.
      // See buildResponseRowByHeader_ (Approvals.gs) for the 10/20 Miami case.
      var builtRow = buildResponseRowByHeader_(sheet, answers);
      row = builtRow.row;
      if (builtRow.newHeaders.length) {
        sheet.getRange(1, builtRow.firstNewCol, 1, builtRow.newHeaders.length)
          .setValues([builtRow.newHeaders]).setFontWeight('bold');
      }
    }

    // Write headers if this is the first response
    if (lastRow === 0) {
      var headerRow = ['Timestamp'];
      for (var q = 0; q < answers.length; q++) {
        headerRow.push(answers[q].label || 'Question ' + (q + 1));
      }
      sheet.appendRow(headerRow);
      sheet.getRange(1, 1, 1, headerRow.length).setFontWeight('bold');
    }

    // Append the response
    sheet.appendRow(row);
    var responseRow = sheet.getLastRow();

    // Phase 7: write LP variant attribution to the "LP Variant" column.
    // Empty for direct ?view=rsvp submissions, 'a' or 'b' for LP submissions.
    // Column is created on first encounter — additive, never breaks legacy sheets.
    var lpVariant = (formData && formData.lpVariant) ? String(formData.lpVariant).trim().toLowerCase() : '';
    if (lpVariant !== 'a' && lpVariant !== 'b') lpVariant = '';
    try {
      writeLpVariantToResponseSheet_(sheet, lpVariant);
    } catch (lpErr) {
      Logger.log('LP variant write failed: ' + lpErr.message);
      // Don't fail the RSVP for an attribution-write error
    }

    // ── CV59: decide the status, then write it ──
    var needsApproval = eventRequiresApproval_(event);
    var autoApproved = needsApproval && isAutoApproved_(event, guestEmail);
    var status = (!needsApproval || autoApproved) ? RSVP_STATUS.APPROVED : RSVP_STATUS.PENDING;
    // CV73: waitlist mode. Everyone goes on the waitlist, auto-approve list
    // included; a human promotes from the Approval Queue as seats open.
    var isWaitlistMode = (regStatus === 'waitlist');
    if (isWaitlistMode) { status = RSVP_STATUS.WAITLISTED; autoApproved = false; }
    try { if (typeof applyRsvpModeOnSubmit_ === 'function') status = applyRsvpModeOnSubmit_(event, sheet, status); } catch (modeErr) { Logger.log('applyRsvpModeOnSubmit_: ' + modeErr.message); }
    // CV94: multi-day events (MultiDay.gs). A full day goes on that day's waitlist;
    // every picked day full means the whole request is Waitlisted.
    try { if (typeof mdApplyCapacityOnSubmit_ === 'function') status = mdApplyCapacityOnSubmit_(event, sheet, responseRow, status); } catch (mdErr) { Logger.log('mdApplyCapacityOnSubmit_: ' + mdErr.message); }

    // Per-submission token. Full UUID, not the truncated 16-char form the
    // per-event share/RSVP tokens use — this one is the only thing standing
    // between a public URL and someone else's seat.
    var approvalToken = Utilities.getUuid();

    var statusFields = {};
    statusFields[RSVP_COLS.STATUS] = status;
    // CV74: partner share link (?ref=, Referrals.gs). Stored as the ref slug.
    var referredBy = '';
    try { referredBy = (formData && formData.ref) ? referralLabelFor_(event.eventName, formData.ref) : ''; } catch (refErr) {}
    if (referredBy) statusFields[REFERRAL_COL] = referredBy;
    statusFields[RSVP_COLS.TOKEN] = approvalToken;
    if (status === RSVP_STATUS.APPROVED) {
      statusFields[RSVP_COLS.REVIEWED_AT] = new Date();
      statusFields[RSVP_COLS.REVIEWED_BY] = autoApproved ? 'auto-approve list' : 'no approval required';
    }
    setResponseFields_(sheet, responseRow, statusFields);

    var guest = readGuestFromRow_(sheet, responseRow);
    // CV69: the address typed into the form is the source of truth for this
    // submission's emails, whatever the row parses to.
    if (isValidEmail_(guestEmail)) guest.email = guestEmail;
    var finalizeResult = null;

    if (status === RSVP_STATUS.APPROVED) {
      // Calendar seat + confirmation email + .ics + cancel link.
      try {
        finalizeResult = finalizeRsvpRow_(event, sheet, responseRow, { email: guestEmail });
        if (finalizeResult && finalizeResult.guest) guest = finalizeResult.guest;
      } catch (finErr) {
        finalizeResult = { finalized: false, reason: 'exception', error: finErr.message };
        Logger.log('submitRSVP: finalize failed: ' + finErr.message);
        // The row is Approved with no Finalized At stamp, so processApprovals
        // picks it up within 10 minutes. Don't fail the guest's submission.
      }
    } else if (status === RSVP_STATUS.WAITLISTED) {
      // CV73: the existing "You're on the list" email (Approvals.gs).
      try {
        sendRsvpStatusEmail_(event, guest, RSVP_STATUS.WAITLISTED);
      } catch (waitErr) {
        Logger.log('submitRSVP: waitlist email failed: ' + waitErr.message);
      }
    } else {
      try {
        sendRsvpPendingEmail_(event, guest);
      } catch (pendErr) {
        Logger.log('submitRSVP: pending email failed: ' + pendErr.message);
      }
    }

    // Internal notification
    try {
      var counts = countRsvpsByStatus_(sheet);
      var dupOf = null;  // CV75 (Duplicates.gs); never blocks the alert
      try { dupOf = duplicateForRow_(sheet, responseRow); } catch (dupErr) { Logger.log('duplicateForRow_: ' + dupErr.message); }
      notifySlackNewRequest_(event, guest, counts, (status === RSVP_STATUS.PENDING), finalizeResult, status === RSVP_STATUS.WAITLISTED,
        referredBy ? referralDisplayName_(event.eventName, referredBy) : '', dupOf);
      notifyApproversOfPending_(event, guest, counts);
    } catch (slackErr) {
      Logger.log('Slack notification failed: ' + slackErr.message);
    }

    // Refresh dashboard cache. CV86 (speed): in the background a few seconds
    // later (Perf.gs), so the guest's Submit doesn't wait for a full Dash rebuild.
    try {
      queueDashboardRefresh_();
    } catch (cacheErr) {
      Logger.log('Cache refresh after RSVP failed: ' + cacheErr.message);
    }

    // CV73: waitlisted requests report 'pending' (so the standalone RSVP form,
    // which only knows pending/confirmed, shows its neutral card) plus a
    // waitlisted flag the landing page uses for its own copy.
    var confirmedVenue = '';
    try {
      if (status === RSVP_STATUS.APPROVED) confirmedVenue = [event.venue, event.city].filter(Boolean).join(', ');
    } catch (venueErr) { confirmedVenue = ''; }
    return {
      success: true,
      status: (status === RSVP_STATUS.APPROVED) ? 'confirmed' : 'pending',
      waitlisted: status === RSVP_STATUS.WAITLISTED,
      venue: confirmedVenue
    };

  } catch (e) {
    Logger.log('submitRSVP error: ' + e.message);
    return { success: false, error: 'An error occurred. Please try again.' };
  } finally {
    lock.releaseLock();
  }
}


/**
 * Phase 7: Write LP variant value into the "LP Variant" column on the response sheet
 * for the row we just appended. Creates the column on first encounter.
 *
 * Designed to be cheap and resilient:
 *   - If the column already exists, reuse its index.
 *   - If not, append a new column at the right edge of the header row.
 *   - The just-appended row is sheet.getLastRow() (called immediately after appendRow).
 *   - Empty variant ('') still gets written so the column shape stays consistent
 *     across direct/LP submissions.
 *
 * @param {Sheet} sheet - The first sheet of the event's response spreadsheet
 * @param {string} lpVariant - 'a', 'b', or '' (already validated by caller)
 */
function writeLpVariantToResponseSheet_(sheet, lpVariant) {
  if (!sheet) return;
  var responseRow = sheet.getLastRow();
  if (responseRow < 2) return; // No data rows (header only or empty) — nothing to attribute

  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return;

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var lpVariantCol = -1;
  for (var h = 0; h < headers.length; h++) {
    if (String(headers[h] || '').trim().toLowerCase() === 'lp variant') {
      lpVariantCol = h + 1; // 1-indexed
      break;
    }
  }

  // Create the column on first encounter
  if (lpVariantCol === -1) {
    lpVariantCol = lastCol + 1;
    sheet.getRange(1, lpVariantCol).setValue('LP Variant').setFontWeight('bold');
  }

  sheet.getRange(responseRow, lpVariantCol).setValue(lpVariant || '');
}


// ===========================================
// SLACK NOTIFICATIONS
// ===========================================

/**
 * Send RSVP notification to Slack #storm-king-events channel.
 *
 * @param {string} lpVariant - Optional. 'a' or 'b' if RSVP came via LP, '' otherwise.
 *                             When non-empty, appends "(via LP variant {a|b})" to header
 *                             and the message intro per Phase 7 plan.
 */
function sendSlackRsvpNotification_(eventName, guestName, guestTitle, guestOrg, currentTotal, rsvpGoal, remaining, pct, statusEmoji, statusMsg, responseSheetUrl, lpVariant) {
  var webhookUrl = PropertiesService.getScriptProperties().getProperty('SLACK_WEBHOOK_URL');
  if (!webhookUrl) {
    Logger.log('No SLACK_WEBHOOK_URL in Script Properties — skipping notification');
    return;
  }
  if (isTestMode_()) { Logger.log('TEST_MODE: Slack notification skipped'); return; }  // CV76

  var titleOrgLine = '';
  if (guestTitle && guestOrg) {
    titleOrgLine = guestTitle + ', ' + guestOrg;
  } else {
    titleOrgLine = guestTitle || guestOrg || 'Not provided';
  }

  // Phase 7: append LP variant attribution to the header when present.
  var variantSuffix = '';
  if (lpVariant === 'a' || lpVariant === 'b') {
    variantSuffix = ' (via LP variant ' + lpVariant + ')';
  }
  var headerText = '🎉 New RSVP for ' + eventName + variantSuffix;

  var message = {
    text: headerText,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: headerText,
          emoji: true
        }
      },
      {
        type: 'section',
        fields: [
          {
            type: 'mrkdwn',
            text: '*Name:*\n' + (guestName || 'Not provided')
          },
          {
            type: 'mrkdwn',
            text: '*Title:*\n' + (guestTitle || 'Not provided')
          }
        ]
      },
      {
        type: 'section',
        fields: [
          {
            type: 'mrkdwn',
            text: '*Organization:*\n' + (guestOrg || 'Not provided')
          }
        ]
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: '<' + (responseSheetUrl || '#') + '|Link to RSVP Responses>'
        }
      },
      {
        type: 'divider'
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: statusEmoji + ' *Progress: ' + currentTotal + '/' + rsvpGoal + '* (' + pct + '%)\n' + remaining + ' spots remaining · ' + statusMsg
        }
      },
      {
        type: 'divider'
      }
    ]
  };

  var options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(message),
    muteHttpExceptions: true
  };

  var response = UrlFetchApp.fetch(webhookUrl, options);
  if (response.getResponseCode() !== 200) {
    Logger.log('Slack API error: ' + response.getContentText());
  }
}


// ===========================================
// ADD NEW EVENT
// ===========================================

/**
 * Add a new event from the dashboard modal.
 * Creates the Config row, share token, RSVP token, calendar event, and Drive folder.
 *
 * @param {Object} eventData - { eventName, eventType, sponsors, group, eventDate,
 *                               responseSheetUrl, targetAttendees, rsvpGoal,
 *                               eventTopic, startTime, endTime, venue, isPartner }
 * @returns {Object} { success: true, row: number } or { success: false, error: string }
 */
function addNewEvent(eventData) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  if (!eventData || !eventData.eventName || !eventData.eventDate) {
    return { success: false, error: 'Event Name and Event Date are required.' };
  }

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return { success: false, error: 'Config sheet not found.' };

  // Apply defaults if Target/Goal left blank
  var targetAttendees = eventData.targetAttendees || '';
  var rsvpGoal = eventData.rsvpGoal || '';
  if (eventData.eventType && CONFIG.DEFAULTS[eventData.eventType]) {
    var defaults = CONFIG.DEFAULTS[eventData.eventType];
    if (!targetAttendees) targetAttendees = defaults.target;
    if (!rsvpGoal) rsvpGoal = defaults.goal;
  }

  // Generate tokens
  var shareToken = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var rsvpToken = Utilities.getUuid().replace(/-/g, '').substring(0, 16);

  // Parse date
  var eventDate = new Date(eventData.eventDate + 'T00:00:00');

  var sponsorsClean = (typeof realSponsorNames_ === 'function')
    ? realSponsorNames_(eventData.sponsors).join(', ')
    : (eventData.sponsors || '');

  // Auto-set venue to "Virtual" for Roundtables if not provided
  var venue = eventData.venue || '';
  if (!venue && eventData.eventType === 'Roundtable') {
    venue = 'Virtual';
  }

  // Append the row (columns A-W)
  sheet.appendRow([
    eventData.eventName,           // A: Event Name
    eventData.eventType || '',     // B: Event Type
    sponsorsClean,                 // C: Sponsor(s) — blank is a Storm King-hosted event
    eventData.group || '',         // D: Group
    eventDate,                     // E: Event Date
    '',                            // F: Response Sheet URL (filled on RSVP publish)
    targetAttendees,               // G: Target Attendees
    rsvpGoal,                      // H: RSVP Goal
    '',                            // I: Calendar Event ID (filled by createCalendarEvent)
    shareToken,                    // J: Share Token
    rsvpToken,                     // K: RSVP Token
    eventData.eventTopic || '',    // L: Event Topic
    eventData.startTime || '',     // M: Start Time
    eventData.endTime || '',       // N: End Time
    venue,                         // O: Venue
    eventData.isPartner ? 'Yes' : 'No', // P: Partner
    '',                            // Q: Drive Folder ID (filled by createEventFolder_)
    '',                            // R: Backup Form URL (filled on publish)
    '',                            // S: Briefing Doc ID (filled when briefing uploaded)
    '',                            // T: Form Description (filled by Claude)
    eventData.city || '',          // U: City
    '',                            // V: Calendar HTML Link (filled by createCalendarEvent)
    eventData.externalEventName || '', // W: External Event Name
    eventData.timezone || '',      // X: Timezone
    eventData.isMemberOnly ? 'Yes' : 'No', // Y: Member Only
    eventData.host || ''           // Z: Host (optional)
  ]);

  var newRow = sheet.getLastRow();
  if (eventData.publishToWebsite) { try { sheet.getRange(newRow, 49).setValue('Yes'); clearWebsiteFeedCache_(); } catch (we) {} }  // 11/7: AW Publish to Website
  try {
    if (typeof ensureEventSlugColumns_ === 'function') {
      var slugValue = String(eventData.slug || '').trim();
      if (!slugValue && typeof generateEventSlug_ === 'function') {
        slugValue = generateEventSlug_(eventData.externalEventName || eventData.eventName);
      }
      if (slugValue && typeof normalizeEventSlug_ === 'function') slugValue = normalizeEventSlug_(slugValue);
      writeEventSlugCells_(sheet, newRow, slugValue, eventData.legacyAliases || '');
    }
  } catch (slugErr) {
    Logger.log('Slug write failed: ' + slugErr.message);
  }

  // Create calendar event (now uses Calendar Advanced Service for timed events + Meet)
  try {
    createCalendarEvent(newRow);
  } catch (err) {
    Logger.log('Calendar event creation failed: ' + err.message);
  }

  // Create Drive folder + dedicated starter briefing doc for the event
  try {
    var createdFolder = createEventFolder_(newRow);
    if (createdFolder) {
      createEventBriefingDoc_(newRow, createdFolder);
    }
  } catch (err) {
    Logger.log('Drive folder/brief creation failed: ' + err.message);
  }


  // 11/7: start from the last event of the same type's reminder settings and run sheet (Workflow.gs).
  // The wizard's clone path sets skipAutoCopy so that copy cannot bring another event's notes along.
  var copied = [];
  if (!eventData.skipAutoCopy) {
    try { if (typeof autoCopyFromLastOfType_ === 'function') copied = autoCopyFromLastOfType_(newRow); } catch (err) { Logger.log('Copy from last event failed: ' + err.message); }
  }

  // Refresh cache so dashboard picks it up
  try {
    refreshDashboardCache();
  } catch (err) {
    Logger.log('Cache refresh failed: ' + err.message);
  }

  return { success: true, row: newRow, copied: copied };
}

/**
 * Get event type options and defaults for the Add Event modal.
 * Returns { types: [...], defaults: {...}, groups: [...] }
 */
function getAddEventOptions() {
  var types = Object.keys(CONFIG.DEFAULTS);

  // Scan existing events for any types/groups not in DEFAULTS
  var groups = [];
  var events = getEventsFromConfig_();
  for (var i = 0; i < events.length; i++) {
    var ev = events[i];
    if (ev.eventType && types.indexOf(ev.eventType) === -1) {
      types.push(ev.eventType);
    }
    if (ev.group && groups.indexOf(ev.group) === -1) {
      groups.push(ev.group);
    }
  }

  if (typeof listEventFormatPresets_ === 'function') {
    var presetsForTypes = listEventFormatPresets_();
    for (var p = 0; p < presetsForTypes.length; p++) {
      if (presetsForTypes[p].eventType && types.indexOf(presetsForTypes[p].eventType) === -1) {
        types.push(presetsForTypes[p].eventType);
      }
    }
  }

  groups.sort();
  var cloneSources = [];
  for (var c = events.length - 1; c >= 0 && cloneSources.length < 40; c--) {
    var src = events[c];
    if (!src || !src.eventName) continue;
    cloneSources.push({
      row: src.row,
      eventName: src.eventName,
      eventType: src.eventType || '',
      eventDate: src.eventDate || '',
      city: src.city || '',
      archived: !!src.archived,
      hiddenFromDirectory: !!src.hiddenFromDirectory
    });
  }
  return {
    types: types,
    defaults: CONFIG.DEFAULTS,
    groups: groups,
    presets: (typeof listEventFormatPresets_ === 'function') ? listEventFormatPresets_() : [],
    cloneSources: cloneSources
  };
}


// ===========================================
// RSVP QUESTIONS SHEET -- CRUD
// ===========================================

/**
 * Get RSVP questions for an event from the RSVP Questions sheet.
 * Returns array of { label, type, options, required, sortOrder, isCalendarEmail }
 */
function getRsvpQuestions_(eventName) {
  var cacheKey = '';
  try {
    if (eventName && typeof perfGen_ === 'function' && typeof rsvpQuestionsCacheKey_ === 'function') {
      cacheKey = rsvpQuestionsCacheKey_(eventName, perfGen_());
      var hit = perfCacheGet_(cacheKey);
      if (hit && hit.questions) return hit.questions;
    }
  } catch (cacheReadErr) {}

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('RSVP Questions');
  if (!sheet) {
    try {
      if (cacheKey) perfCachePut_(cacheKey, { questions: [] }, (typeof PERF_EVENTS_TTL_ === 'number') ? PERF_EVENTS_TTL_ : 600);
    } catch (emptyCacheErr) {}
    return [];
  }

  var data = sheet.getDataRange().getValues();
  var questions = [];

  for (var i = 1; i < data.length; i++) {
    if (data[i][0] === eventName) {
      questions.push({
        label: data[i][1] || '',
        type: data[i][2] || 'text',
        options: data[i][3] ? String(data[i][3]).split(',').map(function(o) { return o.trim(); }) : [],
        required: (data[i][4] || '').toString().toLowerCase() === 'yes',
        sortOrder: parseInt(data[i][5]) || 0,
        isCalendarEmail: (data[i][6] || '').toString().toLowerCase() === 'yes',
        scaleLabels: data[i][7] ? JSON.parse(data[i][7]) : null
      });
    }
  }

  questions.sort(function(a, b) { return a.sortOrder - b.sortOrder; });
  try {
    if (cacheKey && typeof perfCachePut_ === 'function') {
      perfCachePut_(cacheKey, { questions: questions }, (typeof PERF_EVENTS_TTL_ === 'number') ? PERF_EVENTS_TTL_ : 600);
    }
  } catch (cacheWriteErr) {}
  return questions;
}

/**
 * Public wrapper for getRsvpQuestions_ so it can be called via google.script.run.
 * (Functions ending with _ are private and cannot be called from client-side code.)
 */
function getRsvpQuestions(eventName) {
  return getRsvpQuestions_(eventName);
}

/**
 * Save RSVP questions for an event. Replaces all existing questions.
 * Called from the Dashboard question editor.
 *
 * @param {string} eventName - Event name
 * @param {Array} questions - [{ label, type, options, required, sortOrder, isCalendarEmail, scaleLabels }]
 * @returns {Object} { success: true }
 */
function saveRsvpQuestions(eventName, questions) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('RSVP Questions');

  // Create sheet if it doesn't exist
  if (!sheet) {
    sheet = ss.insertSheet('RSVP Questions');
    sheet.appendRow(['Event Name', 'Question Label', 'Question Type', 'Options', 'Required', 'Sort Order', 'Calendar Email', 'Scale Labels']);
    sheet.getRange(1, 1, 1, 8).setFontWeight('bold');
    sheet.getRange(1, 1, 1, 8).setBackground('#f1f5f9');
    sheet.setColumnWidth(1, 250);
    sheet.setColumnWidth(2, 400);
    sheet.setColumnWidth(3, 120);
    sheet.setColumnWidth(4, 250);
    sheet.setColumnWidth(5, 80);
    sheet.setColumnWidth(6, 100);
    sheet.setColumnWidth(7, 120);
    sheet.setColumnWidth(8, 200);
  }

  // Delete existing questions for this event
  var data = sheet.getDataRange().getValues();
  var rowsToDelete = [];
  for (var i = data.length - 1; i >= 1; i--) {
    if (data[i][0] === eventName) {
      rowsToDelete.push(i + 1);
    }
  }
  // Delete from bottom to top to preserve row indices
  for (var d = 0; d < rowsToDelete.length; d++) {
    sheet.deleteRow(rowsToDelete[d]);
  }

  // Insert new questions
  for (var q = 0; q < questions.length; q++) {
    var question = questions[q];
    var optionsStr = '';
    if (question.options && question.options.length > 0) {
      optionsStr = question.options.join(', ');
    }
    var scaleStr = '';
    if (question.scaleLabels) {
      scaleStr = JSON.stringify(question.scaleLabels);
    }

    sheet.appendRow([
      eventName,
      question.label || '',
      question.type || 'text',
      optionsStr,
      question.required ? 'Yes' : 'No',
      question.sortOrder || (q + 1),
      question.isCalendarEmail ? 'Yes' : 'No',
      scaleStr
    ]);
  }

  try { bustEventsCache_(); } catch (e) {}  // CV94: the landing page shows the change right away
  return { success: true };
}

/**
 * Get the default question template for a new event.
 * Returns an array of question objects pre-populated with the standard questions.
 *
 * @param {string} eventTopic - The event topic for the "topics" question placeholder
 * @param {string} eventType - Optional event type (Col B). In-person food events
 *   (Dinner, Experience, Lunch) get a required dietary restrictions question
 *   appended as the last question (sortOrder 93, within the >= 90 closing block).
 * @returns {Array} Default questions
 */
var STANDARD_NAME_LABEL = 'First and Last Name as you would like it to be on your name tag';
var CONSULTING_QUESTION_LABEL = "If you're not currently full-time, what are some of the brands you're currently consulting with?";
function getDefaultQuestionTemplate(eventTopic, eventType) {
  var topicPlaceholder = eventTopic || '[topic]';
  var questions = [
    // CV78: one name box (split into First / Last / Name Tag on submit, see
    // expandCombinedNameAnswers_), and an optional consulting question for
    // people who aren't full-time anywhere. Still five standard questions
    // before the generated ones, so the slice(0, 5) merges keep working.
    { label: STANDARD_NAME_LABEL, type: 'text', options: [], required: true, sortOrder: 1, isCalendarEmail: false },
    { label: 'Email to be added to calendar invite', type: 'email', options: [], required: true, sortOrder: 2, isCalendarEmail: true },
    { label: 'Title', type: 'text', options: [], required: true, sortOrder: 3, isCalendarEmail: false },
    { label: 'Organization', type: 'text', options: [], required: true, sortOrder: 4, isCalendarEmail: false },
    { label: CONSULTING_QUESTION_LABEL, type: 'text', options: [], required: false, sortOrder: 5, isCalendarEmail: false },
    { label: 'Are there specific topics related to ' + topicPlaceholder + ' you\'re hoping we cover?', type: 'textarea', options: [], required: false, sortOrder: 90, isCalendarEmail: false },
    { label: 'Do you have any industry friends we should extend an invite to? Please share their name, company, email and LinkedIn, if possible.', type: 'textarea', options: [], required: false, sortOrder: 91, isCalendarEmail: false },
    { label: 'Please let us know who extended your invitation.', type: 'text', options: [], required: true, sortOrder: 92, isCalendarEmail: false }
  ];
  var t = (eventType || '').toLowerCase();
  // Any in-person event where food is served gets the dietary question.
  // Breakfast joined the list 2026-09-11 with the event type itself.
  if (t.indexOf('dinner') !== -1 || t.indexOf('experience') !== -1 ||
      t.indexOf('lunch') !== -1 || t.indexOf('breakfast') !== -1 ||
      t.indexOf('brunch') !== -1 || t.indexOf('happy hour') !== -1) {
    questions.push({ label: 'Do you have any dietary restrictions?', type: 'text', options: [], required: true, sortOrder: 93, isCalendarEmail: false });
  }
  return questions;
}

/**
 * Build RSVP questions array from Claude-generated content.
 * Merges the 5 standard questions + generated questions + closing questions.
 */
function buildRsvpQuestionsFromContent_(content, eventTopic, eventType) {
  var base = getDefaultQuestionTemplate(eventTopic, eventType);
  // CV78: split on the closing block (sortOrder >= 90) rather than a fixed count.
  var before = base.filter(function (q) { return q.sortOrder < 90; }); // name, email, title, org, consulting
  var after = base.filter(function (q) { return q.sortOrder >= 90; }); // topics, referral, invitation source, dietary

  // Insert Claude-generated questions — scale question first, then the open text
  // question, regardless of the order Claude returned them in.
  //
  // CV54: HARD CAP of exactly one scale + one textarea. Prompts ask for two, but
  // the cap is enforced here in code as well because prompt-level counts have
  // drifted before (CV47 asked for 3 and got anywhere from 2 to 4). Evin's rule
  // as of 2026-07-27: one scale, one textbox, no more. Everything past the first
  // of each type is dropped.
  var rawGen = content.surveyQuestions || [];
  var firstScale = rawGen.filter(function(q) { return q.type === 'scale'; }).slice(0, 1);
  var firstOpen = rawGen.filter(function(q) { return q.type !== 'scale'; }).slice(0, 1);
  var orderedGen = firstScale.concat(firstOpen);
  var genQs = orderedGen.map(function(gq, idx) {
    return {
      label: gq.label,
      type: gq.type || 'text',
      options: gq.options || [],
      // CV56: the topic-specific generated pair is ALWAYS optional. Hard-coded
      // rather than reading gq.required, because a required scale question is a
      // qualification gate on a peer conversation, which the marketing standard
      // forbids, and because the prompts had been asking Claude to set it true.
      // Standardized questions (name/email/title/org, invite source, dietary)
      // keep their own required flags from getDefaultQuestionTemplate.
      required: false,
      sortOrder: 6 + idx,
      isCalendarEmail: false,
      scaleLabels: gq.scaleLabels || null
    };
  });

  // Update topics question if Claude provided one
  if (content.topicsQuestion && after.length > 0) {
    after[0].label = content.topicsQuestion;
  }

  var merged = before.concat(genQs).concat(after);
  for (var i = 0; i < merged.length; i++) {
    merged[i].sortOrder = i + 1;
  }
  return merged;
}

/**
 * Save a briefing doc URL to the Config sheet (column S).
 * Extracts the doc ID from the URL and validates access.
 * Also auto-discovers the Drive folder from the doc's parent.
 *
 * @param {number} eventRow - Config sheet row
 * @param {string} docUrl - Google Doc URL
 * @returns {Object} { success, docId }
 */
function saveBriefingDocUrl(eventRow, docUrl) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var docIdMatch = docUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (!docIdMatch) return { success: false, error: 'Invalid Google Doc URL.' };
  var docId = docIdMatch[1];

  try {
    var doc = DocumentApp.openById(docId);
    var text = doc.getBody().getText();
    if (!text || text.trim().length < 10) {
      return { success: false, error: 'Document appears empty.' };
    }
  } catch (e) {
    return { success: false, error: 'Cannot access the document. Make sure it is shared with the script.' };
  }

  // Save to Config
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var configSheet = ss.getSheetByName('Config');
  configSheet.getRange(eventRow, 19).setValue(docId); // S: Briefing Doc ID

  // Auto-discover Drive folder
  if (!event.driveFolderId) {
    try {
      var file = DriveApp.getFileById(docId);
      var parents = file.getParents();
      if (parents.hasNext()) {
        var parentFolder = parents.next();
        configSheet.getRange(eventRow, 17).setValue(parentFolder.getId()); // Q: Drive Folder ID
      }
    } catch (e) {
      Logger.log('Could not auto-discover folder: ' + e.message);
    }
  }

  return { success: true, docId: docId };
}

/**
 * Generate RSVP questions from a sponsor briefing Google Doc using Claude.
 * Reads the doc, sends to Claude, returns generated questions + description.
 *
 * @param {number} eventRow - Config sheet row
 * @param {string} docUrl - Google Doc URL for the briefing
 * @returns {Object} { description, questions: [...], topicsQuestion }
 */
function generateQuestionsFromBriefing(eventRow, docUrl) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var briefingText = '';
  docUrl = String(docUrl || '').trim();
  if (!docUrl) {
    // CV78: no briefing -> write the two topic questions from the event's own details.
    briefingText = buildEventOnlyBrief_(event);
    if (!briefingText) {
      return { success: false, error: 'No briefing doc, and the event has no topic line or who-it\'s-for line yet. Add one in Event Setup, or use Load default questions.' };
    }
  } else {
    // Extract doc ID from URL
    var docMatch = docUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (!docMatch) return { success: false, error: 'Invalid Google Doc URL.' };
    var docId = docMatch[1];

    // Read the Google Doc
    var doc;
    try {
      doc = DocumentApp.openById(docId);
    } catch (e) {
      return { success: false, error: 'Cannot access the document. Make sure it\'s shared with the script.' };
    }
    briefingText = doc.getBody().getText();

    if (!briefingText || briefingText.trim().length < 50) {
      return { success: false, error: 'The briefing document appears to be empty or too short.' };
    }

    // Save briefing doc ID to Config
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var configSheet = ss.getSheetByName('Config');
    configSheet.getRange(event.row, 19).setValue(docId); // S: Briefing Doc ID
  }

  // Format time for display
  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
  }

  // Build the Claude prompt
  var prompt = 'You are creating a pre-event survey for a Storm King Consulting ' + (event.eventType || 'event') + '.\n\n' +
    'Event details:\n' +
    '- Topic: ' + (event.eventTopic || 'TBD') + '\n' +
    '- Sponsor: ' + (event.sponsors || 'None. Do not mention a sponsor.') + '\n' +
    '- Date: ' + (event.eventDate || 'TBD') + '\n' +
    '- Time: ' + (timeDisplay || 'TBD') + '\n' +
    '- Venue: ' + (event.venue || 'TBD') + '\n' +
    '- City: ' + (event.city || 'TBD') + '\n\n' +
    'Briefing document:\n' + briefingText + '\n\n' +
    // CV54: positioning standard. Condensed from the canonical block in
    // buildPromptPreamble_() — this function builds its own prompt rather than
    // calling the shared preamble, so the rules have to be restated. If the
    // canonical block changes, mirror the change here.
    'STORM KING EVENT MARKETING STANDARD (positioning. Applies to the intro paragraph AND the questions):\n' +
    '- Market the problem before the solution. Make the conversation the product. Let the sponsor be the host, not the subject.\n' +
    '- The intro paragraph must lead with the business tension leaders are already thinking about, not with what the sponsor sells. The sponsor is a host and participant, credited naturally in one clause.\n' +
    '- Do NOT imply the sponsor will present or demo anything, that the discussion is a sales conversation, or that the event is only for someone evaluating a specific solution category.\n' +
    '- Do NOT narrow the room. Storm King rooms include marketing, ecommerce, growth, data, operations, and technology leaders. Write so an adjacent-function senior leader still feels invited.\n' +
    '- QUESTIONS: ask what the attendee is seeing or working through, and what perspective they bring. NEVER write product discovery or sales-qualification questions. Do not make someone prove they have a specific pain point before joining a peer conversation.\n' +
    '- Banned product-pitch shapes: "Learn how [Sponsor] helps...", "Discover the power of...", "See how leading brands use...", "Hear from [Sponsor] about...", "Explore how [Product] can transform...", "Exclusive opportunity to...", "Unlock actionable insights and best practices...".\n' +
    '- Before returning: remove the sponsor name mentally and re-read. If the event stops sounding interesting, the sponsor has become the subject. Rewrite.\n' +
    // CV55: this is the path most exposed to the briefing template's "Discovery
    // Questions" field, since it generates survey questions directly from the doc.
    'HOW TO READ THE BRIEFING (facts only, never voice or positioning). These briefing fields are INTERNAL context and must never shape the questions or the intro paragraph:\n' +
    '- "What is the objective of this dinner/roundtable?" is the SPONSOR\'S commercial objective (often "position [Sponsor] as a thought leader on [topic]"). It is why the sponsor is paying. It is not why an attendee should come. Never restate it.\n' +
    '- "What do we want attendees to learn?" The word "learn" is an artifact of the form. Convert the substance into a question the room works through together. Never position the attendee as a learner.\n' +
    '- "Sponsor company description" is marketing boilerplate. Never carry its phrasing, claims, or numbers into the intro paragraph.\n' +
    '- "Discovery Questions" are frequently sales-qualification questions ("What percentage of your site visitors end up in your CRM?"). Do NOT reuse them as survey questions and do not copy their shape. Convert the underlying subject into a question about what the attendee is seeing or working through in their own operation.\n' +
    '- Any reference to prospects, target accounts, open opportunities, or brand tiers is guest-sourcing strategy and must never appear.\n' +
    'The business tension usually lives in the "Topic Description" / "Discussion Description" / "Dinner Theme" field, often wrapped in a sales frame. Extract the operating problem underneath and build from that. The briefing is not a voice model: it routinely contains banned phrasing, and seeing a phrase there is never permission to use it.\n\n' +
    'VOICE TIGHTENING (anti-AI-tells; HARD BANS — see CLAUDE.md "AI Copy Voice Rules" for the canonical list):\n' +
    '- NO em-dashes (—) anywhere. Use periods or commas. Em-dashes are the single strongest AI tell.\n' +
    '- NO opening clichés ("when it comes to X", "in today\'s landscape", "X has never been more important").\n' +
    '- NO closing clichés ("the difference between X and Y", "moves the needle", "with nothing to show for").\n' +
    '- NO parallel-construction punchlines ("X and Y" / "X or Y" used as the emphatic closer).\n' +
    '- NO tightly parallel three-part lists ("the X that..., the Y that..., and the Z that...").\n' +
    '- NO filler words ("actually", "really", "truly", "deeply", "ultimately", "lasting").\n' +
    '- NO marketing buzz ("thought leader", "cutting-edge", "transform", "disrupt", "leverage", "seamless").\n' +
    '- NO invented specifics not present in the briefing.\n' +
    '- Plain prose only. No markdown.\n\n' +
    'Generate:\n' +
    '1. An intro paragraph (2-3 sentences) welcoming the guest, mentioning the topic, ' +
    'speaker name(s), date, and time. Professional and warm but without AI tells (see voice rules above).\n' +
    '2. EXACTLY TWO event-specific survey questions that will help inform the discussion: one 1-5 scale question, then one open-ended (textarea) question. ' +
    'Not three. Not four. Exactly one of each type, scale first. Anything past the first of each type is discarded by the system, so a third question is wasted output. ' +
    'Base both on the key themes in the briefing. For the scale question, provide appropriate low/high anchor labels. Both questions must be OPTIONAL (required: false); the system forces this regardless.\n' +
    '3. A customized topics question phrased as: "Are there specific topics related to [topic from briefing] you\'re hoping we cover?"\n\n' +
    'Return ONLY valid JSON, no markdown code fences:\n' +
    '{\n' +
    '  "description": "intro paragraph text",\n' +
    '  "questions": [\n' +
    '    { "label": "question text", "type": "scale", "required": false, "scaleLabels": { "low": "Not at All", "high": "Very Confident" } },\n' +
    '    { "label": "question text", "type": "textarea", "required": false }\n' +
    '  ],\n' +
    '  "topicsQuestion": "Are there specific topics related to ... you\'re hoping we cover?"\n' +
    '}';

  var responseText = callClaude_(prompt);

  // Clean up response
  responseText = responseText.replace(/^```json?\s*/i, '').replace(/\s*```\s*$/i, '').trim();

  var result;
  try {
    result = JSON.parse(responseText);
  } catch (parseErr) {
    return { success: false, error: 'Could not parse Claude response. Please try again.' };
  }

  // Save the form description to Config
  if (result.description) {
    configSheet.getRange(event.row, 20).setValue(result.description); // T: Form Description
  }

  return {
    success: true,
    description: result.description || '',
    questions: result.questions || [],
    topicsQuestion: result.topicsQuestion || ''
  };
}

/**
 * Save the form description for an event.
 */
function saveFormDescription(eventRow, description) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  var desc = description == null ? '' : String(description);
  sheet.getRange(eventRow, 20).setValue(desc); // T: Form Description
  var eventName = String(sheet.getRange(eventRow, 1).getValue() || '').trim();
  if (eventName) {
    syncFormDescriptionToEventContent_(eventName, desc);
  }
  try { bustEventsCache_(); } catch (e) {}
  return { success: true };
}

/**
 * Sync Config Col T (master RSVP description) into Event Content JSON's
 * formDescription key so live pages and stored content never drift.
 */
function syncFormDescriptionToEventContent_(eventName, description) {
  if (!eventName) return false;
  try {
    var existing = getEventContent_(eventName);
    if (!existing) return false;
    var desc = description == null ? '' : String(description);
    if ((existing.formDescription || '') === desc) return false;
    existing.formDescription = desc;
    saveEventContent_(eventName, existing);
    return true;
  } catch (e) {
    Logger.log('syncFormDescriptionToEventContent_ failed for ' + eventName + ': ' + e.message);
    return false;
  }
}

/**
 * Update Target Attendees and/or RSVP Goal for an event.
 * Called from inline editing on the Dashboard.
 */
function updateEventTargets(eventRow, target, goal) {
  bustEventsCache_();  // CV78 (Perf.gs)
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (target !== null && target !== undefined) {
    sheet.getRange(eventRow, 7).setValue(target);  // G: Target Attendees
  }
  if (goal !== null && goal !== undefined) {
    sheet.getRange(eventRow, 8).setValue(goal);    // H: RSVP Goal
  }
  return { success: true };
}


// ===========================================
// EVENT CONTENT GENERATION (Claude API)
// ===========================================

/**
 * CV36 — substituteLinks_(content, urls)
 *
 * Shared link-substitution helper used by both generateAllEventContent
 * (Generate All button) and generateSingleContent (Regenerate buttons).
 * Pre-CV36 the substitution logic was duplicated across both paths and
 * had drifted twice already (CV31-33 prompt-builder drift; CV34 lesson
 * #18). Folding into one helper kills the drift risk for future
 * placeholders.
 *
 * Behavior contract (preserved byte-for-byte vs the duplicated impls):
 *   - Email body/subject placeholders ([LP LINK] / [RSVP LINK]) are
 *     PRESERVED through the JSON round-trip so createEmailSequenceDoc_
 *     can render them as Google Doc hyperlinks on the word "here".
 *   - LinkedIn 1st-degree DM + connect request: [LP LINK] / [RSVP LINK]
 *     substituted with the SHORT URL (TinyURL) since LinkedIn doesn't
 *     render hyperlinks — visible URL has to be short.
 *   - Slack: [LP LINK] preserved (doc writer renders as hyperlink that
 *     copies to Slack as rich text on paste).
 *   - Everything else (formDescription, reminder, postEvent, surveys):
 *     full URL inline substitution.
 *
 * Mutates the input content object in place AND returns it, so callers
 * can use either pattern.
 *
 * @param {Object} content - the parsed content object (mutated in place)
 * @param {Object} urls - { lpUrl, rsvpUrl, postEventUrl, lpAlias }
 *   lpAlias (CV46, optional): readable alias hint forwarded to
 *   getShortenedUrl_ so the LinkedIn DM short link reads
 *   tinyurl.com/sk-{event-slug} instead of random characters.
 * @returns {Object} the same content reference, mutated in place
 */
function substituteLinks_(content, urls) {
  if (!content) return content;
  var lpUrl = (urls && urls.lpUrl) || '';
  var rsvpUrl = (urls && urls.rsvpUrl) || '';
  var postEventUrl = (urls && urls.postEventUrl) || '';

  // Save email body/subject placeholders before the global JSON-string pass
  // so the doc writer can render them as Google Doc hyperlinks.
  var emBodiesOrig = null, emSubjectsOrig = null;
  if (content.emails && typeof content.emails === 'object') {
    emBodiesOrig = {}; emSubjectsOrig = {};
    var emKeys = Object.keys(content.emails);
    for (var k = 0; k < emKeys.length; k++) {
      var em = content.emails[emKeys[k]] || {};
      emBodiesOrig[emKeys[k]]   = em.body || '';
      emSubjectsOrig[emKeys[k]] = em.subject || '';
    }
  }

  // Save LinkedIn + Slack originals for per-key substitution after the
  // global pass (which would otherwise overwrite them with the long URL).
  var li1Orig    = content.linkedin1stDegree || '';
  var liReqOrig  = content.linkedinConnectRequest || '';
  var slackOrig  = content.slack || '';

  // Global JSON-string substitution.
  var s = JSON.stringify(content);
  if (lpUrl) {
    s = s.replace(/\[LP LINK\]/gi, lpUrl).replace(/\[LP_LINK\]/gi, lpUrl);
  }
  if (rsvpUrl) {
    s = s.replace(/\[RSVP LINK\]/gi, rsvpUrl);
    // Belt-and-suspenders: any remaining [LP LINK] gets rsvpUrl as fallback
    // so emails never ship with a literal bracketed placeholder.
    s = s.replace(/\[LP LINK\]/gi, rsvpUrl).replace(/\[LP_LINK\]/gi, rsvpUrl);
  }
  if (postEventUrl) {
    s = s.replace(/\[SURVEY LINK\]/gi, postEventUrl).replace(/\[SURVEY_LINK\]/gi, postEventUrl);
  }
  var parsed = JSON.parse(s);

  // Mutate the input object in place so callers don't need to reassign.
  var pkeys = Object.keys(parsed);
  for (var pi = 0; pi < pkeys.length; pi++) {
    content[pkeys[pi]] = parsed[pkeys[pi]];
  }

  // Restore email body/subject placeholders for the doc writer's hyperlink path.
  if (emBodiesOrig && content.emails) {
    var emKs2 = Object.keys(emBodiesOrig);
    for (var k2 = 0; k2 < emKs2.length; k2++) {
      if (content.emails[emKs2[k2]]) {
        content.emails[emKs2[k2]].body    = emBodiesOrig[emKs2[k2]];
        content.emails[emKs2[k2]].subject = emSubjectsOrig[emKs2[k2]];
      }
    }
  }

  // Per-key substitution.
  var shortLpUrl = lpUrl ? getShortenedUrl_(lpUrl, (urls && urls.lpAlias) || '') : '';
  if (li1Orig) {
    content.linkedin1stDegree = String(li1Orig)
      .replace(/\[LP[ _]LINK\]/gi, shortLpUrl || lpUrl || '')
      .replace(/\[RSVP[ _]LINK\]/gi, shortLpUrl || rsvpUrl || '');
  }
  if (liReqOrig) {
    content.linkedinConnectRequest = String(liReqOrig)
      .replace(/\[LP[ _]LINK\]/gi, shortLpUrl || lpUrl || '')
      .replace(/\[RSVP[ _]LINK\]/gi, shortLpUrl || rsvpUrl || '');
  }
  // Slack: preserve placeholder (doc writer renders as hyperlink that
  // copies to Slack as rich-text on paste).
  if (slackOrig) {
    content.slack = String(slackOrig);
  }

  return content;
}

/**
 * Generate all event content from a briefing doc in a single Claude call.
 * Creates an Email Sequence Google Doc and optionally a Run of Show doc (dinners).
 * Returns all content for display in the Dashboard UI.
 */
/**
 * CV78: stand-in brief built from the event's own fields, used when no
 * briefing doc was given. Returns '' when there's too little to write from.
 */
function buildEventOnlyBrief_(event) {
  var topic = String(event.eventTopic || '').trim();
  var audience = String(event.audience || '').trim();
  if (!topic && !audience) return '';
  var lines = [
    'NO BRIEFING DOCUMENT WAS PROVIDED. Write only from the event details below.',
    'Do not invent specifics (numbers, guest names, company names, agenda items, outcomes) that are not stated here.',
    'Where a detail is missing, keep the copy general rather than guessing.',
    '',
    'Event headline: ' + (event.externalEventName || event.eventName || ''),
    'Topic / sub-headline: ' + (topic || '(not given)'),
    "Who it's for: " + (audience || '(not given)'),
    'Format: ' + (event.eventType || ''),
    'Sponsor(s): ' + (cleanSponsors_(event.sponsors) || 'None'),
    'Host: ' + (event.host || 'None'),
    'Venue: ' + (event.venue || 'TBD'),
    'City: ' + (event.city || '')
  ];
  return lines.join('\n');
}

function generateAllEventContent(eventRow, docUrl, options) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };
  var forceGenerate = !!(options && options.force);

  // CV34: multi-sponsor branch. When Col C lists 2+ sponsors AND Col AA has a
  // per-sponsor briefing map, read each sponsor's briefing doc separately and
  // concatenate into briefingText with section headers Claude can parse.
  // Single-sponsor events keep the existing single-doc flow exactly.
  var sponsorList = splitSponsors_(event.sponsors || '');
  var isMultiSponsor = sponsorList.length > 1;
  var briefingMap = isMultiSponsor ? getSponsorBriefings_(event.row) : {};

  var briefingText = '';
  var primaryDocId = '';

  if (isMultiSponsor) {
    // Multi-sponsor: read briefings from Col AA (per-sponsor map). The
    // `docUrl` param is ignored on this path — Event Setup writes per-sponsor
    // URLs into the map, not the legacy single field.
    var parts = [];
    var missing = [];
    for (var s = 0; s < sponsorList.length; s++) {
      var sname = sponsorList[s];
      var url = briefingMap[sname] || '';
      if (!url) { missing.push(sname); continue; }
      var m = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (!m) { missing.push(sname); continue; }
      try {
        var sdoc = DocumentApp.openById(m[1]);
        var stext = sdoc.getBody().getText() || '';
        if (stext.trim().length < 30) { missing.push(sname); continue; }
        if (!primaryDocId) primaryDocId = m[1];
        parts.push('=== ' + sname + ' (sponsor briefing) ===\n' + stext);
      } catch (eRead) {
        Logger.log('Multi-sponsor briefing read failed for ' + sname + ': ' + eRead.message);
        missing.push(sname);
      }
    }
    if (parts.length === 0) {
      // CV78: no readable briefings -> write from the event's own details.
      briefingText = buildEventOnlyBrief_(event);
      if (!briefingText) {
        return { success: false, error: 'No briefing docs, and the event has no topic line or who-it\'s-for line yet. Add one of those in Event Setup (or a briefing doc), then Generate All.' };
      }
    } else {
      if (missing.length) {
        Logger.log('Multi-sponsor: proceeding with partial briefings. Missing: ' + missing.join(', '));
      }
      briefingText = parts.join('\n\n');
    }
  } else {
    // Single-sponsor / legacy path
    if (!docUrl) {
      // CV78: briefing is optional. Write from the event's own details.
      briefingText = buildEventOnlyBrief_(event);
      if (!briefingText) {
        return { success: false, error: 'No briefing doc, and the event has no topic line or who-it\'s-for line yet. Add one of those in Event Setup (or paste a briefing doc), then Generate All.' };
      }
    } else {
      var docMatch = docUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (!docMatch) return { success: false, error: 'Invalid Google Doc URL.' };
      primaryDocId = docMatch[1];
      try {
        var doc = DocumentApp.openById(primaryDocId);
        briefingText = doc.getBody().getText();
      } catch (e) {
        return { success: false, error: 'Cannot access the document. Make sure it is shared with the script.' };
      }
      if (!briefingText || briefingText.trim().length < 50) {
        return { success: false, error: 'The briefing document appears to be empty or too short.' };
      }
    }
  }

  // ── Pre-flight setup validation (blocks mismatched folder/brief before writing or generating) ──
  var preflightDocIds = [];
  if (primaryDocId) preflightDocIds.push(primaryDocId);
  var preflight = validateEventSetupBeforeGenerate_(event, preflightDocIds, briefingText);
  if (preflight.mismatches.length > 0 && !forceGenerate) {
    return {
      success: false,
      blocked: true,
      mismatches: preflight.mismatches,
      warnings: preflight.warnings,
      error: 'Pre-flight setup check blocked generation:\n- ' + preflight.mismatches.join('\n- ') +
             '\n\nFix Config Col Q/S (or pass { force: true } to override) before generating.'
    };
  }

  // Save the (primary) briefing doc ID to Config — back-compat for code that
  // reads briefingDocId (e.g. generateSingleContent's regen-from-briefing flow).
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var configSheet = ss.getSheetByName('Config');
  if (primaryDocId) {
    configSheet.getRange(event.row, 19).setValue(primaryDocId); // S: Briefing Doc ID
  }

  // ── Auto-discover or create Drive folder ──
  if (!event.driveFolderId && primaryDocId) {
    // Strategy 1: Use briefing doc's parent folder ONLY if no other event owns it
    try {
      var briefingFile = DriveApp.getFileById(primaryDocId);
      var parents = briefingFile.getParents();
      if (parents.hasNext()) {
        var parentFolder = parents.next();
        var pfId = parentFolder.getId();
        var ownerRow = findConfigRowByFolderOrBrief_(pfId, null, event.row);
        var isSharedRoot = (pfId === CONFIG.PARTNERS_FOLDER_ID || pfId === CONFIG.EVENTS_FOLDER_ID);
        if (!ownerRow && !isSharedRoot) {
          event.driveFolderId = pfId;
          configSheet.getRange(event.row, 17).setValue(pfId); // Q: Drive Folder ID
          Logger.log('Auto-discovered event folder from briefing doc: ' + parentFolder.getName());
        } else {
          Logger.log('Skipped adopting folder ' + pfId + ' (shared root or owned by row ' + ownerRow + '); creating dedicated folder.');
        }
      }
    } catch (e) {
      Logger.log('Could not auto-discover folder from briefing doc: ' + e.message);
    }
  }
  if (!event.driveFolderId) {
    // Strategy 2: Create a new folder if still none
    try {
      var newFolder = createEventFolder_(event.row);
      if (newFolder) {
        event.driveFolderId = newFolder.getId();
      }
    } catch (e) {
      Logger.log('Could not auto-create folder: ' + e.message);
    }
  }

  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
  }

  var eventType = (event.eventType || 'Roundtable').toLowerCase();
  var isRoundtable = eventType.indexOf('roundtable') !== -1;
  var isDinner = !isRoundtable;

  // Build the prompt
  var prompt = buildEventContentPrompt_(event, briefingText, timeDisplay, isRoundtable, isDinner);

  var responseText = callClaude_(prompt);

  // Clean up response
  responseText = responseText.replace(/^```json?\s*/i, '').replace(/\s*```\s*$/i, '').trim();

  var result;
  try {
    result = JSON.parse(responseText);
  } catch (parseErr) {
    return { success: false, error: 'Could not parse Claude response. Please try again. Raw: ' + responseText.substring(0, 300) };
  }

  // Strip any markdown bold/italic Claude may have emitted despite prompt instructions.
  // Runs recursively across all string values before anything hits a Google Doc.
  stripMarkdownFromObject_(result);

  // Save form description if present
  if (result.formDescription) {
    configSheet.getRange(event.row, 20).setValue(result.formDescription); // T: Form Description
  }

  // ── Step 0: Archive existing docs if this is a re-generation ──
  if (event.driveFolderId) {
    var existingContent = getEventContent_(event.eventName);
    if (existingContent) {
      var docUrlKeys = ['_emailDocUrl', '_reminderDocUrl', '_postEventDocUrl',
                        '_runOfShowDocUrl', '_introScriptDocUrl', '_outreachDocUrl', '_rsvpFormEditUrl',
                        '_postSurveyEditUrl', '_landingDocUrl_a', '_landingDocUrl_b'];
      var hasAnyDocs = docUrlKeys.some(function(k) { return existingContent[k]; });
      if (hasAnyDocs) {
        Logger.log('Archiving existing docs for: ' + event.eventName);
        archiveAllEventDocs_(existingContent, event.driveFolderId);
      } else {
        Logger.log('No existing doc URLs found to archive for: ' + event.eventName);
      }
    } else {
      Logger.log('No existing content found for: ' + event.eventName + ' — first generation');
    }
  }

  // ── Step 1: Create RSVP Survey (Google Form + Response Sheet) ──
  var rsvpUrl = '';
  var rsvpFormUrl = '';
  var rsvpPublishError = '';  // CV84: was logged and dropped, which left Zuma with no response sheet
  try {
    // Save survey questions first
    var rsvpQuestions = buildRsvpQuestionsFromContent_(result, event.eventTopic, event.eventType || '');
    saveRsvpQuestions(event.eventName, rsvpQuestions);

    // Publish the RSVP form
    var rsvpResult = publishRsvpForm(event.row);
    if (rsvpResult.success) {
      rsvpUrl = rsvpResult.rsvpUrl || '';
      rsvpFormUrl = rsvpResult.backupFormUrl || '';
    } else {
      rsvpPublishError = rsvpResult.error || 'publishRsvpForm returned no error message';
    }
  } catch (e) {
    rsvpPublishError = e.message;
  }
  if (rsvpPublishError) reportRsvpPublishFailure_(event, rsvpPublishError);

  // ── Step 2: Create Post-Event Survey (Google Form + Response Sheet) ──
  // Save content first so createPostEventSurvey can read it
  saveEventContent_(event.eventName, result);

  var postSurveyUrl = '';
  var postSurveyEditUrl = '';
  var postSurveyResponseSheetId = '';
  try {
    var surveyResult = createPostEventSurvey(event.row);
    if (surveyResult.success) {
      postSurveyUrl = surveyResult.publishedUrl || '';
      postSurveyEditUrl = surveyResult.formUrl || '';
      postSurveyResponseSheetId = surveyResult.responseSheetId || '';
    }
  } catch (e) {
    Logger.log('Error creating post-event survey: ' + e.message);
  }

  // ── Step 3: Replace placeholders with actual links ──
  // CV36: substitution logic moved to substituteLinks_ helper. See its
  // jsdoc for the per-key behavior contract (email placeholders preserved
  // for Google Doc hyperlink rendering, LinkedIn shortened, Slack preserved,
  // everything else inline).
  var lpSlug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : (event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
  var lpUrl = lpSlug ? (getWebAppUrl() + '?view=landing&event=' + lpSlug) : '';
  var postEventPageUrl = getWebAppUrl() + '?view=postevent&event=' + event.row + '&token=' + (event.rsvpToken || '');
  substituteLinks_(result, { lpUrl: lpUrl, rsvpUrl: rsvpUrl, postEventUrl: postEventPageUrl, lpAlias: lpSlug ? ('sk-' + lpSlug) : '' });

  // Save doc URLs into content JSON so they persist across page loads
  if (rsvpUrl) result._rsvpUrl = rsvpUrl;
  if (rsvpFormUrl) result._rsvpFormEditUrl = rsvpFormUrl;
  // Also store the RSVP response sheet URL for archiving
  var rsvpResponseSheetUrl = '';
  try {
    var updatedEvent = getEventByRow_(event.row);
    if (updatedEvent && updatedEvent.responseSheetUrl) {
      rsvpResponseSheetUrl = updatedEvent.responseSheetUrl;
      result._rsvpResponseSheetUrl = rsvpResponseSheetUrl;
    }
  } catch (e) { Logger.log('Could not read RSVP response sheet URL: ' + e.message); }
  if (postSurveyUrl) result._postSurveyUrl = postSurveyUrl;
  if (postSurveyEditUrl) result._postSurveyEditUrl = postSurveyEditUrl;
  if (postSurveyResponseSheetId) result._postSurveyResponseSheetId = postSurveyResponseSheetId;

  // Re-save content with populated links
  saveEventContent_(event.eventName, result);

  // ── Step 4: Create all Google Docs in the event folder ──
  try {
    result._emailDocUrl = createEmailSequenceDoc_(event, result, isRoundtable, isDinner) || '';
  } catch (e) { Logger.log('Error creating email sequence doc: ' + e.message); }

  if (isDinner) {
    try {
      result._runOfShowDocUrl = createRunOfShowDoc_(event, result) || '';
    } catch (e) { Logger.log('Error creating run of show doc: ' + e.message); }
  }

  if (isRoundtable) {
    try {
      result._introScriptDocUrl = createIntroScriptDoc_(event, result) || '';
    } catch (e) { Logger.log('Error creating intro script doc: ' + e.message); }
  }

  try {
    result._reminderDocUrl = createReminderDoc_(event, result) || '';
  } catch (e) { Logger.log('Error creating reminder doc: ' + e.message); }

  try {
    result._postEventDocUrl = createPostEventEmailsDoc_(event, result) || '';
  } catch (e) { Logger.log('Error creating post-event emails doc: ' + e.message); }

  // Landing Page (Variant A) — created for every event that goes through Generate All.
  // createLandingDoc_ also writes the doc ID into Config Col AK.
  // aboutHost / aboutModerator stay empty here; filled in via "Generate Host Bio"/"Generate Moderator Bio"
  // editor buttons (Phase 5).
  try {
    result._landingDocUrl_a = createLandingDoc_(event, result, 'a') || '';
  } catch (e) { Logger.log('Error creating Landing Page doc: ' + e.message); }

  // Create Face Book sheet (empty shell — populates as guests RSVP and get enriched)
  try {
    result._faceBookSheetUrl = createOrUpdateFaceBookSheet_(event.row) || '';
  } catch (e) { Logger.log('Error creating Face Book sheet: ' + e.message); }

  // Final save with all doc URLs
  saveEventContent_(event.eventName, result);

  return {
    success: true,
    content: result,
    rsvpError: rsvpPublishError  // CV84: the Dash warns when this is set
  };
}

/**
 * Shared front-loaded prompt preamble (CV34).
 *
 * Both buildEventContentPrompt_ (Generate All) and buildSingleContentPrompt_
 * (Regenerate) call this as the FIRST instruction block so the forever-bans,
 * voice rules, structural anti-parallel-list rule, and self-check apply
 * uniformly. Extracted to one place so future prompt edits don't drift between
 * the two builders (lesson #9 in MEMORY.md — CV31/32/33 only updated one path
 * each time and the other kept producing AI tells until caught by audit).
 *
 * Voice rules tracked canonically in CLAUDE.md "AI Copy Voice Rules" — keep this
 * block in sync with that spec verbatim. CV34 changes from CV33:
 *   - Added structural rule against parallel topic lists (lesson #6: phrase
 *     bans alone don't kill 3- and 4-part topic enumerations).
 *   - Added "X, not Y" as a standalone banned shape (lesson #5: was implicitly
 *     covered under "parallel-construction punchlines" but Claude didn't read
 *     it that way and produced "conversation, not programming" verbatim).
 *   - Stripped "conversation, not programming" from the replacement framings —
 *     it IS the banned shape. Replacements are now flat factual phrases with
 *     no rhythm of their own.
 *
 * @returns {string} The preamble block (ends with two newlines for spacing).
 */
function buildPromptPreamble_() {
  return 'You are a content writer for Storm King Consulting\'s executive event program.\n\n' +

    // CV34 (post-fifth-regen): the prompt has grown long enough that Claude\'s
    // attention is diluting on the highest-priority bans (em-dashes, banned
    // phrases, 3-item lists). This block surfaces the most-recently-violated
    // patterns at the TOP so they\'re weighted heavily.
    'RECENT FAILURE PATTERNS — DO NOT REPEAT (these are the exact AI tells the most recent regenerations have produced; treat each as a hard ban):\n' +
    '- EM-DASHES (—) — the strongest AI tell. Recent regens kept producing them in mid-sentence: "Hi {{first_name}} — I\'m Stan", "Midtown staple since 1963 — Cuban cuisine", "the eCommerce automation conversation — with Opensend & Channable", "confirmed — the kind of operators". DO NOT use em-dashes anywhere. Use a period or a comma. Read every sentence: if you typed an em-dash, replace it with a period (start a new sentence) or a comma (subordinate clause).\n' +
    '- "the kind of [anything]" — recently produced "the kind of operators". Banned in EVERY noun pairing. The literal three words "the kind of" must NOT appear.\n' +
    '- "any kind of [anything]" — recently produced "any kind of demo or pitch". Same family as "the kind of". Banned.\n' +
    '- "The conversation will focus on" / "centers on" / "will cover" — recently produced "The conversation will focus on what\'s working in Performance Max…". Banned newsletter framing. Rewrite as a person describing what\'ll come up.\n' +
    '- "changes the game" / "game-changer" — recently produced "AI search changes the game". Banned marketing buzz.\n' +
    '- 3-ITEM COMMA LISTS in a single sentence — recently produced multiple violations: "Cuban cuisine, intimate setting, great for real conversation around the table" / "Good Cuban food, private dining room, easy to get honest" / "Good food, quiet enough to hear everyone, Midtown location" / "automation, ROAS, and feed quality". Three or more comma-separated items in one sentence is banned even when each item is legitimate. Rewrite as separate sentences with subject+verb.\n' +
    '- TOPIC-DENSITY CAPS in emails: Email 1 ≤ 1 topic sentence, Email 2 ≤ 1, Email 3 ≤ 1, Email 4 = 0. Recent regens consistently exceed these caps. Count topic sentences before returning.\n' +
    '\n' +
    'ABOUT STORM KING:\n' +
    'Storm King hosts curated executive events for senior marketing, eCommerce, and growth leaders.\n' +
    '- Roundtables: virtual, 60-minute, topic-driven peer discussions led by a moderator/speaker. Capped at ~15 execs.\n' +
    '- Dinners/Experiences: in-person, small restaurant dinners with 12-15 senior leaders. Around the table, informal.\n\n' +

    // CV54: the Storm King event marketing standard. This is a POSITIONING rule
    // set, distinct from the phrase bans below. Source: Kristen's "Storm King
    // Event Marketing & Messaging Guide" (2026-07-27). The bans below stop copy
    // from sounding like AI. This block stops copy from sounding like a sponsor
    // sales pitch, which was the actual gap — copy could pass every ban and
    // still read like a vendor webinar invite.
    'STORM KING EVENT MARKETING STANDARD (positioning. Read before writing anything):\n' +
    'The core rule: market the problem before the solution. Make the conversation the product. Let the sponsor be the host, not the subject.\n' +
    '\n' +
    'The goal is to make the right person think "that sounds like a conversation I would want to be part of." NOT "that sounds like a company trying to sell me something."\n' +
    '\n' +
    'THE FAILURE MODE THIS PREVENTS: even when the sponsor has guaranteed a peer dinner with no pitching, copy that centers the sponsor\'s product or commercial objective makes an attendee assume the event is a disguised sales conversation. Specifically, do NOT let the copy imply any of these: that the sponsor will present or demo a product; that the discussion is really a sales conversation; that the event is only relevant to someone evaluating a specific solution category; that the guest list is a target account list; that the sponsor\'s agenda outranks the participants\' interests.\n' +
    '\n' +
    'LEAD WITH THE TENSION, NOT THE PRODUCT:\n' +
    '- Start with the question or problem senior leaders are already thinking about. Do NOT start with what the sponsor sells.\n' +
    '- Bad: "Join us to learn how [Sponsor Product] solves [Problem]."\n' +
    '- Good: "A small group of leaders are comparing notes on what is happening with [Problem] inside their businesses."\n' +
    '- The sponsor can be part of the conversation. The sponsor must not appear to have predetermined the answer.\n' +
    '\n' +
    'WHAT THE EVENT IS ACTUALLY ABOUT: a real business tension, a room of people with relevant and possibly differing perspectives, and a conversation built to surface what people are seeing and testing and changing. It should read like a working conversation among peers. It should never read like a presentation with dinner attached.\n' +
    '\n' +
    'AUDIENCE FIT. DO NOT FORCE A NARROW PERSONA:\n' +
    'Storm King rooms include marketing, ecommerce, growth, innovation, technology, data, and operations leaders. Do not make the event sound narrower than the actual room.\n' +
    '- Good: "How are teams deciding what is driving growth?"\n' +
    '- Good: "Where is attribution helping, and where is it creating false confidence?"\n' +
    '- Weak: "How marketing leaders should implement [specific product capability]."\n' +
    '- Weak: "A discussion for marketers evaluating [specific solution category]."\n' +
    '\n' +
    'SPONSOR POSITIONING: the sponsor should be visible and should function as host or catalyst. Mention the sponsor naturally when it is relevant. Lead with the business question rather than the sponsor\'s capabilities. Position the sponsor as part of the room. Do not make the sponsor the primary reason to attend, and do not let product language dominate a headline, a discussion question, or any attendee-facing copy.\n' +
    '\n' +
    'THE SPONSOR PROMISE (assume all of this unless the briefing explicitly says otherwise): the event is peer-driven, there are no sales pitches, there is no product presentation disguised as a discussion, and the sponsor is there to participate and build relationships. The discussion should be useful to an attendee who never becomes a customer.\n' +
    '\n' +
    'HOW TO FRAME AN EVENT. Work through these before writing: What is happening in the market or inside companies right now? What question are leaders genuinely wrestling with? What makes this conversation timely? Why would different senior functions each have something useful to add? What does someone get from comparing notes with this specific room?\n' +
    'Formula: real tension, then timely question, then curated peer group, then open conversation.\n' +
    '\n' +
    'PER-SURFACE APPLICATION:\n' +
    '- Landing page: lead with the business tension. Keep the conversation open-ended enough that attendees bring their own experience. Describe the room and the quality of the people in it. Make the sponsor feel like a host. Avoid language implying attendees are coming to learn a solution. Make the dinner sound enjoyable as well as worth the thinking.\n' +
    '- RSVP survey: use questions to understand who is in the room and what perspective they bring. Ask what they are seeing or working through. Never write product discovery or sales-qualification questions. Do not make someone prove they have a specific pain point before joining a peer conversation.\n' +
    '- Invite emails: sound like a personal invitation to a good room. Lead with why the conversation is interesting now. Mention the sponsor naturally without turning the email into a sponsor promotion. Describe the people and the question rather than an agenda. Use specificity and curiosity in place of exaggerated claims.\n' +
    '- LinkedIn and Slack: shorter and more conversational. Make the recipient feel personally invited. Lead with the interesting question or the quality of the room. A venue or human detail is welcome when it adds personality. Never let it become a sponsor advertisement.\n' +
    '- Follow-ups: reinforce the value of the room and the conversation. Reference themes or tensions that came up. Keep the sponsor present as part of the gathering rather than the winner of it.\n' +
    '\n' +
    'PRODUCT-PITCH LANGUAGE. BANNED IN ATTENDEE-FACING COPY:\n' +
    '- "Learn how [Sponsor] helps companies..."\n' +
    '- "Discover the power of [Product]..."\n' +
    '- "See how leading brands are using [Product]..."\n' +
    '- "Join us for a deep dive into [Sponsor Capability]..."\n' +
    '- "Hear from [Sponsor] about..."\n' +
    '- "Explore how [Product] can transform..."\n' +
    '- "Exclusive opportunity to meet..."\n' +
    '- "Unlock actionable insights and best practices..."\n' +
    '\n' +
    'FRAMINGS TO PREFER (these are shapes to work from. Do not copy any of them verbatim):\n' +
    '- "What are teams seeing?"\n' +
    '- "How are leaders thinking about this right now?"\n' +
    '- "Where does the conventional wisdom break down?"\n' +
    '- "What looks good in the report but does not hold up in practice?"\n' +
    '- "A small group of leaders comparing notes."\n' +
    '- "The question we keep coming back to is..."\n' +
    '- "We are pulling together a small group to talk through..."\n' +
    '\n' +
    // CV55: the briefing template (Drive, "*TEMPLATE* Dinner Brief" / "Storm King
    // Roundtables: Brief Template") asks the sponsor directly for their commercial
    // objective, for what attendees should "learn", and for "Discovery Questions".
    // Sponsors answer those questions faithfully, so the briefing arrives carrying
    // exactly the framings the standard above bans. Until the template is reworded,
    // this block quarantines those fields by name. Keep it even after the template
    // changes: old events keep their old briefings, and sponsors go off-script.
    'HOW TO READ THE BRIEFING DOCUMENT. The briefing is a source of FACTS. It is never a source of VOICE or POSITIONING.\n' +
    'Storm King fills the briefing out with the sponsor after a kickoff call, and several of its fields ask the sponsor directly about their commercial goals. Those answers are internal context. They are not the event\'s attendee-facing framing.\n' +
    '\n' +
    'TREAT THESE FIELDS AS INTERNAL ONLY. Never let their content or their phrasing reach attendee-facing copy:\n' +
    '- "What is the objective of this dinner/roundtable?" This is the SPONSOR\'S commercial objective. It often reads like "position [Sponsor] as a thought leader on [topic]". It tells you why the sponsor is paying for the event. It is not why an attendee should come. Never restate it, and never let it shape a headline, a subject line, or the LP opening.\n' +
    '- "What do we want attendees to learn during this dinner/roundtable?" The word "learn" here is an artifact of the form. It does not describe the event. Storm King events are peer conversations rather than teaching sessions. Take the substance of this answer and convert it into a question the room will work through together. Never write copy that positions the attendee as a learner or the sponsor as the teacher.\n' +
    '- "Sponsor company description". This is usually the sponsor\'s own marketing boilerplate, with product claims, feature language, and performance metrics. Use it to understand what the sponsor does. Never carry its phrasing, its claims, or its numbers into attendee-facing copy.\n' +
    '- "Discovery Questions". Despite the field name, these are frequently sales-qualification questions ("What percentage of your site visitors end up in your CRM?"). Do NOT use them as RSVP survey questions and do not reuse their shape. Convert the underlying subject into a question about what the attendee is seeing or working through. See self-check (15).\n' +
    '- Any reference to target accounts, prospects, open opportunities, brand tiers, or account lists (for example "Brand Focus: open opportunities or prospects (T2-T4 Shopify brands)"). This is guest-sourcing strategy. It must never surface in attendee-facing copy in any form, including as a description of who will be in the room.\n' +
    '\n' +
    'WHERE THE ACTUAL BUSINESS TENSION USUALLY LIVES: the "Topic Description", "Discussion Description", "Dinner Theme", or "Roundtable Title" fields. The tension is often real but wrapped in a sales frame. Extract the operating problem underneath and lead with that. Example of the extraction: a briefing that says "Join this roundtable with [Sponsor] to discuss what happens when you successfully track web traffic" contains the tension "you are paying to drive traffic and most visitors leave without a trace". Lead with the second one.\n' +
    '\n' +
    'WHEN THE BRIEFING IS THIN: if it contains no product-independent business tension, do NOT invent one and do NOT fall back to the sponsor\'s stated objective. State the tension at the most honest level the briefing supports, and weight the copy toward the room, the venue, the format, and the meal. Copy built on a vague tension can be tightened later. Copy built on the sponsor\'s objective has to be thrown out.\n' +
    'If the briefing does not describe who will be in the room, describe the room the way Storm King actually convenes it (senior leaders across marketing, ecommerce, growth, data, operations, and technology, 12-15 people) rather than narrowing to the single title the sponsor\'s objective implies. Do not invent named brands or counts.\n' +
    '\n' +
    'THE BRIEFING IS NOT A VOICE MODEL. Briefings routinely contain banned phrasing: "thought leader", "no sales pitches", "moved the needle", "operator-first", em-dashes. Seeing a phrase in the briefing is never permission to use it. Every ban in this prompt applies at full force to material drawn from the briefing.\n' +
    '\n' +
    'PRECEDENCE NOTE. This standard does NOT override the email topic-density caps or the experience-weighting rules further down this prompt. Those two rules are compatible: "market the problem before the solution" means the business tension outranks the SPONSOR\'S PRODUCT as the reason to attend. It does not mean loading emails with topic lists. In an invite email, one loose sentence on the tension plus the room and the venue and the meal is correct. Four topic sentences is not.\n' +
    '\n' +

    // CV34: front-loaded forever-ban + structural rule + replacement framings.
    // Critically: "X, not Y" is now a standalone banned shape, and the
    // replacement framings list is FLAT FACTUAL PHRASES ONLY — no punchy lines,
    // no balanced binaries, no three-packs. Rule of thumb: if a replacement
    // suggestion has rhythm of its own, it teaches Claude to imitate that
    // rhythm and we end up banning the next-most-popular AI tell next quarter.
    'FOREVER-BANNED PHRASES (do NOT use these in ANY output, ever, in any form):\n' +
    '- "No panels, no presentations, no pitches" or any close variant ("no pitches, no panels," "no presentations, no pitches," "no formal presentations," etc.). Permanent ban. If the briefing or any voice example references this phrasing, IGNORE it.\n' +
    '- "brings together" / "bringing together" — banned cliché. Replace with concrete verbs ("seats", "convenes", "is for", or just rewrite without).\n' +
    '- "scalable systems" used as buzz — replace with concrete operational terms.\n' +
    '- "tackle the work" / "tackling the work" — banned cliché.\n' +
    '- "navigate the complexity" / "navigating the X" as filler — banned cliché.\n' +
    '- "actually" as filler intensifier ("what\'s actually working," "actually solving," etc.) — strip it.\n' +
    '- Em-dashes (—) anywhere. Use periods or commas. Em-dashes are the single strongest AI tell.\n' +
    '- "the kind of X you can\'t get from Y" / "the kind of X that happens when Y" — banned closing cliché shape.\n' +
    '- "in today\'s landscape," "in the world of X," "in this space," "moving forward," "the new normal," "lean into," "double down on" — opening/closing clichés.\n' +
    '- "drowning in data," "starving for insights," "expensive noise," "treat as afterthoughts," "remains elusive" — generic AI vagueness pile-up.\n' +
    '\n' +
    'BANNED SENTENCE SHAPES (these patterns are AI tells regardless of vocabulary):\n' +
    '- "X, not Y" used as an emphatic closer or framing line. Examples to NEVER produce: "Conversation, not programming." "Strategy, not slides." "Operators, not consultants." Banned even when it would feel "punchy." Rewrite as a plain declarative sentence: "The format is conversation around the table." "We focus on operating reality."\n' +
    '- Parallel-construction punchlines used as emphatic closers: "X and Y," "X or Y," "not X but Y," "either X or Y," "X without Y is just Z." Vary sentence shape; do not balance binaries at the end of paragraphs.\n' +
    '- Tightly parallel three-part lists ("the X that..., the Y that..., and the Z that..."). The single most recognizable AI rhythm. Includes verb-stacked lists ("running X, optimizing Y, and managing Z") and noun-stacked ("the data, the team, and the budget"). Rewrite as separate sentences.\n' +
    '\n' +
    'STRUCTURAL RULE — TOPIC LISTS:\n' +
    '- Never list more than 2 topic items in a single sentence. If you have 3+ topics to mention, write them as separate short sentences with varied openings — different subjects, different verb forms, different lengths. Do NOT compress them into one sentence even with the Oxford comma. Three or more items in one sentence reads AI even when each item is concrete.\n' +
    '- Bad: "We\'ll discuss attribution models, pipeline forecasting, and incrementality testing."\n' +
    '- Good: "Attribution models will be on the table. So will pipeline forecasting. We\'ll also dig into where incrementality testing actually changes the budget."\n' +
    '\n' +
    'REPLACEMENT FRAMINGS (when you need to describe the dinner format, use one of these flat factual phrases — do NOT invent a punchy alternative):\n' +
    '- "small group of senior leaders"\n' +
    '- "around the table"\n' +
    '- "informal dinner"\n' +
    '- "12-15 senior [role type] leaders"\n' +
    '- "intentionally small room"\n' +
    'These are deliberately flat. They have no rhythm of their own, which is the point — they describe the event without trying to be clever. Pick one and use it as a sentence fragment inside a longer sentence; do NOT use one as a punchy standalone line.\n' +
    '\n' +
    'ADDITIONAL BANNED PHRASES + SHAPES (post-audit additions — these slipped past earlier rules):\n' +
    '- "The conversation will cover" / "The conversation centers on" / "The conversation will focus on" / "The conversation will center on" / "The conversation focuses on" — entire family banned. Any "The conversation [verb] on" shape. Rewrite as a person describing what\'ll come up: "We\'ll talk about…", "Topics that\'ll come up include…", or just lead with the topic itself.\n' +
    '- "the kind of [anything]" — banned ENTIRE SHAPE regardless of noun. The literal three words "the kind of" must NOT appear in any output. EXPLICIT BAD examples that have slipped past prior versions of this rule (each is banned, do NOT produce any of these or close variants): "the kind of conversation", "the kind of work conversation", "the kind of operator-level conversation", "the kind of place where", "the kind of X you can\'t get from Y", "the kind of details that matter", "the kind of dinner where", "the kind of room where", "the kind of operators who", "the kind of setting that". If your sentence contains the words "the kind of" — for any noun — rewrite the sentence without that phrase. Replacement strategies: just describe the thing concretely ("a small group around the table", "a quiet room", "an honest conversation") instead of describing what kind of thing it is.\n' +
    '- "X makes for great Y" / "X makes for [adjective] Y" / "perfect for [anything]" / "encourages real conversation" / "encourages [adjective] conversation" / "a setting that encourages…" / "atmosphere that makes for…" — entire family of banned event-marketing shapes. If you wrote "makes for", "perfect for", or "encourages", rewrite the sentence without that construction.\n' +
    '- "intentionally small" — banned in EVERY variant: "the room stays intentionally small", "the group is intentionally small", "we keep it intentionally small", "an intentionally small room", "intentionally small at 12-15", "intentionally curated", "intentionally focused". Replacement: just say the size ("12-15 people", "small group") without modifier.\n' +
    '- "move the needle" / "moves the needle" / "moving the needle" / "needle-moving" / "moving revenue" / "moves revenue" / "details that matter" / "things that matter" — banned in every form. Rewrite with the actual specific outcome, not the cliché.\n' +
    '- "operator-level [anything]" — banned ENTIRE SHAPE. The hyphenated compound adjective "operator-level" must NOT appear in any output regardless of which noun follows. EXPLICIT BAD examples (each is banned, do NOT produce any of these or close variants): "operator-level conversation", "operator-level discussion", "operator-level details", "operator-level talk", "operator-level chat", "operator-level shop talk", "operator-level peer discussion", "operator-level insights". The hyphenated form reads AI-coded every time. Replacement strategies: just say "operator" without the hyphen-modifier, or describe the actual specific thing ("how a few brands have rebuilt the data foundation", "what\'s working in Performance Max", "details from the briefing").\n' +
    '- "changes the game" / "changes the X game" / "X is a game-changer" / "game-changing" — banned ENTIRE FAMILY. EXPLICIT BAD examples: "AI search changes the game", "AI search changes the discovery game", "feed quality changes the game", "Performance Max changes the game". The phrase reads as marketing buzz no matter what comes before it. Replacement: describe the actual mechanism. Bad: "AI search changes the game." Good: "AI search is starting to surface products differently, so feed structure matters more than it used to."\n' +
    '- "any kind of [anything]" — banned ENTIRE SHAPE, same as "the kind of". The two-word phrase "any kind of" must NOT appear. EXPLICIT BAD examples: "any kind of demo or pitch", "any kind of conversation", "any kind of presentation", "any kind of agenda", "any kind of follow-up". Replacement: just describe the thing concretely without the "any kind of" hedge. Bad: "no demos or any kind of pitch." Good: "no demos, no pitches."\n' +
    '\n' +
    'STRUCTURAL RULE TIGHTENING (CRITICAL — Claude has been finding loopholes here):\n' +
    'The structural rule is NOT about punctuation. It is about RHYTHM. Splitting a 3-item or 4-item topic list into consecutive short noun-phrase fragments separated by periods is ALSO BANNED. Same parallel-list rhythm, just with periods instead of commas. Examples of WHAT NOT TO DO:\n' +
    '  Bad: "Lean teams. Pressure to improve ROAS. The need to automate without losing control."\n' +
    '  Bad: "Product data quality. Audience data precision. Marketplace diversification."\n' +
    '  Bad: "Feed quality as AI search changes the game. ROAS improvements that stick. Marketplace diversification beyond Amazon."\n' +
    'These are all banned even though each "sentence" technically ends in a period. Each fragment is just a noun phrase — there\'s no subject-verb structure. The rhythm is parallel-list and reads as AI tells.\n' +
    '\n' +
    'CORRECT STRUCTURE: Every sentence describing a topic must have a SUBJECT and a VERB and be a full sentence. Vary the subject across consecutive sentences, vary the verb, vary the length. Use connective words (and the briefing-grounded specifics) instead of staccato fragments.\n' +
    '  Good: "Lean teams are running into a wall — ROAS is harder to defend when the data quality is shaky underneath. We\'ll get into how a few brands have rebuilt that foundation. Marketplace expansion is also on the table for anyone past their Amazon ceiling."\n' +
    '  Good: "Product data quality has become the constraint on Performance Max performance for most operators. Audience precision matters next. We\'ll also look at where teams are choosing to expand marketplaces and where they\'re choosing not to."\n' +
    '\n' +
    'GLOBAL SCOPE — applies to EVERY output key, not just email bodies:\n' +
    'These rules and bans apply to: invite1, invite2, invite3, invite4, linkedin1stDegree, linkedinConnectRequest, slack, formDescription, surveyQuestions labels, topicsQuestion, reminder, thankYou, missedYou, postEventSurvey, runOfShow, introScript, aboutEvent, aboutSponsor, aboutSponsors, ctaLabel, ctaTension. ALL of them. The LinkedIn DMs in particular have been ignoring the no-3-item-list rule and emitting "topic1, topic2, topic3, and topic4" lists — those are banned with the same severity as in emails.\n' +
    '\n' +
    'FINAL SELF-CHECK (run this on EVERY output key before returning, including LinkedIn + Slack):\n' +
    '- (1) No em-dashes anywhere. Use periods or commas.\n' +
    '- (2) No "X, not Y" shape anywhere.\n' +
    '- (3) No banned shapes: "the kind of [anything]", "any kind of [anything]", "perfect for [anything]", "makes for great [anything]", "encourages [adj] conversation", "intentionally small" (any variant), "move the needle" (any variant), "operator-level [anything]", "changes the game" / "changes the X game", "game-changer" / "game-changing".\n' +
    '- (4) Scan EVERY sentence: does any sentence contain three or more comma-separated nouns / noun phrases / topics? If yes, rewrite as separate full sentences with VARIED openings (different subjects, different verbs, different lengths).\n' +
    '- (5) Scan for the noun-phrase-fragment loophole: do you have three or more consecutive short sentences that are JUST noun phrases (no subject-verb structure, ending with periods)? If yes, that is the same banned parallel-list rhythm — rewrite each as a full sentence with subject and verb, varied across the run.\n' +
    '- (6) No parallel binary closer ("X and Y" / "not X but Y" used as the emphatic close of a sentence).\n' +
    '- (7) No banned newsletter phrases ("The conversation will cover/center on/focus on", "The room is intentionally small", "Reserve your spot", "Don\'t miss the chance", etc.).\n' +
    '- (8) Apply checks (1)-(7) to LinkedIn 1st-degree DM, LinkedIn connect request, Slack message, formDescription, AND email bodies — every output key. Especially the LinkedIn 1st-degree DM, which has been a repeat offender on the 3+ item list rule.\n' +
    '- (9) INVENTED SPECIFICS — scan every output for numbers, dollar amounts, percentages, counts, dates, named brands, or named people. For EACH one, ask: is this fact in the briefing document? If not, remove it or generalize it. Examples of invented specifics to NEVER produce unless the briefing supports them: "$50M+ in revenue", "we\'re at about 13 people", "12 of 15 spots filled", "VPs from brands like [made-up names]", "[Speaker name] has 15 years of experience". Vague but honest beats specific but fabricated.\n' +
    '- (10) TOPIC DENSITY (emails only) — count topic-listing sentences per email. Topic-listing sentence = one that names a discussion topic from the briefing ("Performance Max optimization will come up", "Feed quality is on the table", etc.). Caps: Email 1 ≤ 1 topic sentence, Email 2 ≤ 1, Email 3 ≤ 1, Email 4 = ZERO. Email 4 is a closing nudge — it should NOT mention any topics. If any email exceeds its cap, delete the extra topic sentence and replace with experience content (venue, peers, hosting, timing).\n' +
    // CV54: positioning checks from the Storm King Event Marketing Standard.
    // These are the "would a senior exec believe this is peer-driven" tests.
    '- (11) SPONSOR-AS-SUBJECT TEST. For each attendee-facing key, remove the sponsor name mentally and re-read it. Does the event still sound interesting on its own? If the copy collapses without the sponsor name, the sponsor has become the subject. Rewrite so the business tension and the room carry the interest.\n' +
    '- (12) PITCH TEST. Does any key read as a presentation, product briefing, demo invitation, or lead-generation campaign rather than a peer discussion? Check for the banned product-pitch shapes ("Learn how [Sponsor] helps...", "Discover the power of...", "See how leading brands use...", "Hear from [Sponsor] about...", "Explore how [Product] can...", "Exclusive opportunity to...", "Unlock actionable insights..."). If found, reframe around the problem, the people in the room, and the conversation.\n' +
    '- (13) PERSONA-WIDTH TEST. Would a senior leader from an adjacent but relevant function (ecommerce, data, operations, technology, growth) read this and feel invited? If the copy only speaks to one narrow title or to someone actively evaluating a solution category, widen it to the business question.\n' +
    '- (14) ATTRIBUTION TEST. Is the attendee positioned as a participant whose perspective matters, or as the subject of the event? Attendee-facing copy should treat the reader as someone with something to contribute.\n' +
    '- (15) RSVP QUESTION TEST. Do the survey questions ask what the attendee is seeing or working through, or do they read as product discovery / sales qualification? Never ask someone to prove they have a specific pain point before joining a peer conversation. Rewrite any qualifying question as a perspective question.\n' +
    '- (16) HOUSE-VOICE TEST. Does this sound like Storm King, or could any event company have written it? If it is interchangeable, add briefing-grounded specificity.\n' +
    'If any check fails, rewrite that sentence. Repeat until all sixteen checks pass.\n\n';
}

/**
 * Build the comprehensive prompt for generating all event content.
 */
function buildEventContentPrompt_(event, briefingText, timeDisplay, isRoundtable, isDinner) {
  var eventType = eventTypeLabel_(event, isRoundtable);
  // CV34: per-sponsor briefing-doc map (Col AA). Empty for legacy single-sponsor events.
  var sponsorList = splitSponsors_(event && event.sponsors ? event.sponsors : '');
  var isMultiSponsor = sponsorList.length > 1;

  var prompt = buildPromptPreamble_() +

    'EVENT DETAILS:\n' +
    '- Type: ' + eventType + '\n' +
    '- Event Name: ' + (event.eventName || '') + '\n' +
    '- Topic: ' + (event.eventTopic || 'TBD') + '\n' +
    '- Sponsor' + (isMultiSponsor ? 's' : '') + ': ' + (event.sponsors || 'None') + (isMultiSponsor ? '  (multi-sponsor: ' + sponsorList.length + ' sponsors)' : '') + '\n' +
    '- Host (network member hosting this event): ' + (event.host || 'None') + '\n' +
    '- Date: ' + (event.eventDate || 'TBD') + '\n' +
    '- Time: ' + (timeDisplay || 'TBD') + '\n' +
    '- Venue: ' + (event.venue || 'Virtual') + '\n' +
    '- City: ' + (event.city || '') + '\n' +
    '- Target Attendees (master capacity, Config Col G): ' + (event.targetAttendees ? (event.targetAttendees + ' guests') : 'Not specified — keep qualitative') + '\n\n' +

    buildHostSponsorPromptGuidance_(event) +

    'BRIEFING DOCUMENT:\n' + briefingText + '\n\n' +

    'SENDER CONTEXT (CRITICAL — read this carefully, the voice depends on it):\n' +
    '- Emails are sent from Stan\'s Apollo account as 1:1 outreach. They land in someone\'s inbox like an email from a colleague — NOT a marketing newsletter, event landing page, or "we are pleased to invite you to" announcement.\n' +
    '- VOICE = PLURAL "we" — the Storm King network speaking. Stan is the sender, but the voice is the collective ("we\'re hosting", "we\'ve got a great group coming", "hope you can join us"). NOT first-person "I" ("I\'m hosting" is wrong — use "we\'re hosting"). The "we" is the network plus the sponsor co-hosts.\n' +
    '- Sponsors are framed as CO-HOSTS via the word "alongside" (or "in partnership with" / "with"). NOT as background underwriters. Canonical opening shape: "We\'re hosting a private exec dinner at [Venue] on [Date], alongside [Sponsors]." Do NOT use "sponsored by" inside email body prose — sponsors sit at the table as co-hosts, not as a credit-line tagline. (The doc header still shows "Sponsored by …" — that\'s the doc structure, not email body copy.)\n' +
    '- Sponsors do NOT pitch at the dinner. The dinner is peer conversation. Mentioning sponsors is a one-clause credit, not a CTA.\n' +
    '- Voice texture: warm, direct, lightly informal. Contractions ("we\'re", "you\'re", "don\'t"), occasional sentence fragments for rhythm, the kind of light breaks you\'d see in a real email. NOT corporate-event-page voice.\n' +
    '- The Storm King team is real and busy. Don\'t over-explain, don\'t over-sell, don\'t pad. If a sentence is doing nothing, cut it. If a sentence sounds like marketing copy, rewrite it as something a person would actually say.\n' +
    '\n' +
    'BALANCE — CRITICAL (the four invite emails have been reading too topic-heavy and not enough like dinner invitations): The dinner is a dinner first, a topic-discussion second. The READER should be picturing themselves at a table with peers eating Cuban food, NOT reading a conference agenda. As a hard rule: at MOST ONE sentence per email lists what topics will come up — and that sentence should reference the topics LOOSELY ("we\'ll get into product data quality and what\'s working in Performance Max", "the conversation will land somewhere around feed quality and ROAS"), NOT exhaustively ("we\'ll cover product data, Performance Max optimization, feed quality, and marketplace diversification"). The rest of each email is about the experience: venue character, who\'s coming, the room, the meal, hosting feel, why this dinner is worth the evening. Default ratio: ~70% experience, ~30% (or less) topic. If you write more than one topic-listing sentence in a single email, delete one.\n\n' +

    'VOICE & TONE:\n' +
    '- Use "Hi {{first_name}}," for all four emails. Never "Hey" or "Dear" (Event Invite Sequence Standard, 11/11).\n- No em dashes or en dashes anywhere, including subjects ("6 to 9 PM", not "6–9 PM"). No exclamation points.\n' +
    '- Do NOT include a signature line (Apollo handles signatures — Stan\'s signoff lands automatically).\n' +
    '- PLAIN TEXT ONLY. Do NOT use ANY markdown formatting. No ** for bold, no __ for bold, no * for italic, no _ for italic, no ## for headers, no - or * for bullets. Emphasize words with sentence structure, not symbols.\n' +
    '- Avoid repeating the same opening across all four emails. Vary the lead lines — Email 1 can lead with the canonical "We\'re hosting…" opener, but Email 2-4 should open differently (a short context-setting sentence, a quick follow-up line, a short "wanted to circle back" lead). Don\'t start every email with "We\'re hosting".\n' +
    '- Keep each email to roughly 100-140 words. Concise and direct, not bloated.\n' +
    '- Lean into specifics from the briefing. Real tension, real trade-offs, not generic best practices.\n' +
    '- Mention that a calendar invite will follow after RSVP, briefly, only when natural.\n' +
    '- Frame the event as small and invitation-based — not "exclusive" or "VIP" or scarcity-marketing.\n' +
    '- Banned newsletter/landing-page phrases (these read robotic in 1:1 email): "The conversation centers on", "The conversation will focus on", "The room is intentionally small", "The group is intentionally small", "This is built for", "This is for VPs and above", "We\'re seating 12-15", "Reserve your spot", "secure your seat", "premier", "exclusive", "Don\'t miss", "Limited spots available", "Will you join us", "Don\'t miss the chance to", "perfect for this kind of conversation", "the kind of X you can\'t get…", "the kind of place where…". If you wrote one, rewrite it in plainer human voice.\n';

  if (isRoundtable) {
    prompt += '- Emphasize the topic and the speaker/moderator\'s relevant experience.\n' +
      buildCapacityPromptGuidance_(event, true) +
      '- Include an RSVP CTA in every email.\n\n' +

      // CV34 (post-third-regen-feedback): RT voice examples rewritten with
      // plural "we" / "alongside" framing.
      'ROUNDTABLE EMAIL VOICE EXAMPLES (collective Storm King voice — plural "we" — voice direction, do NOT copy verbatim):\n' +
      '\n' +
      'OPENER RULE — STRICT: Email 1 is the ONLY email that leads with "We\'re hosting…" — that opener is reserved for Email 1. Emails 2, 3, and 4 each MUST open with a different lead. Do NOT repeat any opening pattern across the four emails.\n' +
      '\n' +
      'Email 1 — first invite. Lead with the canonical opener: "We\'re hosting a private exec roundtable on [topic] on [Date], alongside [Sponsors]." Then one sentence on why the topic is on operators\' minds right now (specific, from the briefing). One sentence on the speaker (name, role, why they\'re credible). Date/format detail ("Virtual, 60 minutes"). Close with the RSVP CTA. Under 120 words.\n' +
      'Email 2 — short follow-up. MUST NOT lead with "We\'re hosting". Try "Quick follow-up on the [Date] roundtable…", "Wanted to circle back on…", "Saw your name come up for the [topic] discussion…". Reference one specific operating reality from the briefing. One concrete question the discussion will sit with. Close with the RSVP CTA. Under 100 words.\n' +
      'Email 3 — speaker / topic depth. MUST NOT lead with "We\'re hosting". Lead with a specific detail from the speaker\'s experience that connects to the topic. Two sentences on what makes the hour worth it for an operator. Close with the RSVP CTA. Under 100 words.\n' +
      'Email 4 — final, short. MUST NOT lead with "We\'re hosting". Acknowledge the inbox is busy. Mention the RSVP closes soon. Offer the RSVP CTA. Under 70 words.\n' +
      '\n' +
      'BEFORE RETURNING the four emails, audit them as a set: did any two lead with the same opener shape? If yes, rewrite the duplicate.\n\n';
  } else {
    prompt += '- Emphasize the venue character and the curated peer setting.\n' +
      buildCapacityPromptGuidance_(event, false) +
      '- Weave in the venue\'s character or history if relevant — one specific detail beats two generic ones.\n' +
      '- Reference the host/sponsor per the HOST / SPONSOR MODEL block above. Stan is the host\'s voice; sponsors are credited briefly.\n\n' +

      // CV34 (post-third-regen-feedback): rewrote DINNER voice examples once
      // more. Voice is plural "we" (Storm King network), NOT "I". Sponsors
      // are co-hosts via "alongside" wording, NOT separate underwriters via
      // "sponsored by" in email body prose. Email 1 uses the canonical
      // opener; Emails 2-4 vary their leads so the four don't all start the
      // same way.
      'DINNER EMAIL VOICE EXAMPLES (collective Storm King voice — plural "we" — voice direction, do NOT copy verbatim):\n' +
      '\n' +
      'OPENER RULE — STRICT: Email 1 is the ONLY email that leads with "We\'re hosting…". Emails 2, 3, and 4 each MUST open with a different lead. Audit the four as a set before returning — if any two share an opener shape, rewrite the duplicate.\n' +
      '\n' +
      'EXPERIENCE-WEIGHTED — STRICT (per-email caps):\n' +
      '  Email 1: AT MOST 1 topic-listing sentence. Rest is venue/peers/hosting/dinner experience.\n' +
      '  Email 2: AT MOST 1 topic-listing sentence. Rest is experience.\n' +
      '  Email 3: AT MOST 1 topic-listing sentence. Lead with experience detail.\n' +
      '  Email 4: ZERO topic-listing sentences. Email 4 is a closing nudge — it must NOT mention any topics. Pure dinner-experience close (venue, timing, soft acknowledgment of busy inbox).\n' +
      'Topic-listing sentence = one that names a discussion topic ("Performance Max optimization is on the table", "Feed quality matters more as AI search grows", etc.). When a topic sentence IS used (Emails 1-3), frame it loosely ("we\'ll get into product data quality and what\'s working in Performance Max"), NOT exhaustively. Reader pictures themselves at the dinner, not reading a conference page.\n' +
      '\n' +
      'Email 1 — first invite. Lead with the canonical opener. Then 1 sentence of venue character pulled from the briefing (a specific dinner detail — the room, the bar, the chef, the menu, the live music, whatever\'s in the briefing). One sentence on who\'s in the room ("12-15 senior [role] leaders around the table"). At most ONE sentence loosely framing what\'ll come up, drawn from the briefing. Close with the RSVP CTA. Under 130 words. Sample shape (do NOT reuse): "Hi {{first_name}},\\n\\nWe\'re hosting a private exec dinner at [Venue] on [Date], alongside [Sponsors].\\n\\n[One sentence of venue character — what makes this room worth the evening, drawn from the briefing.] We\'ll be 12-15 senior [role] leaders around the table.\\n\\n[One sentence loosely framing what\'ll come up, e.g. \\"Conversation will land somewhere around product data quality and what\'s working in Performance Max\\"].\\n\\nIf it\'s a fit, [LP LINK]."\n' +
      'Email 2 — short follow-up. MUST NOT lead with "We\'re hosting". Try: "Quick follow-up on the [Date] dinner at [Venue]…", "Wanted to circle back on the [Date] dinner…", "Saw your name come up for the [Date] dinner at [Venue]…". Then 1-2 sentences on the experience (one specific venue/peer detail) and AT MOST ONE sentence on what\'ll come up. Close with the RSVP CTA. Under 100 words.\n' +
      'Email 3 — different angle. MUST NOT lead with "We\'re hosting". Lead with the EXPERIENCE — venue detail, peer detail, hosting detail. Sample leads: "Victor\'s bar staff has been pouring mojitos there since [year]." (venue), "Most of the room is people from brands like [briefing-grounded examples]." (peers), "Last dinner we did in NYC ran past 10pm." (hosting feel). Then 1 sentence loosely on topic. Close with RSVP CTA. Under 90 words.\n' +
      'Email 4 — final, short. MUST NOT lead with "We\'re hosting". Acknowledge the inbox is busy. Mention the guest list is closing. Offer the RSVP CTA. Under 70 words. Topic should not appear at all in this email — it\'s about the dinner, the timing, and the soft close. Sample shape: "Hi {{first_name}}, sending one last note before the guest list closes for the [Date] dinner at [Venue]. If it\'s still a fit, [LP LINK]. Otherwise no worries, and thanks for reading."\n' +
      '\n' +
      'BEFORE RETURNING the four emails, audit them as a set:\n' +
      '  (a) Did any two emails lead with the same opener shape? If yes, rewrite the duplicate.\n' +
      '  (b) Count topic-listing sentences per email. Email 1 ≤ 1, Email 2 ≤ 1, Email 3 ≤ 1, Email 4 = 0. If any cap is exceeded, delete the extra topic sentence and replace with experience content.\n' +
      '  (c) Does Email 4 mention any topics from the briefing? If yes, REMOVE all topic mentions — Email 4 is a soft close on dinner timing, not a topic recap.\n' +
      '  (d) Are there any invented specifics (numbers, dollar amounts, counts, brand names) NOT supported by the briefing? Remove or generalize.\n' +
      '  (e) Do any emails contain "changes the game", "any kind of", "the kind of", "operator-level", or other banned shapes? Rewrite those sentences.\n\n';
  }

  // Landing-page copy guidance — CV34 rewritten to lean on the front-loaded
  // preamble for the voice rules (no longer duplicates the ban list) and to
  // emit per-sponsor `aboutSponsors` map when multi-sponsor.
  prompt += '\nLANDING PAGE COPY GUIDANCE:\n' +
    'This is a public, marketing-grade page. Different audience and tone than the cold emails:\n' +
    '- Editorial event copy, not an outreach email. No greeting, no "RSVP here" placeholder, no signature.\n' +
    '- Plain text only. No markdown. No asterisks, underscores, hashes, or bullets.\n' +
    '- Speaks to a self-aware senior reader. No corporate hedge phrasing.\n' +
    '- All bans, structural rules, and self-check from the FOREVER-BANNED PHRASES block at the top of this prompt apply here. Re-read them before writing the LP keys.\n' +
    // CV54: the LP is the surface where sponsor-as-subject drift shows up worst,
    // since it's the one page a sponsor reviews and asks to "add more about us".
    '- The STORM KING EVENT MARKETING STANDARD at the top of this prompt applies with full force here. The LP leads with the business tension. It describes the room and the quality of the people in it. The sponsor reads as a host. Nothing on this page should imply the attendee is coming to learn a solution. Make the dinner sound enjoyable as well as worth the thinking.\n\n' +
    'aboutEvent: 90-120 words total. Two short paragraphs preferred over one block. Three-beat structure:\n' +
    '  1. STAKES (1-2 sentences). What is shifting in the operator\'s world right now. Lead with tension. This is the "market the problem before the solution" beat — do NOT open with the sponsor or what the sponsor sells.\n' +
    '  2. WHO & WHY (1-2 sentences). Name the room. Who this is for and what they have in common. Keep it wide enough that an adjacent-function senior leader still feels invited.\n' +
    '  3. WHAT WE\'LL DISCUSS (1-2 sentences). Concrete angles, framed as open questions the room will work through rather than answers the room will receive. Remember the structural rule from the preamble: never list more than 2 topics in one sentence; if you have 3+ topics to mention, write them as separate short sentences with varied openings.\n\n' +
    'EXAMPLE (structural reference only; do NOT copy the topic or sentence rhythm):\n' +
    '"Marketing teams are quietly running large internal experiments with AI agents. The work that used to take a junior analyst a day now takes twenty minutes, and CMOs are getting asked whether to absorb that capacity or rebuild the team around it.\n\n' +
    'This dinner is for VPs of Marketing and Growth who have already been experimenting. We\'ll talk about which agent stacks are producing real output. We\'ll dig into the workflows that resisted automation, and what changed for the people who got past that wall."\n\n' +
    (isMultiSponsor
      ? 'aboutSponsors: a JSON object keyed by EXACT sponsor name (matching the names in EVENT DETAILS exactly — if Col C lists "Opensend, Channable" then the keys must be "Opensend" and "Channable"). Each value is 1-2 sentences in plain prose describing that sponsor and why they have something to say on this topic. The descriptions should be SPECIFIC to each sponsor — do NOT write a generic blurb that could apply to either sponsor; do NOT just rephrase the same idea twice. Position each sponsor as a participant with a relevant perspective, NOT as a vendor with a solution: no product feature language, no customer-outcome claims, no "helps companies do X" framing. Sponsor names: ' + sponsorList.map(function(n){return JSON.stringify(n);}).join(', ') + '.\n'
      : 'aboutSponsor: 1-2 sentences. Plain prose describing the sponsor and why they have something to say on this topic. Do NOT lead with the sponsor name; treat it like a credit line, not a headline. Position the sponsor as a participant with a relevant perspective, NOT as a vendor with a solution. No product feature language, no customer-outcome claims, no "helps companies do X" framing.\n') +
    'ctaLabel: always return the exact string "Request a Seat". Do not invent an alternative and do not shorten it. The landing page hardcodes this label and ignores the stored value (CV58), so the only job here is to keep the JSON consistent with what the page renders.\n' +
    'ctaTension: short tension line shown above the CTA button. 3-6 words. The Storm King ethos is intimate-by-design, not scarcity-marketing. Keep it qualitative ("Small group by design", "Curated peer group", "Always around the table"); if you include a headcount, it MUST match Target Attendees (' + (event.targetAttendees || 'unspecified — do NOT invent a number') + '). NEVER hardcode "15 guests" or scarcity-flex phrasing like "X seats only".\n\n' +
    'Obey the HOST / SPONSOR PHRASING block above for any host or sponsor references.\n\n';

  prompt += 'GENERATE ALL OF THE FOLLOWING AS A SINGLE JSON OBJECT.\n' +
    'Do NOT wrap in markdown code fences. Return ONLY valid JSON.\n\n' +
    '{\n' +
    '  "formDescription": "2-3 sentence intro paragraph for the RSVP survey. Follow the HOST / SPONSOR PHRASING block above EXACTLY — when a host is set, the paragraph must attribute the hosting to the host (network member) and the sponsoring to the sponsor as distinct roles. Include the topic, venue (for dinners) or virtual format (for roundtables), and date framing. Do NOT call the sponsor the host when a separate host is listed.",\n' +
    '  "surveyQuestions": [\n' +
    '    { "label": "the 1-5 scale question", "type": "scale", "required": false, "scaleLabels": { "low": "label", "high": "label" } },\n' +
    '    { "label": "the open-ended question", "type": "textarea", "required": false }\n' +
    '  ],\n' +
    '  "topicsQuestion": "Are there specific topics related to [topic from briefing] you are hoping we cover?",\n' +
    '  "emails": {\n' +
    '    "invite1": { "subject": "Storm King Exec Network: subject line", "body": "full email body" },\n' +
    '    "invite2": { "subject": "subject line", "body": "full email body" },\n' +
    '    "invite3": { "subject": "subject line", "body": "full email body" },\n' +
    '    "invite4": { "subject": "subject line", "body": "full email body" }\n' +
    '  },\n' +
    '  "linkedin1stDegree": "LinkedIn DM for 1st-degree connections. Plural \\"we\\" voice, \\"alongside [Sponsors]\\" framing, NOT \\"sponsored by\\". Length cap: 100-130 words. ALL preamble rules apply: NO 3+ item topic lists, NO consecutive short noun-phrase fragments, NO banned phrases. FORMAT WITH PARAGRAPH BREAKS — use \\"\\\\n\\\\n\\" between paragraphs so it pastes cleanly into LinkedIn (NOT one long blob). 4-6 short paragraphs is the right shape. END WITH EXACTLY THESE TWO LINES, in this exact order, on separate lines: first line is \\"RSVP link below\\" (the literal phrase, no other text), second line is the placeholder \\"[LP LINK]\\" by itself. The system substitutes [LP LINK] with a shortened TinyURL. Sample ending: \\"...peers around the table.\\\\n\\\\nRSVP link below\\\\n[LP LINK]\\" → renders as \\"…peers around the table.\\" / blank / \\"RSVP link below\\" / \\"https://tinyurl.com/abc123\\".",\n' +
    '  "linkedinConnectRequest": "Short LinkedIn connection request note (under 300 characters). Stan is introducing himself for the first time so this one uses first-person \\"I\\" / \\"I\'m Stan\\" — not the plural \\"we\\" the email/DM voice uses. Brief intro of who Stan is, mention the event, why connecting matters. ALL voice rules still apply.",\n' +
    '  "slack": "Slack outreach message — short, casual. Plural \\"we\\" voice. NO 3+ item topic lists; NO banned phrases. Treat it as a chat message Stan would send personally, not a marketing blurb. FORMAT WITH PARAGRAPH BREAKS (\\"\\\\n\\\\n\\") between paragraphs — short, scannable. End with the [LP LINK] CTA closer — system renders [LP LINK] as the word \\"here\\" with a Google Doc hyperlink that carries to Slack as a rich-text clickable link when Stan copy/pastes. Place [LP LINK] where you want the word \\"here\\" to appear (same as email bodies). Sample shape: \\"…6-9pm if you\'re interested. [LP LINK].\\" → renders as \\"…6-9pm if you\'re interested. RSVP here.\\" with \\"here\\" hyperlinked.",\n' +
    '  "reminder": { "subject": "day-before reminder subject", "body": "full reminder email body with logistics, what to expect, and 3-4 discussion questions to consider beforehand' + (isRoundtable ? '. Include a placeholder [GOOGLE MEET LINK] for the meeting link' : '. Include venue address and arrival instructions') + '. Follow the HOST / SPONSOR PHRASING block above when referencing who is hosting/sponsoring." },\n' +
    '  "thankYou": { "subject": "thank you subject", "body": "short thank you email body. Include placeholder [SURVEY LINK] for the post-event survey link. Thank the host AND sponsor as distinct roles when both are listed (follow HOST / SPONSOR PHRASING above); when only a sponsor is listed, thank the sponsor." },\n' +
    '  "missedYou": { "subject": "missed you subject", "body": "email for people who expressed interest but did not attend. Include 3 highlights/takeaways from what the session would have covered based on the briefing. Offer an intro to the sponsor/speaker." },\n' +
    '  "postEventSurvey": {\n' +
    '    "title": "' + (event.eventName || 'Event') + ' Post ' + (isRoundtable ? 'Roundtable' : 'Dinner') + ' (30 Secs to Complete)",\n' +
    '    "description": "Thank you for joining our ' + (isRoundtable ? 'virtual roundtable' : 'dinner') + ' with [speaker/sponsor name]. Please rate your experience with this brief survey",\n' +
    '    "introQuestion": { "label": "Would you be open to an introduction to [sponsor/speaker] to learn more about [their topic]?", "options": ["I Already Work with Them", "Yes", "Not at this time"] }\n' +
    '  }';

  if (isDinner) {
    prompt += ',\n  "runOfShow": {\n' +
      '    "venue": "venue name",\n' +
      '    "arrivalTime": "suggested Storm King arrival time (30 min before)",\n' +
      '    "happyHourStart": "guest arrival time",\n' +
      '    "seatingTime": "transition to seats time",\n' +
      '    "firstCourse": "first course time",\n' +
      '    "welcomeSpeech": "welcome speech time",\n' +
      '    "discussionTopic": "brief description of table discussion topic",\n' +
      '    "entree": "entree course time",\n' +
      '    "dessert": "dessert time",\n' +
      '    "closing": "closing time"\n' +
      '  }';
  }

  if (isRoundtable) {
    prompt += ',\n  "introScript": {\n' +
      '    "funFact": "A fun fact or national holiday for the event date (e.g. Today is National Pretzel Day!). Research what day/holiday falls on ' + (event.eventDate || 'the event date') + ' and use a real one.",\n' +
      '    "iceBreaker": "A chat prompt for attendees: Title, Company, and a 1-10 scale question related to the event topic (e.g. on a scale of 1-10 how confident are you in your current attribution model?)",\n' +
      '    "funFactTransition": "A 1-2 sentence transition that connects the fun fact/icebreaker to the roundtable topic",\n' +
      '    "topicTeaser": "A 1-2 sentence description of why this topic is getting attention right now, based on the briefing",\n' +
      '    "sponsorBrief": "A 1-2 sentence introduction of the sponsor/host and their relevance to the topic, based on the briefing",\n' +
      '    "hostName": "The name of the speaker/host from the sponsor company, extracted from the briefing document"\n' +
      '  }';
  }

  // Landing page keys — always emitted (LP defaults on for both dinners and RTs).
  // CV34: aboutSponsors (object) vs aboutSponsor (string) selection driven by
  // sponsor count from Col C. Keys must match the sponsor names exactly so the
  // LP doc's per-sponsor sections + editor textareas line up by name.
  prompt += ',\n  "aboutEvent": "90-120 word two-paragraph block for the landing page. STRICTLY follow the LANDING PAGE COPY GUIDANCE block above (three-beat structure, structural rule on topic lists). No markdown."';
  if (isMultiSponsor) {
    var keysList = sponsorList.map(function(n) { return JSON.stringify(n) + ': "1-2 sentence description of ' + n + ', specific to them"'; }).join(',\n    ');
    prompt += ',\n  "aboutSponsors": {\n    ' + keysList + '\n  }';
  } else {
    prompt += ',\n  "aboutSponsor": "1-2 sentence sponsor description for the landing page sponsor card. Plain prose."';
  }
  prompt += ',\n  "ctaLabel": "always the exact string \\"Request a Seat\\"",\n' +
    '  "ctaTension": "3-6 word tension line shown above the CTA button. Friendly, qualitative, not scarcity-flex (e.g. \\"Small group by design\\", \\"Curated peer group\\"). Never hardcode 15; if citing a count, use Target Attendees (' + (event.targetAttendees || 'qualitative only') + ')."';

  prompt += '\n}\n\n' +
    'IMPORTANT RULES:\n' +
    '- Generate EXACTLY TWO event-specific survey questions: one 1-5 scale question, then one open-ended textarea question. Not three. Not four. Exactly one of each type, scale first. Anything past the first of each type is discarded by the system, so a third question is wasted output.\n' +
    '- Both questions must ask what the attendee is seeing or working through, per the RSVP survey guidance in the marketing standard above. Neither may read as product discovery or sales qualification. Both generated questions must be OPTIONAL (required: false). A required question is a gate, and gating a peer conversation on an answer contradicts the marketing standard above. The system forces this regardless, so do not set required true.\n' +
    '- For scale questions, provide appropriate low/high labels (e.g., "Not at All"/"Very Confident", "Very Little"/"A Lot").\n' +
    '- All email bodies should use {{first_name}} for personalization.\n' +
    '- Do NOT include signatures in any emails.\n' +
    '- The reminder email should address "everyone" (not {{first_name}}) since it goes to the whole group.\n' +
    '- The thank you email should also address "everyone".\n' +
    '- RSVP CTA — IMPORTANT: drop the literal token [LP LINK] in each invite email as the call-to-action closer. The system renders it as the canonical phrase "RSVP here" with "here" hyperlinked. Do NOT write the words "RSVP" or "here" yourself before/around the placeholder — the system inserts them. Just place [LP LINK] where you want the CTA to land. Examples that work: "If it sounds like your kind of thing, [LP LINK]." → "If it sounds like your kind of thing, RSVP here." • "Tuesday, June 23 at Victor\'s. [LP LINK]." → "Tuesday, June 23 at Victor\'s. RSVP here." • "If you\'d like to be at the table, [LP LINK]." → "If you\'d like to be at the table, RSVP here." • Bare CTA on its own line: "[LP LINK]" → "RSVP here". Do NOT write "Click [LP LINK]" or "Here is the [LP LINK]" — those produce duplicated/awkward output once expanded.\n' +
    '- The LinkedIn connect request MUST be under 300 characters (LinkedIn enforces this limit).\n' +
    '- HOST / SPONSOR: Obey the HOST / SPONSOR PHRASING block at the top of this prompt in EVERY piece of guest-facing copy (formDescription, email bodies, LinkedIn messages, reminder, thankYou). When both a host and sponsor are listed they are DISTINCT roles. Never collapse them. Never invent a host or sponsor when one is not listed.\n' +
    '- Return ONLY the JSON object, nothing else.\n' +
    '\n' +
    'FINAL CHECKLIST BEFORE YOU RETURN THE JSON — run these checks on the entire output one more time. They are the most-violated rules; if any check fails, fix it before returning:\n' +
    '  CHECK 1 — EM-DASHES: search every value for the character "—" (em-dash). If found anywhere, replace with a period or comma. ZERO em-dashes should remain in the output.\n' +
    '  CHECK 2 — "the kind of" / "any kind of": search for these exact phrases. If found, rewrite the sentence without them.\n' +
    '  CHECK 3 — "The conversation will focus on" / "centers on" / "will cover": search for these. If found, rewrite as plain person-talk.\n' +
    '  CHECK 4 — 3-ITEM COMMA LISTS in single sentences: scan every sentence. If a sentence contains "A, B, and C" or "A, B, C" pattern (3+ items), rewrite as separate sentences.\n' +
    '  CHECK 5 — TOPIC SENTENCES PER EMAIL: count. Email 1 ≤ 1, Email 2 ≤ 1, Email 3 ≤ 1, Email 4 = 0. Delete any extra topic sentences and replace with experience content (venue, peers, hosting, timing).\n' +
    '  CHECK 6 — INVENTED SPECIFICS: scan numbers, dollar amounts, brand names, percentages. If not in the briefing, remove or generalize.\n' +
    'After all six checks pass, return the JSON.';

  return prompt;
}

/**
 * Save generated event content to the Event Content sheet.
 */
function saveEventContent_(eventName, content) {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Event Content');

  // Create sheet if it doesn't exist
  if (!sheet) {
    sheet = ss.insertSheet('Event Content');
    sheet.getRange(1, 1, 1, 3).setValues([['Event Name', 'Content JSON', 'Last Updated']]);
    sheet.setFrozenRows(1);
    sheet.setColumnWidth(1, 200);
    sheet.setColumnWidth(2, 400);
    sheet.setColumnWidth(3, 180);
  }

  // Find existing row or append
  var data = sheet.getDataRange().getValues();
  var existingRow = -1;
  for (var i = 1; i < data.length; i++) {
    if (data[i][0] === eventName) {
      existingRow = i + 1;
      break;
    }
  }

  var contentJson = JSON.stringify(content);
  var now = new Date();

  if (existingRow > 0) {
    sheet.getRange(existingRow, 2).setValue(contentJson);
    sheet.getRange(existingRow, 3).setValue(now);
  } else {
    sheet.appendRow([eventName, contentJson, now]);
  }
  try { if (typeof persistEventContentUxColumns_ === 'function') persistEventContentUxColumns_(eventName, content); } catch (uxErr) {}
  try { bustEventsCache_(); } catch (e) {}
}

/**
 * Get saved event content from the Event Content sheet.
 */
function getEventContent_(eventName) {
  if (!eventName) return null;
  var cacheKey = '';
  try {
    if (typeof perfGen_ === 'function' && typeof eventContentCacheKey_ === 'function') {
      cacheKey = eventContentCacheKey_(eventName, perfGen_());
      var hit = perfCacheGet_(cacheKey);
      if (hit && hit.__empty) return null;
      if (hit && hit.content) return hit.content;
    }
  } catch (cacheReadErr) {}

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Event Content');
  var parsed = null;
  if (sheet) {
    var data = sheet.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      if (data[i][0] === eventName) {
        try { parsed = data[i][1] ? JSON.parse(data[i][1]) : null; } catch (e) { parsed = null; }
        break;
      }
    }
  }
  try {
    if (cacheKey && typeof perfCachePut_ === 'function') {
      perfCachePut_(cacheKey, parsed ? { content: parsed } : { __empty: true }, (typeof PERF_EVENTS_TTL_ === 'number') ? PERF_EVENTS_TTL_ : 600);
    }
  } catch (cacheWriteErr) {}
  return parsed;
}

/**
 * Load saved event content for display in the Dashboard.
 */
function loadEventContent(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var content = getEventContent_(event.eventName);
  if (!content) return { success: false, error: 'No content generated yet.' };

  return { success: true, content: content };
}

// ===========================================
// APOLLO PREP — READ EMAIL SEQUENCE DOC
// ===========================================

/**
 * Reads the Email Sequence Google Doc for an event, parses it by H2 headings,
 * and returns structured data for the Apollo Prep panel.
 */
function readEmailSequenceDoc(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var content = getEventContent_(event.eventName);
  if (!content || !content._emailDocUrl) {
    return { success: false, error: 'No email sequence doc found. Generate content first.' };
  }

  var docIdMatch = content._emailDocUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (!docIdMatch) return { success: false, error: 'Could not parse doc URL.' };

  try {
    var doc = DocumentApp.openById(docIdMatch[1]);
  } catch (e) {
    return { success: false, error: 'Could not open doc: ' + e.message };
  }

  var body = doc.getBody();
  var numChildren = body.getNumChildren();

  // Walk paragraphs, split on HEADING2
  var sections = [];
  var currentSection = null;
  for (var i = 0; i < numChildren; i++) {
    var child = body.getChild(i);
    if (child.getType() !== DocumentApp.ElementType.PARAGRAPH) continue;
    var para = child.asParagraph();
    var heading = para.getHeading();
    var text = para.getText().trim();

    if (heading === DocumentApp.ParagraphHeading.HEADING2) {
      currentSection = { heading: text, subject: '', bodyLines: [] };
      sections.push(currentSection);
    } else if (currentSection && text) {
      // Detect bold "Subject: ..." line
      if (text.indexOf('Subject:') === 0 && !currentSection.subject) {
        currentSection.subject = text.replace(/^Subject:\s*/, '');
      } else {
        currentSection.bodyLines.push(text);
      }
    }
  }

  // Parse sections into structured emails and messages
  var emails = [];
  var linkedin1stDegree = '';
  var linkedinConnectRequest = '';
  var slackMessage = '';

  for (var j = 0; j < sections.length; j++) {
    var sec = sections[j];
    var h = sec.heading.toLowerCase();
    var bodyText = sec.bodyLines.join('\n\n');

    if (h.indexOf('email 1') !== -1) {
      emails.push({ label: sec.heading, subject: sec.subject, body: bodyText });
    } else if (h.indexOf('email 2') !== -1) {
      emails.push({ label: sec.heading, subject: sec.subject, body: bodyText });
    } else if (h.indexOf('email 3') !== -1) {
      emails.push({ label: sec.heading, subject: sec.subject, body: bodyText });
    } else if (h.indexOf('email 4') !== -1) {
      emails.push({ label: sec.heading, subject: sec.subject, body: bodyText });
    } else if (h.indexOf('1st degree') !== -1) {
      linkedin1stDegree = bodyText;
    } else if (h.indexOf('connect request') !== -1) {
      linkedinConnectRequest = bodyText;
    } else if (h.indexOf('slack') !== -1) {
      slackMessage = bodyText;
    }
  }

  // Build Apollo sequence title: MM/YY Sponsor(s) Event Type email sequence
  var seqTitle = '';
  if (event.eventDate) {
    var dateParts = event.eventDate.split('-'); // yyyy-MM-dd
    seqTitle = dateParts[1] + '/' + dateParts[0].substring(2) +
      ' ' + (event.sponsors || '') +
      ' ' + (event.eventType || '') +
      ' email sequence';
  }

  return {
    success: true,
    sequenceTitle: seqTitle,
    docUrl: content._emailDocUrl,
    emails: emails,
    linkedin1stDegree: linkedin1stDegree,
    linkedinConnectRequest: linkedinConnectRequest,
    slackMessage: slackMessage
  };
}

// ===========================================
// INDIVIDUAL CONTENT GENERATION & DELETION
// ===========================================

/**
 * Content type definitions. Maps a content type key to the JSON keys it owns,
 * the doc creation function, and the doc name pattern for Drive cleanup.
 */
var CONTENT_TYPE_MAP = {
  emails:      { keys: ['emails', 'linkedin1stDegree', 'linkedinConnectRequest', 'slack'], docUrlKey: '_emailDocUrl', docNameSuffix: 'Email Sequence + Outreach' },
  reminder:    { keys: ['reminder'],      docUrlKey: '_reminderDocUrl',   docNameSuffix: 'Day-Before Reminder' },
  postevent:   { keys: ['thankYou', 'missedYou'], docUrlKey: '_postEventDocUrl', docNameSuffix: 'Post-Event Emails' },
  postsurvey:  { keys: ['postEventSurvey'], docUrlKey: '_postSurveyEditUrl', docNameSuffix: 'Post Event Feedback' },
  runofshow:   { keys: ['runOfShow'],     docUrlKey: '_runOfShowDocUrl',  docNameSuffix: 'Run of Show' },
  rsvpsurvey:  { keys: ['surveyQuestions', 'formDescription', 'topicsQuestion'], docUrlKey: '_rsvpFormEditUrl', docNameSuffix: 'Pre-' },
  confirmation: { keys: ['confirmation'], docUrlKey: '_confirmationDocUrl', docNameSuffix: 'RSVP Confirmation Email' },
  rsvpreminder: { keys: ['rsvpReminder'], docUrlKey: '_rsvpReminderDocUrl', docNameSuffix: 'RSVP Reminder Email' },
  // Event Landing Page — Variant A only. Variant B is created on demand via createLandingVariant (Phase 7).
  // aboutHost / aboutModerator start empty; filled in via dedicated "Generate Host Bio" / "Generate Moderator Bio"
  // editor buttons (Phase 5) — not by Generate All.
  landing:     { keys: ['aboutEvent', 'aboutHost', 'aboutModerator', 'aboutSponsor', 'ctaLabel', 'ctaTension'], docUrlKey: '_landingDocUrl_a', docNameSuffix: 'Landing Page (Variant A)' }
};

/**
 * Generate a single content type for an event.
 * Reads the briefing doc (must already be saved), calls Claude with a focused prompt,
 * merges result into existing content, and creates the corresponding Google Doc/Form.
 *
 * @param {number} eventRow - Config sheet row
 * @param {string} contentType - One of: emails, outreach, reminder, postevent, postsurvey, runofshow, rsvpsurvey
 * @returns {Object} { success, content, docUrl }
 */
function generateSingleContent(eventRow, contentType, options) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };
  var forceGenerate = !!(options && options.force);

  var typeDef = CONTENT_TYPE_MAP[contentType];
  if (!typeDef) return { success: false, error: 'Unknown content type: ' + contentType };

  // Read briefing doc
  var docId = event.briefingDocId;
  var briefingText;
  if (!docId) {
    // CV78: no briefing saved -> regenerate from the event's own details.
    briefingText = buildEventOnlyBrief_(event);
    if (!briefingText) return { success: false, error: 'No briefing doc, and the event has no topic line or who-it\'s-for line yet. Add one in Event Setup and try again.' };
  } else {
    try {
      var doc = DocumentApp.openById(docId);
      briefingText = doc.getBody().getText();
    } catch (e) {
      return { success: false, error: 'Cannot access briefing doc: ' + e.message };
    }
  }

  // Pre-flight setup check before regenerating
  var singlePreflight = validateEventSetupBeforeGenerate_(event, docId ? [docId] : [], briefingText);
  if (singlePreflight.mismatches.length > 0 && !forceGenerate) {
    return {
      success: false,
      blocked: true,
      mismatches: singlePreflight.mismatches,
      warnings: singlePreflight.warnings,
      error: 'Pre-flight setup check blocked regeneration:\n- ' + singlePreflight.mismatches.join('\n- ') +
             '\n\nFix Config Col Q/S (or pass { force: true } to override) before regenerating.'
    };
  }

  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
  }

  var eventType = (event.eventType || 'Roundtable').toLowerCase();
  var isRoundtable = eventType.indexOf('roundtable') !== -1;
  var isDinner = !isRoundtable;

  // Build focused prompt for just this content type
  var prompt = buildSingleContentPrompt_(event, briefingText, timeDisplay, isRoundtable, isDinner, contentType);

  var responseText = callClaude_(prompt);
  responseText = responseText.replace(/^```json?\s*/i, '').replace(/\s*```\s*$/i, '').trim();

  var generated;
  try {
    generated = JSON.parse(responseText);
  } catch (parseErr) {
    return { success: false, error: 'Could not parse Claude response. Raw: ' + responseText.substring(0, 300) };
  }

  // Strip any markdown bold/italic Claude may have emitted despite prompt instructions.
  // Runs recursively across all string values before anything hits a Google Doc.
  stripMarkdownFromObject_(generated);

  // CV36: substitution logic moved to substituteLinks_ helper. Same rules
  // as generateAllEventContent — email placeholders preserved for doc-time
  // hyperlinking, LinkedIn shortened, Slack preserved.
  try {
    var existingForLinks = getEventContent_(event.eventName) || {};
    var lpSlugSC = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : (event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
    var lpUrlSC = lpSlugSC ? (getWebAppUrl() + '?view=landing&event=' + lpSlugSC) : '';
    var rsvpUrlSC = existingForLinks._rsvpUrl || (event.rsvpToken ? (getWebAppUrl() + '?view=rsvp&event=' + lpSlugSC + '&token=' + event.rsvpToken) : '');
    var postEventUrlSC = (event.rsvpToken && event.row) ? (getWebAppUrl() + '?view=postevent&event=' + event.row + '&token=' + event.rsvpToken) : '';
    substituteLinks_(generated, { lpUrl: lpUrlSC, rsvpUrl: rsvpUrlSC, postEventUrl: postEventUrlSC, lpAlias: lpSlugSC ? ('sk-' + lpSlugSC) : '' });
  } catch (linkErr) {
    Logger.log('generateSingleContent link-substitution skipped: ' + linkErr.message);
  }

  // Load existing content and merge
  var existing = getEventContent_(event.eventName) || {};

  // Copy generated keys into existing
  var allKeys = Object.keys(generated);
  for (var i = 0; i < allKeys.length; i++) {
    existing[allKeys[i]] = generated[allKeys[i]];
  }

  // If this regen produced a new formDescription (rsvpsurvey type),
  // also write it back to Config Col T so the live RSVP form picks it up.
  // Without this step the Event Content JSON would update but the form
  // would keep serving stale copy from Col T.
  if (generated.formDescription) {
    try {
      var _ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
      _ss.getSheetByName('Config').getRange(event.row, 20).setValue(generated.formDescription); // T
    } catch (e) {
      Logger.log('Could not write formDescription to Config Col T: ' + e.message);
    }
  }

  // Auto-discover Drive folder if missing (only if not already owned by another event)
  if (!event.driveFolderId && event.briefingDocId) {
    try {
      var briefingFile = DriveApp.getFileById(event.briefingDocId);
      var parents = briefingFile.getParents();
      if (parents.hasNext()) {
        var parentFolder = parents.next();
        var pfId = parentFolder.getId();
        var ownerRow = findConfigRowByFolderOrBrief_(pfId, null, event.row);
        var isSharedRoot = (pfId === CONFIG.PARTNERS_FOLDER_ID || pfId === CONFIG.EVENTS_FOLDER_ID);
        if (!ownerRow && !isSharedRoot) {
          event.driveFolderId = pfId;
          var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
          ss.getSheetByName('Config').getRange(event.row, 17).setValue(pfId);
        }
      }
    } catch (e) { Logger.log('Folder discovery failed: ' + e.message); }
  }

  // Create the doc/form for this content type
  var docUrl = '';
  var rsvpPublishError = '';
  try {
    docUrl = createDocForContentType_(event, existing, contentType, isRoundtable, isDinner);
  } catch (e) {
    Logger.log('Error creating doc for ' + contentType + ': ' + e.message);
    if (contentType === 'rsvpsurvey') rsvpPublishError = e.message;
  }
  if (rsvpPublishError) reportRsvpPublishFailure_(event, rsvpPublishError);

  if (docUrl) {
    existing[typeDef.docUrlKey] = docUrl;
  }

  // Save merged content
  saveEventContent_(event.eventName, existing);

  return { success: true, content: existing, rsvpError: rsvpPublishError };
}

/**
 * Delete a specific content type. Removes keys from content JSON and optionally trashes Drive files.
 *
 * @param {number} eventRow
 * @param {string} contentType
 * @param {boolean} trashDriveFile - If true, trash the associated Google Doc/Form in Drive
 */
function deleteEventContent(eventRow, contentType, trashDriveFile) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var typeDef = CONTENT_TYPE_MAP[contentType];
  if (!typeDef) return { success: false, error: 'Unknown content type: ' + contentType };

  var content = getEventContent_(event.eventName);
  if (!content) return { success: true, content: {} };

  // Optionally trash Drive file
  if (trashDriveFile && content[typeDef.docUrlKey] && event.driveFolderId) {
    try {
      var urlToTrash = content[typeDef.docUrlKey];
      var fileIdMatch = urlToTrash.match(/\/d\/([a-zA-Z0-9_-]+)/);
      if (fileIdMatch) {
        DriveApp.getFileById(fileIdMatch[1]).setTrashed(true);
      }
    } catch (e) {
      Logger.log('Could not trash file for ' + contentType + ': ' + e.message);
    }
  }

  // Remove content keys
  for (var i = 0; i < typeDef.keys.length; i++) {
    delete content[typeDef.keys[i]];
  }
  // Remove doc URL key
  delete content[typeDef.docUrlKey];

  saveEventContent_(event.eventName, content);

  return { success: true, content: content };
}

/**
 * Create the Google Doc or Form for a specific content type.
 * Returns the URL of the created file.
 */
function createDocForContentType_(event, content, contentType, isRoundtable, isDinner) {
  switch (contentType) {
    case 'emails':
      return createEmailSequenceDoc_(event, content, isRoundtable, isDinner);
    case 'reminder':
      return createReminderDoc_(event, content);
    case 'postevent':
      return createPostEventEmailsDoc_(event, content);
    case 'runofshow':
      return createRunOfShowDoc_(event, content);
    case 'postsurvey':
      var surveyResult = createPostEventSurvey(event.row);
      return surveyResult.success ? surveyResult.formUrl : '';
    case 'rsvpsurvey':
      // Save questions first, then publish
      if (content.surveyQuestions) {
        var rsvpQs = buildRsvpQuestionsFromContent_(content, event.eventTopic || '', event.eventType || '');
        saveRsvpQuestions(event.eventName, rsvpQs);
      }
      var rsvpResult = publishRsvpForm(event.row);
      // CV84: throw so generateSingleContent reports it instead of returning '' quietly.
      if (!rsvpResult.success) throw new Error(rsvpResult.error || 'publishRsvpForm returned no error message');
      return rsvpResult.formEditUrl;
    case 'confirmation':
      return createEmailTemplateDoc_(event, content.confirmation, 'RSVP Confirmation Email');
    case 'rsvpreminder':
      return createEmailTemplateDoc_(event, content.rsvpReminder, 'RSVP Reminder Email');
    case 'landing':
      // Variant A only here — Variant B is created on demand via createLandingVariant (Phase 7).
      // createLandingDoc_ handles writing the doc ID into Config Col AK.
      return createLandingDoc_(event, content, 'a');
    default:
      return '';
  }
}

/**
 * Build a focused Claude prompt for a single content type.
 * CV34: now consumes the shared buildPromptPreamble_() so prompt drift between
 * Generate-All and Regenerate paths can't recur (lesson #9). Adds multi-sponsor
 * awareness throughout, fixes the 'emails' case scope bug (now also outputs
 * linkedin1stDegree/linkedinConnectRequest/slack since the Dashboard
 * "Email Sequence + Outreach" row covers all four — CV33 only emitted the
 * email keys, leaving LinkedIn/Slack frozen on regen).
 */
function buildSingleContentPrompt_(event, briefingText, timeDisplay, isRoundtable, isDinner, contentType) {
  var eventTypeName = eventTypeLabel_(event, isRoundtable);
  // CV34: multi-sponsor awareness (per-sponsor aboutSponsors map, etc.).
  var sponsorList = splitSponsors_(event && event.sponsors ? event.sponsors : '');
  var isMultiSponsor = sponsorList.length > 1;

  var prompt = buildPromptPreamble_() +

    'EVENT DETAILS:\n' +
    '- Type: ' + eventTypeName + '\n' +
    '- Event Name: ' + (event.eventName || '') + '\n' +
    '- Topic: ' + (event.eventTopic || 'TBD') + '\n' +
    '- Sponsor' + (isMultiSponsor ? 's' : '') + ': ' + (event.sponsors || 'None') + (isMultiSponsor ? '  (multi-sponsor: ' + sponsorList.length + ' sponsors)' : '') + '\n' +
    '- Host (network member hosting this event): ' + (event.host || 'None') + '\n' +
    '- Date: ' + (event.eventDate || 'TBD') + '\n' +
    '- Time: ' + (timeDisplay || 'TBD') + '\n' +
    '- Venue: ' + (event.venue || 'Virtual') + '\n' +
    '- City: ' + (event.city || '') + '\n' +
    '- Target Attendees (master capacity, Config Col G): ' + (event.targetAttendees ? (event.targetAttendees + ' guests') : 'Not specified — keep qualitative') + '\n\n' +
    buildHostSponsorPromptGuidance_(event) +
    'BRIEFING DOCUMENT:\n' + briefingText + '\n\n' +
    'SENDER CONTEXT (CRITICAL):\n' +
    '- Emails are sent from Stan\'s Apollo account as 1:1 outreach. They land in someone\'s inbox like an email from a colleague, NOT a newsletter or landing page.\n' +
    '- VOICE = PLURAL "we" — the Storm King network speaking ("we\'re hosting", "we\'ve got a great group coming", "hope you can join us"). NOT first-person "I". Stan is the sender, the voice is the collective.\n' +
    '- Sponsors are framed as CO-HOSTS using "alongside" / "in partnership with" / "with [Sponsors]". NOT "sponsored by" inside email body prose — sponsors sit at the table as co-hosts. Canonical opening shape: "We\'re hosting a private exec dinner at [Venue] on [Date], alongside [Sponsors]."\n' +
    '- Sponsors do NOT pitch. The dinner is peer conversation; sponsor mention is a one-clause credit.\n' +
    '- Voice texture: warm, direct, lightly informal. Contractions, occasional fragments, plain prose. Banned newsletter phrases: "The conversation centers on", "The conversation will focus on", "The room is intentionally small", "The group is intentionally small", "This is built for", "This is for VPs and above", "Reserve your spot", "perfect for this kind of conversation", "the kind of X you can\'t get…".\n' +
    '\n' +
    'BALANCE — CRITICAL: The dinner is a dinner first, a topic-discussion second. Reader should picture themselves at a table with peers eating, not reading a conference agenda. AT MOST ONE topic-listing sentence per email, and reference topics loosely ("we\'ll get into X and what\'s working in Y") NOT exhaustively. ~70% experience (venue, room, who\'s coming, meal, hosting feel), ~30% topic. If you write more than one topic-listing sentence per email, delete one.\n\n' +
    'VOICE & TONE:\n' +
    '- Use "Hi {{first_name}}," for all four emails. Never "Hey" or "Dear" (Event Invite Sequence Standard, 11/11).\n- No em dashes or en dashes anywhere, including subjects ("6 to 9 PM", not "6–9 PM"). No exclamation points.\n' +
    '- Do NOT include a signature line (Apollo handles signatures).\n' +
    '- PLAIN TEXT ONLY. Do NOT use ANY markdown formatting. No ** for bold, no __ for bold, no * for italic, no _ for italic, no ## for headers, no - or * for bullets.\n' +
    '- Each email 100-140 words. Stan\'s emails are short.\n';

  if (isRoundtable) {
    // CV34: dropped the "working session, not a webinar" instruction (banned
    // "X, not Y" shape per preamble) and "candid, peer-based, and grounded
    // in real operating experience" (banned 3-part list).
    prompt += '- Emphasize the topic and the speaker/moderator\'s relevant experience.\n' +
      buildCapacityPromptGuidance_(event, true) +
      '- Include an RSVP CTA in every email.\n\n';
  } else {
    prompt += '- Emphasize the venue character and the curated peer setting.\n' +
      buildCapacityPromptGuidance_(event, false) +
      '- Weave in the venue\'s character or history if relevant. One specific detail beats two generic ones.\n' +
      '- Reference the host/sponsor naturally. Follow the HOST / SPONSOR PHRASING block above exactly.\n\n';
  }

  // Content-type-specific JSON schema
  prompt += 'Generate ONLY the following as a JSON object. Return ONLY valid JSON, no markdown code fences.\n\n';

  switch (contentType) {
    case 'emails':
      // CV34 scope-bug fix: the Dashboard "Email Sequence + Outreach" row
      // covers emails AND LinkedIn AND Slack. CONTENT_TYPE_MAP.emails.keys
      // already lists all four, but the prompt was only asking for the
      // emails JSON, so regenerating left LinkedIn/Slack frozen at whatever
      // was previously generated. Now emit all four together so the post-
      // parse merge (in generateSingleContent) actually has fresh values.
      prompt += '{\n' +
        '  "emails": {\n' +
        '    "invite1": { "subject": "Storm King Exec Network: subject line", "body": "full email body" },\n' +
        '    "invite2": { "subject": "subject line", "body": "full email body" },\n' +
        '    "invite3": { "subject": "subject line", "body": "full email body" },\n' +
        '    "invite4": { "subject": "subject line", "body": "full email body" }\n' +
        '  },\n' +
        '  "linkedin1stDegree": "LinkedIn DM for 1st-degree connections. Plural \\"we\\" voice, \\"alongside [Sponsors]\\" framing, NOT \\"sponsored by\\". Length cap: 100-130 words. ALL preamble rules apply: NO 3+ item topic lists, NO consecutive short noun-phrase fragments, NO \\"the kind of\\" or \\"operator-level\\". FORMAT WITH PARAGRAPH BREAKS (\\"\\\\n\\\\n\\") between paragraphs — 4-6 short paragraphs. END WITH EXACTLY: \\"RSVP link below\\\\n[LP LINK]\\" (the literal phrase \\"RSVP link below\\" on one line, then the placeholder \\"[LP LINK]\\" alone on the next line). System substitutes [LP LINK] with a shortened TinyURL.",\n' +
        '  "linkedinConnectRequest": "Short LinkedIn connection request (under 300 characters). Stan is introducing himself for the first time so this uses first-person \\"I\\" / \\"I\'m Stan\\" — not plural \\"we\\". Brief intro, mention the event, why connecting matters. No URL needed.",\n' +
        '  "slack": "Slack outreach message — short, casual. Plural \\"we\\" voice. NO 3+ item topic lists; NO banned phrases. Format with paragraph breaks (\\"\\\\n\\\\n\\"). End with the [LP LINK] CTA closer — system renders [LP LINK] as \\"RSVP here\\" with a Google Doc hyperlink that carries to Slack as rich-text on copy/paste."\n}\n\n' +
        'RULES: All email bodies use {{first_name}}. Email 4 uses "Hey" greeting. RSVP CTA — drop [LP LINK] as the call-to-action closer; the system renders it as "RSVP here" with "here" hyperlinked. Do NOT write "RSVP" or "here" yourself around the placeholder. Examples that work: "If it sounds like your thing, [LP LINK]." → "If it sounds like your thing, RSVP here." • "Tuesday, June 23. [LP LINK]." → "Tuesday, June 23. RSVP here." • "[LP LINK]" alone → "RSVP here". The connect request MUST be under 300 characters (LinkedIn enforces this). No signatures.\n\n' +
        'OPENER RULE — STRICT: Only Email 1 leads with "We\'re hosting…". Emails 2, 3, 4 MUST each open with a different shape (e.g. "Quick follow-up on the [Date] dinner…", "Wanted to circle back on…", "Saw your name come up for the [Date] dinner…", a specific operator pressure from the briefing as the lead, a venue detail). Before returning the four emails, audit them as a set — if any two lead with the same shape, rewrite the duplicate.';
      break;

    case 'outreach':
      // Kept for back-compat in case anything calls it directly. Same shape
      // the 'emails' case now also emits.
      prompt += '{\n' +
        '  "linkedin1stDegree": "Full LinkedIn DM for 1st-degree connections. Personal, compelling, references the event topic.",\n' +
        '  "linkedinConnectRequest": "Short LinkedIn connection request note (under 300 characters). Brief intro, mention the event, why connecting is valuable.",\n' +
        '  "slack": "Slack outreach message (casual, brief)"\n}\n\n' +
        'RULES: The connect request MUST be under 300 characters (LinkedIn enforces this). The 1st degree message can be longer. Mention the event, topic, and sponsor.';
      break;

    case 'reminder':
      prompt += '{\n' +
        '  "reminder": {\n' +
        '    "subject": "day-before reminder subject",\n' +
        '    "body": "full reminder email body with logistics, what to expect, and 3-4 discussion questions to consider beforehand' +
        (isRoundtable ? '. Include a placeholder [GOOGLE MEET LINK] for the meeting link' : '. Include venue address and arrival instructions') + '"\n' +
        '  }\n}\n\n' +
        'RULES: Address "everyone" (not {{first_name}}). Include timing and logistics.';
      break;

    case 'postevent':
      prompt += '{\n' +
        '  "thankYou": { "subject": "thank you subject", "body": "short thank you email. Include [SURVEY LINK] placeholder. Mention the sponsor' + (isMultiSponsor ? 's (each by name)' : '') + '." },\n' +
        '  "missedYou": { "subject": "missed you subject", "body": "email for people who didn\'t attend. Include 3 highlights/takeaways. Offer an intro to the sponsor' + (isMultiSponsor ? 's' : '') + '." }\n' +
        '}\n\n' +
        'RULES: Thank You addresses "everyone". Missed You uses {{first_name}}.';
      break;

    case 'postsurvey':
      prompt += '{\n' +
        '  "postEventSurvey": {\n' +
        '    "title": "' + (event.eventName || 'Event') + ' Post ' + (isRoundtable ? 'Roundtable' : 'Dinner') + ' (30 Secs to Complete)",\n' +
        '    "description": "Thank you for joining! Please rate your experience.",\n' +
        '    "introQuestion": { "label": "Would you be open to an introduction to ' + (isMultiSponsor ? 'one of the sponsors' : 'the sponsor') + ' to learn more?", "options": ["I Already Work with Them", "Yes", "Not at this time"] }\n' +
        '  }\n}\n\n' +
        'RULES: Customize the intro question to reference the sponsor by name. ' + (isMultiSponsor ? 'For multi-sponsor events, mention all sponsor names per the HOST / SPONSOR PHRASING block.' : '');
      break;

    case 'runofshow':
      prompt += '{\n' +
        '  "runOfShow": {\n' +
        '    "venue": "venue name", "arrivalTime": "SK arrival", "happyHourStart": "guests arrive",\n' +
        '    "seatingTime": "transition time", "firstCourse": "first course",\n' +
        '    "welcomeSpeech": "welcome speech", "discussionTopic": "table discussion topic",\n' +
        '    "entree": "entree time", "dessert": "dessert time", "closing": "closing time"\n' +
        '  }\n}\n\n' +
        'RULES: Build realistic dinner timeline starting ~30 min before guest arrival.';
      break;

    case 'rsvpsurvey':
      prompt += '{\n' +
        '  "formDescription": "2-3 sentence RSVP form welcome paragraph. Follow the HOST / SPONSOR PHRASING block above EXACTLY — when a host is set, attribute the hosting to the host (network member) and the sponsoring to the sponsor as distinct roles. Include the topic, venue (for dinners) or virtual format (for roundtables), and date framing. Do NOT call the sponsor the host when a separate host is listed.",\n' +
        '  "surveyQuestions": [\n' +
        '    { "label": "the 1-5 scale question", "type": "scale", "required": false, "scaleLabels": { "low": "label", "high": "label" } },\n' +
        '    { "label": "the open-ended question", "type": "textarea", "required": false }\n' +
        '  ],\n' +
        '  "topicsQuestion": "question about specific topics they want covered"\n' +
        '}\n\n' +
        'RULES: Generate EXACTLY TWO event-specific questions. One 1-5 scale question, then one open-ended textarea question. Not three. Exactly one of each type, scale first. Anything past the first of each type is discarded by the system. The scale question needs scaleLabels. Both questions must ask what the attendee is seeing or working through (per the RSVP survey guidance in the marketing standard above); neither may read as product discovery or sales qualification. Both generated questions must be OPTIONAL (required: false). A required question is a gate, and gating a peer conversation on an answer contradicts the marketing standard above. The system forces this regardless, so do not set required true. Obey the HOST / SPONSOR PHRASING block when writing formDescription.';
      break;

    case 'confirmation':
      prompt += '{\n' +
        '  "confirmation": {\n' +
        '    "subject": "RSVP confirmation subject line",\n' +
        '    "body": "full confirmation email body sent immediately after RSVP. Include event name, date, time, venue/location, and the [CALENDAR LINK] token on its own line."\n' +
        '  }\n}\n\n' +
        'RULES: Use {{first_name}} for greeting. Keep it warm and professional. End with "If you need to make any changes, please reach out to ' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '." Do NOT include a signature. Nothing is attached to this email, so do NOT say a calendar invite is attached or enclosed. Instead place the literal token [CALENDAR LINK] on its own line where the calendar link belongs. The system renders it as the words \"Calendar Event\" hyperlinked to the Google Calendar event, so do NOT write \"Calendar Event\" yourself around the token.';
      break;

    case 'rsvpreminder':
      prompt += '{\n' +
        '  "rsvpReminder": {\n' +
        '    "subject": "reminder email subject line (3-4 days before event)",\n' +
        '    "body": "full reminder email body sent 3-4 business days before the event. Include event details, logistics, and build excitement.' +
        (isRoundtable ? ' Include a note about the Google Meet link being in the calendar invite.' : ' Include venue address and any arrival/parking tips.') + '"\n' +
        '  }\n}\n\n' +
        'RULES: Use {{first_name}} for greeting. Keep it warm and professional. End with "If you need to make any changes, please reach out to ' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '." Do NOT include a signature.';
      break;

    case 'landing':
      // CV34: leans on the front-loaded preamble for the voice rules (no
      // longer duplicates them inline). Multi-sponsor: emits aboutSponsors
      // map keyed by exact sponsor names from Col C.
      prompt += 'CONTEXT: this is for a public, marketing-grade landing page (not an outreach email):\n' +
        '- Editorial voice. No greeting, no signature, no "RSVP here" placeholder.\n' +
        '- Plain text only. No markdown. No asterisks, underscores, hashes, or bullets.\n' +
        '- Speaks to a self-aware senior reader. No corporate hedge phrasing.\n' +
        '- All bans, structural rules, and self-check from the FOREVER-BANNED PHRASES block at the top of this prompt apply here. Re-read them before writing.\n\n' +
        'aboutEvent: 90-120 words total. Two short paragraphs preferred over one block. Three-beat structure:\n' +
        '  1. STAKES (1-2 sentences). What is shifting in the operator\'s world right now. Lead with tension.\n' +
        '  2. WHO & WHY (1-2 sentences). Name the room. Who this is for and what they have in common.\n' +
        '  3. WHAT WE\'LL COVER (1-2 sentences). Concrete angles. Remember the structural rule from the preamble: never list more than 2 topics in one sentence.\n\n' +
        'EXAMPLE (structural reference only; do NOT copy the topic or sentence rhythm):\n' +
        '"Marketing teams are quietly running large internal experiments with AI agents. The work that used to take a junior analyst a day now takes twenty minutes, and CMOs are getting asked whether to absorb that capacity or rebuild the team around it.\n\n' +
        'This dinner is for VPs of Marketing and Growth who have already been experimenting. We\'ll talk about which agent stacks are producing real output. We\'ll dig into the workflows that resisted automation, and what changed for the people who got past that wall."\n\n' +
        '{\n' +
        '  "aboutEvent": "90-120 word two-paragraph block (stakes / who & why / what we\'ll cover). Plain prose, no markdown, no em-dashes."';
      if (isMultiSponsor) {
        var keysList = sponsorList.map(function(n) { return '    ' + JSON.stringify(n) + ': "1-2 sentence description of ' + n + ', specific to them"'; }).join(',\n');
        prompt += ',\n  "aboutSponsors": {\n' + keysList + '\n  }';
      } else {
        prompt += ',\n  "aboutSponsor": "1-2 sentences. Plain prose describing the sponsor and why they have something to say on this topic. Do NOT lead with the sponsor name as a headline."';
      }
      prompt += ',\n  "ctaLabel": "always the exact string \\"Request a Seat\\"",\n' +
        '  "ctaTension": "3-6 word tension line shown above the CTA button. Friendly, qualitative framing (e.g. \\"Small group by design\\", \\"Curated peer group\\"). Never hardcode 15; if citing a count, use Target Attendees (' + (event.targetAttendees || 'qualitative only') + ')."\n' +
        '}\n\n' +
        'RULES: Obey the HOST / SPONSOR PHRASING block above for any host or sponsor references. Do NOT invent a host or sponsor when one is not listed.' +
        (isMultiSponsor ? ' aboutSponsors keys MUST match the sponsor names exactly: ' + sponsorList.map(function(n){return JSON.stringify(n);}).join(', ') + '.' : '');
      break;
  }

  // CV34: final pre-output checklist (the most-violated rules, freshest in
  // attention right before generation). Same six checks as the Generate-All
  // path so single-content regens hold the line on the hardest bans.
  prompt += '\n\nFINAL CHECKLIST BEFORE YOU RETURN THE JSON — run these checks one more time:\n' +
    '  CHECK 1 — EM-DASHES: search every value for "—". If found anywhere, replace with a period or comma. ZERO em-dashes in the output.\n' +
    '  CHECK 2 — "the kind of" / "any kind of": if found anywhere, rewrite the sentence without them.\n' +
    '  CHECK 3 — "The conversation will focus on" / "centers on" / "will cover": if found, rewrite as plain person-talk.\n' +
    '  CHECK 4 — 3-ITEM COMMA LISTS in single sentences ("A, B, and C" / "A, B, C"): rewrite as separate sentences.\n' +
    '  CHECK 5 — TOPIC SENTENCES PER EMAIL (only applies if regenerating emails): Email 1 ≤ 1, Email 2 ≤ 1, Email 3 ≤ 1, Email 4 = 0. Delete extras and replace with experience content.\n' +
    '  CHECK 6 — INVENTED SPECIFICS: numbers, dollar amounts, brand names not in the briefing — remove or generalize.\n' +
    'After all checks pass, return the JSON.';

  return prompt;
}


// ===========================================
// ARCHIVE FOLDER MANAGEMENT
// ===========================================

/**
 * Get or create an "Archive" subfolder inside the event's Drive folder.
 * Only creates the folder the first time it's needed (on first re-generation).
 *
 * @param {string} parentFolderId - The event folder ID
 * @returns {GoogleAppsScript.Drive.Folder} The Archive folder
 */
function getOrCreateArchiveFolder_(parentFolderId) {
  var parentFolder = DriveApp.getFolderById(parentFolderId);
  var archiveFolders = parentFolder.getFoldersByName('Archive');
  if (archiveFolders.hasNext()) {
    return archiveFolders.next();
  }
  return parentFolder.createFolder('Archive');
}

/**
 * Move an existing doc to the Archive folder before creating a replacement.
 * Extracts file ID from a Google Doc/Form URL, moves the file to Archive.
 *
 * @param {string} docUrl - The URL of the doc to archive (Google Docs/Forms/Sheets URL)
 * @param {string} eventFolderId - The event folder ID (used to find/create Archive subfolder)
 * @returns {boolean} True if a file was archived, false if nothing to archive
 */
function archiveExistingDoc_(docUrl, eventFolderId) {
  if (!docUrl || !eventFolderId) return false;

  try {
    var fileIdMatch = docUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (!fileIdMatch) return false;

    var file = DriveApp.getFileById(fileIdMatch[1]);
    var archiveFolder = getOrCreateArchiveFolder_(eventFolderId);
    file.moveTo(archiveFolder);
    return true;
  } catch (e) {
    Logger.log('Could not archive file from URL ' + docUrl + ': ' + e.message);
    return false;
  }
}

/**
 * Archive all existing generated docs for an event before re-generation.
 * Reads doc URLs from the Event Content JSON and moves each file to Archive.
 *
 * @param {Object} existingContent - The current Event Content JSON object
 * @param {string} eventFolderId - The event folder ID
 */
function archiveAllEventDocs_(existingContent, eventFolderId) {
  if (!existingContent || !eventFolderId) return;

  // Doc/Form URLs (contain /d/FILE_ID pattern)
  var docUrlKeys = ['_emailDocUrl', '_reminderDocUrl', '_postEventDocUrl',
                    '_runOfShowDocUrl', '_outreachDocUrl', '_rsvpFormEditUrl',
                    '_postSurveyEditUrl', '_rsvpResponseSheetUrl',
                    '_confirmationDocUrl', '_rsvpReminderDocUrl',
                    '_landingDocUrl_a', '_landingDocUrl_b'];

  for (var i = 0; i < docUrlKeys.length; i++) {
    var key = docUrlKeys[i];
    if (existingContent[key]) {
      Logger.log('Archiving ' + key + ': ' + existingContent[key]);
      archiveExistingDoc_(existingContent[key], eventFolderId);
    }
  }

  // Response sheet IDs (stored as raw IDs, not URLs)
  var sheetIdKeys = ['_postSurveyResponseSheetId'];
  for (var j = 0; j < sheetIdKeys.length; j++) {
    var sheetKey = sheetIdKeys[j];
    if (existingContent[sheetKey]) {
      try {
        var file = DriveApp.getFileById(existingContent[sheetKey]);
        var archiveFolder = getOrCreateArchiveFolder_(eventFolderId);
        file.moveTo(archiveFolder);
        Logger.log('Archived response sheet: ' + sheetKey);
      } catch (e) {
        Logger.log('Could not archive response sheet ' + sheetKey + ': ' + e.message);
      }
    }
  }
}


// ===========================================
// EMAIL TEMPLATE DOC CREATION
// ===========================================

/**
 * Create a Google Doc for an email template (confirmation or reminder) in the event folder.
 * Doc format: Subject line on first line (bold), blank line, then body text.
 * This format is read back by readEmailDocContent_() at send time.
 *
 * @param {Object} event - Event object from getEventsFromConfig_()
 * @param {Object} emailContent - { subject: string, body: string }
 * @param {string} docSuffix - e.g. "RSVP Confirmation Email"
 * @returns {string} The Google Doc URL, or '' on failure
 */
function createEmailTemplateDoc_(event, emailContent, docSuffix) {
  var folderId = event.driveFolderId;
  if (!folderId || !emailContent) return '';

  var docTitle = event.eventName + ' ' + docSuffix;
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  body.appendParagraph(event.eventName).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(docSuffix).setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('');
  body.appendParagraph('Subject: ' + (emailContent.subject || '')).setBold(true);
  // CV32: explicit setBold(false) on body to prevent bold leak from Subject.
  body.appendParagraph('').setBold(false);
  body.appendParagraph(emailContent.body || '').setBold(false);

  doc.saveAndClose();

  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  return doc.getUrl();
}


/**
 * Read subject and body from an email template Google Doc.
 * Expects format: "Subject: ..." line (bold) followed by body text.
 *
 * @param {string} docUrl - Google Doc URL
 * @returns {Object|null} { subject, body } or null if doc not accessible
 */
function readEmailDocContent_(docUrl) {
  if (!docUrl) return null;

  try {
    var fileIdMatch = docUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (!fileIdMatch) return null;

    var doc = DocumentApp.openById(fileIdMatch[1]);
    var elements = doc.getBody().getParagraphs();
    var subject = '';
    var bodyLines = [];
    var foundSubject = false;
    var pastSubject = false;

    for (var i = 0; i < elements.length; i++) {
      var heading = elements[i].getHeading();

      // Skip heading paragraphs (H1, H2)
      if (heading !== DocumentApp.ParagraphHeading.NORMAL) continue;

      // CV70: a Shift+Enter line break stays inside one paragraph (as \r or
      // \u000b), so a whole email typed that way arrived as a single line and
      // lost its spacing. Each soft break is now its own line.
      var lines = elements[i].getText().split(/\r\n|\r|\n|\u000b/);
      for (var li = 0; li < lines.length; li++) {
        var text = lines[li].trim();

        if (!foundSubject && text.indexOf('Subject:') === 0) {
          subject = text.replace(/^Subject:\s*/, '');
          foundSubject = true;
          continue;
        }

        if (foundSubject) {
          // Skip the first blank line after subject
          if (!pastSubject && !text) { pastSubject = true; continue; }
          pastSubject = true;
          bodyLines.push(text);
        }
      }
    }

    if (!subject) return null;
    // CV70: a blank paragraph that holds a soft break now splits into two empty
    // lines; collapse any run of blank lines to one so spacing matches the doc.
    return { subject: subject, body: bodyLines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') };
  } catch (e) {
    Logger.log('readEmailDocContent_ error: ' + e.message);
    return null;
  }
}


// ===========================================
// LANDING PAGE: DOC CREATION + READ + DATA MERGE
// ===========================================

/**
 * Create the Landing Page Google Doc for one variant in the event's Drive folder.
 * Doc structure (H2 sections; sections are parsed back by readLandingDocContent_):
 *   H1  {Event Name} — Landing Page (Variant {A|B})
 *   H2  About                  → aboutEvent paragraph from generated content
 *   H2  Host Bio               → empty (filled later via "Generate Host Bio" button — Phase 5)
 *   H2  Moderator Bio          → empty (filled later via "Generate Moderator Bio" button — Phase 5)
 *   H2  Sponsor Description    → aboutSponsor from generated content
 *
 * Side effect: writes the doc ID into the Variant-A or Variant-B Config column (AK or AL).
 *
 * ctaLabel and ctaTension are stored in Event Content JSON only (short strings; no doc edits needed).
 *
 * @param {Object} event - Event projection from getEventByRow_/getEventByIdLite_
 * @param {Object} content - Event content JSON (must include landing keys)
 * @param {string} variant - 'a' or 'b'
 * @returns {string} The Google Doc URL, or '' on failure
 */
function createLandingDoc_(event, content, variant) {
  variant = (variant === 'b') ? 'b' : 'a';
  var folderId = event.driveFolderId;
  if (!folderId) {
    Logger.log('createLandingDoc_: no Drive folder for event ' + (event.eventName || ''));
    return '';
  }

  var variantLabel = (variant === 'b') ? 'Variant B' : 'Variant A';
  var docTitle = event.eventName + ' Landing Page (' + variantLabel + ')';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  body.appendParagraph(event.eventName).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Landing Page (' + variantLabel + ')').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('');

  body.appendParagraph('About').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph(content && content.aboutEvent ? content.aboutEvent : '');
  body.appendParagraph('');

  body.appendParagraph('Host Bio').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  // Intentionally left empty — populated via "Generate Host Bio" editor button (Phase 5).
  body.appendParagraph('');
  body.appendParagraph('');

  body.appendParagraph('Moderator Bio').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  // Intentionally left empty — populated via "Generate Moderator Bio" editor button (Phase 5).
  body.appendParagraph('');
  body.appendParagraph('');

  // CV34: multi-sponsor LP doc structure. When the prompt emitted aboutSponsors
  // (object keyed by exact sponsor name from Col C), write one H2 per sponsor
  // titled `Sponsor Description: {Name}`. readLandingDocContent_ recognizes the
  // colon-suffixed pattern. Single-sponsor events keep the legacy single
  // `Sponsor Description` H2 unchanged.
  var sponsorList = splitSponsors_(event.sponsors || '');
  var aboutSponsorsMap = (content && content.aboutSponsors && typeof content.aboutSponsors === 'object') ? content.aboutSponsors : null;
  if (sponsorList.length > 1 && aboutSponsorsMap) {
    for (var s = 0; s < sponsorList.length; s++) {
      var sname = sponsorList[s];
      var blurb = '';
      if (aboutSponsorsMap.hasOwnProperty(sname)) {
        blurb = aboutSponsorsMap[sname] || '';
      } else {
        // Tolerate case mismatch / extra whitespace by scanning keys.
        var mapKeys = Object.keys(aboutSponsorsMap);
        for (var mk = 0; mk < mapKeys.length; mk++) {
          if (mapKeys[mk].trim().toLowerCase() === sname.trim().toLowerCase()) {
            blurb = aboutSponsorsMap[mapKeys[mk]] || '';
            break;
          }
        }
      }
      body.appendParagraph('Sponsor Description: ' + sname).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      body.appendParagraph(blurb);
      body.appendParagraph('');
    }
  } else {
    body.appendParagraph('Sponsor Description').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph(content && content.aboutSponsor ? content.aboutSponsor : '');
  }

  doc.saveAndClose();

  // Move into event folder.
  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  // Persist doc ID into Config Col AK (Variant A) or AL (Variant B).
  try {
    var configCol = (variant === 'b') ? 38 : 37; // AL or AK
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    ss.getSheetByName('Config').getRange(event.row, configCol).setValue(doc.getId());
  } catch (e) {
    Logger.log('createLandingDoc_: could not write doc ID to Config: ' + e.message);
  }

  // Bust the doc cache so the next read fetches fresh content.
  bustLandingDocCache_(doc.getId());

  return doc.getUrl();
}

/**
 * Read the Landing Page doc and return its sections keyed by H2 heading.
 * Cached in CacheService for 60 seconds (key: lp_doc_{docId}).
 * Returns null if the doc isn't accessible.
 *
 * Recognized headings (case-insensitive): "about", "host bio", "moderator bio", "sponsor description".
 * Unknown headings are returned under their lowercased text key as well, so future heading additions
 * are reachable without code changes.
 *
 * @param {string} docUrlOrId - A Google Doc URL or raw doc ID
 * @returns {Object|null} { about, hostBio, moderatorBio, sponsorDescription, _raw: { ...all sections } }
 */
function readLandingDocContent_(docUrlOrId) {
  if (!docUrlOrId) return null;

  var docId = docUrlOrId;
  var match = String(docUrlOrId).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match) docId = match[1];

  // Cache check
  var cache = CacheService.getScriptCache();
  var cacheKey = 'lp_doc_' + docId;
  try {
    var cached = cache.get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (e) { /* fall through to fresh read */ }

  var raw;
  try {
    var doc = DocumentApp.openById(docId);
    var paragraphs = doc.getBody().getParagraphs();
    raw = {};
    var currentSection = null;
    var currentLines = [];

    for (var i = 0; i < paragraphs.length; i++) {
      var p = paragraphs[i];
      var heading = p.getHeading();
      var text = p.getText();

      // H1 is the doc title — skip.
      if (heading === DocumentApp.ParagraphHeading.HEADING1) continue;

      // H2 starts a new section.
      if (heading === DocumentApp.ParagraphHeading.HEADING2) {
        if (currentSection) {
          raw[currentSection] = normalizeParagraphBreaks_(currentLines.join('\n\n'));
        }
        currentSection = text.trim().toLowerCase();
        currentLines = [];
        continue;
      }

      // Body paragraph
      if (currentSection) {
        currentLines.push(text);
      }
    }
    // Flush the last section.
    // CV35 follow-up #2: every section value goes through normalizeParagraphBreaks_
    // which converts ANY mix of \r, \n, \r\n into proper \n\n paragraph separators.
    // Necessary because Google Docs returns \r for soft line breaks within a
    // single paragraph element (e.g., when a user pastes multi-paragraph text
    // and Docs preserves the breaks as in-paragraph CRs instead of separate
    // paragraph elements). Without normalization, those \r-separated chunks
    // collapse to one rendered <p> on the LP because the renderer's split
    // regex only matches \n\n.
    if (currentSection) {
      raw[currentSection] = normalizeParagraphBreaks_(currentLines.join('\n\n'));
    }
  } catch (e) {
    Logger.log('readLandingDocContent_ error for ' + docId + ': ' + e.message);
    return null;
  }

  // Don't treat the "Landing Page (Variant ...)" sub-heading as content
  // — it's a structural label written by createLandingDoc_, not a section.
  delete raw['landing page (variant a)'];
  delete raw['landing page (variant b)'];

  // CV34: collect per-sponsor descriptions from any `sponsor description: {name}`
  // headings the multi-sponsor doc structure writes. Returned as a map keyed
  // by the original (untrimmed) sponsor name so consumers can match against
  // splitSponsors_(event.sponsors) directly. Single-sponsor docs continue to
  // populate `sponsorDescription` from the legacy single `Sponsor Description` H2.
  var sponsorDescriptions = {};
  var rawKeys = Object.keys(raw);
  for (var rk = 0; rk < rawKeys.length; rk++) {
    var headingKey = rawKeys[rk];
    if (headingKey.indexOf('sponsor description:') === 0) {
      // Recover the displayed name from the colon split. The keys we cached
      // are lowercased + trimmed, so we recover the after-colon portion as
      // best-effort. Editors prefer round-tripping by exact name match — call
      // sites should look this up case-insensitively.
      var afterColon = headingKey.split(':').slice(1).join(':').trim();
      if (afterColon) {
        sponsorDescriptions[afterColon] = (raw[headingKey] || '').trim();
      }
    }
  }

  var result = {
    about:              (raw['about'] || '').trim(),
    hostBio:            (raw['host bio'] || '').trim(),
    moderatorBio:       (raw['moderator bio'] || '').trim(),
    sponsorDescription: (raw['sponsor description'] || '').trim(),
    sponsorDescriptions: sponsorDescriptions,
    _raw: raw
  };

  try {
    cache.put(cacheKey, JSON.stringify(result), 60); // 60s TTL
  } catch (e) {
    // CacheService entries are limited to ~100KB; LP doc content should fit comfortably,
    // but log + continue if it doesn't so reads still succeed (just uncached).
    Logger.log('readLandingDocContent_: could not cache doc ' + docId + ': ' + e.message);
  }

  return result;
}

/**
 * Bust the Landing Page doc cache for one doc.
 * Call after any write to the LP doc (e.g. from a future "Generate Host Bio" save flow)
 * so the next LP page render fetches fresh content immediately rather than waiting for the 60s TTL.
 *
 * @param {string} docUrlOrId - A Google Doc URL or raw doc ID
 */
function bustLandingDocCache_(docUrlOrId) {
  if (!docUrlOrId) return;
  var docId = docUrlOrId;
  var match = String(docUrlOrId).match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match) docId = match[1];
  try {
    CacheService.getScriptCache().remove('lp_doc_' + docId);
  } catch (e) { /* swallow — cache misses are fine */ }
}

/**
 * Normalize line-break conventions in a section's text into consistent `\n\n`
 * paragraph separators. The LP renderer splits paragraphs on `\n\s*\n`, so any
 * source text that uses other conventions (Mac classic `\r\r`, Windows `\r\n\r\n`,
 * Google Docs in-paragraph soft line breaks via `\r`, etc.) needs to be
 * converted to `\n\n` here or the LP collapses them into one rendered <p>.
 *
 * Steps:
 *   1. Collapse `\r\n` (Windows CRLF) into single `\n` so we don't miscount.
 *   2. Replace any run of TWO-or-more line-break characters (LF or CR) with `\n\n`.
 *      This is the paragraph-break case — multiple line breaks in a row mean
 *      "new paragraph started," regardless of whether the source used CR, LF,
 *      or a mix.
 *   3. Strip trailing newlines so the section value doesn't have dangling
 *      blank paragraphs at the end.
 *
 * Single isolated `\r` or `\n` chars are left as-is. The renderer's per-
 * paragraph `replace(/\n/g, ' ')` already handles those as soft breaks
 * (rendered as a single space within a paragraph), and we extend that
 * behavior to `\r` in the renderer too to keep the contract symmetric.
 *
 * @param {string} s
 * @returns {string}
 */
function normalizeParagraphBreaks_(s) {
  if (!s) return s;
  return s
    .replace(/\r\n/g, '\n')
    .replace(/(?:\r|\n){2,}/g, '\n\n')
    .replace(/\n+$/, '');
}

/**
 * No-arg helper: wipes the cached doc body for every event with a populated
 * Variant A or Variant B LP doc ID. Run from the GAS editor's Run dropdown
 * when the LP is rendering stale doc content (e.g. after editing a doc by
 * hand and the 60s CacheService TTL hasn't naturally expired). Also logs
 * the current text of each doc's About section so we can verify what's
 * actually getting parsed — useful when the on-page render doesn't match
 * what's visible in the doc.
 *
 * Run from GAS editor → Run dropdown → bustAllLpDocCaches → Run.
 */
function bustAllLpDocCaches() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) {
    Logger.log('Config sheet not found.');
    return;
  }
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    Logger.log('No event rows found.');
    return;
  }

  // Cols AK (37) + AL (38) hold the Variant A / Variant B LP doc IDs.
  var range = sheet.getRange(2, 37, lastRow - 1, 2).getValues();
  var busted = 0;
  for (var i = 0; i < range.length; i++) {
    var docIdA = range[i][0];
    var docIdB = range[i][1];
    if (docIdA) {
      bustLandingDocCache_(docIdA);
      busted++;
      // Also log the freshly-read About text so we can see whether the join
      // logic is producing the expected `\n\n`-separated paragraph string.
      try {
        var contentA = readLandingDocContent_(docIdA);
        if (contentA && contentA.about) {
          Logger.log('Row ' + (i + 2) + ' Variant A about (first 300 chars, with literal \\n shown):');
          Logger.log(contentA.about.substring(0, 300).replace(/\n/g, '\\n'));
        }
      } catch (e) { /* skip log if read fails */ }
    }
    if (docIdB) {
      bustLandingDocCache_(docIdB);
      busted++;
    }
  }
  Logger.log('Busted ' + busted + ' LP doc cache entries.');
}

/**
 * Read Config columns AD–AP for a specific row. Returns the LP-specific fields
 * (venue image/website/description, host headshot/linkedin, sponsor logo/website URLs,
 * variant doc IDs, variant B venue image, moderator name/headshot/linkedin).
 * Used by getLandingData_ — kept separate so other surfaces can opt in without
 * pulling the whole getLandingData_ payload.
 *
 * @param {number} row - 1-indexed row number on the Config sheet
 * @returns {Object|null}
 */
function getLpConfigFields_(row) {
  if (!row) return null;
  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    if (!sheet) return null;
    // AD=30 .. AP=42. Read the whole row once and slice, matching the lite event path.
    var width = Math.max(sheet.getLastColumn(), 42);
    var rowValues = sheet.getRange(row, 1, 1, width).getValues()[0];
    return lpConfigFromRowValues_(rowValues);
  } catch (e) {
    Logger.log('getLpConfigFields_ error: ' + e.message);
    return null;
  }
}

/**
 * Build the data payload that Phase 4's LandingPage.html will consume.
 * Merges:
 *   - Standard event projection (event name, date, time, sponsor, host, etc.)
 *   - LP-specific Config fields (cols AD–AP)
 *   - Event Content JSON (aboutEvent, aboutSponsor, ctaLabel, ctaTension)
 *   - LP doc body sections (about, hostBio, moderatorBio, sponsorDescription) — cached 60s
 *   - Global LP_ABOUT_SKEN Script Property (with hardcoded fallback)
 *
 * Variant 'b' falls back to Variant A's doc and image if Variant B hasn't been created yet
 * (Phase 7 will populate AL / AM).
 *
 * @param {Object} event - Event projection (from getEventByIdLite_ or getEventByRow_)
 * @param {string} variant - 'a' or 'b'
 * @returns {Object} Landing-page data payload
 */
function getLandingData_(event, variant) {
  variant = (variant === 'b') ? 'b' : 'a';
  if (!event) return null;

  // Prefer LP columns already on the cached lite event. That avoids a second Config open.
  var lpFields = (event && event.lpConfig) ? event.lpConfig : (getLpConfigFields_(event.row) || {});
  var content = (typeof readEventContentWithUxColumns_ === 'function')
    ? (readEventContentWithUxColumns_(event.eventName) || {})
    : (getEventContent_(event.eventName) || {});

  // Variant-aware asset selection. Falls back to variant A when variant B isn't set up yet.
  var lpDocId = (variant === 'b' && lpFields.lpDocIdB) ? lpFields.lpDocIdB : lpFields.lpDocIdA;
  var venueImageUrl = (variant === 'b' && lpFields.venueImageUrlB) ? lpFields.venueImageUrlB : lpFields.venueImageUrl;

  // Structured Event Content skips Drive. A Doc is read only for events that
  // have not been saved as structured, or for a variant B that still lives in its doc.
  var docContent = null;
  var needDoc = (typeof landingReadsDriveDoc_ === 'function')
    ? landingReadsDriveDoc_(content, variant)
    : true;
  if (lpDocId && needDoc) {
    docContent = readLandingDocContent_(lpDocId);
  }
  var resolvedCopy = (typeof resolveLandingCopy_ === 'function')
    ? resolveLandingCopy_(content, docContent, variant)
    : null;

  // Global SKEN paragraph — Script Property with hardcoded fallback.
  var aboutSken = '';
  try {
    aboutSken = PropertiesService.getScriptProperties().getProperty('LP_ABOUT_SKEN') || '';
  } catch (e) { /* fallback below */ }
  if (!aboutSken) {
    // V3 fallback (CV34) — mirrors setLpAboutSkenDefault. Used only when the
    // Script Property is missing entirely.
    aboutSken = "Most senior marketing, eCommerce, and growth leaders are two intros away " +
                "from the peer who's already solved the problem they're staring at. Storm " +
                "King Exec Network is built to close those degrees of separation. We're a " +
                "community of 1,200+ members from brands like Macy's, Theory, Supergoop!, and " +
                "Mint Mobile, connected through a private Slack channel and a calendar of " +
                "private exec experiences and virtual roundtables. Most members leave a " +
                "dinner with the intro they didn't know they needed.";
  }

  var webApp = CONFIG.WEB_APP_URL || '';
  var slug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : (event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');

  // Build an event-shaped projection for the credit-line helper that includes
  // the moderator name from Config Col AN (which lives on lpFields, not event).
  var eventForCredit = {
    host: event.host || '',
    sponsors: event.sponsors || '',
    moderator: lpFields.moderatorName || ''
  };

  // Pre-format time range for display so the LP doesn't need to import
  // formatTimeForDisplay_ logic client-side. Mirrors buildRsvpFormData_ pattern.
  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' – ' + formatTimeForDisplay_(event.endTime);
  } else if (event.startTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime);
  }

  // Precompute RSVP questions for the inline form. Computed outside the
  // returned object literal because GAS V8 can choke on IIFEs in object-literal
  // value position in some configurations — safer to assign first.
  var rsvpQuestionsForLp = [];
  try {
    rsvpQuestionsForLp = getRsvpQuestions_(event.eventName) || [];
    if (typeof mdInjectQuestion_ === 'function') rsvpQuestionsForLp = mdInjectQuestion_(event, rsvpQuestionsForLp);  // CV94
  } catch (qErr) {
    rsvpQuestionsForLp = [];
  }

  // CV36 Phase 9: precompute OG/unfurl values for <head> meta tags.
  // LandingPage.txt parses this payload server-side and emits <meta> tags
  // — folding values into the payload sidesteps the GAS V8 4+ tpl
  // assignment parse-error threshold (lesson #8).
  //   ogTitle:       External Event Name → Event Topic → Event Name
  //   ogDescription: first ~160 sanitized chars of aboutEvent (LinkedIn
  //                  unfurl card cap is ~200 but tighter reads better)
  //   ogImage:       venueImageUrl (Col AD) → LP_OG_FALLBACK_URL Script
  //                  Property (placeholder = Storm King logo until proper
  //                  1200x630 PNG is created — see setupLpOgFallback)
  //   ogUrl:         the canonical LP URL for this variant
  var ogTitle = event.externalEventName || event.eventTopic || event.eventName || 'Storm King Event';
  var aboutForOg = (resolvedCopy && resolvedCopy.aboutEvent) || (docContent && docContent.about) || content.aboutEvent || '';
  var ogDescription = '';
  if (aboutForOg) {
    var rawAbout = String(aboutForOg).replace(/\s+/g, ' ').trim();
    if (rawAbout.length > 160) {
      ogDescription = rawAbout.substring(0, 157).replace(/\s+\S*$/, '') + '...';
    } else {
      ogDescription = rawAbout;
    }
  }
  if (!ogDescription) {
    ogDescription = 'Private event for senior marketing execs, hosted by Storm King Exec Network.';
  }
  var ogFallbackUrl = (typeof getLpOgFallbackUrl_ === 'function') ? getLpOgFallbackUrl_() : '';
  var heroFromContent = content.heroImageUrl || '';
  if (heroFromContent && typeof publicHeroImageUrl_ === 'function') heroFromContent = publicHeroImageUrl_(event, content);
  if (heroFromContent) venueImageUrl = heroFromContent;
  var ogImage = venueImageUrl || ogFallbackUrl || '';
  var ogLandingUrl = webApp + '?view=landing&event=' + slug + (variant === 'b' ? '&v=b' : '');

  // CV71: "who's coming" brand strip — approved RSVPs' company names, sponsors
  // and Storm King excluded, hidden below 3 brands. See LandingBrands.gs.
  // Precomputed here (not inside the object literal) for the same GAS V8
  // reason as rsvpQuestionsForLp above. Never throws.
  var rsvpBrands = (typeof getLpRsvpBrands_ === 'function') ? getLpRsvpBrands_(event) : { names: [], total: 0 };

  var payload = {
    // Variant + URL building
    variant:            variant,
    webAppUrl:          webApp,
    eventSlug:          slug,
    landingUrl:         webApp + '?view=landing&event=' + slug + (variant === 'b' ? '&v=b' : ''),
    rsvpFormUrl:        webApp + '?view=rsvp&event=' + slug + '&token=' + (event.rsvpToken || ''),
    ogFallbackImageUrl: webApp + '?view=ogimage&event=' + slug,

    // OG / Twitter unfurl metadata (CV36 Phase 9 — see precomputed locals above)
    ogTitle:            ogTitle,
    ogDescription:      ogDescription,
    ogImage:            ogImage,
    ogUrl:              ogLandingUrl,

    // Event projection (subset relevant to LP rendering)
    eventName:          event.eventName || '',
    eventType:          event.eventType || '',
    externalEventName:  event.externalEventName || '',
    eventTopic:         event.eventTopic || '',
    sponsors:           event.sponsors || '',
    host:               event.host || '',
    moderator:          lpFields.moderatorName || '',
    eventDate:          event.eventDate || '',
    startTime:          event.startTime || '',
    endTime:            event.endTime || '',
    timeDisplay:        timeDisplay,
    timezone:           event.timezone || '',
    city:               event.city || '',
    venue:              event.venue || '',
    multiDay:           (typeof mdLpInfo_ === 'function') ? mdLpInfo_(event) : null,  // CV94 (MultiDay.gs)
    isMemberOnly:       !!event.isMemberOnly,
    rsvpToken:          event.rsvpToken || '',
    hostSponsorLine:    (typeof buildHostSponsorLine_ === 'function') ? buildHostSponsorLine_(event) : '',
    creditLine:         (typeof buildLpCreditLine_ === 'function') ? buildLpCreditLine_(eventForCredit) : '',

    // LP-specific Config (AD–AP)
    venueImageUrl:        venueImageUrl || '',
    venueImages:          ((variant === 'b' && lpFields.venueImagesB && lpFields.venueImagesB.length) ? lpFields.venueImagesB : (lpFields.venueImages || [])).slice(0, 8),
    venueWebsiteUrl:      lpFields.venueWebsiteUrl || '',
    venueDescription:     lpFields.venueDescription || '',
    hostHeadshotUrl:      lpFields.hostHeadshotUrl || '',
    hostLinkedinUrl:      lpFields.hostLinkedinUrl || '',
    sponsorLogoUrls:      lpFields.sponsorLogoUrls || [],
    sponsorWebsiteUrls:   lpFields.sponsorWebsiteUrls || [],
    moderatorHeadshotUrl: lpFields.moderatorHeadshotUrl || '',
    moderatorLinkedinUrl: lpFields.moderatorLinkedinUrl || '',
    lpDocId:              lpDocId || '',
    lpDocIdA:             lpFields.lpDocIdA || '',
    lpDocIdB:             lpFields.lpDocIdB || '',

    // Structured Event Content is the render source once _lpSource is
    // "structured". Until then the LP doc still wins, then JSON.
    aboutEvent:           resolvedCopy ? resolvedCopy.aboutEvent : ((docContent && docContent.about) || content.aboutEvent || ''),
    aboutSponsor:         resolvedCopy ? resolvedCopy.aboutSponsor : (content.aboutSponsor || ''),
    // CV66: canonical CTA copy is "Request a Seat" (CV58: "Request to Reserve Your Seat"). LandingPage
    // hardcodes the label and ignores this field (has since CV32), so this is
    // the fallback for anything else that reads the projection. Kept in sync so
    // the two can't disagree.
    ctaLabel:             content.ctaLabel || 'Request a Seat',
    // CV31: friendlier default than "Seats are limited" / "15 seats only".
    // The network ethos is intimate-by-design rather than scarcity-marketing.
    ctaTension:           content.ctaTension || 'Small group by design',

    aboutHost:            resolvedCopy ? resolvedCopy.aboutHost : ((docContent && docContent.hostBio) || ''),
    aboutModerator:       resolvedCopy ? resolvedCopy.aboutModerator : ((docContent && docContent.moderatorBio) || ''),
    sponsorDescription:   resolvedCopy ? resolvedCopy.sponsorDescription : ((docContent && docContent.sponsorDescription) || content.aboutSponsor || ''),
    // CV34: per-sponsor description map keyed by exact sponsor name from Col C.
    sponsorDescriptions:  resolvedCopy ? (resolvedCopy.sponsorDescriptions || {}) :
                            ((docContent && docContent.sponsorDescriptions && Object.keys(docContent.sponsorDescriptions).length)
                            ? docContent.sponsorDescriptions
                            : (content.aboutSponsors || {})),
    lpSource:             resolvedCopy ? resolvedCopy.source : (docContent ? 'doc' : 'content'),
    lpStatus:             (typeof landingPublishStatus_ === 'function') ? landingPublishStatus_(content) : 'published',
    lpPreviewToken:       content._lpPreviewToken || '',
    sponsorFree:          (typeof eventHasSponsors_ === 'function') ? !eventHasSponsors_(event.sponsors) : !String(event.sponsors || '').trim(),
    canonicalSlug:        slug,

    // Global
    aboutSken:            aboutSken,

    // Inline RSVP form data — same shape as buildRsvpFormData_ exposes for
    // RSVPForm.html. Phase 4b copies form rendering markup + submit JS into
    // LandingPage.txt rather than extracting a shared partial (Phase 2 is
    // deferred). The questions array and formDescription drive the inline
    // form; the existing submitRSVP(eventId, token, formData) signature
    // continues to handle writes, validation, calendar invite, and emails.
    questions:            rsvpQuestionsForLp,
    formDescription:      event.formDescription || '',
    // CV59: the LP's inline RSVP form needs this for the same reasons the
    // standalone form does. See the LandingPage.txt note in the patch doc.
    requiresApproval:     eventRequiresApproval_(event),

    // CV71: RSVP brand strip — { names: [...up to 14], total: n }. Empty
    // names array means the LP hides the strip.
    rsvpBrands:           rsvpBrands,

    // CV73: "Who it's for" line (Col AU) and registration status (Col AV:
    // 'open' | 'waitlist' | 'closed'). Seat counts are deliberately not sent.
    audience:             event.audience || '',
    registrationStatus:   event.registrationStatus || 'open',

    // CV84: false while the event has no response sheet. submitRSVP turns every
    // request away then, so the LP shows "Requests open soon" instead of a form.
    rsvpOpen:             !!event.responseSheetUrl
  };

  var ux = (typeof eventUxPublicFields_ === 'function') ? eventUxPublicFields_(event, content) : {};
  payload.theme = ux.theme || null;
  payload.eyebrowBadge = (ux.theme && ux.theme.eyebrowBadge) || content.eyebrowBadge || '';
  payload.vibeNote = (ux.theme && ux.theme.vibeNote) || content.vibeNote || '';
  payload.hideVenueUntilConfirmed = !!ux.hideVenueUntilConfirmed;
  payload.rsvpMode = ux.rsvpMode || 'open';
  payload.showConfirmedBrands = (typeof showConfirmedBrands_ === 'function')
    ? showConfirmedBrands_(event, content)
    : (ux.showConfirmedBrands !== false);
  payload.archived = !!ux.archived || !!event.archived;
  payload.hiddenFromDirectory = !!ux.hiddenFromDirectory || !!event.hiddenFromDirectory;
  payload.heroImageUrl = ux.heroImageUrl || payload.venueImageUrl || '';
  payload.highlights = ux.highlights || ((typeof parseHighlights_ === 'function') ? parseHighlights_(content) : {
    perkChips: [], timelineStops: [], inTheRoom: [], galleryImageUrls: []
  });
  if (payload.theme && payload.theme.ctaLabel) payload.ctaLabel = payload.theme.ctaLabel;
  if (payload.theme && payload.theme.vibeNote) payload.ctaTension = payload.theme.vibeNote;
  if (payload.hideVenueUntilConfirmed && typeof redactPublicVenue_ === 'function') {
    redactPublicVenue_(payload, event, content);
  }
  var brandFields = (typeof landingConfirmedBrandsFields_ === 'function')
    ? landingConfirmedBrandsFields_(event, content)
    : { showConfirmedBrands: payload.showConfirmedBrands !== false, confirmedBrands: [] };
  payload.showConfirmedBrands = !!brandFields.showConfirmedBrands;
  payload.confirmedBrands = brandFields.confirmedBrands || [];
  return payload;
}


// ===========================================
// LANDING PAGE: INTERNAL EDITOR (Phase 5)
// ===========================================

/**
 * Build the data payload for the internal LP editor (LandingPageEditor.html).
 * Returns the same general projection as getLandingData_ plus a few editor-only
 * extras (driveFolderId, lpDocUrlA, lpDocUrlB, public LP URLs for both variants,
 * dashboard URL for the back-link).
 *
 * Editor consumes this once at serve time via injectedData; live re-fetches
 * after writes pull the same payload back via google.script.run.
 *
 * @param {Object} event - Event projection (from getEventByIdLite_)
 * @param {string} variant - 'a' or 'b' (active tab in the editor)
 * @returns {Object} Editor data payload
 */
function getLandingEditorData_(event, variant) {
  variant = (variant === 'b') ? 'b' : 'a';
  if (!event) return null;

  var lpFields = getLpConfigFields_(event.row) || {};
  var content = (typeof readEventContentWithUxColumns_ === 'function')
    ? (readEventContentWithUxColumns_(event.eventName) || {})
    : (getEventContent_(event.eventName) || {});

  var lpDocId = (variant === 'b' && lpFields.lpDocIdB) ? lpFields.lpDocIdB : lpFields.lpDocIdA;
  var editorStructured = (typeof landingUsesStructured_ === 'function') && landingUsesStructured_(content);
  var editorNeedsDoc = !editorStructured || (variant === 'b' && !content.landingB);
  var docContent = (lpDocId && editorNeedsDoc) ? readLandingDocContent_(lpDocId) : null;
  var resolvedCopy = (typeof resolveLandingCopy_ === 'function')
    ? resolveLandingCopy_(content, docContent, variant)
    : null;

  var webApp = CONFIG.WEB_APP_URL || '';
  var slug = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : (event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');

  var lpDocUrlA = lpFields.lpDocIdA ? ('https://docs.google.com/document/d/' + lpFields.lpDocIdA + '/edit') : '';
  var lpDocUrlB = lpFields.lpDocIdB ? ('https://docs.google.com/document/d/' + lpFields.lpDocIdB + '/edit') : '';

  return {
    // Variant + URLs
    variant:            variant,
    eventRow:           event.row,
    eventSlug:          slug,
    webAppUrl:          webApp,
    landingUrlA:        webApp + '?view=landing&event=' + slug,
    landingUrlB:        webApp + '?view=landing&event=' + slug + '&v=b',
    dashboardUrl:       webApp + '?view=dashboard',

    // Event projection (read-only in editor)
    eventName:          event.eventName || '',
    eventType:          event.eventType || '',
    externalEventName:  event.externalEventName || '',
    eventTopic:         event.eventTopic || '',
    sponsors:           event.sponsors || '',
    host:               event.host || '',
    eventDate:          event.eventDate || '',
    city:               event.city || '',
    venue:              event.venue || '',
    isMemberOnly:       !!event.isMemberOnly,
    driveFolderId:      event.driveFolderId || '',
    slug:               event.slug || '',
    legacyAliases:      event.legacyAliases || '',
    canonicalSlug:      slug,

    // Editable Config fields (cols AD–AP), per variant where applicable
    venueImageUrl:        (variant === 'b' && lpFields.venueImageUrlB) ? lpFields.venueImageUrlB : (lpFields.venueImageUrl || ''),
    venueImageUrlA:       lpFields.venueImageUrl || '',
    venueImageUrlB:       lpFields.venueImageUrlB || '',
    venueImagesA:         lpFields.venueImages || [],
    venueImagesB:         lpFields.venueImagesB || [],
    venueWebsiteUrl:      lpFields.venueWebsiteUrl || '',
    venueDescription:     lpFields.venueDescription || '',
    hostHeadshotUrl:      lpFields.hostHeadshotUrl || '',
    hostLinkedinUrl:      lpFields.hostLinkedinUrl || '',
    moderatorName:        lpFields.moderatorName || '',
    moderatorHeadshotUrl: lpFields.moderatorHeadshotUrl || '',
    moderatorLinkedinUrl: lpFields.moderatorLinkedinUrl || '',
    sponsorLogoUrls:      lpFields.sponsorLogoUrls || [],
    sponsorWebsiteUrls:   lpFields.sponsorWebsiteUrls || [],

    // Variant doc state
    lpDocIdA:             lpFields.lpDocIdA || '',
    lpDocIdB:             lpFields.lpDocIdB || '',
    lpDocUrlA:            lpDocUrlA,
    lpDocUrlB:            lpDocUrlB,
    lpDocUrl:             (variant === 'b') ? lpDocUrlB : lpDocUrlA,
    hasVariantA:          !!lpFields.lpDocIdA,
    hasVariantB:          !!lpFields.lpDocIdB,

    // Same source rule as the public page: structured JSON once saved, otherwise the doc.
    aboutEvent:           resolvedCopy ? resolvedCopy.aboutEvent : ((docContent && docContent.about) || content.aboutEvent || ''),
    aboutHost:            resolvedCopy ? resolvedCopy.aboutHost : ((docContent && docContent.hostBio) || ''),
    aboutModerator:       resolvedCopy ? resolvedCopy.aboutModerator : ((docContent && docContent.moderatorBio) || ''),
    sponsorDescription:   resolvedCopy ? resolvedCopy.sponsorDescription : ((docContent && docContent.sponsorDescription) || content.aboutSponsor || ''),
    sponsorDescriptions:  resolvedCopy ? (resolvedCopy.sponsorDescriptions || {}) :
                            ((docContent && docContent.sponsorDescriptions && Object.keys(docContent.sponsorDescriptions).length)
                            ? docContent.sponsorDescriptions
                            : (content.aboutSponsors || {})),
    ctaLabel:             content.ctaLabel || 'Request a Seat',
    ctaTension:           content.ctaTension || 'Small group by design',
    lpSource:             resolvedCopy ? resolvedCopy.source : (docContent ? 'doc' : 'content'),
    lpStatus:             (typeof landingPublishStatus_ === 'function') ? landingPublishStatus_(content) : 'published',
    lpPreviewToken:       content._lpPreviewToken || '',
    publicLandingUrl:     webApp + '?view=landing&event=' + slug + (variant === 'b' ? '&v=b' : ''),
    previewUrl:           webApp + '?view=landing&event=' + slug + (variant === 'b' ? '&v=b' : '') +
                            (content._lpPreviewToken ? ('&preview=' + content._lpPreviewToken) : ''),

    // CV73: everything else on the page, so the editor never needs the sheet.
    // getLandingPageSettings_ lives in LandingPageSettings.gs.
    timeDisplay:          (event.startTime ? formatTimeForDisplay_(event.startTime) : '') +
                          (event.endTime ? ' \u2013 ' + formatTimeForDisplay_(event.endTime) : ''),
    settings:             (typeof getLandingPageSettings_ === 'function') ? getLandingPageSettings_(event) : null,
    ux:                   (typeof getEventUxEditorData === 'function') ? getEventUxEditorData(event.row) : null,
    showConfirmedBrands:  (typeof showConfirmedBrands_ === 'function') ? showConfirmedBrands_(event, content) : true,
    confirmedBrands:      (typeof getConfirmedBrandsForEvent_ === 'function') ? getConfirmedBrandsForEvent_(event, content) : []
  };
}

/**
 * Public wrapper for getLandingEditorData_ — google.script.run can only call
 * functions without a trailing underscore. The editor client calls this to
 * re-fetch the form payload after a save / upload / variant switch.
 *
 * @param {number} eventRow - Config row
 * @param {string} variant - 'a' or 'b'
 * @returns {Object|null} editor data payload (or null if event not found)
 */
function getLandingEditorPayload(eventRow, variant) {
  var event = getEventByRow_(eventRow);
  if (!event) return null;
  return getLandingEditorData_(event, variant);
}

/**
 * Save the editable text fields from the LP editor form to Config.
 * Only writes columns whose key is present in the `fields` object — undefined
 * keys are left as-is (so per-section saves don't clobber other sections).
 *
 * Recognized field keys → Config columns:
 *   venueWebsiteUrl       → AE (31)
 *   venueDescription      → AF (32)
 *   hostLinkedinUrl       → AH (34)
 *   moderatorName         → AN (40)
 *   moderatorLinkedinUrl  → AP (42)
 *   sponsorLogoUrls       → AI (35)  [array, joined with `|`]
 *   sponsorWebsiteUrls    → AJ (36)  [array, joined with `|`]
 *
 * Image URL columns (AD/AG/AM/AO/AI for individual logos) are written by
 * uploadLpImage(), not by this function — uploads have their own flow.
 *
 * @param {number} eventRow - Config row
 * @param {Object} fields - Field map; keys not listed above are ignored
 * @returns {Object} { success: true } or { success: false, error: '...' }
 */
function saveLandingFields(eventRow, fields) {
  bustEventsCache_();  // CV78 (Perf.gs)
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  if (!eventRow || !fields) return { success: false, error: 'Missing eventRow or fields.' };
  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    if (!sheet) return { success: false, error: 'Config sheet not found.' };

    var colMap = {
      venueWebsiteUrl:      31, // AE
      venueDescription:     32, // AF
      hostLinkedinUrl:      34, // AH
      moderatorName:        40, // AN
      moderatorLinkedinUrl: 42  // AP
    };

    var keys = Object.keys(fields);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (colMap.hasOwnProperty(k)) {
        var v = fields[k];
        if (v === null || v === undefined) v = '';
        sheet.getRange(eventRow, colMap[k]).setValue(String(v));
      } else if (k === 'sponsorLogoUrls' && Array.isArray(fields[k])) {
        sheet.getRange(eventRow, 35).setValue(fields[k].join('|')); // AI
      } else if (k === 'sponsorWebsiteUrls' && Array.isArray(fields[k])) {
        sheet.getRange(eventRow, 36).setValue(fields[k].join('|')); // AJ
      }
    }

    return { success: true };
  } catch (e) {
    Logger.log('saveLandingFields error: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Upload an image to the event's Drive folder, set sharing to "Anyone with link",
 * write the public URL to the appropriate Config column, and return the URL.
 *
 * Recognized fieldName values:
 *   'venueImageUrl'        → Col AD (30) for variant 'a', AM (39) for variant 'b'
 *   'hostHeadshotUrl'      → Col AG (33)
 *   'moderatorHeadshotUrl' → Col AO (41)
 *   'sponsorLogoUrl'       → appends to Col AI (35) pipe-list (with optional `index` to replace)
 *
 * For sponsor logos, pass `index` in the fieldName via the meta param if you
 * want to replace an existing slot rather than append. Default is append.
 *
 * Image is base64-decoded, written to the event's Drive folder (or a new
 * folder if none exists). Public URL pattern:
 *   https://lh3.googleusercontent.com/d/{fileId}=w800
 *
 * Why lh3 instead of drive.google.com/uc: Google has progressively broken the
 * /uc?export=view endpoint over the past few years — it now redirects through
 * a "confirm download" / "are you a robot" interstitial that browsers can't
 * follow inside an <img src>. The lh3 thumbnail CDN bypasses that and renders
 * cleanly. The Storm King logo in BrandHeader.txt has been on this pattern
 * since the brand-header retrofit (see CLAUDE.md "Logo sizing in BrandHeader").
 *
 * Falls back to the Storm King root photo folder if the event has no Drive
 * folder yet.
 *
 * @param {number} eventRow - Config row
 * @param {string} fieldName - Which field this upload populates (see above)
 * @param {string} variant - 'a' or 'b' (only matters for venueImageUrl)
 * @param {string} base64Data - base64-encoded file bytes
 * @param {string} fileName - original filename (used to derive content type + display name)
 * @param {string} mimeType - MIME type of the upload (e.g. 'image/png')
 * @param {Object} meta - optional { index: number } for sponsor logo slot replacement
 * @returns {Object} { success, url, fieldName, variant, fileId, sponsorIndex } or { success: false, error }
 */
/**
 * CV90: index of the sponsor logo on this event (Config AI) that is the same
 * image as `blob`, or -1. Compares file size first, then an MD5 of the bytes,
 * so it only downloads logos that are the same size. skipIndex is the slot
 * being replaced, if any.
 */
function lpFindDuplicateLogo_(eventRow, blob, skipIndex) {
  try {
    var sheet = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID).getSheetByName('Config');
    var urls = String(sheet.getRange(eventRow, 35).getValue() || '').split('|');
    var bytes = blob.getBytes();
    var newHash = null;
    for (var i = 0; i < urls.length; i++) {
      if (i === skipIndex) continue;
      var m = String(urls[i] || '').match(/\/d\/([A-Za-z0-9_-]{10,})/);
      if (!m) continue;
      try {
        var f = DriveApp.getFileById(m[1]);
        if (f.getSize() !== bytes.length) continue;
        if (newHash === null) newHash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, bytes));
        var oldHash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, f.getBlob().getBytes()));
        if (oldHash === newHash) return i;
      } catch (fe) { /* file gone or not readable: skip it */ }
    }
  } catch (e) {
    Logger.log('lpFindDuplicateLogo_: ' + e.message);
  }
  return -1;
}

function uploadLpImage(eventRow, fieldName, variant, base64Data, fileName, mimeType, meta) {
  bustEventsCache_();  // CV78 (Perf.gs)
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  if (!eventRow || !fieldName || !base64Data) {
    return { success: false, error: 'Missing required parameters.' };
  }
  variant = (variant === 'b') ? 'b' : 'a';
  meta = meta || {};

  try {
    var event = getEventByRow_(eventRow);
    if (!event) return { success: false, error: 'Event not found at row ' + eventRow };

    // Resolve target folder. Prefer the event's Drive folder; fall back to
    // the global photo folder so the upload still succeeds (the public URL
    // works either way — the folder location is just for tidiness).
    var folder;
    if (event.driveFolderId) {
      try {
        folder = DriveApp.getFolderById(event.driveFolderId);
      } catch (e) { /* fall through to fallback */ }
    }
    if (!folder) {
      folder = getOrCreatePhotoFolder_();
    }

    var safeName = String(fileName || ('lp-' + fieldName + '-' + Date.now()));
    var blob = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType || 'image/png', safeName);

    // CV90: don't save a sponsor logo that is the exact same image as a logo
    // already on this event (it happened on Shag House). The editor asks the
    // person and re-sends with allowDuplicate if they really mean it.
    if (fieldName === 'sponsorLogoUrl' && !meta.allowDuplicate) {
      var dupIdx = lpFindDuplicateLogo_(eventRow, blob, (typeof meta.index === 'number') ? meta.index : -1);
      if (dupIdx >= 0) {
        return { success: false, duplicate: true, dupIndex: dupIdx, error: 'Same image as logo ' + (dupIdx + 1) + '.' };
      }
    }
    var file = folder.createFile(blob);

    // CV35 follow-up: setSharing can throw "Access denied: DriveApp." in
    // Workspace tenants where admin policy restricts public link sharing,
    // or when the parent folder lives in a Shared Drive where non-owners
    // can create files but can't change per-file sharing. Wrap so the
    // upload still succeeds — the lh3 CDN URL we return below works as
    // long as the parent folder is itself publicly accessible (which the
    // event Drive folder is, set up at event-creation time). Logging the
    // failure so the editor can degrade gracefully without surfacing a
    // confusing "Access denied" error to Evin for an upload that
    // actually wrote the file fine.
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (sharingErr) {
      Logger.log('uploadLpImage: setSharing failed (file written successfully, public URL inherits from parent folder): ' + sharingErr.message);
    }

    var fileId = file.getId();
    // lh3 CDN URL — see function docstring for why /uc?export=view is broken.
    // Width hint w800 is fine for venue heros and headshots; the LP and editor
    // both render images at <= 800px effective width. Larger sizes also work
    // (=w1600, =w2000) if a future surface needs it.
    var publicUrl = 'https://lh3.googleusercontent.com/d/' + fileId + '=w800';

    // Write the URL into the right Config column based on fieldName.
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    var sponsorIndex = -1;

    if (fieldName === 'venueImageUrl') {
      var venueCol = (variant === 'b') ? 39 : 30; // AM or AD
      // CV78: meta.append adds the photo to the banner list (pipe-separated)
      // instead of replacing it. The editor's "Add photo" sends append; the
      // original single-photo drop zone still replaces.
      if (meta.append) {
        var curRaw = String(sheet.getRange(eventRow, venueCol).getValue() || '');
        var cur = curRaw.split('|').map(function(x) { return x.trim(); }).filter(function(x) { return x; });
        cur.push(publicUrl);
        sheet.getRange(eventRow, venueCol).setValue(cur.slice(0, 8).join('|'));
      } else {
        // Replace the lead photo; any extra banner photos stay.
        var keepRaw = String(sheet.getRange(eventRow, venueCol).getValue() || '');
        var keep = keepRaw.split('|').map(function(x) { return x.trim(); }).filter(function(x) { return x; });
        keep[0] = publicUrl;
        sheet.getRange(eventRow, venueCol).setValue(keep.join('|'));
      }
    } else if (fieldName === 'hostHeadshotUrl') {
      sheet.getRange(eventRow, 33).setValue(publicUrl); // AG
    } else if (fieldName === 'moderatorHeadshotUrl') {
      sheet.getRange(eventRow, 41).setValue(publicUrl); // AO
    } else if (fieldName === 'sponsorLogoUrl') {
      // Append-or-replace into the AI pipe-list (col 35).
      var existingRaw = sheet.getRange(eventRow, 35).getValue();
      var arr = existingRaw ? String(existingRaw).split('|').map(function(s) { return s.trim(); }).filter(function(s) { return s; }) : [];
      if (typeof meta.index === 'number' && meta.index >= 0 && meta.index < arr.length) {
        arr[meta.index] = publicUrl;
        sponsorIndex = meta.index;
      } else {
        arr.push(publicUrl);
        sponsorIndex = arr.length - 1;
      }
      sheet.getRange(eventRow, 35).setValue(arr.join('|'));
    } else {
      return { success: false, error: 'Unknown fieldName: ' + fieldName };
    }

    return {
      success: true,
      url: publicUrl,
      fieldName: fieldName,
      variant: variant,
      fileId: fileId,
      sponsorIndex: sponsorIndex
    };
  } catch (e) {
    Logger.log('uploadLpImage error: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Remove a sponsor logo URL from the AI pipe-list at a given index. Used by
 * the "remove" button next to each logo slot in the editor. Does NOT delete
 * the underlying Drive file (cheap to leave around; future cleanup pass can
 * sweep orphaned uploads).
 *
 * @param {number} eventRow - Config row
 * @param {number} index - 0-indexed slot to remove
 * @returns {Object} { success: true, sponsorLogoUrls: [...] } or { success: false, error }
 */
function removeSponsorLogo(eventRow, index) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  if (!eventRow || typeof index !== 'number') {
    return { success: false, error: 'Missing eventRow or index.' };
  }
  try {
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    var raw = sheet.getRange(eventRow, 35).getValue(); // AI
    var arr = raw ? String(raw).split('|').map(function(s) { return s.trim(); }).filter(function(s) { return s; }) : [];
    if (index < 0 || index >= arr.length) {
      return { success: false, error: 'Index out of range.' };
    }
    arr.splice(index, 1);
    sheet.getRange(eventRow, 35).setValue(arr.join('|'));

    // Also trim the parallel website URL list at the same index if it's long enough.
    var rawW = sheet.getRange(eventRow, 36).getValue(); // AJ
    var arrW = rawW ? String(rawW).split('|').map(function(s) { return s.trim(); }).filter(function(s) { return s; }) : [];
    if (index < arrW.length) {
      arrW.splice(index, 1);
      sheet.getRange(eventRow, 36).setValue(arrW.join('|'));
    }

    return { success: true, sponsorLogoUrls: arr, sponsorWebsiteUrls: arrW };
  } catch (e) {
    Logger.log('removeSponsorLogo error: ' + e.message);
    return { success: false, error: e.message };
  }
}

/**
 * Build the Whitney three-beat host/moderator bio prompt.
 * Three beats:
 *   1. Stakes — what they care about, why they're worth listening to
 *   2. Credibility — current role + the experiences that make them credible
 *   3. Session framing — how they bring this lens to the event topic
 *
 * Tone: marketing-grade, warm, no AI tells (no em-dashes, no filler words,
 * no tightly parallel three-part lists, no "actually", no "haven't lived up
 * to the hype", etc.). ~120-150 words.
 *
 * Whitney's bio is included as the few-shot example.
 *
 * @param {Object} event - Event projection
 * @param {string} role - 'Host' or 'Moderator'
 * @param {string} personName - Person's name (host or moderator)
 * @returns {string} Prompt text
 */
function buildHostBioPrompt_(event, role, personName) {
  var topic = event.eventTopic || event.eventName || 'the event topic';
  var sponsorLine = event.sponsors ? ('Sponsor: ' + event.sponsors + '\n') : '';
  var hostLabel = (role === 'Moderator') ? 'moderator' : 'host';

  return 'You are writing the ' + hostLabel + ' bio for a Storm King Exec Network landing page.\n\n' +
    'EVENT CONTEXT:\n' +
    '- Topic: ' + topic + '\n' +
    sponsorLine +
    '- ' + role + ': ' + (personName || 'TBD') + '\n\n' +
    'STRUCTURE — three beats, woven into AT MOST 2 short paragraphs:\n' +
    '1. Stakes: what they care about and why their perspective is worth hearing on this topic.\n' +
    '2. Credibility: current role plus the specific experiences that earned them the seat.\n' +
    '3. Session framing: the lens they bring to this particular discussion.\n' +
    // CV54: the Storm King Event Marketing Standard applies to bios too. A host
    // bio that reads as a vendor credential is the sneakiest version of
    // sponsor-as-subject drift, since the bio is nominally about a person.
    'POSITIONING (Storm King Event Marketing Standard): this person is a participant and a host, NOT a vendor with a solution. Beat 3 should read as a question or tension they are still working through, not as expertise they will deliver to the room. Never imply they will present, demo, teach, or walk the room through an approach. If the person works for the sponsor, their credibility comes from operating experience rather than from the sponsor\'s product. No product feature language, no customer-outcome claims, no "helps companies do X" framing.\n' +
    'Do NOT make each beat its own paragraph. That makes the bio feel mechanical and AI-generated. Combine beats 1+2 into one paragraph and put beat 3 in a short second paragraph, or run all three together in a single tight paragraph.\n\n' +
    'LENGTH — 100-130 words. Hard cap at 130. Tighter is better.\n\n' +
    'VOICE TIGHTENING (HARD RULES — non-negotiable):\n' +
    '- No em-dashes anywhere. Use periods or commas.\n' +
    '- No opening clichés: "X live and die by Y", "for X, the Y is everything", "in the world of X", "X is at the heart of Y".\n' +
    '- No closing clichés: "either build X or burn through Y", "the difference between X and Y", "what works and what falls apart", "X or nothing", "with nothing to show for".\n' +
    '- No "X and Y" / "X or Y" parallel constructions for emphasis or as the punchline of a sentence. Vary sentence shape — some short and declarative, some longer with subordinate clauses, but no balanced binaries.\n' +
    '- No filler words: "actually", "really", "truly", "firsthand", "in many ways", "at the end of the day", "when it comes to", "lasting".\n' +
    '- No AI clichés: "haven\'t lived up to the hype", "tackle the work", "bring together", "navigate the complexity", "hard-won lessons", "watched X become Y", "the gap between X and Y is widest".\n' +
    '- No tightly parallel three-part lists ("the X that..., the Y that..., and the Z that...").\n' +
    '- No marketing buzz: "thought leader", "synergy", "cutting-edge", "transform", "disrupt", "bridges the gap", "moves the needle", "needle-moving", "operator\'s perspective".\n' +
    '- No markdown bold or italics. Plain prose.\n' +
    '- Do not start with the person\'s name. The LP renders the name above the bio.\n' +
    '- Do not invent specifics. If the source material doesn\'t give a number, a company name, or a metric, do not make one up.\n\n' +
    'FEW-SHOT EXAMPLE (different person, different topic — match the voice and the compactness, not the content. Note: 2 paragraphs, ~115 words, no parallel-construction punchlines, no opening/closing clichés):\n' +
    'Sarah runs marketing at a Series C SaaS company where every dollar of demand gen has to be defensible by the next board meeting. She owns a team of nine across six channels, and her last two years have been spent rebuilding the attribution stack after the iOS 14 fallout reshuffled what they could measure.\n\n' +
    'Before this role she spent four years at a holding-company agency, building measurement models for Fortune 500 retail brands. She brings to this conversation a question she\'s still working through: which frameworks actually survive contact with a real budget, once the analytics team and the CFO are in the same room.\n\n' +
    'NOW WRITE THE BIO.\n' +
    'Use the source material below to extract the role, experiences, and topic angle. Do not copy phrases verbatim from the source. Aim for 100-130 words across at most 2 paragraphs.\n\n' +
    'SOURCE MATERIAL:\n';
}

/**
 * Find an H2 paragraph by heading text and replace the body content under it
 * with the given paragraphs. The body is everything from after the matched H2
 * up to (but not including) the next H2 or the end of the doc body.
 *
 * Used by generateHostBio / generateModeratorBio to rewrite the Host Bio /
 * Moderator Bio sections of the LP doc without touching the rest of the doc.
 *
 * Heading match is case-insensitive and trim-tolerant.
 *
 * @param {string} docId - Google Doc ID
 * @param {string} headingText - The H2 heading to target ('Host Bio', 'Moderator Bio', etc.)
 * @param {string} content - The new section body (newline-separated paragraphs)
 * @returns {boolean} true if section was found and rewritten, false otherwise
 */
function writeLandingDocSection_(docId, headingText, content) {
  if (!docId || !headingText) return false;

  var doc;
  try {
    doc = DocumentApp.openById(docId);
  } catch (e) {
    Logger.log('writeLandingDocSection_: cannot open doc ' + docId + ': ' + e.message);
    return false;
  }

  var body = doc.getBody();
  var paragraphs = body.getParagraphs();
  var target = headingText.trim().toLowerCase();

  // Locate the matching H2 paragraph index.
  var headingIdx = -1;
  for (var i = 0; i < paragraphs.length; i++) {
    var p = paragraphs[i];
    if (p.getHeading() === DocumentApp.ParagraphHeading.HEADING2) {
      if (p.getText().trim().toLowerCase() === target) {
        headingIdx = i;
        break;
      }
    }
  }
  if (headingIdx === -1) {
    Logger.log('writeLandingDocSection_: heading "' + headingText + '" not found in doc ' + docId);
    return false;
  }

  // Find the next H2 (or end of body) — that's where the section ends.
  var nextHeadingIdx = paragraphs.length;
  for (var j = headingIdx + 1; j < paragraphs.length; j++) {
    if (paragraphs[j].getHeading() === DocumentApp.ParagraphHeading.HEADING2) {
      nextHeadingIdx = j;
      break;
    }
  }

  // When this section runs to the end of the body, the paragraphs we're about to
  // remove include the body's final child. Google Docs refuses to remove the last
  // paragraph in the body (removeFromParent throws), which previously left the old
  // text in place while the new text got inserted above it — the section ended up
  // showing BOTH the edited copy and the stale original (only the last section in
  // the doc, e.g. Sponsor Description, was affected). Append a sentinel blank at the
  // very end first so none of the old section paragraphs is the body's last child;
  // then they all delete cleanly. The sentinel doubles as the trailing blank we'd
  // otherwise add for spacing before the next H2.
  var runsToEnd = (nextHeadingIdx === paragraphs.length);
  if (runsToEnd) {
    body.appendParagraph('');
  }

  // Remove the existing body paragraphs in [headingIdx+1, nextHeadingIdx).
  // Iterate backwards to keep indexes stable. Use removeFromParent on each.
  for (var k = nextHeadingIdx - 1; k > headingIdx; k--) {
    try {
      paragraphs[k].removeFromParent();
    } catch (rmErr) {
      Logger.log('writeLandingDocSection_: removeFromParent failed at idx ' + k + ': ' + rmErr.message);
    }
  }

  // Insert new paragraphs right after the heading. Body.insertParagraph wants
  // the child index in body.getNumChildren()-space — getChildIndex on the
  // heading paragraph gives us that. We insert at heading-child-index + 1
  // and increment for each subsequent line.
  var headingChildIdx = body.getChildIndex(paragraphs[headingIdx]);
  var lines = String(content || '').split('\n');
  // Trim trailing blank lines but keep internal blank lines (paragraph breaks).
  while (lines.length > 0 && !lines[lines.length - 1].trim()) {
    lines.pop();
  }
  // If empty, fall through with an empty paragraph so the section isn't visually
  // collapsed against the next H2.
  if (lines.length === 0) lines = [''];

  for (var m = 0; m < lines.length; m++) {
    body.insertParagraph(headingChildIdx + 1 + m, lines[m]);
  }

  // Add a trailing blank paragraph so the next H2 has breathing room — unless we
  // already appended a sentinel blank at the end for the runs-to-end case.
  if (!runsToEnd) {
    body.insertParagraph(headingChildIdx + 1 + lines.length, '');
  }

  doc.saveAndClose();
  bustLandingDocCache_(docId);
  return true;
}

/**
 * Generate a Host Bio for the event's LP via Claude and write it into the LP
 * doc's `## Host Bio` section. Modeled after generateBioFromPDF — same Claude
 * call shape (text or PDF source), same markdown-strip pass, same save flow,
 * just targets the LP doc instead of the Enrichment sheet.
 *
 * @param {number} eventRow - Config row
 * @param {string} variant - 'a' or 'b' (defaults to 'a' if missing/invalid)
 * @param {string} sourceType - 'pdf' or 'text'
 * @param {string} sourceData - base64 PDF bytes (when sourceType='pdf') or the LinkedIn About+Experience paste (when sourceType='text')
 * @returns {Object} { success, bio, docUrl } or { success: false, error }
 */
function generateHostBio(eventRow, variant, sourceType, sourceData) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  return generateLpRoleBio_(eventRow, variant, 'Host', sourceType, sourceData);
}

/**
 * Generate a Moderator Bio. Parallel to generateHostBio.
 */
function generateModeratorBio(eventRow, variant, sourceType, sourceData) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  return generateLpRoleBio_(eventRow, variant, 'Moderator', sourceType, sourceData);
}

/**
 * Internal: shared engine for generateHostBio / generateModeratorBio.
 *
 * @param {number} eventRow
 * @param {string} variant - 'a' or 'b'
 * @param {string} role - 'Host' or 'Moderator'
 * @param {string} sourceType - 'pdf' or 'text'
 * @param {string} sourceData - base64 (pdf) or raw text (text)
 */
function generateLpRoleBio_(eventRow, variant, role, sourceType, sourceData) {
  variant = (variant === 'b') ? 'b' : 'a';
  if (role !== 'Host' && role !== 'Moderator') {
    return { success: false, error: 'Invalid role: ' + role };
  }
  if (sourceType !== 'pdf' && sourceType !== 'text') {
    return { success: false, error: 'sourceType must be "pdf" or "text".' };
  }
  if (!sourceData) return { success: false, error: 'No source data provided.' };

  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found at row ' + eventRow };

  // The bio is saved into Event Content even when no LP doc exists yet.
  // A doc, when present, is updated as an optional export.
  var lpFields = getLpConfigFields_(event.row) || {};
  var docId = (variant === 'b' && lpFields.lpDocIdB) ? lpFields.lpDocIdB : lpFields.lpDocIdA;

  var personName = (role === 'Moderator') ? (lpFields.moderatorName || '') : (event.host || '');
  var basePrompt = buildHostBioPrompt_(event, role, personName);

  var bio = '';
  try {
    if (sourceType === 'pdf') {
      bio = callClaudeWithPDF_(basePrompt + '(See attached LinkedIn profile PDF for the source material.)', sourceData);
    } else {
      bio = callClaude_(basePrompt + String(sourceData));
    }
  } catch (claudeErr) {
    return { success: false, error: 'Claude error: ' + claudeErr.message };
  }

  // Strip any markdown formatting Claude may have emitted (matches
  // generateBioFromPDF's cleanup pattern).
  bio = String(bio || '')
    .replace(/^\s*#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .trim();

  var fieldName = (role === 'Moderator') ? 'aboutModerator' : 'aboutHost';
  var bioPatch = {};
  bioPatch[fieldName] = bio;
  var docs = (typeof lpDocsForSave_ === 'function') ? lpDocsForSave_(event, variant) : { active: null, variantA: null, activeId: docId };
  if (!docId) docId = docs.activeId;
  saveStructuredLandingPatch_(event.eventName, variant, bioPatch, docs.active, docs.variantA);

  var sectionHeading = (role === 'Moderator') ? 'Moderator Bio' : 'Host Bio';
  var docUrl = '';
  if (docId) {
    try {
      if (writeLandingDocSection_(docId, sectionHeading, bio)) {
        docUrl = 'https://docs.google.com/document/d/' + docId + '/edit';
      }
    } catch (writeErr) {
      Logger.log('generateLpRoleBio_ doc write: ' + writeErr.message);
    }
  }
  return { success: true, bio: bio, docUrl: docUrl, lpSource: 'structured' };
}

/**
 * CV53: manually rewrite the LP doc's "About" section with prose typed
 * directly in the LP Editor's "About the Event" card, instead of requiring
 * Evin/Kristen to open the LP doc itself. Mirrors saveLpRoleBio /
 * saveLpSponsorDescription — same doc-write pattern, just targeting the
 * "About" heading (no role/sponsor-name branching needed since there's only
 * one About section per doc).
 *
 * @param {number} eventRow
 * @param {string} variant - 'a' or 'b'
 * @param {string} aboutText - The About copy to write
 */
function saveLpAboutEvent(eventRow, variant, aboutText) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  variant = (variant === 'b') ? 'b' : 'a';
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var docs = lpDocsForSave_(event, variant);
  var docId = docs.activeId;
  saveStructuredLandingPatch_(event.eventName, variant, { aboutEvent: String(aboutText || '') }, docs.active, docs.variantA);

  var docUrl = '';
  if (docId) {
    try {
      if (writeLandingDocSection_(docId, 'About', String(aboutText || ''))) {
        docUrl = 'https://docs.google.com/document/d/' + docId + '/edit';
      }
    } catch (writeErr) {
      Logger.log('saveLpAboutEvent doc write: ' + writeErr.message);
    }
  }
  return { success: true, lpSource: 'structured', docUrl: docUrl };
}

/**
 * Manually rewrite the LP doc's Host Bio / Moderator Bio section with prose
 * the user typed/edited directly in the editor (skipping Claude). Used by the
 * "Save Bio" button on the editor's bio modal "Edit" tab.
 *
 * @param {number} eventRow
 * @param {string} variant - 'a' or 'b'
 * @param {string} role - 'Host' or 'Moderator'
 * @param {string} bioText - The bio prose to write
 */
function saveLpRoleBio(eventRow, variant, role, bioText) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  variant = (variant === 'b') ? 'b' : 'a';
  if (role !== 'Host' && role !== 'Moderator') {
    return { success: false, error: 'Invalid role: ' + role };
  }
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var field = (role === 'Moderator') ? 'aboutModerator' : 'aboutHost';
  var patch = {};
  patch[field] = String(bioText || '');
  var docs = lpDocsForSave_(event, variant);
  var docId = docs.activeId;
  saveStructuredLandingPatch_(event.eventName, variant, patch, docs.active, docs.variantA);

  var sectionHeading = (role === 'Moderator') ? 'Moderator Bio' : 'Host Bio';
  var docUrl = '';
  if (docId) {
    try {
      if (writeLandingDocSection_(docId, sectionHeading, String(bioText || ''))) {
        docUrl = 'https://docs.google.com/document/d/' + docId + '/edit';
      }
    } catch (writeErr) {
      Logger.log('saveLpRoleBio doc write: ' + writeErr.message);
    }
  }
  return { success: true, lpSource: 'structured', docUrl: docUrl };
}

/**
 * CV34: write a per-sponsor description block into the LP doc's matching H2
 * section. For multi-sponsor events the editor renders one textarea per
 * sponsor and saves each independently via this function. Heading text is
 * either:
 *   - "Sponsor Description: {Name}"   (multi-sponsor doc structure)
 *   - "Sponsor Description"           (single-sponsor — falls back to legacy heading)
 *
 * The matching is case-insensitive (writeLandingDocSection_ handles that
 * already). If no per-sponsor heading is found and the event is multi-sponsor
 * (suggesting the doc was created pre-CV34 or before the multi-sponsor flow
 * filled in the keys), we attempt to write to the legacy single heading as
 * a graceful fallback. Caller can recover by re-creating the LP doc.
 *
 * @param {number} eventRow
 * @param {string} variant - 'a' or 'b'
 * @param {string} sponsorName - Exact sponsor name as it appears in Col C (or empty for single-sponsor)
 * @param {string} descriptionText
 * @returns {Object} { success } or { success:false, error }
 */
function saveLpSponsorDescription(eventRow, variant, sponsorName, descriptionText) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  variant = (variant === 'b') ? 'b' : 'a';
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var trimmedName = String(sponsorName || '').trim();
  var body = String(descriptionText || '');
  var patch = {};
  if (!trimmedName) patch.aboutSponsor = body;
  else {
    patch.aboutSponsors = {};
    patch.aboutSponsors[trimmedName] = body;
  }

  var docs = lpDocsForSave_(event, variant);
  var docId = docs.activeId;
  saveStructuredLandingPatch_(event.eventName, variant, patch, docs.active, docs.variantA);

  if (!docId) return { success: true, lpSource: 'structured', docUrl: '' };

  var docUrl = 'https://docs.google.com/document/d/' + docId + '/edit';
  try {
    if (!trimmedName) {
      writeLandingDocSection_(docId, 'Sponsor Description', body);
      return { success: true, lpSource: 'structured', docUrl: docUrl };
    }
    var sectionHeading = 'Sponsor Description: ' + trimmedName;
    if (writeLandingDocSection_(docId, sectionHeading, body)) {
      return { success: true, lpSource: 'structured', docUrl: docUrl };
    }
    if (writeLandingDocSection_(docId, 'Sponsor Description', body)) {
      return { success: true, lpSource: 'structured', docUrl: docUrl, warning: 'Wrote to legacy single Sponsor Description section. Re-create the LP doc to get per-sponsor sections.' };
    }
  } catch (writeErr) {
    Logger.log('saveLpSponsorDescription doc write: ' + writeErr.message);
  }
  return { success: true, lpSource: 'structured', docUrl: docUrl };
}

/**
 * Create Variant B by cloning Variant A's LP doc into the event's Drive folder
 * and copying Variant A's venue image URL into the Variant B slot.
 *
 * Mirrors createLandingDoc_'s side effects: writes the new doc ID into Config
 * Col AL and copies AD into AM. The cloned doc keeps the same H2 section
 * structure (About / Host Bio / Moderator Bio / Sponsor Description) so the
 * existing editor flows continue to work against it without modification.
 *
 * Idempotent: if Col AL already has a doc ID, this returns the existing
 * Variant B URL rather than creating a second clone.
 *
 * @param {number} eventRow - Config row
 * @param {string} variantLetter - Currently only 'b' is supported (V1 caps at A/B)
 * @returns {Object} { success, docUrl, docId } or { success: false, error }
 */
function createLandingVariant(eventRow, variantLetter) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  variantLetter = (variantLetter || 'b').toLowerCase();
  if (variantLetter !== 'b') {
    return { success: false, error: 'V1 only supports creating Variant B.' };
  }

  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found at row ' + eventRow };

  var lpFields = getLpConfigFields_(event.row) || {};
  if (!lpFields.lpDocIdA) {
    return { success: false, error: 'No Variant A LP doc exists yet. Run "Generate All Event Content" first.' };
  }
  if (lpFields.lpDocIdB) {
    return {
      success: true,
      docId: lpFields.lpDocIdB,
      docUrl: 'https://docs.google.com/document/d/' + lpFields.lpDocIdB + '/edit',
      alreadyExisted: true
    };
  }

  try {
    var sourceFile = DriveApp.getFileById(lpFields.lpDocIdA);
    var newName = event.eventName + ' Landing Page (Variant B)';
    var copy = sourceFile.makeCopy(newName);
    var copyId = copy.getId();

    // Move into event folder if we have one.
    if (event.driveFolderId) {
      try {
        var folder = DriveApp.getFolderById(event.driveFolderId);
        folder.addFile(copy);
        DriveApp.getRootFolder().removeFile(copy);
      } catch (mvErr) {
        Logger.log('createLandingVariant: could not move copy into event folder: ' + mvErr.message);
      }
    }

    // Update the H1 in the cloned doc so the variant label is correct.
    try {
      var newDoc = DocumentApp.openById(copyId);
      var newBody = newDoc.getBody();
      var headParas = newBody.getParagraphs();
      // Re-tag the "Landing Page (Variant A)" H2 line if present.
      for (var i = 0; i < headParas.length; i++) {
        var hp = headParas[i];
        if (hp.getHeading() === DocumentApp.ParagraphHeading.HEADING2 &&
            hp.getText().trim().toLowerCase() === 'landing page (variant a)') {
          hp.setText('Landing Page (Variant B)');
          break;
        }
      }
      newDoc.saveAndClose();
    } catch (renameErr) {
      Logger.log('createLandingVariant: could not relabel variant header: ' + renameErr.message);
    }

    // Persist into Config: AL = copy ID, AM = copy of AD's venue image URL.
    var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
    var sheet = ss.getSheetByName('Config');
    sheet.getRange(event.row, 38).setValue(copyId); // AL
    if (lpFields.venueImageUrl) {
      // CV78: copy every venue photo, not just the first.
      sheet.getRange(event.row, 39).setValue((lpFields.venueImages || [lpFields.venueImageUrl]).join('|')); // AM
    }

    bustLandingDocCache_(copyId);

    return {
      success: true,
      docId: copyId,
      docUrl: 'https://docs.google.com/document/d/' + copyId + '/edit'
    };
  } catch (e) {
    Logger.log('createLandingVariant error: ' + e.message);
    return { success: false, error: e.message };
  }
}


// ===========================================
// RSVP CONFIRMATION EMAIL + CALENDAR INVITE
// ===========================================

/**
 * Map timezone abbreviations to IANA timezone IDs for .ics generation.
 */
var TZ_MAP = {
  'ET': 'America/New_York',
  'CT': 'America/Chicago',
  'MT': 'America/Denver',
  'PT': 'America/Los_Angeles'
};

/**
 * Send RSVP confirmation email with a link to the Google Calendar event.
 * Reads email copy from the confirmation Google Doc if available, otherwise uses a default.
 * Sends from CONFIG.CONFIRMATION_FROM_EMAIL (Stan) via GmailApp.
 *
 * @param {Object} event - Event object
 * @param {string} guestEmail - Guest's email address
 * @param {string} guestName - Guest's full name
 */
function sendRsvpConfirmationEmail_(event, guestEmail, guestName, cancelUrl) {
  if (!guestEmail) return;

  var firstName = guestName ? guestName.split(' ')[0] : '';

  // Try to read custom email content from the Google Doc
  var eventContent = getEventContent_(event.eventName) || {};
  var emailData = readEmailDocContent_(eventContent._confirmationDocUrl);

  var subject, bodyText;

  if (emailData) {
    subject = emailData.subject;
    bodyText = emailData.body;
  } else {
    // Default fallback template
    var displayName = event.externalEventName || event.eventName;
    subject = "You're confirmed \u2014 " + displayName;
    var dateLine = event.eventDate || 'TBD';
    // CV70: "Tuesday, October 20, 2026" instead of the raw "2026-10-20".
    var dateParts = String(event.eventDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateParts) {
      dateLine = Utilities.formatDate(new Date(+dateParts[1], +dateParts[2] - 1, +dateParts[3]),
        Session.getScriptTimeZone(), 'EEEE, MMMM d, yyyy');
    }
    var timeLine = '';
    if (event.startTime && event.endTime) {
      timeLine = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
      if (event.timezone) timeLine += ' ' + event.timezone;
    }
    var venueLine = event.venue && event.venue.toLowerCase() !== 'virtual' ? event.venue : '';
    if (venueLine && event.city) venueLine += ', ' + event.city;
    var mdLines = '';  // CV94: multi-day events list the guest's own days (MultiDay.gs)
    try { if (typeof mdConfirmationLines_ === 'function') mdLines = mdConfirmationLines_(event, guestEmail); } catch (mdErr) {}

    bodyText = 'Hi {{first_name}},\n\n' +
      'Thank you for confirming your attendance at ' + displayName + '.\n\n' +
      'Here are the details:\n' +
      (mdLines ? mdLines : 'Date: ' + dateLine + '\n' +
      (timeLine ? 'Time: ' + timeLine + '\n' : '')) +
      (venueLine ? 'Venue: ' + venueLine + '\n' : '') +
      '\n[CALENDAR LINK]\n\n' +
      'If you need to make any changes, please reach out to ' + CONFIG.CONFIRMATION_CONTACT_EMAIL + '.\n\n' +
      'We look forward to seeing you!';
  }

  // Replace {{first_name}} placeholder
  if (firstName) {
    bodyText = bodyText.replace(/\{\{first_name\}\}/g, firstName);
  } else {
    bodyText = bodyText.replace(/Hi \{\{first_name\}\},/g, 'Hi,');
    bodyText = bodyText.replace(/\{\{first_name\}\}/g, 'there');
  }

  // CV62: cancel link, so an approved guest can release their own seat. A guest
  // list only reflects reality if leaving is as easy as joining, and a released
  // seat is the input to the waitlist decision. Same token pattern as the
  // calendar link below, so the plain-text and HTML bodies can render it
  // differently: a per-event doc template's {{cancel_link}} becomes the token if
  // present, otherwise a closing line is appended.
  var cancelTokenAll = /\[CANCEL[ _]LINK\]/g;
  if (cancelUrl) {
    if (bodyText.indexOf('{{cancel_link}}') > -1) {
      bodyText = bodyText.replace(/\{\{cancel_link\}\}/g, '[CANCEL LINK]');
    } else if (!emailData) {
      // CV70: only the default template gets the release line added. An event
      // with its own confirmation doc decides for itself: put {{cancel_link}} in
      // the doc to keep the link, leave it out to drop it. The 10/20 Miami host
      // found the link too transactional for a small dinner.
      bodyText = bodyText +
        '\n\nIf your plans change, you can release your seat so we can offer it to someone on the list.\n' +
        '[CANCEL LINK]';
    }
  } else {
    // No cancel link for this send (a no-approval event, or a pre-CV62 caller
    // that passes three arguments). Strip the template token so it never ships.
    bodyText = bodyText.replace(/\{\{cancel_link\}\}/g, '');
  }

  // CV59: link to the calendar event instead of attaching an .ics. The token is
  // substituted twice, once for each body, so the plain-text fallback carries the
  // raw URL and the HTML body carries the anchor. [CALENDAR LINK] survives HTML
  // escaping untouched (no special characters), which is why the substitution
  // happens after escaping rather than before.
  var mdCalEv = null;  // CV94: multi-day links the guest's first day
  try { if (typeof mdCalendarEventFor_ === 'function') mdCalEv = mdCalendarEventFor_(event, guestEmail); } catch (mdErr2) {}
  var calUrl = buildCalendarEventUrl_(mdCalEv || event);
  var calTokenTest = /\[CALENDAR[ _]LINK\]/i;
  var calTokenAll = /\[CALENDAR[ _]LINK\]/g;

  if (calUrl && !calTokenTest.test(bodyText)) {
    // Copy written before CV59 (a per-event confirmation doc) can still promise an
    // attachment. Swap that sentence for the token so the email stops claiming
    // something it no longer sends; append the token if there is nothing to swap.
    var attachedSentence = /^.*calendar invite.*(?:attach|enclos).*$/im;
    if (attachedSentence.test(bodyText)) {
      bodyText = bodyText.replace(attachedSentence, '[CALENDAR LINK]');
    } else {
      bodyText = bodyText + '\n\n[CALENDAR LINK]';
    }
  }

  var plainBody, htmlBody;
  if (calUrl) {
    plainBody = bodyText.replace(calTokenAll, 'Calendar Event: ' + calUrl);
  } else {
    // No calendar event on this row. Drop the token rather than shipping the
    // literal placeholder, and collapse the blank line it leaves behind.
    plainBody = bodyText.replace(calTokenAll, '').replace(/\n{3,}/g, '\n\n').trim();
  }
  plainBody = cancelUrl
    ? plainBody.replace(cancelTokenAll, 'Release my seat: ' + cancelUrl)
    : plainBody.replace(cancelTokenAll, '').replace(/\n{3,}/g, '\n\n').trim();
  htmlBody = buildConfirmationHtml_(bodyText, calUrl, cancelUrl);

  // CV76: a test copy sends every guest email to the tester instead.
  var routedC = testModeRoute_(guestEmail, subject);
  guestEmail = routedC.to; subject = routedC.subject;

  // Send via GmailApp (supports 'from' alias)
  try {
    GmailApp.sendEmail(guestEmail, subject, plainBody, {
      from: CONFIG.CONFIRMATION_FROM_EMAIL,
      name: 'Storm King Consulting',
      htmlBody: htmlBody
    });
    Logger.log('Sent RSVP confirmation to ' + guestEmail + ' for ' + event.eventName +
      (calUrl ? ' (calendar link included)' : ' (no calendar link available)'));
  } catch (e) {
    // Fallback to MailApp if GmailApp alias fails
    try {
      MailApp.sendEmail(guestEmail, subject, plainBody, {
        name: 'Storm King Consulting',
        htmlBody: htmlBody
      });
      Logger.log('Sent RSVP confirmation via MailApp fallback to ' + guestEmail);
    } catch (e2) {
      Logger.log('Confirmation email failed for ' + guestEmail + ': ' + e2.message);
      // CV69: rethrow so finalizeRsvpRow_ knows nothing went out and leaves the
      // row unstamped for the sweep. This used to be swallowed.
      throw new Error('GmailApp: ' + e.message + ' / MailApp: ' + e2.message);
    }
  }
}


/**
 * Build an .ics (iCalendar) file as a Blob for a calendar invite attachment.
 *
 * NOT CALLED as of CV59. The RSVP confirmation used to attach this; it now links
 * to the calendar event instead. Kept because the approval-flow and reminder
 * emails are the obvious next callers, and because the mime type here is the
 * hard-won part: text/calendar makes Gmail treat the file as an invitation and
 * hide it, application/ics makes it show as a real attachment.
 *
 * @param {Object} event - Event object
 * @param {string} guestEmail - Attendee email
 * @returns {Blob|null} The .ics file blob, or null if insufficient data
 */
function buildIcsInvite_(event, guestEmail) {
  if (!event.eventDate) return null;

  var tz = TZ_MAP[event.timezone] || TZ_MAP['ET'] || 'America/New_York';
  var dateParts = event.eventDate.split('-');
  var dateObj = new Date(parseInt(dateParts[0], 10), parseInt(dateParts[1], 10) - 1, parseInt(dateParts[2], 10));

  var dtStart, dtEnd;

  if (event.startTime && event.endTime) {
    var startDt = new Date(dateObj);
    var endDt = new Date(dateObj);
    var startParts = parseTimeValue_(event.startTime);
    var endParts = parseTimeValue_(event.endTime);
    startDt.setHours(startParts.hours, startParts.minutes, 0);
    endDt.setHours(endParts.hours, endParts.minutes, 0);

    // Format as YYYYMMDDTHHMMSS
    dtStart = formatIcsDateTime_(startDt);
    dtEnd = formatIcsDateTime_(endDt);
  } else {
    // All-day event
    var dayStr = Utilities.formatDate(dateObj, 'UTC', 'yyyyMMdd');
    var nextDay = new Date(dateObj);
    nextDay.setDate(nextDay.getDate() + 1);
    var nextDayStr = Utilities.formatDate(nextDay, 'UTC', 'yyyyMMdd');
    dtStart = dayStr;
    dtEnd = nextDayStr;
  }

  var displayName = event.externalEventName || event.eventName;
  var location = '';
  if (event.venue && event.venue.toLowerCase() !== 'virtual') {
    location = event.venue;
    if (event.city) location += ', ' + event.city;
  }

  var uid = (event.calendarEventId || Utilities.getUuid()) + '@stormkingconsulting.co';
  var now = Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'");

  var ics = 'BEGIN:VCALENDAR\r\n' +
    'VERSION:2.0\r\n' +
    'PRODID:-//Storm King Consulting//RSVP Dashboard//EN\r\n' +
    'CALSCALE:GREGORIAN\r\n' +
    'METHOD:REQUEST\r\n' +
    'BEGIN:VEVENT\r\n' +
    'UID:' + uid + '\r\n' +
    'DTSTAMP:' + now + '\r\n';

  if (event.startTime && event.endTime) {
    ics += 'DTSTART;TZID=' + tz + ':' + dtStart + '\r\n' +
      'DTEND;TZID=' + tz + ':' + dtEnd + '\r\n';
  } else {
    ics += 'DTSTART;VALUE=DATE:' + dtStart + '\r\n' +
      'DTEND;VALUE=DATE:' + dtEnd + '\r\n';
  }

  ics += 'SUMMARY:' + escIcs_(displayName) + '\r\n';
  if (location) ics += 'LOCATION:' + escIcs_(location) + '\r\n';
  var icsSponsor = (typeof displaySponsorJoin_ === 'function') ? displaySponsorJoin_(event.sponsors) : (event.sponsors || '');
  ics += 'DESCRIPTION:Storm King Consulting Event' + (icsSponsor ? ('\\nSponsor: ' + escIcs_(icsSponsor)) : '') + '\r\n';
  ics += 'ORGANIZER;CN=Storm King Consulting:mailto:' + CONFIG.CONFIRMATION_FROM_EMAIL + '\r\n';
  if (guestEmail) ics += 'ATTENDEE;RSVP=TRUE;CN=' + escIcs_(guestEmail) + ':mailto:' + guestEmail + '\r\n';
  ics += 'STATUS:CONFIRMED\r\n' +
    'END:VEVENT\r\n' +
    'END:VCALENDAR\r\n';

  return Utilities.newBlob(ics, 'application/ics', 'invite.ics');
}


/**
 * Parse a time value (Date object or string like "2:00 PM") into hours/minutes.
 */
function parseTimeValue_(timeVal) {
  var hours = 0, minutes = 0;
  if (timeVal instanceof Date) {
    hours = timeVal.getHours();
    minutes = timeVal.getMinutes();
  } else if (typeof timeVal === 'string') {
    var timeStr = timeVal.trim().toUpperCase();
    var match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/);
    if (match) {
      hours = parseInt(match[1], 10);
      minutes = parseInt(match[2], 10);
      if (match[3] === 'PM' && hours < 12) hours += 12;
      if (match[3] === 'AM' && hours === 12) hours = 0;
    }
  }
  return { hours: hours, minutes: minutes };
}


/**
 * Format a Date as iCalendar datetime string: YYYYMMDDTHHMMSS
 */
function formatIcsDateTime_(dt) {
  var pad = function(n) { return n < 10 ? '0' + n : '' + n; };
  return dt.getFullYear() +
    pad(dt.getMonth() + 1) +
    pad(dt.getDate()) + 'T' +
    pad(dt.getHours()) +
    pad(dt.getMinutes()) +
    pad(dt.getSeconds());
}


/**
 * Escape special characters for iCalendar text values.
 */
function escIcs_(str) {
  if (!str) return '';
  return str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}


/**
 * Resolve the public Google Calendar event URL for an event.
 *
 * Primary source is Config Col V, which Calendar.gs writes from the Advanced
 * Calendar Service's htmlLink at creation time. That column is populated for
 * every upcoming event; the blanks are old rows created through the all-day
 * fallback path, which never wrote Col V.
 *
 * Fallback is the base64 eid getEventsFromConfig_ already builds for the
 * dashboard's own calendar links. Best effort only: the padding is stripped to
 * match Google's own link shape, and this path is only reachable for rows with
 * no Col V, all of which are in the past.
 *
 * Returns '' when the event has no calendar event at all, which callers must
 * treat as "render no link" rather than linking to nothing.
 *
 * @param {Object} event - Event projection from getEventsFromConfig_
 * @returns {string} Calendar event URL, or '' if unavailable
 */
function buildCalendarEventUrl_(event) {
  if (!event) return '';
  var htmlLink = event.calendarHtmlLink ? String(event.calendarHtmlLink).trim() : '';
  if (htmlLink) return htmlLink;
  var eid = event.calendarEid ? String(event.calendarEid).trim().replace(/=+$/, '') : '';
  if (eid) return 'https://www.google.com/calendar/event?eid=' + eid;
  return '';
}


/**
 * Escape a string for safe interpolation into HTML text or an attribute value.
 * First server-side HTML escaper in this file; the client templates carry their
 * own esc()/escHTML() and are unrelated.
 *
 * @param {*} str
 * @returns {string}
 */
function escHtml_(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}


/**
 * Render the confirmation email's plain-text body as HTML.
 *
 * Takes the body with its [CALENDAR LINK] token still in place. The token holds
 * no HTML-special characters, so it passes through escaping intact and can be
 * swapped for the anchor afterwards. That ordering is what keeps the URL out of
 * the escape pass, where its query string would have been mangled.
 *
 * The contact email is linkified as a mailto so the HTML body keeps the
 * behaviour the plain-text body got for free from Gmail's autolinker.
 *
 * Colors are the brand tokens (deep green on near-black text) rather than
 * browser defaults, since a raw blue underline reads as a stray link in an
 * otherwise plain email.
 *
 * @param {string} bodyWithToken - Body text, tokens not yet substituted
 * @param {string} calUrl - Calendar event URL, or '' to drop the token entirely
 * @param {string=} cancelUrl - Cancel URL, or '' / omitted to drop that token
 * @returns {string} HTML body
 */
function buildConfirmationHtml_(bodyWithToken, calUrl, cancelUrl) {
  var html = escHtml_(bodyWithToken);

  if (calUrl) {
    html = html.replace(/\[CALENDAR[ _]LINK\]/g,
      '<a href="' + escHtml_(calUrl) + '" style="color:#244d48;font-weight:600">Calendar Event</a>');
  } else {
    html = html.replace(/\[CALENDAR[ _]LINK\]/g, '');
  }

  if (cancelUrl) {
    html = html.replace(/\[CANCEL[ _]LINK\]/g,
      '<a href="' + escHtml_(cancelUrl) + '" style="color:#244d48">Release my seat</a>');
  } else {
    html = html.replace(/\[CANCEL[ _]LINK\]/g, '');
  }

  var contact = CONFIG.CONFIRMATION_CONTACT_EMAIL || '';
  if (contact) {
    var escContact = escHtml_(contact);
    html = html.split(escContact).join(
      '<a href="mailto:' + escContact + '" style="color:#244d48">' + escContact + '</a>');
  }

  html = html.replace(/\r\n/g, '\n').replace(/\n/g, '<br>');

  return '<div style="font-family:Inter,Helvetica,Arial,sans-serif;font-size:15px;' +
    'line-height:1.6;color:#1a2e2b">' + html + '</div>';
}


// ===========================================
// CONTENT DOC CREATION
// ===========================================

/**
 * Create the Email Sequence + Outreach Google Doc in the event's Drive folder.
 * Bundles: 4 invite emails, 2 LinkedIn variants, and Slack message.
 */
// CV34: append email-body text and convert any [LP LINK] / [RSVP LINK]
// placeholders into clickable "here" hyperlinks (instead of inlining the
// long GAS URL after the placeholder, which is what the pre-CV34
// substitution did). Recognizes [LP LINK] and [RSVP LINK] (case-insensitive,
// with space or underscore between LP/RSVP and LINK).
//
// Two CV34 refinements after first regen test (Opensend & Channable):
//   1. Build the full paragraph text first, THEN apply setLinkUrl by
//      absolute offset. Pre-fix (insert+link iteratively) caused the link
//      attribute to bleed into following inserted runs because GAS Text
//      inherits attributes from the preceding character on insertText —
//      so "here is the RSVP." ended up entirely hyperlinked instead of
//      just "here".
//   2. Append an empty paragraph between non-last body paragraphs so the
//      doc has visual blank-line spacing between paragraphs. Without
//      this, paragraphs render tight against each other and copy/paste
//      to Apollo merges them into one block.
//
// Single \n inside a paragraph block stays as a soft line break in the
// GDocs paragraph (matches email signature pattern: "Best,\nStan").
//
// @param {Body} body - the doc body
// @param {string} text - the email body text (with placeholders intact)
// @param {string} lpUrl - landing page URL, or '' / null
// @param {string} rsvpUrl - RSVP form URL, or '' / null
function appendEmailBodyWithLinks_(body, text, lpUrl, rsvpUrl) {
  var raw = String(text || '').replace(/\r/g, '');
  // Split on every \n. Empty lines become blank GDocs paragraphs (visual
  // spacing). Non-empty lines become content paragraphs. This preserves
  // Claude's exact whitespace intent — "Hi\n\nBye" renders as Hi/blank/Bye,
  // and "Best,\nStan" stays as a tight signature with no blank between them.
  // Pasting from this doc into Apollo carries the paragraph breaks correctly
  // because each line is a real GDocs paragraph, not a soft line break.
  var lines = raw.split('\n');

  // Trim trailing empty lines so we don't pad whitespace before the next H2.
  while (lines.length > 0 && !lines[lines.length - 1].trim()) {
    lines.pop();
  }

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];

    if (!line.trim()) {
      // Empty line → blank paragraph (visual spacing in the doc, paragraph
      // break on copy/paste to Apollo).
      body.appendParagraph('').setBold(false);
      continue;
    }

    // Build the paragraph text + link spans. Substitute [LP LINK] / [RSVP LINK]
    // placeholders with the visible word "here" and record the offset for
    // setLinkUrl below.
    var paraText = '';
    var linkSpans = [];
    var linkRe = /\[(LP|RSVP)[ _]LINK\]/gi;
    var lastIdx = 0;
    var match;
    while ((match = linkRe.exec(line)) !== null) {
      var beforeText = line.substring(lastIdx, match.index);
      if (beforeText) paraText += beforeText;
      var which = match[1].toUpperCase();
      var resolvedUrl = (which === 'LP') ? (lpUrl || rsvpUrl || '') : (rsvpUrl || lpUrl || '');
      if (resolvedUrl) {
        // CV34 (post-first-regen): always render as "RSVP here" with the link on
        // just the word "here". The literal "RSVP " prefix is system-emitted so
        // every email closes with the same canonical CTA shape — Claude doesn't
        // freelance on the surrounding grammar. Prompt instructs Claude to drop
        // [LP LINK] as a CTA closer and NOT write "RSVP" before it.
        paraText += 'RSVP ';
        var anchor = 'here';
        linkSpans.push({ start: paraText.length, end: paraText.length + anchor.length - 1, url: resolvedUrl });
        paraText += anchor;
      } else {
        // No URL available; preserve the literal placeholder so it's spottable.
        paraText += match[0];
      }
      lastIdx = match.index + match[0].length;
    }
    var tail = line.substring(lastIdx);
    if (tail) paraText += tail;

    // Append the paragraph in one call THEN apply links by absolute offset.
    // The earlier "insert run, set link, insert next run" pattern caused the
    // link attribute to bleed forward (any text inserted right after a linked
    // run inherited the link), so "here is the RSVP." ended up wholly
    // hyperlinked. Building paraText first and applying setLinkUrl by offset
    // avoids the bleed.
    var paraEl = body.appendParagraph(paraText).setBold(false);
    if (linkSpans.length > 0) {
      var textEl = paraEl.editAsText();
      for (var ls = 0; ls < linkSpans.length; ls++) {
        textEl.setLinkUrl(linkSpans[ls].start, linkSpans[ls].end, linkSpans[ls].url);
      }
    }
  }
}

// CV34 (post-fifth-regen): plain-paragraph helper used for the LinkedIn
// 1st-degree DM section in the email doc. Splits on every \n so single-line
// breaks become separate GDocs paragraphs, and empty lines emit blank
// paragraphs for visual spacing — mirrors the email body helper's whitespace
// handling. No hyperlink processing here because LinkedIn doesn't render
// hyperlinks, so the URL is already substituted as plain text upstream.
function appendPlainBodyWithSpacing_(body, text) {
  var raw = String(text || '').replace(/\r/g, '');
  var lines = raw.split('\n');
  while (lines.length > 0 && !lines[lines.length - 1].trim()) {
    lines.pop();
  }
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (!line.trim()) {
      body.appendParagraph('').setBold(false);
    } else {
      body.appendParagraph(line).setBold(false);
    }
  }
}

function createEmailSequenceDoc_(event, content, isRoundtable, isDinner) {
  var folderId = event.driveFolderId;
  if (!folderId) return '';

  var docTitle = event.eventName + ' Email Sequence + Outreach';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  // CV34: precompute LP + RSVP URLs for the inline-hyperlink helper.
  // The email body fields (invite1..4) keep their `[LP LINK]` / `[RSVP LINK]`
  // placeholders through the JSON-string substitution pass (see
  // generateAllEventContent step 3 + generateSingleContent regen path) so
  // we can convert them here into "here"-text hyperlinks instead of long
  // raw URLs inlined after the word.
  var lpSlugDoc = (typeof canonicalEventSlug_ === 'function') ? canonicalEventSlug_(event) : (event.eventName || '').toLowerCase().replace(/[^a-z0-9]/g, '-');
  var lpUrlDoc = lpSlugDoc ? (getWebAppUrl() + '?view=landing&event=' + lpSlugDoc) : '';
  var rsvpUrlDoc = content._rsvpUrl || (event.rsvpToken ? (getWebAppUrl() + '?view=rsvp&event=' + lpSlugDoc + '&token=' + event.rsvpToken) : '');

  // Header
  body.appendParagraph('Storm King Executive Network').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Email Sequence + Outreach').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph(event.eventName);
  var emailCredit = buildHostSponsorLine_(event);
  if (emailCredit) body.appendParagraph(emailCredit);
  body.appendParagraph('');

  // Email 1
  // CV32: explicit setBold(false) on body paragraphs to prevent the bold-state
  // from the Subject line leaking into the body. DocumentApp's appendParagraph
  // can inherit text style from the previous paragraph in some cases — without
  // the explicit reset, every email body rendered as one big bold block,
  // forcing manual unbold cleanup before sending.
  if (content.emails && content.emails.invite1) {
    body.appendParagraph('Email 1 -- Initial Invite').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('Subject: ' + (content.emails.invite1.subject || '')).setBold(true);
    body.appendParagraph('').setBold(false);
    appendEmailBodyWithLinks_(body, content.emails.invite1.body || '', lpUrlDoc, rsvpUrlDoc);
    body.appendParagraph('').setBold(false);
  }

  // Email 2
  if (content.emails && content.emails.invite2) {
    body.appendParagraph('Email 2 -- Social Proof / Momentum').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('Subject: ' + (content.emails.invite2.subject || '')).setBold(true);
    body.appendParagraph('').setBold(false);
    appendEmailBodyWithLinks_(body, content.emails.invite2.body || '', lpUrlDoc, rsvpUrlDoc);
    body.appendParagraph('').setBold(false);
  }

  // Email 3
  if (content.emails && content.emails.invite3) {
    body.appendParagraph('Email 3 -- Speaker Credibility / Topic Depth').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('Subject: ' + (content.emails.invite3.subject || '')).setBold(true);
    body.appendParagraph('').setBold(false);
    appendEmailBodyWithLinks_(body, content.emails.invite3.body || '', lpUrlDoc, rsvpUrlDoc);
    body.appendParagraph('').setBold(false);
  }

  // Email 4
  if (content.emails && content.emails.invite4) {
    body.appendParagraph('Email 4 -- Final Invite / Last Chance').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('Subject: ' + (content.emails.invite4.subject || '')).setBold(true);
    body.appendParagraph('').setBold(false);
    appendEmailBodyWithLinks_(body, content.emails.invite4.body || '', lpUrlDoc, rsvpUrlDoc);
    body.appendParagraph('').setBold(false);
  }

  // LinkedIn — 1st Degree Connection
  // CV34: render with paragraph spacing for clean Stan-copies-into-LinkedIn
  // paste behavior. URL is already substituted as the shortened TinyURL
  // upstream so no hyperlink processing here (LinkedIn doesn't render them).
  if (content.linkedin1stDegree) {
    body.appendParagraph('LinkedIn -- 1st Degree Connection (Direct Message)').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    appendPlainBodyWithSpacing_(body, content.linkedin1stDegree);
    body.appendParagraph('');
  }

  // LinkedIn — Connect Request (short, single-paragraph; no URL)
  if (content.linkedinConnectRequest) {
    body.appendParagraph('LinkedIn -- Connect Request (Under 300 chars)').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph(content.linkedinConnectRequest).setBold(false);
    body.appendParagraph('');
  }

  // Slack Message
  // CV34: switched from inlining the literal `<URL|RSVP here>` mrkdwn into
  // the Slack value to preserving `[LP LINK]` placeholder upstream and
  // rendering it here as a Google Docs hyperlink on the word "here". Modern
  // Slack picks up rich-text hyperlinks when Stan copy/pastes from the doc,
  // so the URL ends up clickable in Slack without anyone touching mrkdwn.
  if (content.slack) {
    body.appendParagraph('Slack Message').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    appendEmailBodyWithLinks_(body, content.slack, lpUrlDoc, rsvpUrlDoc);
  }

  doc.saveAndClose();

  // Move to event folder
  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  return doc.getUrl();
}

/**
 * Create a Run of Show Google Doc for dinners.
 */
function createRunOfShowDoc_(event, content) {
  var folderId = event.driveFolderId;
  if (!folderId || !content.runOfShow) return '';

  var ros = content.runOfShow;
  var docTitle = event.eventName + ' Run of Show';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  body.appendParagraph(event.eventName).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Run of Show').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('');
  var locationText = event.venue || ros.venue || 'TBD';
  if (event.city && event.city.toLowerCase() !== 'virtual') locationText += ', ' + event.city;
  body.appendParagraph('Location: ' + locationText);
  body.appendParagraph('Date: ' + (event.eventDate || 'TBD'));

  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' - ' + formatTimeForDisplay_(event.endTime);
  }
  body.appendParagraph('Time: ' + (timeDisplay || 'TBD'));
  body.appendParagraph('');

  body.appendParagraph('Event Schedule').setHeading(DocumentApp.ParagraphHeading.HEADING2);

  body.appendParagraph((ros.arrivalTime || '5:30 PM') + ' | Storm King Arrival & Set-Up').setBold(true);
  body.appendParagraph('Set up name cards in line with the pre-approved seating chart.');
  body.appendParagraph('');

  body.appendParagraph((ros.happyHourStart || '6:00 PM') + ' | Guest Arrival & Welcome').setBold(true);
  body.appendParagraph('Guests check in with hosts. Welcome drinks and light hors d\'oeuvres served.');
  body.appendParagraph('');

  body.appendParagraph((ros.seatingTime || '6:45 PM') + ' | Transition to Seating').setBold(true);
  body.appendParagraph('Guests are guided to their seats. Servers present menus and take drink orders.');
  body.appendParagraph('');

  body.appendParagraph((ros.firstCourse || '7:15 PM') + ' | First Course Served').setBold(true);
  body.appendParagraph('');

  body.appendParagraph((ros.welcomeSpeech || '7:30 PM') + ' | Welcome Speech & Group Discussion').setBold(true);
  body.appendParagraph('Speaker: ' + (event.sponsors || 'Host') + ' will introduce the purpose of the event.');
  body.appendParagraph('Discussion Topic: ' + (ros.discussionTopic || event.eventTopic || 'TBD'));
  body.appendParagraph('This session is ~30 minutes and encourages networking, engagement, and idea-sharing.');
  body.appendParagraph('Audio Note: Background music should be lowered during this time.');
  body.appendParagraph('');

  body.appendParagraph((ros.entree || '8:00 PM') + ' | Entree Course Served').setBold(true);
  body.appendParagraph('');

  body.appendParagraph((ros.dessert || '8:30 PM') + ' | Dessert Course Served').setBold(true);
  body.appendParagraph('');

  body.appendParagraph((ros.closing || '8:45 PM') + ' | Closing & Departures').setBold(true);
  body.appendParagraph('Coffee & Hot Tea Service Available. Hosts thank guests for attending.');

  doc.saveAndClose();

  // Move to event folder
  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  return doc.getUrl();
}

/**
 * Create a Roundtable Intro Script Google Doc in the event's Drive folder.
 * Based on Katie's intro template — she delivers as Roundtable Lead.
 */
function createIntroScriptDoc_(event, content) {
  var folderId = event.driveFolderId;
  if (!folderId || !content.introScript) return '';

  var intro = content.introScript;
  var docTitle = event.eventName + ' Intro Script';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  // Title
  body.appendParagraph('Storm King Virtual Roundtable').setHeading(DocumentApp.ParagraphHeading.HEADING1);

  // Theme
  body.appendParagraph('Theme: ' + (event.eventTopic || 'TBD')).setHeading(DocumentApp.ParagraphHeading.HEADING2);

  // Event details
  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
  }
  body.appendParagraph('Date: ' + (event.eventDate || 'TBD'));
  body.appendParagraph('Time: ' + (timeDisplay || 'TBD'));
  var introCredit = buildHostSponsorLine_(event);
  if (introCredit) body.appendParagraph(introCredit);
  body.appendParagraph('');

  // Opening section header
  var introSponsor = (typeof displaySponsorJoin_ === 'function') ? displaySponsorJoin_(event.sponsors) : (event.sponsors || '');
  body.appendParagraph(introSponsor ? ('Opening & ' + introSponsor + ' Intro (for Storm King)') : 'Opening (for Storm King)').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('');

  // Welcome
  body.appendParagraph('Hello everyone! Thank you for being here, my name is Katie & I\'m the Roundtable Lead here at Storm King.');
  body.appendParagraph('');

  // Fun fact + icebreaker
  body.appendParagraph('Before we jump in, I want to keep things light and personal \u2013 fun fact \u2013 ' + (intro.funFact || '[fun fact for the day]'));
  body.appendParagraph('');

  // Chat prompt
  body.appendParagraph('So in the spirit of celebration, drop into the chat your:');
  body.appendParagraph('Title, Company, ' + (intro.iceBreaker || '[ice breaker question related to theme]'));
  body.appendParagraph('');
  body.appendParagraph('...paste above into chat');
  body.appendParagraph('');

  // Transition
  body.appendParagraph(intro.funFactTransition || '[Mention something related to the fun fact + theme]');
  body.appendParagraph('');

  // Session framing
  body.appendParagraph('Thank you again for joining today\'s roundtable. This session is for all of you. We would love for you to turn on your cameras, ask questions to each other and feel free to use the chat. The more active all of you are, the more everyone will get out of this session. And then lastly, after it\'s over, we will send a 30 second survey.');
  body.appendParagraph('');

  // Topic teaser
  body.appendParagraph('This is a space for open, off-the-record conversations with peers \u2013 no pitches, just a real-time read on how AI is shaping how we grow. We\'re diving into a topic that\'s getting a lot of attention right now \u2013 ' + (intro.topicTeaser || '[topic teaser]') + ' \u2013 we have an incredible mix of leaders in the room and I\'m looking forward to today\'s conversations!');
  body.appendParagraph('');

  // Sponsor thank you
  body.appendParagraph('I want to thank our host, ' + (intro.hostName || event.sponsors || 'our sponsor') + ' \u2013 ' + (intro.sponsorBrief || '[give quick brief on the host/sponsor]'));
  body.appendParagraph('');

  // DoorDash incentive
  body.appendParagraph((intro.hostName || event.sponsors || 'Host') + ' has generously provided $25 DoorDash vouchers so you can enjoy lunch on them. This will be shared once we receive your post roundtable survey responses!');
  body.appendParagraph('');

  // Handoff
  body.appendParagraph('We\'ve got a lot of great insight brewing so I\'ll hand things over to ' + (intro.hostName || event.sponsors || 'our host') + '!');

  doc.saveAndClose();

  // Move to event folder
  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  return doc.getUrl();
}

/**
 * Create a Day-Before Reminder Email Google Doc in the event's Drive folder.
 */
function createReminderDoc_(event, content) {
  var folderId = event.driveFolderId;
  if (!folderId || !content.reminder) return '';

  var docTitle = event.eventName + ' Day-Before Reminder';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  body.appendParagraph(event.eventName).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Day-Before Reminder Email').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('');
  body.appendParagraph('Subject: ' + (content.reminder.subject || '')).setBold(true);
  // CV32: explicit setBold(false) to prevent bold leak from Subject.
  body.appendParagraph('').setBold(false);
  body.appendParagraph(content.reminder.body || '').setBold(false);

  doc.saveAndClose();

  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  return doc.getUrl();
}

/**
 * Create a Post-Event Emails Google Doc (Thank You + Missed You) in the event's Drive folder.
 */
function createPostEventEmailsDoc_(event, content) {
  var folderId = event.driveFolderId;
  if (!folderId) return '';
  if (!content.thankYou && !content.missedYou) return '';

  var docTitle = event.eventName + ' Post-Event Emails';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  body.appendParagraph(event.eventName).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Post-Event Emails').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('');

  // CV32: explicit setBold(false) on body paragraphs to prevent bold leak from Subject.
  if (content.thankYou) {
    body.appendParagraph('Thank You Email').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('Subject: ' + (content.thankYou.subject || '')).setBold(true);
    body.appendParagraph('').setBold(false);
    body.appendParagraph(content.thankYou.body || '').setBold(false);
    body.appendParagraph('').setBold(false);
  }

  if (content.missedYou) {
    body.appendParagraph('Missed You Email').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph('Subject: ' + (content.missedYou.subject || '')).setBold(true);
    body.appendParagraph('').setBold(false);
    body.appendParagraph(content.missedYou.body || '').setBold(false);
  }

  doc.saveAndClose();

  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  return doc.getUrl();
}

/**
 * Create a LinkedIn + Slack Outreach Google Doc in the event's Drive folder.
 */
function createOutreachDoc_(event, content) {
  var folderId = event.driveFolderId;
  if (!folderId) return '';
  if (!content.linkedin && !content.slack) return '';

  var docTitle = event.eventName + ' Outreach Messages';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();

  body.appendParagraph(event.eventName).setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Outreach Messages').setHeading(DocumentApp.ParagraphHeading.HEADING2);
  body.appendParagraph('');

  if (content.linkedin) {
    body.appendParagraph('LinkedIn Message').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph(content.linkedin);
    body.appendParagraph('');
  }

  if (content.slack) {
    body.appendParagraph('Slack Message').setHeading(DocumentApp.ParagraphHeading.HEADING2);
    body.appendParagraph(content.slack);
  }

  doc.saveAndClose();

  var file = DriveApp.getFileById(doc.getId());
  var folder = DriveApp.getFolderById(folderId);
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  return doc.getUrl();
}

/**
 * Create or update the Face Book Google Sheet in the event's Drive folder.
 * Matches the legacy format: Name, LinkedIn URL, Picture, Title & Company, Bio
 * Can be called during "Generate All" (creates empty shell) or later to refresh with guest data.
 */
function createOrUpdateFaceBookSheet_(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event || !event.driveFolderId) return '';

  var folderId = event.driveFolderId;
  var folder = DriveApp.getFolderById(folderId);
  var eventName = event.eventName;

  // Build sheet title matching the legacy naming: "[M/DD] [Event Name] Face Book"
  // Parse yyyy-MM-dd directly via formatDatePrefix_ to avoid UTC-midnight -> 1-day-early shift.
  var dateStr = '';
  if (event.eventDate) {
    var prefix = formatDatePrefix_(String(event.eventDate));
    if (prefix) dateStr = prefix + ' ';
  }
  var sheetTitle = dateStr + eventName + ' Face Book';

  // Check if Face Book sheet already exists in the folder (exact match first,
  // then any existing "* Face Book" spreadsheet in this event folder so a date
  // correction renames in place instead of creating a duplicate).
  var existingFiles = folder.getFilesByName(sheetTitle);
  var ss = null;
  if (existingFiles.hasNext()) {
    ss = SpreadsheetApp.open(existingFiles.next());
  } else {
    var sheetsInFolder = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
    while (sheetsInFolder.hasNext()) {
      var candidate = sheetsInFolder.next();
      if (!candidate.isTrashed() && /\bFace Book$/i.test(candidate.getName())) {
        candidate.setName(sheetTitle);
        ss = SpreadsheetApp.open(candidate);
        break;
      }
    }
  }
  if (!ss) {
    // Create new spreadsheet
    ss = SpreadsheetApp.create(sheetTitle);
    var file = DriveApp.getFileById(ss.getId());
    folder.addFile(file);
    DriveApp.getRootFolder().removeFile(file);
  }

  var sheet = ss.getSheets()[0];
  sheet.setName('Face Book');

  // Set up headers
  sheet.clear();
  var headers = ['Name', 'LinkedIn URL', 'Picture from LinkedIn', 'Title & Company', 'Bio'];
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setFontFamily('Nunito')
    .setFontSize(12)
    .setBackground('#1a3d32')
    .setFontColor('#ffffff');

  // Get guest data from Face Book (response sheet + enrichment)
  var fbData = getFaceBookData(eventRow);
  if (fbData && fbData.guests && fbData.guests.length > 0) {
    var guests = fbData.guests.filter(function(g) { return !g.notApproved; });

    for (var i = 0; i < guests.length; i++) {
      var g = guests[i];
      var rowNum = i + 2;

      // Name
      sheet.getRange(rowNum, 1).setValue(g.name || '');

      // LinkedIn URL
      sheet.getRange(rowNum, 2).setValue(g.linkedinUrl || '');

      // Photo — use IMAGE formula with Drive thumbnail if we have a photo file ID
      if (g.photoFileId) {
        var thumbUrl = 'https://lh3.googleusercontent.com/d/' + g.photoFileId + '=s200';
        sheet.getRange(rowNum, 3).setFormula('=IMAGE("' + thumbUrl + '")');
      }

      // Title & Company
      sheet.getRange(rowNum, 4).setValue(g.titleOrg || '');

      // Bio
      sheet.getRange(rowNum, 5).setValue(g.bio || '');
    }

    // Auto-resize rows for photos
    if (guests.length > 0) {
      for (var r = 2; r <= guests.length + 1; r++) {
        sheet.setRowHeight(r, 120);
      }
    }
  }

  // Format columns
  sheet.setColumnWidth(1, 150);  // Name
  sheet.setColumnWidth(2, 200);  // LinkedIn URL
  sheet.setColumnWidth(3, 130);  // Picture
  sheet.setColumnWidth(4, 200);  // Title & Company
  sheet.setColumnWidth(5, 400);  // Bio

  // Wrap text for bio column
  sheet.getRange(2, 5, Math.max(sheet.getLastRow() - 1, 1), 1).setWrap(true);
  sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 5)
    .setFontFamily('Nunito')
    .setFontSize(10)
    .setVerticalAlignment('middle');

  return ss.getUrl();
}

/**
 * Refresh the Face Book sheet for an event (called after enrichment updates).
 */
function refreshFaceBookSheet(eventRow) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  try {
    var url = createOrUpdateFaceBookSheet_(eventRow);
    return { success: true, url: url };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Create a Post-Event Survey Google Form in the event's Drive folder.
 */
function createPostEventSurvey(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var content = getEventContent_(event.eventName);
  if (!content || !content.postEventSurvey) {
    return { success: false, error: 'No post-event survey content generated yet. Generate content first.' };
  }

  var survey = content.postEventSurvey;
  var eventType = (event.eventType || 'Roundtable').toLowerCase();
  var isRoundtable = eventType.indexOf('roundtable') !== -1;

  var form = FormApp.create(survey.title || event.eventName + ' Post Event Feedback');
  form.setDescription(survey.description || '');

  // Name (required)
  form.addTextItem().setTitle('Name').setRequired(true);

  // Standard rating questions based on event type
  if (isRoundtable) {
    form.addScaleItem().setTitle('Overall Roundtable Rating').setBounds(1, 5).setLabels('Poor', 'Fantastic');
    form.addScaleItem().setTitle('Moderator Knowledge of Topic').setBounds(1, 5).setLabels('Poor', 'Fantastic');
  } else {
    form.addScaleItem().setTitle('Overall Dinner Rating').setBounds(1, 5).setLabels('Poor', 'Fantastic');
    form.addScaleItem().setTitle('Table Discussions').setBounds(1, 5).setLabels('Poor', 'Fantastic');
  }

  form.addScaleItem().setTitle('How Much You Learned').setBounds(1, 5).setLabels('Very Little', 'A Lot');

  if (!isRoundtable) {
    form.addScaleItem().setTitle('Restaurant Choice').setBounds(1, 5).setLabels('Poor', 'Excellent');
  }

  // Open-ended questions
  form.addParagraphTextItem().setTitle('What did you like the most?');

  if (isRoundtable) {
    form.addParagraphTextItem().setTitle('What\'s one thing you\'d change for future roundtables?');
    form.addParagraphTextItem().setTitle('Please add any other feedback below. This can be on the session, moderator, content, or ideas for future roundtable topics.');
  } else {
    form.addParagraphTextItem().setTitle('What\'s one thing you\'d change for future dinners?');
    form.addParagraphTextItem().setTitle('Please add any other feedback or ideas for future dinners below:');
  }

  // Intro question (sponsor-specific)
  if (survey.introQuestion) {
    var introItem = form.addMultipleChoiceItem().setTitle(survey.introQuestion.label);
    var choices = (survey.introQuestion.options || ['I Already Work with Them', 'Yes', 'Not at this time']).map(function(opt) {
      return introItem.createChoice(opt);
    });
    introItem.setChoices(choices);
  }

  // Referral question
  form.addParagraphTextItem().setTitle('Do you have any industry friends you would like to refer to the Storm King Exec Network? Please share their name, company, title, email address, and LinkedIn profile URL if available.');

  // Stan, 11/6: guests outside Storm King must be able to respond (SurveySharing.gs).
  try { openSurveyToEveryone_(form); } catch (shareErr) { Logger.log('Post-event survey sharing: ' + shareErr.message); }

  // Create a linked response spreadsheet
  var responseName = event.eventName + ' Post-Event Survey (Responses)';
  var responseSheet = SpreadsheetApp.create(responseName);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, responseSheet.getId());

  // Move form and response sheet to event folder
  if (event.driveFolderId) {
    try {
      var folder = DriveApp.getFolderById(event.driveFolderId);
      var formFile = DriveApp.getFileById(form.getId());
      folder.addFile(formFile);
      DriveApp.getRootFolder().removeFile(formFile);

      var responseFile = DriveApp.getFileById(responseSheet.getId());
      folder.addFile(responseFile);
      DriveApp.getRootFolder().removeFile(responseFile);
    } catch (moveErr) {
      Logger.log('Could not move post-event survey to folder: ' + moveErr.message);
    }
  }

  return {
    success: true,
    formUrl: form.getEditUrl(),
    publishedUrl: form.getPublishedUrl(),
    responseSheetId: responseSheet.getId()
  };
}

// ===========================================
// POST-EVENT BRANDED PAGE — DATA + SUBMISSION
// ===========================================

/**
 * Get post-event form data for the branded post-event page.
 * Builds a question array from the hardcoded post-event survey structure
 * (matching the Google Form created by createPostEventSurvey).
 *
 * @param {string} eventId - Event row number (as string)
 * @param {string} token - RSVP token for validation
 * @returns {Object} Form data with event details and questions
 */
function getPostEventFormData_(eventId, token) {
  var event = getEventById_(eventId);
  if (!event) throw new Error('Event not found.');

  var content = getEventContent_(event.eventName) || {};
  var survey = content.postEventSurvey || {};
  var eventType = (event.eventType || 'Roundtable').toLowerCase();
  var isRoundtable = eventType.indexOf('roundtable') !== -1;

  var timeDisplay = '';
  if (event.startTime && event.endTime) {
    timeDisplay = formatTimeForDisplay_(event.startTime) + ' \u2013 ' + formatTimeForDisplay_(event.endTime);
  }

  // Build questions array in same format as RSVP form
  var questions = [];

  // Name (required)
  questions.push({ label: 'Name', type: 'text', required: true });

  // Standard rating questions
  if (isRoundtable) {
    questions.push({ label: 'Overall Roundtable Rating', type: 'scale', required: false, scaleLabels: { low: 'Poor', high: 'Fantastic' } });
    questions.push({ label: 'Moderator Knowledge of Topic', type: 'scale', required: false, scaleLabels: { low: 'Poor', high: 'Fantastic' } });
  } else {
    questions.push({ label: 'Overall Dinner Rating', type: 'scale', required: false, scaleLabels: { low: 'Poor', high: 'Fantastic' } });
    questions.push({ label: 'Table Discussions', type: 'scale', required: false, scaleLabels: { low: 'Poor', high: 'Fantastic' } });
  }

  questions.push({ label: 'How Much You Learned', type: 'scale', required: false, scaleLabels: { low: 'Very Little', high: 'A Lot' } });

  if (!isRoundtable) {
    questions.push({ label: 'Restaurant Choice', type: 'scale', required: false, scaleLabels: { low: 'Poor', high: 'Excellent' } });
  }

  // Open-ended questions
  questions.push({ label: 'What did you like the most?', type: 'textarea', required: false });

  if (isRoundtable) {
    questions.push({ label: 'What\'s one thing you\'d change for future roundtables?', type: 'textarea', required: false });
    questions.push({ label: 'Please add any other feedback below. This can be on the session, moderator, content, or ideas for future roundtable topics.', type: 'textarea', required: false });
  } else {
    questions.push({ label: 'What\'s one thing you\'d change for future dinners?', type: 'textarea', required: false });
    questions.push({ label: 'Please add any other feedback or ideas for future dinners below:', type: 'textarea', required: false });
  }

  // Intro question (sponsor-specific)
  if (survey.introQuestion) {
    questions.push({
      label: survey.introQuestion.label,
      type: 'select',
      required: false,
      options: survey.introQuestion.options || ['I Already Work with Them', 'Yes', 'Not at this time']
    });
  }

  // Referral question
  questions.push({
    label: 'Do you have any industry friends you would like to refer to the Storm King Exec Network? Please share their name, company, title, email address, and LinkedIn profile URL if available.',
    type: 'textarea',
    required: false
  });

  return {
    eventName: event.eventName,
    eventType: event.eventType,
    sponsors: event.sponsors,
    host: event.host || '',
    hostSponsorLine: buildHostSponsorLine_(event),
    eventDate: event.eventDate,
    venue: event.venue,
    city: event.city,
    timezone: event.timezone,
    timeDisplay: timeDisplay,
    formDescription: survey.description || 'Thank you for joining us! Please take a moment to share your feedback.',
    questions: questions
  };
}

/**
 * Submit a post-event survey response from the branded page.
 * Writes to the post-event response sheet (linked to the Google Form).
 *
 * @param {string} eventId - Event row number (as string)
 * @param {string} token - RSVP token for validation
 * @param {Object} formData - { answers: [{ label, value }] }
 * @returns {Object} { success: true } or { success: false, error: "..." }
 */
function submitPostEventSurvey(eventId, token, formData) {
  // Validate token
  if (!validateRsvpToken_(eventId, token)) {
    return { success: false, error: 'Invalid or expired link.' };
  }

  var event = getEventById_(eventId);
  if (!event) return { success: false, error: 'Event not found.' };

  // Find the post-event response sheet
  var content = getEventContent_(event.eventName) || {};
  var responseSheetId = content._postSurveyResponseSheetId;

  if (!responseSheetId) {
    // Fallback: try to find it by name in the event folder
    if (event.driveFolderId) {
      try {
        var folder = DriveApp.getFolderById(event.driveFolderId);
        var files = folder.getFilesByName(event.eventName + ' Post-Event Survey (Responses)');
        if (files.hasNext()) {
          responseSheetId = files.next().getId();
        }
      } catch (e) {
        Logger.log('Error finding post-event response sheet: ' + e.message);
      }
    }
  }

  if (!responseSheetId) {
    return { success: false, error: 'Post-event survey response sheet not found. Please contact the organizer.' };
  }

  try {
    var ss = SpreadsheetApp.openById(responseSheetId);
    var sheet = ss.getSheets()[0];

    // Build the row: Timestamp + each answer value
    var row = [new Date()];
    var answers = formData.answers || [];
    for (var i = 0; i < answers.length; i++) {
      row.push(answers[i].value || '');
    }

    sheet.appendRow(row);

    return { success: true };
  } catch (e) {
    Logger.log('Error submitting post-event survey: ' + e.message);
    return { success: false, error: 'Could not save your response. Please try again.' };
  }
}


// ===========================================
// DRIVE FOLDER CREATION
// ===========================================

/**
 * Create the Drive folder structure for an event.
 * Partners: Partners → [Sponsor] → [Event Folder]
 * Non-partners: Events → Roundtables/Dinners → [Event Folder]
 *
 * Writes the folder ID back to Config column Q.
 */
function createEventFolder_(eventRow) {
  var event = getEventByRow_(eventRow);
  if (!event || !event.eventName) return null;

  // Build folder name: [Sponsor] [Event Type] — [M/DD]
  var dateStr = '';
  if (event.eventDate) {
    // Parse yyyy-MM-dd directly to avoid timezone offset issues
    var dateParts = event.eventDate.split('-');
    dateStr = parseInt(dateParts[1], 10) + '/' + parseInt(dateParts[2], 10);
  }
  var sponsor = event.sponsors ? event.sponsors.split('+')[0].split(',')[0].trim() : 'Storm King';
  var eventType = event.eventType || 'Event';
  var folderName = sponsor + ' ' + eventType + ' \u2014 ' + dateStr;

  var parentFolder = null;

  if (event.isPartner && CONFIG.PARTNERS_FOLDER_ID) {
    // Partners → [Sponsor] → [Event Folder]
    var partnersFolder = DriveApp.getFolderById(CONFIG.PARTNERS_FOLDER_ID);
    var sponsorFolder = getOrCreateSubfolder_(partnersFolder, sponsor);
    parentFolder = sponsorFolder;
  } else if (CONFIG.EVENTS_FOLDER_ID) {
    // Events → Roundtables/Dinners → [Event Folder]
    var eventsFolder = DriveApp.getFolderById(CONFIG.EVENTS_FOLDER_ID);
    var typeFolder = getOrCreateSubfolder_(eventsFolder, eventType === 'Roundtable' ? 'Roundtables' : 'Dinners');
    parentFolder = typeFolder;
  }

  if (!parentFolder) {
    Logger.log('No parent folder configured. Set CONFIG.PARTNERS_FOLDER_ID or CONFIG.EVENTS_FOLDER_ID.');
    return null;
  }

  var eventFolder = parentFolder.createFolder(folderName);

  // Write folder ID to Config column Q
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  sheet.getRange(eventRow, 17).setValue(eventFolder.getId());

  Logger.log('Created event folder: ' + folderName + ' (ID: ' + eventFolder.getId() + ')');
  return eventFolder;
}

/**
 * Create a dedicated starter Event Briefing Google Doc inside the event's Drive folder
 * and write its ID to Config Col S (only if Col S is currently blank).
 */
function createEventBriefingDoc_(eventRow, folder) {
  var event = getEventByRow_(eventRow);
  if (!event || !event.eventName || event.briefingDocId) return null;
  var targetFolder = folder || (event.driveFolderId ? DriveApp.getFolderById(event.driveFolderId) : null);
  if (!targetFolder) return null;

  var datePrefix = formatDatePrefix_(event.eventDate);
  var docTitle = (datePrefix ? (datePrefix + ' ') : '') + event.eventName + ' — Event Brief';
  var doc = DocumentApp.create(docTitle);
  var body = doc.getBody();
  body.appendParagraph(event.eventName + ' — Event Brief').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Event Date: ' + (event.eventDate || 'TBD'));
  body.appendParagraph('Sponsor(s): ' + ((typeof displaySponsorJoin_ === 'function' ? displaySponsorJoin_(event.sponsors) : event.sponsors) || 'None'));
  body.appendParagraph('Event Type: ' + (event.eventType || 'TBD'));
  body.appendParagraph('City / Venue: ' + [event.city || '', event.venue || ''].filter(Boolean).join(' — '));
  body.appendParagraph('Target Attendees (Master Capacity): ' + (event.targetAttendees || 'TBD'));
  body.appendParagraph('Topic: ' + (event.eventTopic || 'TBD'));
  body.appendParagraph('').appendText('Briefing Notes:').setBold(true);
  body.appendParagraph('(Add sponsor goals, discussion themes, speaker/host background, and venue details here.)');
  doc.saveAndClose();

  var file = DriveApp.getFileById(doc.getId());
  targetFolder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  ss.getSheetByName('Config').getRange(eventRow, 19).setValue(doc.getId()); // S: Briefing Doc ID
  Logger.log('Created starter briefing doc: ' + docTitle + ' (ID: ' + doc.getId() + ')');
  return doc;
}

/**
 * Single master capacity prompt block driven strictly by Config Col G (Target Attendees).
 * Never exposes Col H (internal RSVP Goal) and never hardcodes "12-15" or "15 guests".
 */
function buildCapacityPromptGuidance_(event, isRoundtable) {
  var target = Number(event && event.targetAttendees) || 0;
  if (!target) {
    return '- Capacity: keep group-size framing qualitative (do NOT invent a specific headcount number).\n';
  }
  if (target <= 20) {
    return '- Capacity (MASTER = ' + target + ' guests, Config Col G): if you mention group size, use ' + target + ' (or stay qualitative). NEVER hardcode 12-15 or any other number, and NEVER use RSVP Goal.\n';
  }
  return '- Capacity (MASTER = ' + target + ' guests, Config Col G): this is a larger event (~' + target + ' guests). Do NOT describe it as a 12-15 person dinner or tiny single-table room; reference ' + target + ' or keep framing qualitative. NEVER use RSVP Goal.\n';
}

/**
 * Return the first OTHER Config row number sharing folderId (Col Q) or briefId (Col S), or 0.
 */
function findConfigRowByFolderOrBrief_(folderId, briefId, excludeRow) {
  if (!folderId && !briefId) return 0;
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return 0;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  var vals = sheet.getRange(2, 1, lastRow - 1, 19).getValues();
  for (var i = 0; i < vals.length; i++) {
    var r = i + 2;
    if (r === excludeRow) continue;
    var q = String(vals[i][16] || '').trim();
    var s = String(vals[i][18] || '').trim();
    if (folderId && q === folderId) return r;
    if (briefId && s === briefId) return r;
  }
  return 0;
}

/**
 * Pre-flight validation before generateAllEventContent / generateSingleContent runs.
 * Flags hard mismatches when Col Q (folder) or Col S (brief) belongs to another event
 * or carries a conflicting date/sponsor.
 */
function validateEventSetupBeforeGenerate_(event, docIds, briefingText) {
  var mismatches = [];
  var warnings = [];
  if (!event) return { mismatches: mismatches, warnings: warnings };

  var expectedDatePrefix = formatDatePrefix_(event.eventDate); // e.g. "3/21"
  var extractDateToken = function(title) {
    var m = String(title || '').match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (!m) return '';
    return parseInt(m[1], 10) + '/' + parseInt(m[2], 10);
  };

  // 1. Check shared Drive folder (Col Q)
  if (event.driveFolderId) {
    var dupFolderRow = findConfigRowByFolderOrBrief_(event.driveFolderId, null, event.row);
    if (dupFolderRow) {
      mismatches.push('Drive Folder (Col Q) is already linked to Config row ' + dupFolderRow + '.');
    }
    try {
      var folderName = DriveApp.getFolderById(event.driveFolderId).getName();
      var folderDate = extractDateToken(folderName);
      if (expectedDatePrefix && folderDate && folderDate !== expectedDatePrefix) {
        mismatches.push('Drive Folder name "' + folderName + '" has date ' + folderDate + ', expected ' + expectedDatePrefix + '.');
      }
    } catch (e) {
      warnings.push('Could not inspect Drive Folder ' + event.driveFolderId + ': ' + e.message);
    }
  }

  // 2. Check briefing doc(s)
  var ids = (docIds || []).filter(Boolean);
  for (var i = 0; i < ids.length; i++) {
    var dId = ids[i];
    var dupBriefRow = findConfigRowByFolderOrBrief_(null, dId, event.row);
    if (dupBriefRow) {
      mismatches.push('Briefing Doc (' + dId + ') is already linked to Config row ' + dupBriefRow + '.');
    }
    try {
      var bf = DriveApp.getFileById(dId);
      var bTitle = bf.getName();
      var briefDate = extractDateToken(bTitle);
      if (expectedDatePrefix && briefDate && briefDate !== expectedDatePrefix) {
        mismatches.push('Briefing Doc "' + bTitle + '" has date ' + briefDate + ', expected ' + expectedDatePrefix + '.');
      }
      var sponsorMisses = (typeof sponsorSetupMismatches_ === 'function')
        ? sponsorSetupMismatches_(event.sponsors, bTitle, briefingText)
        : [];
      for (var sm = 0; sm < sponsorMisses.length; sm++) mismatches.push(sponsorMisses[sm]);
    } catch (e) {
      warnings.push('Could not inspect Briefing Doc ' + dId + ': ' + e.message);
    }
  }

  return { mismatches: mismatches, warnings: warnings };
}

/**
 * Get or create a subfolder by name within a parent folder.
 */
function getOrCreateSubfolder_(parentFolder, subfolderName) {
  var folders = parentFolder.getFoldersByName(subfolderName);
  if (folders.hasNext()) return folders.next();
  return parentFolder.createFolder(subfolderName);
}


// ===========================================
// BACKUP GOOGLE FORM CREATION
// ===========================================

/**
 * CV84: one place to raise a failed RSVP form publish. The landing page turns
 * every request away while Config Col F is empty, so this must never be quiet.
 * Never throws: it's called from inside content generation.
 */
function reportRsvpPublishFailure_(event, why) {
  var title = (event && (event.externalEventName || event.eventName)) || 'An event';
  Logger.log('RSVP form did not publish for ' + title + ': ' + why);
  try {
    var dash = getInternalBaseUrl() + '?view=dashboard';
    // No ev in opts on purpose: slackNow_ drops event notes more than 14 days out, and this matters at any distance.
    slackNow_('rsvpform', { text: '*' + title + '*: the RSVP form did not publish, so the landing page can\'t take requests. ' +
      'Open the <' + dash + '|Dash> → Event Setup → RSVP Survey → Publish RSVP form. Error: ' + String(why).substring(0, 200) },
      { line: title + ': RSVP form did not publish. Use Publish RSVP form on the RSVP Survey card.' });
  } catch (e) { Logger.log('reportRsvpPublishFailure_ Slack: ' + e.message); }
}

/**
 * Create a backup Google Form with the RSVP questions, plus a linked response sheet.
 * Called when "Save & Publish" is clicked in the Dashboard RSVP editor.
 *
 * @param {number} eventRow - Config sheet row number
 * @returns {Object} { formUrl, responseSheetUrl, formEditUrl }
 */
function publishRsvpForm(eventRow) {
  requireStaff_();  // CV76: staff only (internal sign-in link). See LandingPageSettings.gs
  var event = getEventByRow_(eventRow);
  if (!event) return { success: false, error: 'Event not found.' };

  var questions = getRsvpQuestions_(event.eventName);
  if (!questions || questions.length === 0) {
    return { success: false, error: 'No questions configured. Add questions before publishing.' };
  }

  // Build form title (internal naming)
  var dateStr = '';
  if (event.eventDate) {
    // Parse yyyy-MM-dd directly to avoid timezone offset issues
    var parts = event.eventDate.split('-');
    var month = parseInt(parts[1], 10);
    var day = parseInt(parts[2], 10);
    dateStr = month + '/' + day;
  }
  var sponsor = event.sponsors ? event.sponsors.split('+')[0].split(',')[0].trim() : 'Storm King';
  var eventType = event.eventType || 'Event';
  var formTitle = sponsor + ' Pre-' + eventType + ' Survey \u2014 ' + dateStr;

  // Create the Google Form
  var form = FormApp.create(formTitle);

  // Set description (strip any **bold** markers since Forms API doesn't support rich text)
  if (event.formDescription) {
    form.setDescription(event.formDescription.replace(/\*\*([^*]+)\*\*/g, '$1'));
  }

  // Add questions to the form
  for (var i = 0; i < questions.length; i++) {
    var q = questions[i];
    var item;

    switch (q.type) {
      case 'email':
      case 'text':
        item = form.addTextItem();
        item.setTitle(q.label);
        if (q.required) item.setRequired(true);
        break;

      case 'textarea':
        item = form.addParagraphTextItem();
        item.setTitle(q.label);
        if (q.required) item.setRequired(true);
        break;

      case 'select':
        item = form.addMultipleChoiceItem();
        item.setTitle(q.label);
        if (q.options && q.options.length > 0) {
          item.setChoiceValues(q.options);
        }
        if (q.required) item.setRequired(true);
        break;

      case 'scale':
        item = form.addScaleItem();
        item.setTitle(q.label);
        item.setBounds(1, 5);
        item.setLabels(q.scaleLabels ? q.scaleLabels.low : 'Not at All',
                       q.scaleLabels ? q.scaleLabels.high : 'Very Confident');
        if (q.required) item.setRequired(true);
        break;

      default:
        item = form.addTextItem();
        item.setTitle(q.label);
        if (q.required) item.setRequired(true);
    }
  }

  // Create a dedicated response spreadsheet and link the form to it
  var responseSheetName = sponsor + ' Pre-' + eventType + ' Survey (Responses) \u2014 ' + dateStr;
  var responseSheet = SpreadsheetApp.create(responseSheetName);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, responseSheet.getId());

  // Move form and response sheet to event folder if it exists
  if (event.driveFolderId) {
    try {
      var folder = DriveApp.getFolderById(event.driveFolderId);
      var formFileObj = DriveApp.getFileById(form.getId());
      folder.addFile(formFileObj);
      DriveApp.getRootFolder().removeFile(formFileObj);

      var responseFileObj = DriveApp.getFileById(responseSheet.getId());
      folder.addFile(responseFileObj);
      DriveApp.getRootFolder().removeFile(responseFileObj);
    } catch (moveErr) {
      Logger.log('Could not move files to event folder: ' + moveErr.message);
    }
  }

  // Update Config sheet with response sheet URL and backup form URL
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var configSheet = ss.getSheetByName('Config');
  var responseSheetUrl = responseSheet.getUrl();
  configSheet.getRange(event.row, 6).setValue(responseSheetUrl);  // F: Response Sheet URL
  configSheet.getRange(event.row, 18).setValue(form.getEditUrl()); // R: Backup Form URL

  // Generate RSVP token if not present
  if (!event.rsvpToken) {
    generateRsvpToken(event.row);
  }

  // Refresh cache
  try {
    refreshDashboardCache();
  } catch (cacheErr) {
    Logger.log('Cache refresh after publish failed: ' + cacheErr.message);
  }

  return {
    success: true,
    formEditUrl: form.getEditUrl(),
    responseSheetUrl: responseSheetUrl,
    rsvpUrl: getRsvpUrl(event.row)
  };
}


// ===========================================
// UTILITY FUNCTIONS
// ===========================================

/**
 * Safely serialize data to JSON for embedding inside a <script> tag.
 * Escapes </script> sequences (which would prematurely close the script block)
 * and <!-- sequences (which can start HTML comments inside scripts).
 * A stray </script> in a bio or any text field is enough to blank the whole page.
 *
 * @param {*} data - Value to serialize
 * @returns {string} - JSON string safe to embed in <script>...</script>
 */
function safeJsonStringify_(data) {
  var json = JSON.stringify(data);
  if (!json) return 'null';
  // Replace </ with <\/ to prevent </script> from closing the script block
  return json.replace(/</g, '\\u003c');
}

/**
 * Serialize data for injection into a SINGLE-QUOTED JavaScript string literal,
 * for the hardened `var X_RAW = '<?!= injected ?>';` pattern that RSVPForm uses.
 *
 * safeJsonStringify_ is for the UNQUOTED pattern and only escapes `<`. Dropping
 * its output inside single quotes breaks on the first apostrophe in any value
 * ("Victor's"), so this exists separately. Do NOT merge them.
 *
 * Escape order matters:
 *   1. Backslashes first. JSON already escaped its own specials (a newline is
 *      the two characters \ and n). Without doubling the backslash the JS string
 *      parser turns that back into a REAL newline, and a raw newline inside a
 *      JSON string is a parse error.
 *   2. Single quotes, so a value cannot close the wrapper.
 *   3. `<` as \u003c, so no value can emit `</script>` and close the block.
 *   4. Line/paragraph separators, legal in JSON but illegal raw in a JS literal.
 *
 * @param {*} data
 * @returns {string} text safe to place between single quotes
 */
function safeJsonQuoted_(data) {
  var json = JSON.stringify(data);
  if (!json) return 'null';
  return json
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/</g, '\\u003c')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Return the deployed web-app URL (used by Dashboard.html for building links).
 */
function getWebAppUrl() {
  return CONFIG.WEB_APP_URL || ScriptApp.getService().getUrl();
}

function extractSheetId_(url) {
  var match = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : null;
}


function getOrCreatePhotoFolder_() {
  var folders = DriveApp.getFoldersByName(CONFIG.PHOTO_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(CONFIG.PHOTO_FOLDER_NAME);
}

/**
 * Strip markdown bold/italic markers from a string.
 * Claude occasionally emits **text** or __text__ despite prompt instructions.
 * Leaving them in causes Google Docs to auto-convert to bold on paste, or shows
 * literal asterisks to human editors — both create manual cleanup work.
 * Italic markers (*text*, _text_) are also stripped for consistency.
 * {{first_name}} style placeholders are preserved since their underscores don't form pairs.
 *
 * @param {string} text
 * @returns {string}
 */
function stripMarkdownBold_(text) {
  if (typeof text !== 'string' || !text) return text;
  return text
    .replace(/\*\*([\s\S]+?)\*\*/g, '$1')   // **bold** -> bold
    .replace(/__([\s\S]+?)__/g, '$1')       // __bold__ -> bold
    .replace(/(^|[^\w*])\*([^\s*][^*]*?)\*(?=[^\w*]|$)/g, '$1$2')   // *italic* -> italic (word-bounded)
    .replace(/(^|[^\w_])_([^\s_][^_]*?)_(?=[^\w_]|$)/g, '$1$2');    // _italic_ -> italic (word-bounded)
}

/**
 * Recursively walk an object/array and strip markdown bold/italic from all string values.
 * Mutates in place and returns the same reference. Used as a post-processing pass on
 * Claude JSON output before writing to Google Docs.
 *
 * @param {*} obj
 * @returns {*}
 */
function stripMarkdownFromObject_(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') return stripMarkdownBold_(obj);
  if (Array.isArray(obj)) {
    for (var i = 0; i < obj.length; i++) {
      obj[i] = stripMarkdownFromObject_(obj[i]);
    }
    return obj;
  }
  if (typeof obj === 'object') {
    var keys = Object.keys(obj);
    for (var j = 0; j < keys.length; j++) {
      obj[keys[j]] = stripMarkdownFromObject_(obj[keys[j]]);
    }
    return obj;
  }
  return obj;
}

/**
 * Call Claude API (text-only).
 * Uses claude-sonnet-4-6 via the Anthropic Messages API.
 */
function callClaude_(prompt) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('CLAUDE_API_KEY');
  if (!apiKey) throw new Error('CLAUDE_API_KEY not set in Script Properties. Go to Project Settings > Script Properties and add CLAUDE_API_KEY with your Anthropic API key.');

  var url = 'https://api.anthropic.com/v1/messages';

  var payload = {
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    messages: [{
      role: 'user',
      content: prompt
    }]
  };

  var response = UrlFetchApp.fetch(url, {
    method: 'post',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json'
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var json = JSON.parse(response.getContentText());
  if (json.error) {
    throw new Error('Claude API error: { "error": { "code": ' + (json.error.type || 'unknown') + ', "message": "' + json.error.message + '"}');
  }
  if (json.content && json.content[0] && json.content[0].text) {
    return json.content[0].text;
  }

  throw new Error('Unexpected Claude response: ' + response.getContentText().substring(0, 200));
}

/**
 * Call Claude API with a PDF attachment (multimodal).
 * Sends the PDF as base64 document source alongside the text prompt.
 */
function callClaudeWithPDF_(prompt, pdfBase64) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('CLAUDE_API_KEY');
  if (!apiKey) throw new Error('CLAUDE_API_KEY not set in Script Properties. Go to Project Settings > Script Properties and add CLAUDE_API_KEY with your Anthropic API key.');

  var url = 'https://api.anthropic.com/v1/messages';

  var payload = {
    model: 'claude-sonnet-4-6',
    max_tokens: 8192,
    messages: [{
      role: 'user',
      content: [
        {
          type: 'document',
          source: {
            type: 'base64',
            media_type: 'application/pdf',
            data: pdfBase64
          }
        },
        {
          type: 'text',
          text: prompt
        }
      ]
    }]
  };

  var response = UrlFetchApp.fetch(url, {
    method: 'post',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json'
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  var json = JSON.parse(response.getContentText());
  if (json.error) {
    throw new Error('Claude API error: ' + json.error.message);
  }
  if (json.content && json.content[0] && json.content[0].text) {
    return json.content[0].text;
  }

  throw new Error('Unexpected Claude response: ' + response.getContentText().substring(0, 200));
}



// ===========================================
// SETUP -- Run once to create Config sheet
// ===========================================

/**
 * Run this function once to set up the Config sheet with headers
 * and pre-populate from existing event data.
 */
function setupConfigSheet() {
  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');

  if (!sheet) {
    sheet = ss.insertSheet('Config');
  }

  // Headers (A-T)
  var headers = [
    'Event Name', 'Event Type', 'Sponsor(s)', 'Group',
    'Event Date', 'Response Sheet URL', 'Target Attendees', 'RSVP Goal',
    'Calendar Event ID', 'Share Token',
    'RSVP Token', 'Event Topic', 'Start Time', 'End Time',
    'Venue', 'Partner', 'Drive Folder ID', 'Backup Form URL',
    'Briefing Doc ID', 'Form Description', '(Reserved)', 'Calendar HTML Link'
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sheet.getRange(1, 1, 1, headers.length).setBackground('#f1f5f9');

  // Column widths
  sheet.setColumnWidth(1, 300);  // A: Event Name
  sheet.setColumnWidth(2, 120);  // B: Event Type
  sheet.setColumnWidth(3, 200);  // C: Sponsors
  sheet.setColumnWidth(4, 150);  // D: Group
  sheet.setColumnWidth(5, 120);  // E: Date
  sheet.setColumnWidth(6, 350);  // F: Response Sheet URL
  sheet.setColumnWidth(7, 130);  // G: Target
  sheet.setColumnWidth(8, 110);  // H: Goal
  sheet.setColumnWidth(9, 200);  // I: Cal ID
  sheet.setColumnWidth(10, 160); // J: Share Token
  sheet.setColumnWidth(11, 160); // K: RSVP Token
  sheet.setColumnWidth(12, 250); // L: Event Topic
  sheet.setColumnWidth(13, 120); // M: Start Time
  sheet.setColumnWidth(14, 120); // N: End Time
  sheet.setColumnWidth(15, 250); // O: Venue
  sheet.setColumnWidth(16, 80);  // P: Partner
  sheet.setColumnWidth(17, 200); // Q: Drive Folder ID
  sheet.setColumnWidth(18, 350); // R: Backup Form URL
  sheet.setColumnWidth(19, 200); // S: Briefing Doc ID
  sheet.setColumnWidth(20, 300); // T: Form Description
  sheet.setColumnWidth(21, 100); // U: (Reserved)
  sheet.setColumnWidth(22, 350); // V: Calendar HTML Link

  // Data validation for Event Type (column B)
  var typeRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Dinner', 'Breakfast', 'Brunch', 'Lunch', 'Happy Hour',
                         'Roundtable', 'Summit', 'Experience', 'Custom'])
    .setAllowInvalid(false)
    .build();
  sheet.getRange(2, 2, 100, 1).setDataValidation(typeRule);

  // Date format for Event Date (column E)
  sheet.getRange(2, 5, 100, 1).setNumberFormat('yyyy-mm-dd');

  // Data validation for Partner (column P) — Yes/No
  var partnerRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Yes', 'No'])
    .setAllowInvalid(false)
    .build();
  sheet.getRange(2, 16, 100, 1).setDataValidation(partnerRule);

  Logger.log('Config sheet created successfully. Add your events!');
  return 'Config sheet ready.';
}

/**
 * Refresh ONLY the Event Type dropdown on Config Col B.
 *
 * Adding a type to CONFIG.DEFAULTS makes it appear in the dashboard's Add Event
 * modal straight away, because getAddEventOptions reads the keys. It does NOT
 * touch the data validation already sitting on the live Config sheet, so the
 * type stays unpickable when editing Col B by hand.
 *
 * setupConfigSheet would fix that, but it also rewrites headers, column widths
 * and two other validations, which is far too blunt to run on a live sheet. This
 * changes the one rule and nothing else.
 *
 * Run from the editor after adding an event type: updateEventTypeDropdown
 *
 * @returns {string} what it applied
 */
function updateEventTypeDropdown() {
  var types = Object.keys(CONFIG.DEFAULTS || {});
  if (types.indexOf('Custom') === -1) types.push('Custom');

  var ss = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var sheet = ss.getSheetByName('Config');
  if (!sheet) return 'Config sheet not found.';

  var rows = Math.max(sheet.getMaxRows() - 1, 1);
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(types, true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange(2, 2, rows, 1).setDataValidation(rule);

  var msg = 'Event Type dropdown now offers: ' + types.join(', ');
  Logger.log(msg);
  return msg;
}


/**
 * Pre-populate the Config sheet from the existing RSVP Dashboard data.
 * Run this once during initial setup.
 */
function importFromExistingDashboard() {
  // -- EDIT THIS: Your existing RSVP Dashboard sheet ID --
  var existingSheetId = '18L_h7g6RqTSHG-wrnnCSAk-wrlzlBz74XzwlVnshuCU';

  var existing = SpreadsheetApp.openById(existingSheetId);
  var sheet = existing.getSheets()[0];
  var data = sheet.getDataRange().getValues();

  var configSs = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var configSheet = configSs.getSheetByName('Config');

  // Map existing columns to Config columns
  // Adjust column indices based on your existing sheet structure
  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;

    var row = [
      data[i][0],  // Event Name (col A)
      '',          // Event Type -- fill manually
      data[i][1],  // Sponsors (col B)
      '',          // Group -- fill manually
      data[i][2],  // Event Date (col C)
      data[i][7],  // Response Sheet URL (col H)
      data[i][4],  // Target Attendees (col E)
      data[i][5],  // RSVP Goal (col F)
      '',          // Calendar Event ID -- auto-populated
      ''           // Share Token -- auto-generated
    ];

    configSheet.appendRow(row);
  }

  Logger.log('Imported ' + (data.length - 1) + ' events from existing dashboard.');
  return 'Import complete.';
}


// ===========================================
// IMPORT EXISTING FACE BOOKS
// ===========================================

/**
 * Import enrichment data (LinkedIn URLs, bios, photos) from existing
 * Face Book spreadsheets on your Drive into the Enrichment sheet.
 *
 * Run this once after setup. It searches Drive for sheets with
 * "Face Book" in the name and matches them to Config events by
 * date and keyword scoring.
 *
 * Face Book sheet columns: A=Name, B=LinkedIn URL, C=Picture, D=Title & Company, E=Bio
 */
function importExistingFaceBooks() {
  var configSs = SpreadsheetApp.openById(CONFIG.CONFIG_SHEET_ID);
  var configSheet = configSs.getSheetByName('Config');
  var configData = configSheet.getDataRange().getValues();

  // Create or reset Enrichment sheet (clear old data so we don't duplicate)
  var enrichSheet = configSs.getSheetByName('Enrichment');
  if (enrichSheet) {
    var enrichLastRow = enrichSheet.getLastRow();
    if (enrichLastRow > 1) {
      enrichSheet.getRange(2, 1, enrichLastRow - 1, 6).clearContent();
    }
  } else {
    enrichSheet = configSs.insertSheet('Enrichment');
    enrichSheet.appendRow(['Event', 'Guest Name', 'LinkedIn URL', 'Photo File ID', 'Bio', 'Updated']);
    enrichSheet.getRange(1, 1, 1, 6).setFontWeight('bold');
  }

  // Search Drive for Face Book spreadsheets
  var files = DriveApp.searchFiles(
    'mimeType = "application/vnd.google-apps.spreadsheet" and title contains "Face Book" and trashed = false'
  );

  var faceBooks = [];
  while (files.hasNext()) {
    var file = files.next();
    faceBooks.push({ id: file.getId(), name: file.getName() });
  }

  Logger.log('Found ' + faceBooks.length + ' Face Book sheets on Drive');

  var imported = 0;
  var skipped = 0;
  var photoFolder = getOrCreatePhotoFolder_();

  for (var i = 1; i < configData.length; i++) {
    if (!configData[i][0]) continue;

    var eventName = configData[i][0];
    var sponsors = configData[i][2] || '';
    var eventDate = configData[i][4] ? new Date(configData[i][4]) : null;

    // Find matching Face Book sheet
    var fbMatch = findMatchingFaceBook_(faceBooks, eventName, sponsors, eventDate);
    if (!fbMatch) {
      Logger.log('[!] No Face Book found for: ' + eventName);
      skipped++;
      continue;
    }

    Logger.log('[ok] Matched "' + eventName + '" -> "' + fbMatch.name + '"');

    try {
      var fbSs = SpreadsheetApp.openById(fbMatch.id);
      var fbSheet = fbSs.getSheets()[0];
      var lastRow = fbSheet.getLastRow();
      if (lastRow < 2) continue;

      var fbData = fbSheet.getRange(2, 1, lastRow - 1, 5).getValues();
      var fbFormulas = fbSheet.getRange(2, 1, lastRow - 1, 5).getFormulas();

      // Method 3: Get over-grid images (pasted/inserted images that float over cells)
      // Build a map of row number -> image blob for column C
      var rowImageMap = {};
      try {
        var overGridImages = fbSheet.getImages();
        overGridImages.forEach(function(img) {
          var anchor = img.getAnchorCell();
          if (anchor.getColumn() === 3) { // Column C = photo column
            rowImageMap[anchor.getRow()] = img;
          }
        });
        Logger.log('  Found ' + overGridImages.length + ' over-grid images');
      } catch (e) {
        Logger.log('  Could not read over-grid images: ' + e.message);
      }

      for (var j = 0; j < fbData.length; j++) {
        var guestName = (fbData[j][0] || '').toString().trim();
        if (!guestName) continue;

        var linkedinUrl = (fbData[j][1] || '').toString().trim();
        var bio = (fbData[j][4] || '').toString().trim();

        var photoFileId = '';
        var photoUrl = '';
        var photoSaved = false;

        // Method 1: Check for IMAGE() formula
        if (fbFormulas[j] && fbFormulas[j][2]) {
          var formulaMatch = fbFormulas[j][2].match(/IMAGE\s*\(\s*"([^"]+)"/i);
          if (formulaMatch) photoUrl = formulaMatch[1];
        }

        // Method 2: Try CellImage object (in-cell images)
        if (!photoUrl) {
          try {
            var cellVal = fbSheet.getRange(j + 2, 3).getValue();
            if (cellVal && typeof cellVal === 'object' && cellVal.getUrl) {
              photoUrl = cellVal.getUrl();
            }
          } catch (e) { /* not a CellImage */ }
        }

        // Download from URL if we got one (Methods 1 or 2)
        if (photoUrl) {
          try {
            var resp = UrlFetchApp.fetch(photoUrl, { muteHttpExceptions: true });
            if (resp.getResponseCode() === 200) {
              var safeFileName = guestName.replace(/[^a-zA-Z0-9]/g, '_') + '_photo';
              var blob = resp.getBlob().setName(safeFileName);
              var driveFile = photoFolder.createFile(blob);
              driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
              photoFileId = driveFile.getId();
              photoSaved = true;
              Logger.log('  [photo] Photo saved for ' + guestName + ' (from URL)');
            }
          } catch (e) {
            Logger.log('  [!] Photo URL download failed for ' + guestName + ': ' + e.message);
          }
        }

        // Method 3: Extract from over-grid image blob (pasted images)
        if (!photoSaved && rowImageMap[j + 2]) {
          try {
            var imgBlob = rowImageMap[j + 2].getBlob();
            var safeFileName2 = guestName.replace(/[^a-zA-Z0-9]/g, '_') + '_photo';
            imgBlob.setName(safeFileName2);
            var driveFile2 = photoFolder.createFile(imgBlob);
            driveFile2.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
            photoFileId = driveFile2.getId();
            photoSaved = true;
            Logger.log('  [photo] Photo saved for ' + guestName + ' (from over-grid image)');
          } catch (e) {
            Logger.log('  [!] Over-grid image extraction failed for ' + guestName + ': ' + e.message);
          }
        }

        if (!photoSaved) {
          Logger.log('  [!] No photo found for ' + guestName);
        }

        enrichSheet.appendRow([
          eventName, guestName, linkedinUrl, photoFileId, bio, new Date()
        ]);
        imported++;
      }
    } catch (e) {
      Logger.log('Error reading "' + fbMatch.name + '": ' + e.message);
    }
  }

  Logger.log('==============================');
  Logger.log('Import complete!');
  Logger.log('  Guests imported: ' + imported);
  Logger.log('  Events skipped (no match): ' + skipped);
  Logger.log('==============================');
  return 'Imported enrichment for ' + imported + ' guests (' + skipped + ' events had no matching Face Book).';
}

/**
 * Match a Config event to a Face Book spreadsheet by date + keyword scoring.
 * Face Book names typically look like: "3/6 Whitney Belmonte Roundtable Face Book"
 */
function findMatchingFaceBook_(faceBooks, eventName, sponsors, eventDate) {
  var bestMatch = null;
  var bestScore = 0;

  // Build keyword lists
  var eventWords = eventName.toLowerCase().split(/[\s+\-\/,]+/).filter(function(w) {
    return w.length > 2;
  });
  var sponsorWords = sponsors.toLowerCase().split(/[\s+\-\/,]+/).filter(function(w) {
    return w.length > 2;
  });

  // Date parts for matching
  var dateMonth = eventDate ? (eventDate.getMonth() + 1).toString() : '';
  var dateDay = eventDate ? eventDate.getDate().toString() : '';

  faceBooks.forEach(function(fb) {
    var name = fb.name.toLowerCase();
    if (name.indexOf('face book') === -1) return;

    var score = 0;

    // Date match (e.g., "3/6" or "3-6")
    if (dateMonth && dateDay) {
      if (name.indexOf(dateMonth + '/' + dateDay) !== -1 ||
          name.indexOf(dateMonth + '-' + dateDay) !== -1) {
        score += 3;
      }
    }

    // Event name keywords
    eventWords.forEach(function(kw) {
      if (name.indexOf(kw) !== -1) score += 1;
    });

    // Sponsor name keywords (weighted higher)
    sponsorWords.forEach(function(sw) {
      if (name.indexOf(sw) !== -1) score += 2;
    });

    if (score > bestScore) {
      bestScore = score;
      bestMatch = fb;
    }
  });

  // Require a minimum score of 3 to avoid false matches
  return bestScore >= 3 ? bestMatch : null;
}


// ===========================================
// DIAGNOSTIC -- Run this to debug RSVP tallies
// ===========================================

/**
 * Run this function manually from the Apps Script editor.
 * Go to View -> Execution Log after running to see results.
 * It reads every event's response sheet and shows exactly what
 * timestamps it finds and whether they count toward 7-day/MTD.
 */
function debugRSVPTallies() {
  var events = getEventsFromConfig_();
  var now = new Date();
  var tz = Session.getScriptTimeZone();
  var todayStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  var monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  Logger.log('========================================');
  Logger.log('RSVP TALLY DIAGNOSTIC');
  Logger.log('========================================');
  Logger.log('Now:           ' + now.toISOString());
  Logger.log('Timezone:      ' + tz);
  Logger.log('Today:         ' + todayStr);
  Logger.log('7 days ago:    ' + sevenDaysAgo.toISOString());
  Logger.log('Month start:   ' + monthStart.toISOString());
  Logger.log('Total events:  ' + events.length);
  Logger.log('');

  var total7 = 0, totalMTD = 0, totalAll = 0;

  events.forEach(function(ev, i) {
    Logger.log('-- Event ' + (i+1) + ': ' + ev.eventName + ' --');
    Logger.log('   Date: ' + ev.eventDate + '  |  Row: ' + ev.row);
    Logger.log('   Response URL: ' + (ev.responseSheetUrl || '(none)'));

    if (!ev.responseSheetUrl) {
      Logger.log('   [!] No response sheet URL -- skipping');
      Logger.log('');
      return;
    }

    var sheetId = extractSheetId_(ev.responseSheetUrl);
    if (!sheetId) {
      Logger.log('   [!] Could not extract sheet ID from URL');
      Logger.log('');
      return;
    }

    Logger.log('   Sheet ID: ' + sheetId);

    try {
      var ss = SpreadsheetApp.openById(sheetId);
      var sheet = ss.getSheets()[0];
      var lastRow = sheet.getLastRow();
      var lastCol = sheet.getLastColumn();
      Logger.log('   Sheet name: "' + sheet.getName() + '"  |  Rows: ' + lastRow + '  |  Cols: ' + lastCol);

      // Show header row
      if (lastRow >= 1 && lastCol >= 1) {
        var headers = sheet.getRange(1, 1, 1, Math.min(lastCol, 5)).getValues()[0];
        Logger.log('   Headers: ' + JSON.stringify(headers));
      }

      if (lastRow < 2) {
        Logger.log('   [!] No data rows (only header)');
        Logger.log('');
        return;
      }

      // Read ALL of column A
      var colA = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      var ev7 = 0, evMTD = 0, parsed = 0, failed = 0;

      for (var t = 0; t < colA.length; t++) {
        var raw = colA[t][0];
        var ts;

        if (raw instanceof Date) {
          ts = raw;
        } else if (raw && typeof raw === 'string') {
          ts = new Date(raw);
        } else if (raw && typeof raw === 'number') {
          ts = new Date(raw);
        } else {
          if (t < 5) Logger.log('   Row ' + (t+2) + ': EMPTY/NULL -- ' + JSON.stringify(raw));
          failed++;
          continue;
        }

        if (isNaN(ts.getTime())) {
          if (t < 5) Logger.log('   Row ' + (t+2) + ': PARSE FAIL -- raw=' + JSON.stringify(raw) + ' type=' + typeof raw);
          failed++;
          continue;
        }

        parsed++;
        var is7d = ts >= sevenDaysAgo;
        var isMTD = ts >= monthStart;
        if (is7d) ev7++;
        if (isMTD) evMTD++;

        // Show first 5 rows for debugging
        if (t < 5) {
          Logger.log('   Row ' + (t+2) + ': ' + ts.toISOString() + '  (7d: ' + is7d + ', MTD: ' + isMTD + ')  [type: ' + typeof raw + ', instanceof Date: ' + (raw instanceof Date) + ']');
        }
      }

      Logger.log('   TOTALS: ' + colA.length + ' rows, ' + parsed + ' parsed, ' + failed + ' failed');
      Logger.log('   -> 7-day: ' + ev7 + '  |  MTD: ' + evMTD);
      total7 += ev7;
      totalMTD += evMTD;
      totalAll += parsed;

    } catch (e) {
      Logger.log('   [x] ERROR: ' + e.message);
    }
    Logger.log('');
  });

  Logger.log('========================================');
  Logger.log('GRAND TOTALS');
  Logger.log('  All parsed RSVPs: ' + totalAll);
  Logger.log('  7-day count:      ' + total7);
  Logger.log('  MTD count:        ' + totalMTD);
  Logger.log('========================================');

  // Also check what's in the cache right now
  var cached = PropertiesService.getScriptProperties().getProperty('dashboardCache_upcoming');
  if (cached) {
    var c = JSON.parse(cached);
    Logger.log('');
    Logger.log('CURRENT CACHE VALUES:');
    Logger.log('  rsvps7Day: ' + c.rsvps7Day);
    Logger.log('  rsvpsMTD:  ' + c.rsvpsMTD);
    Logger.log('  lastUpdated: ' + c.lastUpdated);
    Logger.log('  events (upcoming): ' + c.events.length);
  } else {
    Logger.log('');
    Logger.log('[!] NO CACHE EXISTS -- getDashboardData will compute live');
  }
}

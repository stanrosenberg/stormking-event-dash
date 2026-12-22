/**
 * Setup.gs · CODE_VERSION 78 · Saving API keys without the Project Settings page.
 *
 * Why this exists: the Script Properties table in Project Settings only lets
 * you add properties up to a cap (50), and the Dash keeps a few per event (door
 * keys, drafts made, checklist ticks), so the table fills up. Properties saved
 * from code aren't limited that way.
 *
 * HOW TO USE (Stan, once):
 *   1. Paste each key between the quotes below, replacing PASTE_HERE.
 *   2. Choose saveApiKeys in the function menu and click Run.
 *   3. Put PASTE_HERE back (so the keys don't sit in the code), then Save.
 *   4. Run checkApiKeys to confirm both are saved.
 * Leave a value as PASTE_HERE to keep whatever is already saved for it.
 */
function saveApiKeys() {
  var keys = {
    ASANA_ACCESS_TOKEN: 'PASTE_HERE',
    APOLLO_API_KEY: 'PASTE_HERE',
    FAVICON_URL: 'PASTE_HERE',   // optional: a public .png of the Storm King mark
    NETLIFY_TOKEN: 'PASTE_HERE',  // optional: Netlify personal access token, for one-click website publishing
    NETLIFY_SITE_ID: 'PASTE_HERE', // optional: Netlify → Site configuration → Site ID
    SLACK_BOT_TOKEN: 'PASTE_HERE',  // optional (CV79): xoxb-… token of a Slack app in the events channel, so same-day posts thread under the morning post
    SLACK_CHANNEL_ID: 'PASTE_HERE', // optional (CV79): the channel's ID (channel name → About → bottom), same channel as the webhook
    STORMSPOT_POOL_URL: 'PASTE_HERE', // CV79 invite builder: https://<spot site>/.netlify/functions/event-dash-invite-pool (from Evin)
    STORMSPOT_DASH_KEY: 'PASTE_HERE', // CV79 invite builder: the EVENT_DASH_READ_KEY value Evin set in Spot
    STORMSPOT_APP_URL: 'PASTE_HERE'   // optional (CV79): Spot's address, so each person on an invite list links to their Spot page
  };
  var props = PropertiesService.getScriptProperties();
  var saved = [];
  Object.keys(keys).forEach(function (name) {
    var v = String(keys[name] || '').trim();
    if (!v || v === 'PASTE_HERE') return;
    props.setProperty(name, v);
    saved.push(name);
  });
  var msg = saved.length ? 'Saved: ' + saved.join(', ') + '. Now put PASTE_HERE back in saveApiKeys and click Save.' : 'Nothing saved: every value still says PASTE_HERE.';
  Logger.log(msg);
  return msg;
}

/** Says which keys are saved, never their values. */
function checkApiKeys() {
  var props = PropertiesService.getScriptProperties().getProperties();
  var names = ['ASANA_ACCESS_TOKEN', 'APOLLO_API_KEY', 'FAVICON_URL', 'SLACK_WEBHOOK_URL', 'TINYURL_API_TOKEN', 'CLAUDE_API_KEY', 'GEMINI_API_KEY', 'NETLIFY_TOKEN', 'NETLIFY_SITE_ID', 'SLACK_BOT_TOKEN', 'SLACK_CHANNEL_ID', 'STORMSPOT_POOL_URL', 'STORMSPOT_DASH_KEY', 'STORMSPOT_APP_URL'];
  var lines = names.map(function (n) {
    var v = props[n];
    return n + ': ' + (v ? 'saved (ends …' + String(v).slice(-4) + ')' : 'not saved');
  });
  lines.push('Total script properties: ' + Object.keys(props).length + ' (the Project Settings table only lets you add up to 50).');
  var msg = lines.join('\n');
  Logger.log(msg);
  return msg;
}

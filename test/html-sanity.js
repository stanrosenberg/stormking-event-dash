/**
 * Lightweight HTML template checks for src/*.html.
 * Confirms each file is non-empty and that Apps Script scriptlets and
 * script tags are balanced. Run: node test/html-sanity.js
 */
var fs = require('fs');
var path = require('path');

var dir = path.join(__dirname, '..', 'src');
var files = fs.readdirSync(dir).filter(function (name) { return name.slice(-5) === '.html'; });
var failed = 0;

if (!files.length) {
  console.error('No HTML templates found in src/');
  process.exit(1);
}

files.forEach(function (name) {
  var raw = fs.readFileSync(path.join(dir, name), 'utf8');
  if (!raw.trim()) {
    console.error(name + ' is empty');
    failed++;
    return;
  }
  // Skip // comment lines and HTML comments so prose that mentions tags
  // does not look like a broken template. CSS "image/*" is not a comment start.
  var text = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .split('\n')
    .filter(function (line) { return !/^\s*\/\//.test(line); })
    .join('\n');
  var open = (text.match(/<\?/g) || []).length;
  var close = (text.match(/\?>/g) || []).length;
  if (open !== close) {
    console.error(name + ' scriptlet mismatch: <? ' + open + ' vs ?> ' + close);
    failed++;
  }
  var scripts = (text.match(/<script[\s>]/gi) || []).length;
  var scriptsEnd = (text.match(/<\/script>/gi) || []).length;
  if (scripts !== scriptsEnd) {
    console.error(name + ' script tag mismatch: ' + scripts + ' vs ' + scriptsEnd);
    failed++;
  }
  if (/<html[\s>]/i.test(text) && !/<\/html>/i.test(text)) {
    console.error(name + ' is missing </html>');
    failed++;
  }
});

if (failed) process.exit(1);
console.log('HTML sanity ok: ' + files.length + ' templates');

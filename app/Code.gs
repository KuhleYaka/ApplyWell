/**
 * ApplyWell: applies for jobs from the user's own Gmail.
 * The developer hosts this. It runs as whoever opens the link, so the user signs in with Google and
 * their list, files and email stay in their own account. No AI service is used.
 *
 * Security rules this file keeps:
 *  - Every function the page can call starts with guard_(), which allows only the two profile addresses.
 *    Names ending in _ cannot be called from the page.
 *  - It asks Google for the least access it needs: send email, read email, and only the files it made.
 *  - It never emails by itself an address found on a website or in an email. It can show one from an advert,
 *    but the user must check it and press Send. Automatic mode uses only the first list and what the user adds,
 *    unless the profile sets sendFound. Even then it needs a company address and an advert that asks for nothing extra.
 *    With sendAll it also applies where small extras are asked for, but never sends or skips past an ID or matric request.
 *  - Documents marked askFirst in the profile are never sent by automatic mode.
 *  - Logs hold no names, addresses or message text.
 *
 * Profile.gs holds the person's details and Jobs.gs their first jobs. Copy both from the .example files.
 */
var FOLDER = 'ApplyWell documents';
var RUN_HOURS = [7, 12, 17];     // the app checks and applies at about these times each day
var MAX_SENDS_PER_DAY = 40;      // each application is two emails; Gmail allows about 100 a day
var MAX_NEW_PER_RUN = 15;
var MAX_FILE = 8e6;
var JOB_PAGE = 'https://lawtutorsa.co.za/job-category/candidate-attorney/';

// Job alert emails that each check reads. Each must come from the site itself.
var ALERT_SITES = ['pnet.co.za', 'indeed.com', 'linkedin.com', 'careers24.com', 'jobmail.co.za',
  'executiveplacements.com', 'jobplacements.com', 'talent.com', 'lawtutorsa.co.za'];
var GOOGLE_ALERTS = 'googlealerts-noreply@google.com';

var FIELDS = ['firm', 'role', 'city', 'intake', 'to', 'link', 'closing', 'docs', 'focus', 'extra', 'subject', 'note',
  'status', 'sentAt', 'sentTime', 'threadId', 'source', 'auto', 'told', 'added', 'read'];

/* ---------- who may use it ---------- */

function me_() { return Session.getEffectiveUser().getEmail().toLowerCase(); }
function allowed_() { var m = me_(); return !!m && (m === PROFILE.email.toLowerCase() || m === PROFILE.testerEmail.toLowerCase()); }
function guard_() { if (!allowed_()) throw new Error('This account does not have access.'); }
function testing_() { return me_() !== PROFILE.email.toLowerCase(); }
function appUrl_() { return props_().getProperty('url') || ScriptApp.getService().getUrl(); }
function props_() { return PropertiesService.getUserProperties(); }

function doGet() {
  // Asks again if the user left a permission unticked on Google's screen.
  if (allowed_() && ScriptApp.requireAllScopes) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  // Remembered for the emails: outside the web app, Google gives an address that only the developer can open.
  var url = ScriptApp.getService().getUrl();
  if (allowed_() && /\/exec$/.test(url)) props_().setProperty('url', url);
  return HtmlService.createHtmlOutputFromFile('App').setTitle('ApplyWell')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// The page calls this when it opens. The first time, it sets everything up.
function start() {
  if (!allowed_()) return { wrongAccount: me_() };
  var lock = LockService.getUserLock();
  lock.waitLock(60000);
  try {
    if (!props_().getProperty('seeded')) {
      FIRST_JOBS.forEach(function (j) { addJob_(j, 'First list'); });
      props_().setProperty('seeded', 'yes');
      if (PROFILE.boards) { try { readBoards_(); } catch (e) { log_('job boards not read', e); } }
    }
    schedule_();
  } finally { lock.releaseLock(); }
  return state_();
}

// Adds the runs that are still missing, so people who joined when there was one run a day get all of them.
function schedule_() {
  var have = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'daily'; }).length;
  RUN_HOURS.slice(have).forEach(function (h) { ScriptApp.newTrigger('daily').timeBased().everyDays(1).atHour(h).create(); });
}

// Stops the daily checks, deletes everything the app stored and moves its Drive folder to the bin.
function deleteMyData() {
  guard_();
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  var folder = props_().getProperty('folder');
  if (folder) { try { Drive.Files.update({ trashed: true }, folder); } catch (e) { log_('folder not binned', e); } }
  props_().deleteAllProperties();
  try { ScriptApp.invalidateAuth(); } catch (e) { log_('access not withdrawn', e); }   // Google asks again if they come back
  return true;
}

/* ---------- storage: the user's own private script storage ---------- */

function readAll_() {
  var all = props_().getProperties();
  return Object.keys(all).filter(function (k) { return /^job:/.test(k); }).sort().map(function (k) {
    var j = JSON.parse(all[k]);
    FIELDS.forEach(function (f) { j[f] = j[f] == null ? '' : String(j[f]); });
    j.id = k.slice(4);
    j.letter = all['letter:' + j.id] || '';
    return j;
  });
}

function save_(j) {
  var o = {};
  FIELDS.forEach(function (f) { if (j[f]) o[f] = String(j[f]).slice(0, 600); });
  props_().setProperty('job:' + j.id, JSON.stringify(o));
}

function addJob_(f, source) {
  var p = props_(), n = Number(p.getProperty('count') || 0) + 1, j = {};
  p.setProperty('count', String(n));
  FIELDS.forEach(function (c) { j[c] = f[c] || ''; });
  j.id = ('00000' + n).slice(-6);
  j.docs = f.docs || PROFILE.usualDocs || 'cv,record'; j.focus = f.focus || 'general'; j.status = 'todo'; j.source = source; j.added = today_();
  save_(j);
}

function find_(id) {
  var j = readAll_().filter(function (x) { return x.id === id; })[0];
  if (!j) throw new Error('That job is no longer on the list.');
  return j;
}

function update_(id, changes) {
  var j = find_(id);
  Object.keys(changes).forEach(function (k) { j[k] = changes[k]; });
  save_(j);
}

function keepLetter_(id, text) { props_().setProperty('letter:' + id, String(text).slice(0, 2900)); }
function today_() { return Utilities.formatDate(new Date(), 'Africa/Johannesburg', 'yyyy-MM-dd'); }
function log_(what, e) { console.warn(what + (e ? ' (' + (e.name || 'Error') + ')' : '')); }   // never the message: it can hold personal details

/* ---------- documents: the app can reach only the files it made ---------- */

var docList_ = null;   // built when first needed, because this file may load before Profile.gs
function docs_() {
  if (!docList_) {
    docList_ = {};
    Object.keys(PROFILE.docs).forEach(function (k) { docList_[k] = { label: PROFILE.docs[k], file: PROFILE.name + ' - ' + PROFILE.docs[k] + '.pdf' }; });
  }
  return docList_;
}

function isDoc_(k) { return Object.prototype.hasOwnProperty.call(docs_(), k); }
function doc_(k) { var v = props_().getProperty('doc:' + k); return v ? JSON.parse(v) : null; }

function docBlob_(k) {
  var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(doc_(k).id) + '?alt=media',
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) { props_().deleteProperty('doc:' + k); throw new Error(docs_()[k].label + ' is no longer in your Drive. Add it again under My files.'); }
  return r.getBlob().setName(docs_()[k].file);
}

/* ---------- letters ---------- */

function results_() { return props_().getProperty('results') || ''; }

function match_(rules, firm) {
  var r = (rules || []).filter(function (x) { return x.firm.test(firm); })[0];
  return r ? r.text : '';
}

function letter_(j, results) {
  var year = (j.intake.match(/20\d\d/) || [''])[0];
  var agency = /personnel|talent|recruit|placement/i.test(j.firm);
  var known = j.firm && !/^see advert$/i.test(j.firm);
  var first = match_(PROFILE.openings, j.firm) || (known && agency && /\{role\}/.test(PROFILE.opening)
    ? 'I am applying for the ' + j.role + ' position that you advertised.'
    : known && /\{role\}/.test(PROFILE.opening)
    ? PROFILE.opening.replace('{role}', function () { return j.role; }).replace('{firm}', function () { return j.firm; })
    : known && !agency
    ? PROFILE.opening + ' ' + j.firm + (year ? ', starting in ' + year : '') + '.'
    : 'I am applying for this post: ' + j.role + (j.city ? ', ' + j.city : '') + '.');
  return ['Dear Sir or Madam', first + (j.extra ? ' ' + j.extra : ''),
    PROFILE.study[results === 'done' ? 'done' : 'waiting'] + ' ' + (PROFILE.strengths[j.focus] || PROFILE.strengths.general),
    match_(PROFILE.workFor, j.firm) || PROFILE.work,
    PROFILE.achievements,
    'I would welcome the chance to meet you. You can reach me on ' + PROFILE.phone + ' or at ' + PROFILE.email + '.',
    'Yours faithfully\n' + PROFILE.name].filter(String).join('\n\n');
}

function subject_(j) { return j.subject || 'Application: ' + j.role + ' – ' + PROFILE.name; }

function message_(labels) {
  return 'Good day\n\nPlease find my application attached. It includes my cover letter' +
    (labels.length ? ' and the following: ' + labels.join(', ') : '') +
    '.\n\nPlease let me know if you need anything else.\n\nKind regards\n' + PROFILE.name + '\n' + PROFILE.phone;
}

function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function letterPdf_(text) {
  var date = Utilities.formatDate(new Date(), 'Africa/Johannesburg', 'd MMMM yyyy');
  var html = '<html><body style="font-family:Georgia,\'Times New Roman\',serif;font-size:11pt;line-height:1.5;color:#1c2433;margin:36px 44px">' +
    '<div style="font-size:18pt;color:#14284b">' + esc_(PROFILE.fullName) + '</div>' +
    '<div style="font-size:10pt;color:#505b6e;padding-bottom:8px;border-bottom:1px solid #14284b">' + PROFILE.phone + ' &nbsp;|&nbsp; ' + PROFILE.email + '</div>' +
    '<p style="margin-top:24px">' + date + '</p>' +
    text.split(/\n{2,}/).map(function (p) { return '<p>' + esc_(p).replace(/\n/g, '<br>') + '</p>'; }).join('') + '</body></html>';
  return Utilities.newBlob(html, 'text/html', 'letter.html').getAs('application/pdf').setName(PROFILE.name + ' - Cover letter.pdf');
}

/* ---------- called by the app ---------- */

function state_() {
  var results = results_(), jobs = readAll_();
  return {
    person: { first: PROFILE.name.split(' ')[0], name: PROFILE.name }, question: PROFILE.question, fields: PROFILE.fields,
    results: results, testing: testing_(), today: today_(), auto: autoOn_(), autoAsked: !!props_().getProperty('auto'),
    askFirst: PROFILE.askFirst || [], need: PROFILE.need || ['cv'],
    docs: Object.keys(docs_()).map(function (k) {
      var d = doc_(k);
      return { key: k, label: docs_()[k].label, have: !!d, url: d ? d.url : '' };
    }),
    jobs: jobs.map(function (j) {
      return {
        id: j.id, firm: j.firm, role: j.role, city: j.city, to: j.to, link: j.link, closing: j.closing,
        docs: j.docs.split(','), note: j.note, auto: j.auto === 'yes', status: j.status, sentAt: j.sentAt,
        letter: j.letter || letter_(j, results), subject: subject_(j)
      };
    })
  };
}

function setResults(v) {
  guard_();
  if (v !== 'done' && v !== 'waiting') throw new Error('Choose one of the two options.');
  props_().setProperty('results', v);
  return state_();
}

function saveLetter(id, text) { guard_(); find_(id); keepLetter_(id, text); return true; }

function setStatus(id, status) {
  guard_();
  if (['todo', 'skipped', 'applied'].indexOf(status) < 0) throw new Error('Unknown status.');
  if (/^(sent|sending|replied)$/.test(find_(id).status)) throw new Error('This application has already been emailed.');
  update_(id, status === 'applied' ? { status: status, sentAt: today_() } : { status: status });
  return state_();
}

function validEmail_(e) { return e.length < 200 && /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(e); }
function validLink_(u) { return u.length < 600 && /^https?:\/\/[^\s"'<>\\]+$/i.test(u); }
function line_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max); }

function addJob(f) {
  guard_();
  f = f || {};
  var firm = line_(f.firm, 120), to = line_(f.to, 200), link = line_(f.link, 600), closing = line_(f.closing, 10);
  if (!firm) throw new Error('Type the name of the employer.');
  if (to && !validEmail_(to)) throw new Error('That email address does not look right.');
  if (link && !validLink_(link)) throw new Error('The link must start with http:// or https://.');
  if (!to && !link) throw new Error('Add an email address or a link.');
  if (closing && !/^\d{4}-\d\d-\d\d$/.test(closing)) throw new Error('Choose the closing date from the calendar.');
  if (readAll_().length >= 400) throw new Error('Your list is full. Remove some jobs first.');
  addJob_({ firm: firm, role: line_(f.role, 120) || PROFILE.usualRole || 'Candidate attorney', city: line_(f.city, 80), to: to, link: link, closing: closing,
    focus: Object.prototype.hasOwnProperty.call(PROFILE.strengths, f.focus) ? f.focus : 'general', auto: to ? 'yes' : '' }, 'Added by the user');
  return state_();
}

function uploadDoc(key, base64) {
  guard_();
  if (!isDoc_(key)) throw new Error('Unknown document.');
  if (typeof base64 !== 'string' || base64.length > MAX_FILE * 1.4) throw new Error('That file is too big. Choose a PDF under 8 MB.');
  var bytes = Utilities.base64Decode(base64);
  if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== '%PDF') throw new Error('Please choose a PDF file.');
  var p = props_(), folder = p.getProperty('folder');
  if (!folder) { folder = Drive.Files.create({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }).id; p.setProperty('folder', folder); }
  var made = Drive.Files.create({ name: docs_()[key].file, parents: [folder] }, Utilities.newBlob(bytes, 'application/pdf', docs_()[key].file), { fields: 'id,webViewLink' });
  var old = doc_(key);
  p.setProperty('doc:' + key, JSON.stringify({ id: made.id, url: made.webViewLink }));
  if (old) { try { Drive.Files.update({ trashed: true }, old.id); } catch (e) { log_('old file not binned', e); } }
  return state_();
}

function sendApplication(id, letter, docs, again) {
  guard_();
  var sent = send_(id, letter, docs, again === true);
  return sent === 'duplicate' ? { duplicate: true } : { state: state_() };
}

function send_(id, letter, docs, again) {
  var lock = LockService.getUserLock();
  lock.waitLock(20000);
  try {
    var all = readAll_(), j = all.filter(function (x) { return x.id === id; })[0];
    if (!j) throw new Error('That job is no longer on the list.');
    if (j.status !== 'todo' && j.status !== 'bounced') throw new Error('This application has already been handled.');
    if (!results_()) throw new Error('First answer the question about your results.');
    if (!validEmail_(j.to)) throw new Error('There is no valid email address for this job.');
    letter = String(letter || '').trim().slice(0, 2900);
    if (letter.length < 100) throw new Error('The cover letter is too short.');
    docs = (Array.isArray(docs) ? docs : []).filter(isDoc_);
    docs.forEach(function (k) { if (!doc_(k)) throw new Error(docs_()[k].label + ' has not been uploaded.'); });
    var mailed = all.filter(function (x) { return x.sentTime; });
    if (mailed.filter(function (x) { return x.sentAt === today_(); }).length >= MAX_SENDS_PER_DAY)
      throw new Error('You have sent ' + MAX_SENDS_PER_DAY + ' today. Carry on tomorrow.');
    if (!again && mailed.some(function (x) { return x.id !== id && x.to.toLowerCase() === j.to.toLowerCase(); })) return 'duplicate';

    var files = docs.map(docBlob_), labels = docs.map(function (k) { return docs_()[k].label; });
    keepLetter_(id, letter);
    update_(id, { status: 'sending' });
    try {
      MailApp.sendEmail(testing_() ? me_() : j.to, (testing_() ? 'TEST: ' : '') + line_(subject_(j), 200), message_(labels),
        { name: PROFILE.name, attachments: [letterPdf_(letter)].concat(files) });
    } catch (e) { update_(id, { status: 'todo' }); throw e; }
    update_(id, { status: 'sent', sentAt: today_(), sentTime: Math.floor(Date.now() / 1000) });
    try { copyToUser_(j, letter, labels); } catch (e) { log_('copy not sent', e); }
    return 'sent';
  } finally { lock.releaseLock(); }
}

/* ---------- automatic mode ---------- */

function autoOn_() { return props_().getProperty('auto') === 'on'; }

function setAuto(on) {
  guard_();
  if (on && !results_()) throw new Error('First answer the question about your results.');
  props_().setProperty('auto', on ? 'on' : 'off');
  if (on && PROFILE.sendFound) { try { readBoards_(); } catch (e) { log_('job boards not read', e); } }
  var sent = on ? applyAuto_() : 0, told = on ? tellUser_() : 0;
  return { state: state_(), sent: sent, told: told };
}

// Sends only jobs marked auto that are still open, with every needed document uploaded and none marked askFirst.
function applyAuto_() {
  if (!autoOn_() || !results_()) return 0;
  var t = today_(), n = 0, ask = PROFILE.askFirst || [];
  readAll_().forEach(function (j) {
    if (j.auto !== 'yes' || j.status !== 'todo' || !validEmail_(j.to) || (j.closing && j.closing < t)) return;
    var docs = j.docs.split(',');
    if (docs.some(function (k) { return ask.indexOf(k) >= 0 || !isDoc_(k) || !doc_(k); })) return;
    try { if (send_(j.id, j.letter || letter_(j, results_()), docs, false) === 'sent') n++; } catch (e) { log_('automatic send failed', e); }
  });
  return n;
}

// Emails the user the jobs that the app cannot send by itself: where to apply, why, and the letter as a PDF.
// Each job is emailed once, soonest closing date first, ten to an email.
function tellUser_() {
  if (!autoOn_() || !results_()) return 0;
  var t = today_();
  var jobs = readAll_().filter(function (j) { return j.status === 'todo' && j.told !== 'yes' && (!j.closing || j.closing >= t); })
    .sort(function (a, b) { return (a.closing || '9999') < (b.closing || '9999') ? -1 : 1; });
  for (var i = 0; i < jobs.length; i += 10) {
    var part = jobs.slice(i, i + 10), pdfs = [];
    var text = part.map(function (j, n) {
      var byEmail = validEmail_(j.to), name = /^see advert$/i.test(j.firm) ? j.role : j.firm;
      var missing = j.docs.split(',').filter(function (k) { return isDoc_(k) && !doc_(k); }).map(function (k) { return docs_()[k].label; });
      pdfs.push(letterPdf_(j.letter || letter_(j, results_())).setName((i + n + 1) + ' Cover letter - ' + name.replace(/[^\w\u00C0-\u017F &.-]/g, '').slice(0, 60) + '.pdf'));
      return [(i + n + 1) + '. ' + name.toUpperCase(),
        [name === j.role ? '' : j.role, j.city].filter(String).join(', '),
        j.closing ? 'Closes: ' + j.closing : '',
        byEmail ? 'How: open the app and tap Send. It goes to ' + j.to : 'Apply here: ' + j.link,
        byEmail && j.link ? 'Advert: ' + j.link : '',
        byEmail && missing.length ? 'Upload first: ' + missing.join(', ') : '',
        j.note ? 'Note: ' + j.note : ''].filter(String).join('\n');
    }).join('\n\n');
    MailApp.sendEmail(me_(), 'Apply for these yourself: ' + part.length + (part.length === 1 ? ' job' : ' jobs'),
      'I could not send these for you. Your cover letter for each one is attached, with the same number.\n\n' + text +
      '\n\nStay safe: never pay to apply, and never give a password or bank PIN.\n\nWhen you have applied, mark it in the app:\n' +
      appUrl_(), { name: 'ApplyWell', attachments: pdfs });
    part.forEach(function (j) { update_(j.id, { told: 'yes' }); });
  }
  return jobs.length;
}

function copyToUser_(j, letter, labels) {
  MailApp.sendEmail(me_(), 'Applied: ' + line_(j.firm + ', ' + j.role, 200),
    (testing_() ? 'TEST: this went to you, not to ' : 'Your application was sent to ') + j.firm + ' (' + j.to + ').\n\nAttached: Cover letter' +
    labels.map(function (l) { return ', ' + l; }).join('') +
    (j.link ? '\n\nThe advert:\n' + j.link : '') + '\n\nThe letter they received:\n\n' + letter, { name: 'ApplyWell' });
}

/* ---------- three times a day ---------- */

function daily() {
  guard_();
  try { schedule_(); } catch (e) { log_('other runs not set', e); }
  if (testing_()) return;   // the tester's copy never runs by itself
  var added = 0, replies = [], t = today_();
  try { added += readAlerts_(); } catch (e) { log_('alerts not read', e); }
  if (PROFILE.boards) { try { added += readBoards_(); } catch (e) { log_('job boards not read', e); } }
  else { try { added += readJobPage_(); } catch (e) { log_('job page not read', e); } }
  try { replies = checkReplies_(); } catch (e) { log_('replies not read', e); }
  tidy_();
  applyAuto_();
  if (tellUser_()) added = 0;   // that email already lists the new posts
  var soonDate = Utilities.formatDate(new Date(Date.now() + 3 * 864e5), 'Africa/Johannesburg', 'yyyy-MM-dd');
  var soon = readAll_().filter(function (j) { return j.status === 'todo' && j.closing && j.closing >= t && j.closing <= soonDate; });
  if (props_().getProperty('soonDay') === t) soon = [];   // remind once a day, not at every run
  if (soon.length) props_().setProperty('soonDay', t);
  if (!added && !replies.length && !soon.length) return;
  var out = [];
  if (replies.length) out.push('Firms that answered:\n' + replies.join('\n'));
  if (soon.length) out.push('Closing in the next three days:\n' + soon.map(function (j) { return j.firm + ', ' + j.city + ' (' + j.closing + ')'; }).join('\n'));
  if (added) out.push('New posts to look at: ' + added);
  out.push('Open your list:\n' + appUrl_());
  MailApp.sendEmail(me_(), 'Your job applications today', out.join('\n\n'), { name: 'ApplyWell' });
}

// Deletes jobs that closed over 60 days ago and were never applied for.
function tidy_() {
  if (PROFILE.keepDays) {   // for lists that fill up fast: posts that were found but never used
    var stale = Utilities.formatDate(new Date(Date.now() - PROFILE.keepDays * 864e5), 'Africa/Johannesburg', 'yyyy-MM-dd');
    readAll_().forEach(function (j) {
      if (/^(todo|skipped)$/.test(j.status) && j.added && j.added < stale && !/^(First list|Added by the user)$/.test(j.source)) {
        props_().deleteProperty('job:' + j.id); props_().deleteProperty('letter:' + j.id);
      }
    });
  }
  var old = Utilities.formatDate(new Date(Date.now() - 60 * 864e5), 'Africa/Johannesburg', 'yyyy-MM-dd');
  readAll_().forEach(function (j) {
    if (/^(todo|skipped)$/.test(j.status) && j.closing && j.closing < old) { props_().deleteProperty('job:' + j.id); props_().deleteProperty('letter:' + j.id); }
  });
}

function site_(host, sites) { host = host.toLowerCase(); return sites.some(function (s) { return host === s || host.slice(-s.length - 1) === '.' + s; }); }
function header_(m, name) {
  var h = ((m.payload && m.payload.headers) || []).filter(function (x) { return x.name.toLowerCase() === name; })[0];
  return h ? h.value : '';
}

// True only if the email names a known job site as sender and Google confirmed that it came from there.
function genuine_(m) {
  var from = (header_(m, 'from').match(/@([a-z0-9.-]+)>?\s*$/i) || [])[1] || '';
  var auth = header_(m, 'authentication-results');   // the first one is Google's own
  var known = site_(from, ALERT_SITES) || new RegExp('(^|<)' + GOOGLE_ALERTS.replace('.', '\\.') + '>?\\s*$', 'i').test(header_(m, 'from'));
  return known && /^\s*mx\.google\.com;/i.test(auth) && /\bdmarc=pass\b/i.test(auth);
}

function html_(part) {
  if (!part) return '';
  if (part.mimeType === 'text/html' && part.body && part.body.data) {
    var d = part.body.data;
    return Utilities.newBlob(typeof d === 'string' ? Utilities.base64DecodeWebSafe(d) : d).getDataAsString();
  }
  return (part.parts || []).map(html_).join(' ');
}

function readAlerts_() {
  var seen = {}, added = 0;
  readAll_().forEach(function (j) { if (j.link) seen[j.link] = 1; seen[PROFILE.boards ? same_(j.firm, j.role) : key_(j.role, j.note)] = 1; });
  var list = Gmail.Users.Messages.list('me', { q: 'newer_than:2d from:(' + ALERT_SITES.concat(GOOGLE_ALERTS).join(' OR ') + ')', maxResults: 30 }).messages || [];
  list.forEach(function (x) {
    var m = Gmail.Users.Messages.get('me', x.id, { format: 'full' });
    if (!genuine_(m)) return;
    findJobs_(html_(m.payload).slice(0, 400000)).forEach(function (f) {
      if (PROFILE.boards) { split_(f); if (!near_(f.role + ' ' + f.city + ' ' + f.note)) return; f.focus = focus_(f.role); }
      var k = PROFILE.boards ? same_(f.firm, f.role) : key_(f.role, f.note);
      if (seen[k] || seen[f.link] || added >= MAX_NEW_PER_RUN) return;
      seen[k] = seen[f.link] = 1; added++;
      addJob_(f, 'Job alert');
    });
  });
  return added;
}

// Reads the public list of candidate attorney posts at each run. If the site refuses, it is skipped.
function readJobPage_() {
  var added = 0, seen = {}, r = UrlFetchApp.fetch(JOB_PAGE, { muteHttpExceptions: true, followRedirects: false });
  if (r.getResponseCode() !== 200) { log_('job page answered ' + r.getResponseCode()); return 0; }
  readAll_().forEach(function (j) { seen[j.link.replace(/\/+$/, '')] = 1; });
  FIRST_JOBS.forEach(function (j) { if (j.also) seen[j.also.replace(/\/+$/, '')] = 1; });   // the same post under another address
  var re = /href\s*=\s*["'](https:\/\/lawtutorsa\.co\.za\/job\/([a-z0-9-]{3,150}))\/?["']/gi, m, html = r.getContentText().slice(0, 2e6);
  while ((m = re.exec(html)) && added < MAX_NEW_PER_RUN) {
    var name = m[2].replace(/-/g, ' ');
    if (seen[m[1]] || !PROFILE.search.always.test(name)) continue;
    seen[m[1]] = 1; added++;
    addJob_({ firm: 'See advert', role: (name.charAt(0).toUpperCase() + name.slice(1)).slice(0, 120), link: m[1] + '/', note: 'New on Law Tutor SA.' }, 'Law Tutor SA');
  }
  return added;
}

function wanted_(title) { return PROFILE.search.always.test(title) || (PROFILE.search.words.test(title) && !PROFILE.search.never.test(title)); }

/* ---------- job boards named in the profile ---------- */

// The same post is often advertised once per town, so places in brackets do not count.
function same_(firm, role) { return (firm + '|' + role.replace(/\([^)]*\)/g, '')).toLowerCase().replace(/[^a-z0-9|]/g, ''); }
function near_(text) { var s = PROFILE.search; return !s.tooFar || !s.tooFar.test(text) || s.near.test(text); }
function focus_(role) { return Object.keys(PROFILE.focusFrom || {}).filter(function (k) { return PROFILE.focusFrom[k].test(role); })[0] || 'general'; }
// Alert emails write "Firm \u00b7 Place" after the title.
function split_(f) {
  var m = f.note.match(/^([^\u00b7|]{2,80}?)\s*\u00b7\s*([^\u00b7|]{2,60}?(?:\((?:Remote|Hybrid|On-site)\)|$))/i);
  f.city = '';
  if (m) { f.firm = m[1].trim(); f.city = m[2].trim(); f.note = ''; }
}

function readBoards_() {
  var added = 0, links = {}, posts = {}, firms = {};
  FIRST_JOBS.forEach(function (j) { if (j.also) links[j.also.replace(/\/+$/, '')] = 1; });   // the same post under another address
  readAll_().forEach(function (j) { links[j.link.replace(/\/+$/, '')] = 1; posts[same_(j.firm, j.role)] = 1; });
  if (PROFILE.sendAll) readAll_().forEach(function (j) {   // adverts that earlier, stricter rules held back
    if (j.status === 'todo' && j.to && !j.auto && /^The address comes from the advert/.test(j.note) && !FREE_MAIL.test(j.to)) update_(j.id, { auto: 'yes', note: '' });
  });
  PROFILE.boards.forEach(function (b) {
    var n = 0;
    try {
      (b.kind === 'himalayas' ? himalayas_(b) : b.kind === 'hn' ? hiringThread_(b, links) : b.kind === 'lawtutor' ? lawTutor_(b, links) : jobMail_(b, links)).forEach(function (f) {
        var k = f.firm === 'See advert' ? f.link : same_(f.firm, f.role), firm = f.firm.toLowerCase();
        if (n >= (b.most || 5) || links[f.link] || posts[k] || (firms[firm] || 0) >= (b.perFirm || 2) || !validLink_(f.link)) return;
        links[f.link] = posts[k] = 1; firms[firm] = (firms[firm] || 0) + 1; n++; added++;
        f.focus = focus_(f.role);
        f.auto = PROFILE.sendFound && f.to && !f.ask && !FREE_MAIL.test(f.to) ? 'yes' : '';
        if (f.to) f.note = f.ask || (f.auto ? '' : 'The address comes from the advert. Read the advert and check it before you press Send.');
        addJob_(f, b.name);
      });
    } catch (e) { log_('board not read', e); }
  });
  return added;
}

var FREE_MAIL = /@(gmail|googlemail|yahoo|outlook|hotmail|live|icloud|protonmail|proton|gmx|aol|mail|webmail|telkomsa|mweb|vodamail)\./i;

// The monthly "Who is hiring?" thread on Hacker News, where companies post jobs with a direct address.
function hiringThread_(b, links) {
  var api = 'https://hn.algolia.com/api/v1/search_by_date?tags=', out = [];
  var text = get_(api + 'story,author_whoishiring&hitsPerPage=6'); if (!text) return out;
  var story = JSON.parse(text).hits.filter(function (h) { return /who is hiring/i.test(h.title); })[0]; if (!story) return out;
  for (var p = 0; p < 4; p++) {
    var page = get_(api + 'comment,story_' + story.objectID + '&hitsPerPage=100&page=' + p); if (!page) break;
    page = JSON.parse(page);
    page.hits.forEach(function (h) {
      var link = 'https://news.ycombinator.com/item?id=' + h.objectID;
      if (String(h.parent_id) !== String(story.objectID) || links[link]) return;
      var f = post_(String(h.comment_text || '')); if (f) { f.link = link; out.push(f); }
    });
    if (p + 1 >= page.nbPages) break;
  }
  return out;
}

// One post: "Firm | Role | REMOTE | ...", then free text. Returns null unless it suits someone outside the US and EU.
function post_(html) {
  var parts = html.split(/<p>/i), head = text_(parts[0]), body = text_(html);
  body = body.replace(/\s*[\[({<]\s*(?:at|@)\s*[\])}>]\s*/gi, '@').replace(/\s*[\[({<]\s*(?:dot|\.)\s*[\])}>]\s*/gi, '.');
  var cells = head.split('|').map(function (c) { return c.trim(); });
  if (cells.length < 3 || !/remote/i.test(head)) return null;
  var place = '\\b(us|usa|u\\.s\\.?a?|united states|canada|eu|europe|uk|united kingdom|india|china|brazil|latam|americas|germany|france|poland|australia|japan|est|pst|eastern|pacific)\\b';
  var open = /worldwide|anywhere|global|any ?where|africa|emea/i.test(head);
  if (!open && /on-?site|in[- ]person|in[- ]office/i.test(head)) return null;
  if (!open && (new RegExp('remote[^|]{0,30}' + place, 'i').test(head) || new RegExp(place + '[ -]*(only|remote|based|citizens?)', 'i').test(head))) return null;
  if (/\b(us|u\.s\.|eu|uk|canada)[ -](only|based only|citizens?)|work authori[sz]ation|must (be located|reside|live) in|applications? closed|no longer accepting|position (is )?filled/i.test(body)) return null;
  // Posts that set tests for software, or ask that software does not apply, are left alone.
  if (/\b(llm|ai agent|ai agents|language model|bot|bots)\b[^.]{0,40}\b(instruction|applying|application|apply)|if you are an? (ai|llm)|no (ai|automated) (applications|generated)/i.test(body)) return null;
  var roles = [];
  cells.slice(1).forEach(function (c) {
    c.replace(/\([^)]*\)/g, '').split(/,|\+| \/ | and /).forEach(function (x) {
      x = x.replace(/^[^a-z]+|[^a-z)#+.]+$/gi, '').trim(); if (x.length < 70 && wanted_(x)) roles.push(x);
    });
  });
  var role = roles.filter(function (x) { return PROFILE.search.best && PROFILE.search.best.test(x); })[0] || roles[0];
  if (!role) return null;
  var to = (body.match(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi) || []).map(function (e) { return e.toLowerCase(); }).filter(validEmail_)[0];
  if (!to) return null;
  var extra = (PROFILE.sendAll ? /\bapply by\b|deadline|closing date|video|recording|\banswers?\b|questions?:/i : /in the subject|subject line|\bapply by\b|deadline|closing date|link to|links to|video|recording|portfolio|answer|sentences|the following|\bwith: |tell us|questions?:/i).test(body);
  return { firm: line_(cells[0].replace(/\(?https?:\S+/g, '').replace(/\([^)]*\)/g, ''), 120).replace(/[\s(]+$/, ''), role: line_(role, 120), city: 'Remote', to: to,
    ask: extra ? 'They ask for something extra, such as a link or a closing date. Read the advert and change your letter before you press Send.' : '' };
}

function get_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: false });
  if (r.getResponseCode() !== 200) { log_('board answered ' + r.getResponseCode()); return ''; }
  return r.getContentText().slice(0, 3e6);
}

// Remote posts that the board says are open to people in the chosen country.
function himalayas_(b) {
  var text = get_(b.url), now = Date.now() / 1000;
  return (text ? JSON.parse(text).jobs || [] : []).filter(function (x) {
    var level = (x.seniority || []).join();
    return wanted_(String(x.title)) && !/^(Senior|Manager|Director|Executive)/.test(level) && x.pubDate > now - 21 * 86400 && (!x.expiryDate || x.expiryDate > now);
  }).map(function (x) {
    return { firm: line_(x.companyName, 120), role: line_(x.title, 120), city: 'Remote', link: String(x.guid || x.applicationLink).split('?')[0], note: '' };
  });
}

// Law Tutor SA: new adverts, and adverts already on the list whose details have not been read yet.
function lawTutor_(b, links) {
  var html = get_(b.url), re = /href\s*=\s*["'](https:\/\/lawtutorsa\.co\.za\/job\/([a-z0-9-]{3,150}))\/?["']/gi, m, out = [], tried = {}, n = 0;
  readAll_().forEach(function (j) {
    if (n >= 15 || j.status !== 'todo' || j.auto || j.read || (j.to && (!PROFILE.sendAll || j.source !== 'First list')) || !/^https:\/\/lawtutorsa\.co\.za\/job\/[a-z0-9-]+\/?$/i.test(j.link)) return;
    n++; var f = advert_(b, j.link.replace(/\/+$/, '')), c = { read: 'yes' }; if (!f) return;
    if (f.away) { update_(j.id, { read: 'yes', status: 'skipped' }); return; }
    if (j.firm === 'See advert') { c.firm = f.firm; c.role = f.role; c.city = f.city; c.note = ''; }
    if (!j.closing) c.closing = f.closing;
    if (j.to) { if (f.to === j.to && !f.ask) c.auto = 'yes'; } else if (f.to) { c.to = f.to; c.auto = PROFILE.sendFound && !f.ask && !FREE_MAIL.test(f.to) ? 'yes' : ''; if (f.ask && !j.note) c.note = f.ask; if (!c.auto) c.told = ''; }
    update_(j.id, c);
  });
  var away = JSON.parse(props_().getProperty('away') || '[]'), known = away.length;   // adverts outside the area, so they are read only once
  while ((m = re.exec(html)) && n < 25) {
    if (links[m[1]] || away.indexOf(m[2]) >= 0 || tried[m[1]] || !PROFILE.search.always.test(m[2].replace(/-/g, ' '))) continue;
    tried[m[1]] = 1; n++;
    var f = advert_(b, m[1]); if (f && f.away) away.push(m[2]); else if (f) { f.read = 'yes'; out.push(f); }
  }
  if (away.length > known) props_().setProperty('away', JSON.stringify(away.slice(-45)));
  return out;
}
function advert_(b, link) {
  var raw = get_(link + '/'); if (!raw) return null;
  var cell = function (name) { return line_(text_((raw.match(new RegExp('<dt>' + name + '</dt>\\s*<dd>([\\s\\S]*?)</dd>', 'i')) || [])[1] || ''), 120); };
  var button = (raw.match(/class="lc-btn"\s+href="([^"]+)"/i) || [])[1] || '', hidden = button.match(/email-protection#([0-9a-f]+)/i), to = '';
  if (hidden) { for (var i = 2, k = parseInt(hidden[1].substr(0, 2), 16); i < hidden[1].length; i += 2) to += String.fromCharCode(parseInt(hidden[1].substr(i, 2), 16) ^ k); }
  else if (/^mailto:/i.test(button)) to = button.slice(7).split('?')[0];
  if (!validEmail_(to)) to = '';
  var body = text_((raw.split('class="lc-body"')[1] || '').split(/is not the employer and does not process/i)[0]), firm = cell('Employer');
  if (!firm || !body) return null;
  var ask = /partially verified|not been independently confirmed|before sending personal documents/i.test(body) ? 'Law Tutor SA could not confirm this post. Phone the firm before you send anything.'
    : (PROFILE.sendAll ? /matric|identity document|copy of (your )?id\b|copy of your driver|pay ?-?slip|photograph/i
      : /certified|matric|identity document|copy of (your )?id\b|copy of your driver|pay ?-?slip|photograph|portfolio|reference letter|subject line|should indicate|motivat\w+ letter of/i).test(body) ? 'They ask for more documents or details. Read the advert before you press Send.' : '';
  return { away: !!(b.near && cell('Location') && !b.near.test(cell('Location'))), firm: firm, role: cell('Position') || 'Candidate attorney', city: cell('Location').replace(/, Gauteng$/, ''), to: to, ask: to ? ask : '', link: link,
    closing: !/^\d{1,2} [a-z]+ \d{4}/i.test(cell('Closing date')) ? '' : (raw.match(/data-last="(\d{4}-\d\d-\d\d)"/) || [])[1] || '', intake: (cell('Position').match(/20\d\d/) || [''])[0], note: '' };
}

// Reads the list, then each new advert. An address in an advert is shown to the user, never used by automatic mode.
function jobMail_(b, links) {
  var html = get_(b.url), re = new RegExp('href\\s*=\\s*["\'](?:https://www\\.jobmail\\.co\\.za)?(/jobs/' + (b.path || 'it-computer/development') + '/([a-z-]+)/([a-z0-9%.-]+)-id-\\d+)', 'gi'), m, out = [], tried = {};
  while ((m = re.exec(html)) && out.length < (b.most || 8)) {
    var link = 'https://www.jobmail.co.za' + m[1], role;
    try { role = decodeURIComponent(m[3]).replace(/-/g, ' '); } catch (e) { continue; }
    if (tried[link] || links[link] || !(b.strict ? PROFILE.search.always.test(role) : wanted_(role)) || !near_(role + ' ' + m[2])) continue;
    tried[link] = 1;
    var page = text_(get_(link)), top = page.match(/Apply Now (.{5,160}?) (?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, /);
    if (!top) continue;
    role = role.charAt(0).toUpperCase() + role.slice(1); var firm = 'See advert', cut = plainEnd_(top[1], role);
    if (cut) { role = top[1].slice(0, cut).trim(); firm = top[1].slice(cut).trim() || firm; }
    var to = (page.slice(page.indexOf('Job Summary')).match(/[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:co\.za|com|africa|net|org|io)\b/ig) || []).filter(function (e) { return validEmail_(e) && !/jobmail/i.test(e); })[0] || '';
    var body = page.slice(page.indexOf('Job Summary')).split('Refer a friend')[0], years = Number((body.match(/(\d+)\s*(?:\+|-\s*\d+|to \d+|or more)?\s*(?:years|yrs)/i) || [])[1] || 0);
    var ask = b.strict && /matric certificate|(certified )?cop(y|ies) of (your |the )?(id\b|matric|identity)|identity document|pay ?-?slip|photograph/i.test(body) ? 'They ask for more documents. Read the advert before you press Send.'
      : PROFILE.sendAll ? '' : /pay ?-?slip|salary (expectation|requirement)|certified|copy of (your )?id\b|portfolio|in the subject|quote (the )?ref/i.test(body)
      ? 'They ask for something extra, such as a pay slip or a reference. Read the advert before you press Send.'
      : years > 5 ? 'They want ' + years + ' years of experience. Read the advert before you press Send.' : '';
    out.push({ ask: ask, firm: line_(firm, 120), role: line_(role, 120), city: m[2].replace(/-/g, ' ').replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }), to: to, link: link,
      note: firm === 'See advert' ? 'Found on Job Mail.' : '' });
  }
  return out;
}
// Where the job title ends in "Title Firm", comparing letters and digits only.
function plainEnd_(text, role) {
  var want = role.toLowerCase().replace(/[^a-z0-9]/g, ''), i = 0, k = 0;
  for (; i < text.length && k < want.length; i++) { var c = text.charAt(i).toLowerCase(); if (/[a-z0-9]/.test(c)) { if (c !== want.charAt(k)) return 0; k++; } }
  while (i < text.length && text.charAt(i) !== ' ') i++;
  return k === want.length ? i : 0;
}

function key_(role, note) { return (role + '|' + note).toLowerCase().replace(/[^a-z0-9|]/g, ''); }

function text_(html) {
  return html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&middot;|&#183;/gi, '\u00b7').replace(/&#39;|&rsquo;|&#x27;/gi, '\'').replace(/&quot;/gi, '"').replace(/&#x2f;|&#47;/gi, '/')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

// Job titles in alert emails are links. The text after each one names the firm and place.
function findJobs_(html) {
  var out = [], re = /<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, m;
  while ((m = re.exec(html))) {
    var title = text_(m[2]), link = m[1].replace(/&amp;/g, '&');
    var li = link.match(/^https:\/\/(?:[a-z]+\.)?linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/i);
    if (li) link = 'https://www.linkedin.com/jobs/view/' + li[1] + '/';   // LinkedIn's own links are too long to keep and carry tracking
    if (title.length < 5 || title.length > 140 || !validLink_(link)) continue;
    if (/unsubscribe|view all|see all|more jobs|privacy/i.test(title)) continue;
    if (!wanted_(title)) continue;
    var g = link.match(/^https?:\/\/(?:www\.)?google\.[^\/]+\/url\?.*?\burl=([^&]+)/i);
    if (g) { try { link = decodeURIComponent(g[1]); } catch (e) { continue; } }
    if (!/^https:/i.test(link) || !validLink_(link)) continue;
    var rest = html.slice(re.lastIndex, re.lastIndex + 1500).split(/<a\b/i)[0].replace(/<[^>]*$/, '');
    out.push({ firm: 'See advert', role: title, link: link, focus: 'general',
      note: text_(rest).slice(0, 140) || 'From a job alert.' });
  }
  return out;
}

// Looks only at the threads of applications this app sent, and only at who wrote in them.
function checkReplies_() {
  var out = [], me = me_();
  readAll_().forEach(function (j) {
    if (j.status !== 'sent' || !j.sentTime || Date.now() / 1000 - j.sentTime > 90 * 86400) return;
    if (!j.threadId) {
      var hit = (Gmail.Users.Messages.list('me', { q: 'in:sent to:' + (testing_() ? me : j.to) + ' after:' + (j.sentTime - 120) + ' before:' + (Number(j.sentTime) + 120), maxResults: 1 }).messages || [])[0];
      if (!hit) return;
      update_(j.id, { threadId: hit.threadId }); j.threadId = hit.threadId;
    }
    var th = Gmail.Users.Threads.get('me', j.threadId, { format: 'metadata', metadataHeaders: ['From'] });
    var others = (th.messages || []).map(function (m) { return header_(m, 'from').toLowerCase(); }).filter(function (f) { return f && f.indexOf(me) < 0; });
    if (!others.length) return;
    var bounced = others.every(function (f) { return /mailer-daemon|postmaster/.test(f); });
    update_(j.id, { status: bounced ? 'bounced' : 'replied' });
    out.push(j.firm + (bounced ? ': the email address did not work' : ''));
  });
  return out;
}

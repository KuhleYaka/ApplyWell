/**
 * ApplyWell: applies for jobs from the user's own Gmail.
 * The developer hosts this. It runs as whoever opens the link, so the user signs in with Google and
 * everything (Gmail, Drive, the list, the morning check) stays in their own account.
 * It emails an employer when the user presses Send, or by itself for jobs marked auto once they turn
 * automatic mode on. They get a copy of every application. No AI service is used.
 *
 * Profile.gs holds the person's details and Jobs.gs their first jobs. Copy both from the .example files.
 */
var FOLDER = 'Job applications';
var MAX_SENDS_PER_DAY = 20;
var MAX_NEW_PER_RUN = 15;

var COLS = ['id', 'firm', 'role', 'city', 'intake', 'to', 'link', 'closing', 'docs', 'focus', 'extra', 'subject',
  'note', 'status', 'letter', 'sentAt', 'threadId', 'source', 'addedAt', 'auto', 'told'];

// Built when first needed, because Apps Script may load this file before Profile.gs.
var docList_ = null;
function docs_() {
  if (!docList_) {
    docList_ = {};
    Object.keys(PROFILE.docs).forEach(function (k) { docList_[k] = { label: PROFILE.docs[k], file: PROFILE.name + ' - ' + PROFILE.docs[k] + '.pdf' }; });
  }
  return docList_;
}

// Job alert emails that the daily check reads.
var ALERT_SENDERS = ['pnet.co.za', 'indeed.com', 'linkedin.com', 'careers24.com', 'jobmail.co.za',
  'executiveplacements.com', 'jobplacements.com', 'talent.com', 'lawtutorsa.co.za', 'googlealerts-noreply@google.com'];
var JOB_PAGE = 'https://lawtutorsa.co.za/job-category/candidate-attorney/';
/* ---------- one-time setup ---------- */

function me_() { return Session.getEffectiveUser().getEmail().toLowerCase(); }
function testing_() { return me_() !== PROFILE.email; }
function props_() { return PropertiesService.getUserProperties(); }

function doGet() {
  // Asks again if the user left a permission unticked on Google's screen.
  if (ScriptApp.requireAllScopes) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
  return HtmlService.createHtmlOutputFromFile('App').setTitle('Job applications')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// The page calls this when it opens. The first time, it sets everything up.
function start() {
  var me = me_();
  if (me !== PROFILE.email && me !== PROFILE.testerEmail) return { wrongAccount: me };
  var lock = LockService.getUserLock();
  lock.waitLock(60000);
  try { setup_(); } finally { lock.releaseLock(); }
  return getState();
}

function setup_() {
  var p = props_();
  if (!p.getProperty('folder')) p.setProperty('folder', DriveApp.createFolder(FOLDER).getId());
  if (!p.getProperty('sheet')) {
    var ss = SpreadsheetApp.create('Job applications list');
    var sh = ss.getSheets()[0].setName('Jobs');
    sh.getRange(1, 1, sh.getMaxRows(), COLS.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS]);
    sh.setFrozenRows(1);
    DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(p.getProperty('folder')));
    p.setProperty('sheet', ss.getId());
  }
  if (!p.getProperty('seeded')) {
    if (readAll_().length === 0) FIRST_JOBS.forEach(function (j) { addRow_(j, 'First list'); });
    p.setProperty('seeded', 'yes');
  }
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'daily'; }))
    ScriptApp.newTrigger('daily').timeBased().everyDays(1).atHour(7).create();
  copyDocs_();
}

function copyDocs_() {
  if (!PROFILE.docsFolderId) return;
  try {
    var from = DriveApp.getFolderById(PROFILE.docsFolderId), to = DriveApp.getFolderById(props_().getProperty('folder'));
    Object.keys(docs_()).forEach(function (k) {
      if (docFile_(k)) return;
      var it = from.getFilesByName(docs_()[k].file);
      if (it.hasNext()) it.next().makeCopy(docs_()[k].file, to);
    });
  } catch (e) { console.warn('Could not copy the shared documents: ' + e.message); }
}

/* ---------- storage ---------- */

function sheet_() {
  var id = props_().getProperty('sheet');
  if (!id) throw new Error('Open the app first.');
  return SpreadsheetApp.openById(id).getSheetByName('Jobs');
}

// Stops text from an email or form being treated as a spreadsheet formula.
function cell_(v) { v = String(v == null ? '' : v); return /^[=+\-@]/.test(v) ? ' ' + v : v; }

function readAll_() {
  var rows = sheet_().getDataRange().getValues();
  return rows.slice(1).filter(function (r) { return r[0]; }).map(function (r) {
    var j = {};
    COLS.forEach(function (c, i) {
      j[c] = r[i] instanceof Date ? Utilities.formatDate(r[i], 'Africa/Johannesburg', 'yyyy-MM-dd') : String(r[i] == null ? '' : r[i]);
    });
    return j;
  });
}

function addRow_(f, source) {
  var j = {};
  COLS.forEach(function (c) { j[c] = f[c] || ''; });
  j.id = Utilities.getUuid();
  j.docs = f.docs || 'cv,record';
  j.focus = f.focus || 'general';
  j.status = 'todo';
  j.source = source;
  j.addedAt = today_();
  var sh = sheet_(), row = sh.getLastRow() + 1;
  if (row > sh.getMaxRows()) sh.insertRowAfter(sh.getMaxRows());
  sh.getRange(row, 1, 1, COLS.length).setNumberFormat('@').setValues([COLS.map(function (c) { return cell_(j[c]); })]);
  return j.id;
}

function update_(id, changes) {
  var sh = sheet_(), ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (var i = 1; i < ids.length; i++) {
    if (String(ids[i][0]) === id) {
      Object.keys(changes).forEach(function (c) {
        sh.getRange(i + 1, COLS.indexOf(c) + 1).setNumberFormat('@').setValue(cell_(changes[c]));
      });
      SpreadsheetApp.flush();
      return;
    }
  }
  throw new Error('That job is no longer on the list.');
}

function find_(id) {
  var j = readAll_().filter(function (x) { return x.id === id; })[0];
  if (!j) throw new Error('That job is no longer on the list.');
  return j;
}

function today_() { return Utilities.formatDate(new Date(), 'Africa/Johannesburg', 'yyyy-MM-dd'); }

function docFile_(key) {
  var it = DriveApp.getFolderById(props_().getProperty('folder')).getFilesByName(docs_()[key].file);
  return it.hasNext() ? it.next() : null;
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
  var first = match_(PROFILE.openings, j.firm) || (known && !agency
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

function getState() {
  var results = results_(), t = today_();
  return {
    person: { first: PROFILE.name.split(' ')[0], name: PROFILE.name }, question: PROFILE.question, fields: PROFILE.fields,
    results: results, testing: testing_(), today: t, auto: autoOn_(), autoAsked: !!props_().getProperty('auto'),
    docs: Object.keys(docs_()).map(function (k) {
      var f = docFile_(k);
      return { key: k, label: docs_()[k].label, have: !!f, url: f ? f.getUrl() : '' };
    }),
    jobs: readAll_().map(function (j) {
      return {
        id: j.id, firm: j.firm, role: j.role, city: j.city, intake: j.intake, to: j.to, link: j.link, closing: j.closing,
        docs: j.docs.split(','), note: j.note, auto: j.auto === 'yes', status: j.status, sentAt: j.sentAt,
        letter: j.letter || letter_(j, results), subject: subject_(j)
      };
    })
  };
}

function setResults(v) {
  if (v !== 'done' && v !== 'waiting') throw new Error('Choose one of the two options.');
  props_().setProperty('results', v);
  return getState();
}

function saveLetter(id, text) { update_(id, { letter: String(text).slice(0, 6000) }); return true; }

function setStatus(id, status) {
  if (['todo', 'skipped', 'applied'].indexOf(status) < 0) throw new Error('Unknown status.');
  var now = find_(id).status;
  if (now === 'sent' || now === 'sending' || now === 'replied') throw new Error('This application has already been emailed.');
  update_(id, status === 'applied' ? { status: status, sentAt: today_() } : { status: status });
  return getState();
}

function addJob(f) {
  var to = String(f.to || '').trim(), link = String(f.link || '').trim();
  if (!String(f.firm || '').trim()) throw new Error('Type the name of the firm.');
  if (to && !validEmail_(to)) throw new Error('That email address does not look right.');
  if (link && !/^https?:\/\//i.test(link)) throw new Error('The link must start with http:// or https://.');
  if (!to && !link) throw new Error('Add an email address or a link.');
  if (f.closing && !/^\d{4}-\d\d-\d\d$/.test(f.closing)) throw new Error('Choose the closing date from the calendar.');
  addRow_({ firm: String(f.firm).trim().slice(0, 120), role: String(f.role || 'Candidate attorney').trim().slice(0, 120),
    city: String(f.city || '').trim().slice(0, 80), to: to, link: link, closing: f.closing,
    focus: PROFILE.strengths[f.focus] ? f.focus : 'general', auto: to ? 'yes' : '' }, 'Added by the user');
  return getState();
}

function validEmail_(e) { return /^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(e); }

function uploadDoc(key, base64, type) {
  if (!docs_()[key]) throw new Error('Unknown document.');
  if (type !== 'application/pdf') throw new Error('Please choose a PDF file.');
  var old = docFile_(key);
  var blob = Utilities.newBlob(Utilities.base64Decode(base64), 'application/pdf', docs_()[key].file);
  DriveApp.getFolderById(props_().getProperty('folder')).createFile(blob);
  if (old) old.setName('Replaced ' + today_() + ' - ' + docs_()[key].file);
  return getState();
}

function sendApplication(id, letter, docs, again) {
  var lock = LockService.getUserLock();
  lock.waitLock(20000);
  try {
    var all = readAll_(), j = all.filter(function (x) { return x.id === id; })[0];
    if (!j) throw new Error('That job is no longer on the list.');
    if (j.status !== 'todo' && j.status !== 'bounced') throw new Error('This application has already been handled.');
    if (!results_()) throw new Error('First answer the question about your results.');
    if (!validEmail_(j.to)) throw new Error('There is no valid email address for this job.');
    letter = String(letter || '').trim();
    if (letter.length < 100) throw new Error('The cover letter is too short.');
    docs = (docs || []).filter(function (k) { return docs_()[k]; });
    var files = docs.map(function (k) {
      var f = docFile_(k);
      if (!f) throw new Error(docs_()[k].label + ' has not been uploaded.');
      return f.getBlob().setName(docs_()[k].file);
    });
    var sent = all.filter(function (x) { return x.threadId; });
    if (sent.filter(function (x) { return x.sentAt === today_(); }).length >= MAX_SENDS_PER_DAY)
      throw new Error('You have sent ' + MAX_SENDS_PER_DAY + ' today. Carry on tomorrow.');
    if (!again && sent.some(function (x) { return x.id !== id && x.to.toLowerCase() === j.to.toLowerCase(); })) return { duplicate: true };

    var labels = docs.map(function (k) { return docs_()[k].label; });
    var draft = GmailApp.createDraft(testing_() ? me_() : j.to, (testing_() ? 'TEST: ' : '') + subject_(j), message_(labels), {
      name: PROFILE.name, attachments: [letterPdf_(letter)].concat(files) });
    update_(id, { status: 'sending', letter: letter });
    var msg;
    try { msg = draft.send(); } catch (e) { update_(id, { status: 'todo' }); throw e; }
    update_(id, { status: 'sent', sentAt: today_(), threadId: msg.getThread().getId() });
    try { copyToUser_(j, letter, labels); } catch (e) { console.warn('Copy to the user failed: ' + e.message); }
    return { state: getState() };
  } finally { lock.releaseLock(); }
}

/* ---------- automatic mode ---------- */

function autoOn_() { return props_().getProperty('auto') === 'on'; }

function setAuto(on) {
  if (on && !results_()) throw new Error('First answer the question about your results.');
  props_().setProperty('auto', on ? 'on' : 'off');
  var sent = on ? applyAuto_() : [];
  var told = on ? tellUser_() : 0;
  return { state: getState(), sent: sent.length, told: told };
}

// Sends only jobs marked auto, that are still open, with every needed document uploaded.
function applyAuto_() {
  if (!autoOn_() || !results_()) return [];
  var t = today_(), done = [];
  readAll_().forEach(function (j) {
    if (j.auto !== 'yes' || j.status !== 'todo' || !validEmail_(j.to) || (j.closing && j.closing < t)) return;
    var docs = j.docs.split(',');
    if (docs.some(function (k) { return !docFile_(k); })) return;
    try {
      if (!sendApplication(j.id, j.letter || letter_(j, results_()), docs, false).duplicate) done.push(j.firm);
    } catch (e) { console.warn(j.firm + ': ' + e.message); }
  });
  return done;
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
      var missing = j.docs.split(',').filter(function (k) { return !docFile_(k); }).map(function (k) { return docs_()[k].label; });
      pdfs.push(letterPdf_(j.letter || letter_(j, results_())).setName((i + n + 1) + ' Cover letter - ' + name.replace(/[^\w\u00C0-\u017F &.-]/g, '').slice(0, 60) + '.pdf'));
      return [(i + n + 1) + '. ' + name.toUpperCase(),
        [name === j.role ? '' : j.role, j.city].filter(String).join(', '),
        j.closing ? 'Closes: ' + j.closing : '',
        byEmail ? 'How: open the app and tap Send. It goes to ' + j.to : 'Apply here: ' + j.link,
        byEmail && j.link ? 'Advert: ' + j.link : '',
        byEmail && missing.length ? 'Upload first: ' + missing.join(', ') : '',
        j.note ? 'Note: ' + j.note : ''].filter(String).join('\n');
    }).join('\n\n');
    GmailApp.sendEmail(me_(), 'Apply for these yourself: ' + part.length + (part.length === 1 ? ' job' : ' jobs'),
      'I could not send these for you. Your cover letter for each one is attached, with the same number.\n\n' + text +
      '\n\nWhen you have applied, mark it in the app:\n' + ScriptApp.getService().getUrl(), { attachments: pdfs });
    part.forEach(function (j) { update_(j.id, { told: 'yes' }); });
  }
  return jobs.length;
}

function copyToUser_(j, letter, labels) {
  GmailApp.sendEmail(me_(), 'Applied: ' + j.firm + ', ' + j.role,
    'Your application was sent to ' + j.firm + ' (' + j.to + ').\n\nAttached: Cover letter' +
    labels.map(function (l) { return ', ' + l; }).join('') +
    (j.link ? '\n\nThe advert:\n' + j.link : '') + '\n\nThe letter they received:\n\n' + letter);
}

/* ---------- every morning ---------- */

function daily() {
  var added = readAlerts_().concat(readJobPage_()), replies = checkReplies_(), t = today_();
  applyAuto_();
  if (tellUser_()) added = [];   // that email already lists the new posts
  var soonDate = Utilities.formatDate(new Date(Date.now() + 3 * 864e5), 'Africa/Johannesburg', 'yyyy-MM-dd');
  var soon = readAll_().filter(function (j) { return j.status === 'todo' && j.closing && j.closing >= t && j.closing <= soonDate; });
  if (!added.length && !replies.length && !soon.length) return;
  var out = [];
  if (replies.length) out.push('Firms that answered:\n' + replies.join('\n'));
  if (soon.length) out.push('Closing in the next three days:\n' + soon.map(function (j) { return j.firm + ', ' + j.city + ' (' + j.closing + ')'; }).join('\n'));
  if (added.length) out.push('New posts to look at: ' + added.length);
  out.push('Open your list:\n' + ScriptApp.getService().getUrl());
  GmailApp.sendEmail(me_(), 'Your job applications today', out.join('\n\n'));
}

function readAlerts_() {
  var seen = {}, added = [];
  readAll_().forEach(function (j) { seen[key_(j.role, j.note)] = 1; });
  GmailApp.search('newer_than:2d from:(' + ALERT_SENDERS.join(' OR ') + ')', 0, 40).forEach(function (th) {
    th.getMessages().forEach(function (m) {
      if (Date.now() - m.getDate().getTime() > 2 * 864e5) return;
      findJobs_(m.getBody()).forEach(function (f) {
        var k = key_(f.role, f.note);
        if (seen[k] || added.length >= MAX_NEW_PER_RUN) return;
        seen[k] = 1;
        addRow_(f, 'Job alert');
        added.push(f.role);
      });
    });
  });
  return added;
}

// Reads the public list of candidate attorney posts once a day. If the site refuses, it is skipped.
function readJobPage_() {
  var added = [], seen = {};
  try {
    var r = UrlFetchApp.fetch(JOB_PAGE, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) { console.warn('Job page answered ' + r.getResponseCode()); return added; }
    readAll_().forEach(function (j) { seen[j.link.replace(/\/+$/, '')] = 1; });
    var re = /href\s*=\s*["'](https:\/\/lawtutorsa\.co\.za\/job\/([a-z0-9-]+))\/?["']/gi, m, html = r.getContentText();
    while ((m = re.exec(html)) && added.length < MAX_NEW_PER_RUN) {
      if (seen[m[1]] || !PROFILE.search.always.test(m[2].replace(/-/g, ' '))) continue;
      seen[m[1]] = 1;
      var name = m[2].replace(/-/g, ' ');
      name = name.charAt(0).toUpperCase() + name.slice(1);
      addRow_({ firm: 'See advert', role: name.slice(0, 120), link: m[1] + '/', focus: 'general', note: 'New on Law Tutor SA.' }, 'Law Tutor SA');
      added.push(name);
    }
  } catch (e) { console.warn('Job page: ' + e.message); }
  return added;
}

function key_(role, note) { return (role + '|' + note).toLowerCase().replace(/[^a-z0-9|]/g, ''); }

function text_(html) {
  return html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&#39;|&rsquo;|&#x27;/gi, '\'').replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&').replace(/\s+/g, ' ').trim();
}

// Job titles in alert emails are links. The text after each one names the firm and place.
function findJobs_(html) {
  var out = [], re = /<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, m;
  while ((m = re.exec(html))) {
    var title = text_(m[2]), link = m[1].replace(/&amp;/g, '&');
    if (title.length < 5 || title.length > 140 || !/^https?:\/\//i.test(link)) continue;
    if (/unsubscribe|view all|see all|more jobs|privacy/i.test(title)) continue;
    if (!PROFILE.search.always.test(title) && (!PROFILE.search.words.test(title) || PROFILE.search.never.test(title))) continue;
    var g = link.match(/^https?:\/\/(?:www\.)?google\.[^\/]+\/url\?.*?\burl=([^&]+)/i);
    if (g) { try { link = decodeURIComponent(g[1]); } catch (e) { continue; } if (!/^https?:\/\//i.test(link)) continue; }
    var rest = html.slice(re.lastIndex, re.lastIndex + 1500).split(/<a\b/i)[0].replace(/<[^>]*$/, '');
    out.push({ firm: 'See advert', role: title, link: link, focus: 'general',
      note: text_(rest).slice(0, 140) || 'From a job alert.' });
  }
  return out;
}

function checkReplies_() {
  var out = [], me = me_();
  readAll_().forEach(function (j) {
    if (j.status !== 'sent' || !j.threadId) return;
    var th;
    try { th = GmailApp.getThreadById(j.threadId); } catch (e) { return; }
    if (!th) return;
    var others = th.getMessages().map(function (m) { return m.getFrom().toLowerCase(); }).filter(function (f) { return f.indexOf(me) < 0; });
    if (!others.length) return;
    var bounced = others.every(function (f) { return /mailer-daemon|postmaster/.test(f); });
    update_(j.id, { status: bounced ? 'bounced' : 'replied' });
    out.push(j.firm + (bounced ? ': the email address did not work' : ''));
  });
  return out;
}

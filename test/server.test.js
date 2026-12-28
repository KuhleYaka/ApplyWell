// Runs the server code against stand-ins for Google's services, using the invented example profile.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const APP = process.env.APP || path.join(__dirname, '../app'), REAL = !!process.env.REAL;
const USER = REAL ? process.env.REAL : 'thandi.example@gmail.com', DEV = REAL ? process.env.DEV : 'developer.example@gmail.com';
let web = false, me = USER, props = {}, triggers = [], mail = [], drive = {}, inbox = [], threads = {}, page = { c: 403, h: '' }, n = 0, failSend = false, logs = [];
const blob = (d, t, name) => ({ d, t, name, getAs() { return this; }, setName(x) { this.name = x; return this; }, getBytes: () => d, getDataAsString: () => String(d) });
const ctx = {
  console: { log() {}, warn: x => logs.push(String(x)) }, Date, encodeURIComponent, decodeURIComponent,
  Session: { getEffectiveUser: () => ({ getEmail: () => me }) },
  PropertiesService: { getUserProperties: () => { const p = props[me] = props[me] || {}; return {
    getProperty: k => k in p ? p[k] : null, getProperties: () => ({ ...p }), deleteProperty: k => delete p[k], deleteAllProperties: () => { props[me] = {}; },
    setProperty: (k, v) => { assert(Buffer.byteLength(v) <= 9000, 'property over 9 KB'); p[k] = v; } }; } },
  LockService: { getUserLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ScriptApp: { getProjectTriggers: () => triggers.slice(), deleteTrigger: t => { triggers = triggers.filter(x => x !== t); }, getOAuthToken: () => 'token', invalidateAuth() {},
    newTrigger: f => ({ timeBased() { return this; }, everyDays() { return this; }, atHour() { return this; }, create() { triggers.push({ getHandlerFunction: () => f }); } }), getService: () => ({ getUrl: () => web ? 'https://script.google.com/s/1/exec' : 'https://script.google.com/s/2/dev' }) },
  Utilities: { formatDate: (d, z, f) => f === 'yyyy-MM-dd' ? new Date(+d + 72e5).toISOString().slice(0, 10) : '26 December 2026', newBlob: blob, base64Decode: x => [...Buffer.from(x, 'base64')], base64DecodeWebSafe: x => Buffer.from(x, 'base64url').toString() },
  Drive: { Files: { create: (f, b) => { const id = 'd' + ++n; drive[id] = { ...f, b }; return { id, webViewLink: 'https://drive.google.com/' + id }; }, update: (f, id) => Object.assign(drive[id], f) } },
  HtmlService: { XFrameOptionsMode: {}, createHtmlOutputFromFile: () => ({ setTitle() { return this; }, setXFrameOptionsMode() { return this; }, addMetaTag() { return this; } }) },
  UrlFetchApp: { fetch: u => { const d = u.match(/files\/(\w+)\?alt=media$/); if (d) return { getResponseCode: () => drive[d[1]] && !drive[d[1]].trashed ? 200 : 404, getBlob: () => blob('pdf', 'application/pdf', 'x') };
    assert(u.startsWith('https://lawtutorsa.co.za/')); return { getResponseCode: () => page.c, getContentText: () => page.h }; } },
  MailApp: { sendEmail: (to, s, b, o) => { if (failSend) throw new Error('quota for ' + to); assert(!/[\r\n]/.test(to + s)); mail.push({ to, s, b, files: (o.attachments || []).map(a => a.name), o }); } },
  Gmail: { Users: {
    Messages: { list: (u, o) => ({ messages: /^in:sent/.test(o.q) ? [{ id: 's', threadId: 't:' + o.q.split(' ')[1].slice(3) }] : inbox.map((_, i) => ({ id: i })) }), get: (u, i) => inbox[i] },
    Threads: { get: (u, id) => ({ messages: (threads[id] || [me]).map(f => ({ payload: { headers: [{ name: 'From', value: f }] } })) }) } } },
};
vm.createContext(ctx);
for (const f of ['Code.gs', REAL ? 'Jobs.gs' : 'Jobs.example.gs', REAL ? 'Profile.gs' : 'Profile.example.gs']) vm.runInContext(fs.readFileSync(path.join(APP, f), 'utf8'), ctx);
const PDF = Buffer.from('%PDF-1.7 test').toString('base64'), out = m => mail.filter(x => x.to !== USER && x.to !== DEV);
const job = f => ctx.start().jobs.find(j => j.firm.startsWith(f));

// 1. A stranger gets nothing, from any function the page can reach.
me = 'stranger@gmail.com';
const answer = ctx.start(); assert.deepEqual(Object.keys(answer), ['wrongAccount']); assert.equal(answer.wrongAccount, me);
const pub = Object.keys(ctx).filter(k => typeof ctx[k] === 'function' && !/_$/.test(k) && !['start', 'doGet', 'encodeURIComponent', 'decodeURIComponent', 'Date'].includes(k));
assert.deepEqual(pub.sort(), ['addJob', 'daily', 'deleteMyData', 'saveLetter', 'sendApplication', 'setAuto', 'setResults', 'setStatus', 'uploadDoc']);
pub.forEach(k => assert.throws(() => ctx[k]('x', 'y'), /does not have access/, k));
me = ''; assert.deepEqual(Object.keys(ctx.start()), ['wrongAccount']);
assert.equal(mail.length + triggers.length + Object.keys(drive).length, 0);

// 2. Test mode never reaches an employer.
if (!REAL) { me = DEV; ctx.start(); ctx.setResults('waiting'); ctx.uploadDoc('cv', PDF); const h = job('Harbour'); ctx.sendApplication(h.id, h.letter, ['cv']); assert(mail.length === 2 && mail.every(m => m.to === DEV)); ctx.deleteMyData(); }
mail = []; triggers = []; drive = {}; me = USER;

// 3. Setup happens once.
web = true; ctx.doGet(); web = false; let s = ctx.start(); const total = s.jobs.length; s = ctx.start(); assert.equal(s.jobs.length, total); assert.equal(triggers.length, 1); assert(total > 5);
if (!REAL) {
// 4. Sending: guarded, once only, limited, and safe when it fails.
let h = job('Harbour'); assert.throws(() => ctx.sendApplication(h.id, h.letter, ['cv']), /results/); ctx.setResults('waiting'); h = job('Harbour'); assert(/waiting for my final results/.test(h.letter));
assert.throws(() => ctx.sendApplication(h.id, h.letter, ['cv']), /not been uploaded/);
assert.throws(() => ctx.uploadDoc('cv', Buffer.from('MZ not a pdf').toString('base64')), /PDF/); assert.throws(() => ctx.uploadDoc('__proto__', PDF), /Unknown/); assert.throws(() => ctx.uploadDoc('cv', 'A'.repeat(12e6)), /too big/);
['cv', 'record', 'id', 'reference'].forEach(k => ctx.uploadDoc(k, PDF)); ctx.uploadDoc('cv', PDF);
assert.equal(Object.values(drive).filter(f => /CV/.test(f.name) && !f.trashed).length, 1);
failSend = true; assert.throws(() => ctx.sendApplication(h.id, h.letter, ['cv'])); assert.equal(job('Harbour').status, 'todo'); failSend = false;
ctx.sendApplication(h.id, h.letter, ['cv', '__proto__']); assert.equal(job('Harbour').status, 'sent'); assert.equal(out()[0].files.length, 2); assert(mail.some(m => m.to === USER && /^Applied: Harbour/.test(m.s)));
assert.throws(() => ctx.sendApplication(h.id, h.letter, ['cv']), /already/); assert.throws(() => ctx.setStatus(h.id, 'todo'), /already/);

// 5. Bad input is refused.
const base = { firm: 'A', to: 'a@b.co.za' };
for (const to of ['a@b.co.za,c@d.co.za', 'a@b.co.za\nBcc: x@y.z', 'a b@c.co', '<a@b.co>']) assert.throws(() => ctx.addJob({ ...base, to }), /email address/, to);
for (const link of ['javascript:alert(1)', 'data:text/html,x', 'https://a.b/"onclick=', 'ftp://x']) assert.throws(() => ctx.addJob({ firm: 'A', link }), /link/, link);
ctx.addJob({ firm: 'X\r\nBcc: evil@x.y', role: 'R\nS', to: 'careers@harbour.example.com' }); const x = ctx.start().jobs.at(-1); assert(!/[\r\n]/.test(x.firm + x.role)); assert(ctx.sendApplication(x.id, x.letter, ['cv']).duplicate); ctx.setStatus(x.id, 'skipped');

// 6. Alerts count only from a real job site that Google confirmed, and only with https links.
const msg = (from, auth, html) => ({ payload: { mimeType: 'multipart/alternative', headers: [{ name: 'Authentication-Results', value: auth }, { name: 'From', value: from }], parts: [{ mimeType: 'text/html', body: { data: Buffer.from(html).toString('base64url') } }] } });
const ok = 'mx.google.com; dkim=pass; dmarc=pass (p=REJECT)', a = (u, t) => `<a href="${u}">${t}</a> Firm ${t} `;
inbox = [msg('PNet <jobs@mail.pnet.co.za>', ok, a('https://pnet.co.za/1?a=1&amp;b=2', 'Candidate Attorney') + a('http://pnet.co.za/2', 'Legal Intern') + a('https://pnet.co.za/3', 'Senior Attorney 5 years') + a('https://pnet.co.za/4', 'BCom Graduate') + a('https://pnet.co.za/5', 'Chef')),
  msg('PNet <jobs@pnet.co.za>', 'mx.google.com; dmarc=fail', a('https://evil.com/1', 'Candidate Attorney fake')), msg('PNet <jobs@pnet.co.za.evil.com>', ok, a('https://evil.com/2', 'Candidate Attorney fake')),
  msg('"jobs@pnet.co.za" <x@evil.com>', ok, a('https://evil.com/3', 'Candidate Attorney fake')), msg('PNet <jobs@pnet.co.za>', 'evil.com; dmarc=pass', a('https://evil.com/4', 'Candidate Attorney fake')),
  msg('Google <no-reply@accounts.google.com>', ok, a('https://google.com/legal', 'Legal notices')), msg('Google Alerts <googlealerts-noreply@google.com>', ok, a('https://www.google.com/url?rct=j&amp;url=https%3A%2F%2Ffirm.co.za%2Fpost&amp;ct=ga', 'Law graduate post'))];
threads['t:careers@harbour.example.com'] = [USER, 'HR <hr@harbour.example.com>'];
let before = ctx.start().jobs.length; ctx.daily(); let added = ctx.start().jobs.slice(before);
assert.deepEqual(added.map(j => j.link), ['https://pnet.co.za/1?a=1&b=2', 'https://pnet.co.za/4', 'https://firm.co.za/post']); assert(added.every(j => !j.to && !j.auto)); assert.equal(job('Harbour').status, 'replied');
ctx.daily(); assert.equal(ctx.start().jobs.length, before + 3);

// LinkedIn's links are over 800 characters, so the app keeps the short form.
inbox = [msg('LinkedIn <jobalerts-noreply@linkedin.com>', ok, a('https://www.linkedin.com/comm/jobs/view/123456/?trackingId=' + 'x'.repeat(800), 'Candidate Attorney LinkedIn'))];
ctx.daily(); assert.equal(ctx.start().jobs.at(-1).link, 'https://www.linkedin.com/jobs/view/123456/'); inbox = [];

// 7. Automatic mode: only marked jobs, never askFirst documents, each told once.
mail = []; ctx.addJob({ firm: 'Needs ID', to: 'id@needs.co.za' }); const id = ctx.start().jobs.at(-1).id; const raw = JSON.parse(props[me]['job:' + id]); raw.docs = 'cv,id'; props[me]['job:' + id] = JSON.stringify(raw);
let r = ctx.setAuto(true); assert.equal(r.sent, 1); assert.deepEqual(out().map(m => m.to), ['articles@stone.example.com']); assert(mail.every(m => !/ID copy/.test(m.files.join()) )); assert.equal(job('Birch').status, 'todo');
const told = mail.filter(m => /^Apply for these/.test(m.s)); assert.equal(told.length, Math.ceil(r.told / 10)); assert(told.every(m => /\/s\/1\/exec$/.test(m.b)), 'emails link to the live app'); assert(told.every(m => m.to === USER && m.files.length <= 10));
mail = []; ctx.addJob({ firm: 'New Firm', to: 'a@new.co.za' }); ctx.daily(); ctx.daily(); assert.equal(out().length, 1); assert(!mail.some(m => /^Apply for these/.test(m.s)));

// 8. The job page adds new posts once and ignores other links.
page = { c: 200, h: ['candidate-attorney-willow', 'candidate-attorney-new-firm', 'candidate-attorney-new-firm', 'legal-secretary'].map(l => `<a href="https://lawtutorsa.co.za/job/${l}/">`).join('') + '<a href="https://evil.com/job/candidate-attorney-x/">' };
before = ctx.start().jobs.length; ctx.daily(); ctx.daily(); assert.equal(ctx.start().jobs.length, before + 1);

// 9. A file deleted in Drive is noticed. Logs hold no personal details.
const f = job('Birch'); Object.values(drive).forEach(d => { if (/Reference/.test(d.name)) d.trashed = true; }); assert.throws(() => ctx.sendApplication(f.id, f.letter, ['reference']), /no longer in your Drive/);
assert(!/@|Harbour|Thandi/.test(logs.join())); fs.writeFileSync(path.join(__dirname, 'state.json'), JSON.stringify((() => { const z = ctx.start(); z.jobs = z.jobs.slice(0, 7); z.today = '2099-01-08'; return z; })()));

// 10. Deleting removes everything.
ctx.deleteMyData(); assert.deepEqual(props[me], {}); assert.equal(triggers.length, 0); assert(Object.values(drive).find(d => /documents/.test(d.name)).trashed);
} else if (process.env.STATE) { s = ctx.start(); s.today = '2026-12-26'; fs.writeFileSync(process.env.STATE, JSON.stringify(s)); }
console.log('OK');

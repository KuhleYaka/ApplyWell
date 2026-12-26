/**
 * ApplyWell for any email address (iCloud, Outlook, Gmail and others).
 * It answers the same calls as Code.gs, but keeps everything on this phone and sends nothing itself:
 * share() opens the phone's own email app with the letter and files attached, and the user presses Send.
 */
(function () {
  var DOCS = { cv: 'CV', record: 'Academic record', degree: 'Degree certificate', reference: 'Reference', matric: 'Matric certificate', id: 'Certified ID copy' };
  var D = null, urls = {}, db;

  /* ---------- storage on this phone ---------- */
  function open() { return db || (db = new Promise(function (ok, no) { var r = indexedDB.open('applywell', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { db = null; no(r.error); }; })); }
  function kv(mode, fn) { return open().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = function () { ok(r && r.result); }; t.onerror = t.onabort = function () { no(t.error || new Error('This phone could not save it. Free some space and try again.')); }; }); }); }
  function get(k) { return kv('readonly', function (s) { return s.get(k); }); }
  function put(k, v) { return kv('readwrite', function (s) { return s.put(v, k); }); }
  function save() { return put('data', D); }
  function today() { var d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
  function line(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n); }
  function find(id) { var j = D.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) throw new Error('That job is no longer on the list.'); return j; }

  /* ---------- letters ---------- */
  function known(j) { return j.firm !== 'See advert' && !/personnel|talent|recruit|placement/i.test(j.firm); }
  function letter(j) {
    var p = D.profile, end = function (s) { return /[.!?]$/.test(s) ? s : s + '.'; };
    if (!p) return '';
    return ['Dear Sir or Madam', known(j) ? 'I am applying for the post of ' + (/^candidate attorney/i.test(j.role) ? 'candidate attorney' : j.role) + ' at ' + j.firm + '.' : 'I am applying for this post: ' + j.role + (j.city ? ', ' + j.city : '') + '.',
      D.results === 'done' ? 'I completed my ' + p.degree + ' at ' + p.school + '.' : 'I am completing my ' + p.degree + ' at ' + p.school + ' and am waiting for my final results.',
      end(p.about), 'I would welcome the chance to meet you. You can reach me on ' + p.phone + ' or at ' + p.email + '.', 'Yours faithfully\n' + p.name].join('\n\n');
  }
  function subject(j) { return 'Application: ' + j.role + ' – ' + D.profile.name; }

  /* ---------- a one-font PDF writer, so that no outside library is needed ---------- */
  var W = [250,333,408,500,500,833,778,180,333,333,500,564,250,333,250,278,500,500,500,500,500,500,500,500,500,500,278,278,564,564,564,444,921,722,667,667,722,611,556,722,722,333,389,722,611,889,722,722,556,722,667,556,611,722,722,944,722,722,611,333,278,333,469,500,333,444,500,444,500,444,333,500,500,278,278,500,278,778,500,500,500,500,333,389,278,500,500,722,500,500,444,480,200,480,541];
  var WIN = { '€': 128, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '…': 133, 'Š': 138, 'š': 154, 'Ž': 142, 'ž': 158, 'Ÿ': 159, 'Œ': 140, 'œ': 156 };
  function bytes(s) { return Array.from(s.normalize('NFC')).map(function (c) { var n = WIN[c] || c.charCodeAt(0); return n > 255 ? 63 : n; }); }
  function wide(s, size) { return bytes(s).reduce(function (a, n) { return a + (W[n - 32] || 500); }, 0) * size / 1000; }
  function hex(s) { return '<' + bytes(s).map(function (n) { return ('0' + n.toString(16)).slice(-2); }).join('') + '>'; }
  function pdf(text) {
    var pages = [[]], y = 780, X = 64, MAX = 467;
    function put(s, size, color) { pages[pages.length - 1].push('BT /F1 ' + size + ' Tf ' + (color || '0.11 0.14 0.2') + ' rg ' + X + ' ' + y.toFixed(1) + ' Td ' + hex(s) + ' Tj ET'); }
    function down(n) { y -= n; if (y < 64) { pages.push([]); y = 780; } }
    put(D.profile.name, 18, '0.08 0.16 0.29'); down(17); put(D.profile.phone + '  |  ' + D.profile.email, 10, '0.31 0.36 0.43'); down(9);
    pages[0].push('0.08 0.16 0.29 RG 0.7 w ' + X + ' ' + y + ' m ' + (X + MAX) + ' ' + y + ' l S'); down(32);
    put(new Date().toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' }), 11); down(28);
    text.split('\n').forEach(function (row) {
      if (!row.trim()) return down(11);
      var cur = '';
      row.split(/\s+/).forEach(function (w) { var next = cur ? cur + ' ' + w : w; if (cur && wide(next, 11) > MAX) { put(cur, 11); down(16.5); cur = w; } else cur = next; });
      if (cur) { put(cur, 11); down(16.5); }
    });
    var objs = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Times-Roman/Encoding/WinAnsiEncoding>>'], kids = [];
    pages.forEach(function (c) { var s = c.join('\n'), n = objs.length + 1; kids.push(n + ' 0 R'); objs.push('<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ' + (n + 1) + ' 0 R>>', '<</Length ' + s.length + '>>stream\n' + s + '\nendstream'); });
    objs[1] = '<</Type/Pages/Count ' + kids.length + '/Kids[' + kids.join(' ') + ']>>';
    var out = '%PDF-1.4\n', at = [];
    objs.forEach(function (o, i) { at.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var x = out.length; out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + at.map(function (n) { return ('0000000000' + n).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer\n<</Size ' + (objs.length + 1) + '/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF';
    return new Blob([out], { type: 'application/pdf' });
  }

  /* ---------- the calls that the screens make ---------- */
  function add(f) { D.count++; D.jobs.push({ id: String(D.count), firm: f.firm || 'See advert', role: f.role || 'Candidate attorney', city: f.city || '', to: f.to || '', link: f.link || '', closing: f.closing || '', docs: f.docs || ['cv', 'record'], note: f.note || '', status: 'todo', sentAt: '', letter: '' }); }
  function state() {
    return { local: true, profile: D.profile, person: { first: D.profile ? D.profile.name.split(' ')[0] : '', name: D.profile ? D.profile.name : '' }, results: D.results || '',
      question: { ask: 'Do you have your final results?', done: 'Yes, I passed everything', waiting: 'No, I am still waiting', title: 'Your results', doneNow: 'Your letters say that you have your qualification.', waitingNow: 'Your letters say that you are waiting for your final results.' },
      fields: { general: 'Any' }, testing: false, today: today(), auto: false, autoAsked: true, askFirst: [], need: ['cv', 'record'],
      installed: navigator.standalone || matchMedia('(display-mode: standalone)').matches,
      docs: Object.keys(DOCS).map(function (k) { return { key: k, label: DOCS[k], have: !!urls[k], url: urls[k] || '' }; }),
      jobs: D.jobs.map(function (j) { return Object.assign({}, j, { auto: false, letter: j.letter || letter(j) }); }) };
  }
  function show(k, blob) { if (urls[k]) URL.revokeObjectURL(urls[k]); urls[k] = URL.createObjectURL(blob); }

  var API = {
    start: async function () {
      D = await get('data') || { jobs: [], count: 0, results: '', profile: null };
      for (var k in DOCS) { var b = await get('doc:' + k); if (b) show(k, b); }
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      try {
        var list = await (await fetch('jobs.json', { cache: 'no-store' })).json(), seen = {};
        D.jobs.forEach(function (j) { seen[j.link] = 1; });
        list.forEach(function (j) { if (/^https:\/\//.test(j.link) && !seen[j.link] && !(j.closing && j.closing < today())) { seen[j.link] = 1; add(j); } });
        await save();
      } catch (e) { /* offline: show what is already here */ }
      return state();
    },
    saveProfile: async function (p) { var o = {}; ['name', 'email', 'phone', 'degree', 'school'].forEach(function (k) { o[k] = line(p[k], 120); }); o.about = String(p.about || '').trim().slice(0, 1200); D.profile = o; await save(); return state(); },
    setResults: async function (v) { D.results = v === 'done' ? 'done' : 'waiting'; await save(); return state(); },
    saveLetter: async function (id, text) { find(id).letter = String(text).slice(0, 2900); await save(); return true; },
    setStatus: async function (id, st) { var j = find(id); j.status = st; if (st === 'sent' || st === 'applied') j.sentAt = today(); await save(); return state(); },
    addJob: async function (f) { add({ firm: line(f.firm, 120), city: line(f.city, 80), to: line(f.to, 200), link: line(f.link, 600), closing: line(f.closing, 10) }); await save(); return state(); },
    uploadDoc: async function (k, b64) {
      if (!Object.prototype.hasOwnProperty.call(DOCS, k)) throw new Error('Unknown document.');
      var raw = atob(b64); if (raw.slice(0, 4) !== '%PDF') throw new Error('Please choose a PDF file.');
      var blob = new Blob([Uint8Array.from(raw, function (c) { return c.charCodeAt(0); })], { type: 'application/pdf' });
      await put('doc:' + k, blob); show(k, blob); return state();
    },
    deleteMyData: async function () { await kv('readwrite', function (s) { return s.clear(); }); Object.keys(urls).forEach(function (k) { URL.revokeObjectURL(urls[k]); }); urls = {}; D = null; return true; }
  };

  // The files must be ready before the tap: iPhones open the share sheet only straight after one.
  var ready = {};
  window.ApplyWell = {
    prepare: async function () { for (var k in DOCS) ready[k] = await get('doc:' + k); },
    share: function (id, text, keys) {
      var j = find(id), who = D.profile.name, body = 'Good day\n\nPlease find my application attached.\n\nKind regards\n' + who + '\n' + D.profile.phone;
      var files = [new File([pdf(text)], who + ' - Cover letter.pdf', { type: 'application/pdf' })];
      keys.forEach(function (k) { if (ready[k]) files.push(new File([ready[k]], who + ' - ' + DOCS[k] + '.pdf', { type: 'application/pdf' })); });
      j.letter = String(text).slice(0, 2900); save();
      if (navigator.canShare && navigator.canShare({ files: files })) return navigator.share({ files: files, title: subject(j), text: body }).then(function () { return 'shared'; });
      files.forEach(function (f, i) { setTimeout(function () { var a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }, i * 400); });
      setTimeout(function () { location.href = 'mailto:' + encodeURIComponent(j.to) + '?subject=' + encodeURIComponent(subject(j)) + '&body=' + encodeURIComponent(body); }, files.length * 400 + 300);
      return Promise.resolve('saved');
    }
  };

  function runner(ok, bad) {
    return new Proxy({}, { get: function (_, k) {
      if (k === 'withSuccessHandler') return function (f) { return runner(f, bad); };
      if (k === 'withFailureHandler') return function (f) { return runner(ok, f); };
      return function () { API[k].apply(null, arguments).then(function (v) { return (k === 'start' || k === 'uploadDoc' ? window.ApplyWell.prepare() : Promise.resolve()).then(function () { ok(v); }); }).catch(function (e) { bad(e); }); };
    } });
  }
  window.google = { script: { get run() { return runner(function () {}, function () {}); }, history: {
    push: function (st, _, hash) { history.pushState(st, '', hash ? '#' + encodeURIComponent(hash) : location.pathname); },
    setChangeHandler: function (f) { addEventListener('popstate', function (e) { f({ state: e.state }); }); } } } };
})();

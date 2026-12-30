// The control centre. Readings come from the control server when there is one (projects.json "server"), else from the record GitHub keeps.
(async function () {
  var RECORD = 'https://raw.githubusercontent.com/artificialiman/UTMEDaily/hub-log/hub-log.json', DAY = 1440;
  var $ = function (id) { return document.getElementById(id); }, cfg, data = { now: {}, series: {}, events: [], notices: {}, links: {}, modes: {} }, key = '', me = '', open = {}, numbers = null, devices = null, server = false;
  try { key = localStorage.getItem('hub-key') || ''; } catch (e) { /* storage blocked: this device cannot stay signed in */ }
  function el(tag, props) { var e = document.createElement(tag); Object.keys(props || {}).forEach(function (k) { if (k === 'class') e.className = props[k]; else if (k.slice(0, 2) === 'on') e[k] = props[k]; else if (k === 'text') e.textContent = props[k]; else if (props[k] === true) e.setAttribute(k, ''); else if (props[k] != null && props[k] !== false) e.setAttribute(k, props[k]); }); [].slice.call(arguments, 2).flat().forEach(function (c) { if (c != null && c !== false) e.append(c); }); return e; }
  var bare = function (u) { return u.replace(/^https:\/\/|\/$/g, ''); }, zone = { timeZone: 'Africa/Lagos' };
  var clock = function (t) { return new Date(t).toLocaleTimeString('en-GB', Object.assign({ hour: '2-digit', minute: '2-digit' }, zone)); };
  function when(t) { var d = new Date(t), today = new Date().toLocaleDateString('en-GB', zone) === d.toLocaleDateString('en-GB', zone); return today ? clock(t) : d.toLocaleDateString('en-GB', Object.assign({ day: 'numeric', month: 'short' }, zone)) + ', ' + clock(t); }
  function ago(t) { var m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + (m < 2160 ? ' day ago' : ' days ago'); }
  var toastT; function toast(t) { $('toast').textContent = t; clearTimeout(toastT); toastT = setTimeout(function () { $('toast').textContent = ''; }, 4500); }
  var nameOf = function (id) { var p = cfg.projects.find(function (x) { return x.id === id; }); return p ? p.name : id === 'database' ? 'Database' : id === 'all' ? 'Every app' : ''; };

  async function call(op, body) {
    var r = await fetch(cfg.server, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': key }, body: JSON.stringify(Object.assign({ op: op }, body)) }), j = await r.json().catch(function () { return {}; });
    if (r.status === 401) { forget(); }
    if (!r.ok) throw new Error(j.message || 'The control server did not answer.'); return j;
  }
  var url64 = function (bytes) { return btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, secret = function () { return url64(crypto.getRandomValues(new Uint8Array(48))); };
  var digest = async function (v) { return url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))); };
  /** Back from the link in the email. The address is cleaned first, so the code is not kept in the history. */
  async function arrive() {
    var q = new URLSearchParams(location.search), code = q.get('code'), bad = q.get('error_description'), kept = null; if (!code && !bad) return; history.replaceState(null, '', location.pathname); document.body.dataset.tab = 'controls';
    try { kept = JSON.parse(localStorage.getItem('hub-ask')); localStorage.removeItem('hub-ask'); } catch (e) { /* nothing kept */ }
    if (bad) { toast('That link has expired or was already used. Ask for a new one.'); return; }
    if (!kept) { toast('Open the link in the same browser you asked from, or ask for a new one here.'); return; }
    try { var j = await call('enter', { code: code, verifier: kept.v, label: kept.label }); key = j.key; localStorage.setItem('hub-key', key); toast('This device is signed in'); } catch (e) { toast(e.message); }
  }
  function forget() { key = me = ''; numbers = devices = null; try { localStorage.removeItem('hub-key'); } catch (e) { /* nothing kept */ } deck(); }
  /** Runs one control: the button waits, the answer redraws the page, a fault is said in words. */
  async function run(button, op, body, done) { button.disabled = true; try { var j = await call(op, body); if (j.events) { data = j; draw(); deck(); } toast(done); return j; } catch (e) { toast(e instanceof TypeError ? 'No answer from the control server. Check your connection.' : e.message); } finally { button.disabled = false; } }

  // ---- readings
  async function load() {
    if (cfg.server) { try { var r = await fetch(cfg.server, { cache: 'no-store' }); if (r.ok) { data = await r.json(); server = true; draw(); return; } } catch (e) { /* the record on GitHub instead */ } }
    server = false;
    try {
      var log = await (await fetch(RECORD, { cache: 'no-cache' })).json(), t = function (s) { return Date.parse(s.replace('Z', ':00Z')); };
      data = Object.assign(data, { at: t(log.checked), series: log.series || {}, now: Object.fromEntries(Object.entries(log.sites).map(function (e) { return [e[0], { up: e[1].up, ms: e[1].ms == null ? -1 : e[1].ms, since: t(e[1].since) }]; })), events: log.events.map(function (e) { return { at: e.at.replace('Z', ':00Z'), project: e.id, kind: e.up ? 'up' : 'down', text: e.up ? 'Back up' : 'Down: ' + e.note }; }) }); draw();
    } catch (e) { $('state').textContent = 'No readings. Check your connection.'; }
  }
  /** The same check from this phone. Across sites only "something answered" can be seen, and how fast. */
  async function checkHere() {
    await Promise.all(cfg.projects.map(async function (p) {
      var stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, 10000), from = performance.now(), ok = true;
      try { await fetch(p.url, { mode: 'no-cors', cache: 'no-store', signal: stop.signal }); } catch (e) { ok = false; } clearTimeout(t); var ms = ok ? Math.round(performance.now() - from) : -1, was = data.now[p.id];
      // an error page also "answers": what the outside check found stands until it looks again
      if (ok && was && !was.up) return; data.now[p.id] = { up: ok, ms: ms, since: was && was.up === ok ? was.since : Date.now(), here: true };
    }));
    draw(); toast('Checked from this device');
  }

  // ---- the board
  function trace(id) {
    var box = el('div', { class: 'trace' }), s = data.series[id] || [], now = Date.now() / 60000, W = 1000, H = 100; if (s.length < 2) { box.append(el('em', { text: s.length ? 'First reading taken' : 'No readings yet' })); return box; }
    var x = function (m) { return ((m - now + DAY) / DAY * W).toFixed(1); }, y = function (ms) { return (H - 8 - Math.min(1, Math.log10(Math.max(ms, 20) / 20) / 2.3) * (H - 20)).toFixed(1); }, NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    var add = function (tag, a) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); svg.append(e); };
    for (var q = 1; q < 4; q++) add('line', { x1: q * 250, x2: q * 250, y1: 0, y2: H, class: 'grid', 'vector-effect': 'non-scaling-stroke' });
    var run = []; function flush() { if (run.length > 1) { add('path', { class: 'area', d: 'M' + x(run[0][0]) + ' ' + H + ' L' + run.map(function (r) { return x(r[0]) + ' ' + y(r[1]); }).join(' L') + ' L' + x(run[run.length - 1][0]) + ' ' + H + 'Z' }); add('path', { class: 'sig', d: 'M' + run.map(function (r) { return x(r[0]) + ' ' + y(r[1]); }).join(' L') }); } run = []; }
    s.forEach(function (r, i) { if (r[1] < 0) { flush(); var to = s[i + 1] ? s[i + 1][0] : now; add('rect', { class: 'bad', x: x(r[0]), y: 8, width: Math.max(3, (to - r[0]) / DAY * W), height: H - 16 }); } else run.push(r); }); flush(); box.append(svg); return box;
  }
  function line(p) {
    var n = data.now[p.id], m = data.modes[p.id], state = !n ? '' : m ? 'pause' : n.up ? 'up' : 'down', s = data.series[p.id] || [], good = s.filter(function (r) { return r[1] >= 0; }).length;
    var read = el('div', { class: 'read ' + state }, el('b', { text: !n ? 'Waiting' : n.up ? n.ms + ' ms' : n.code ? 'Error ' + n.code : 'No answer' }), el('small', { text: !n ? '' : m ? 'Paused' : n.up ? (n.here ? 'Answers here' : 'Up') : 'Down since ' + when(n.since) }));
    var row = el('button', { type: 'button', class: 'row', 'aria-expanded': String(!!open[p.id]), onclick: function () { open[p.id] = !open[p.id]; board(); } }, el('div', {}, el('b', { text: p.name }), el('small', { text: p.what })), trace(p.id), read), li = el('li', {}, row);
    if (!open[p.id]) return li;
    var fact = function (k, v) { return el('dl', {}, el('dt', { text: k }), el('dd', {}, v)); }, more = el('div', { class: 'more' });
    if (p.url) more.append(fact('Address', el('a', { href: p.url, text: bare(p.url) }))); if (p.other) more.append(fact('Second address', el('a', { href: p.other, text: bare(p.other) })));
    more.append(fact('Hosted on', p.host)); if (n && n.released) more.append(fact('Last release', ago(n.released))); if (s.length) more.append(fact('Answered', good + ' of ' + s.length + ' checks in 24 hours'));
    if (me && p.url) {
      var input = el('input', { id: 'p-' + p.id, maxlength: 200, value: m ? m.text : '', placeholder: 'We are updating it. Back at 6 pm.' }), b = el('button', { type: 'submit', class: m ? '' : 'go', text: m ? 'Open again' : 'Pause it' });
      more.append(el('form', { onsubmit: function (e) { e.preventDefault(); run(b, 'pause', { project: p.id, on: !m, text: input.value }, m ? p.name + ' is open again' : p.name + ' is paused'); } }, m ? el('div', {}, el('p', { text: 'Students are told: ' + m.text })) : el('div', {}, el('label', { for: 'p-' + p.id, text: 'Pause it and tell students why. Its short link shows this; the app itself keeps working for anyone already in it.' }), input), b));
    }
    li.append(more); return li;
  }
  function board() { var rows = cfg.projects.slice(); if (data.now.database) rows.push({ id: 'database', name: 'Database', what: 'Accounts and progress backup', url: '', host: 'Supabase' }); $('lines').replaceChildren.apply($('lines'), rows.map(line)); }
  function draw() {
    var ids = Object.keys(data.now), down = ids.filter(function (i) { return !data.now[i].up; }), s = $('state');
    s.className = !ids.length ? '' : down.length ? 'down' : 'up'; s.textContent = !ids.length ? 'Reading the signals' : !down.length ? (ids.length > 1 ? 'All ' + ids.length + ' are up' : nameOf(ids[0]) + ' is up') : down.map(nameOf).join(', ') + (down.length > 1 ? ' are down' : ' is down');
    document.title = (down.length ? down.length + ' down. ' : '') + 'Control centre'; $('checked').textContent = data.at ? 'Checked ' + ago(data.at) : '';
    var h = $('hours'), now = Date.now(), first = Math.ceil((now - DAY * 60000) / 10800000) * 10800000 - 3600000; h.textContent = ''; for (var t = first; t < now - 8600000; t += 10800000) if (t > now - DAY * 60000 + 1800000) h.append(el('span', { style: 'left:' + ((t - now + DAY * 60000) / (DAY * 600)).toFixed(2) + '%', text: clock(t) })); h.append(el('span', { style: 'left:100%', text: 'Now' }));
    board();
    var kinds = { up: 'up', down: 'down', notice: 'act', link: 'act', pause: 'act', resume: 'act', release: 'act' }, ev = data.events.map(function (e) { return el('li', { class: kinds[e.kind] || '' }, el('p', {}, e.project ? el('b', { text: nameOf(e.project) + '. ' }) : '', e.text), el('time', { datetime: e.at, text: when(e.at) })); });
    $('events').replaceChildren.apply($('events'), ev.length ? ev : [el('li', {}, el('p', { text: 'Nothing yet. Outages, releases and every control used are written here.' }))]);
  }

  // ---- the controls
  function field(id, label, input) { input.id = id; return el('div', {}, el('label', { for: id, text: label }), input); }
  function choose(list) { return el.apply(null, ['select', {}].concat(list.map(function (o) { return el('option', { value: o[0], text: o[1] }); }))); }
  function doors() { return [['Vercel', 'https://vercel.com/artificialimans-projects'], ['Supabase', 'https://supabase.com/dashboard/project/zwimeecflbuqlnqabziw'], ['GitHub', 'https://github.com/artificialiman?tab=repositories'], ['Customer service', cfg.support]].map(function (d) { return el('a', { href: d[1], text: d[0], target: '_blank', rel: 'noopener' }); }); }
  function links() {
    return el.apply(null, ['ul', { class: 'list' }].concat(cfg.redirects.map(function (r) {
      var short = 'grantappai.online/go/' + r.from, p = cfg.projects.find(function (x) { return x.id === r.project; }), own = data.links[r.from], li = el('li', {}, el('div', {}, 'go/' + r.from, el('small', { text: 'Opens ' + bare(own || p.url) })));
      var copy = el('button', { type: 'button', text: 'Copy', 'aria-label': 'Copy ' + short, onclick: function () { navigator.clipboard.writeText('https://' + short + '/').then(function () { toast('Copied ' + short); }, function () { toast('This browser did not allow copying'); }); } });
      if (!me) { li.append(copy); return li; }
      var ed = el('button', { type: 'button', text: 'Change', 'aria-label': 'Change where ' + short + ' goes', onclick: function () { if (li.querySelector('form')) { li.querySelector('form').remove(); return; } var i = el('input', { type: 'url', required: true, placeholder: 'https://', value: own || p.url }), b = el('button', { type: 'submit', class: 'go', text: 'Save' }); li.append(el('form', { onsubmit: function (e) { e.preventDefault(); run(b, 'link', { from: r.from, to: i.value }, short + ' now opens ' + bare(i.value)); } }, field('l-' + r.from, 'Send this link to', i), el('div', { class: 'doors' }, b, own ? el('button', { type: 'button', text: 'Back to the usual address', onclick: function (e) { run(e.target, 'link', { from: r.from }, short + ' is back to its usual address'); } }) : ''))); i.focus(); } });
      li.append(el('span', {}, copy, ' ', ed)); return li;
    })));
  }
  function deck() {
    var d = $('deck'), linkPanel = el('div', {}, el('h2', { text: 'Short links' }), el('p', { class: 'sub', text: me ? 'Each starts with grantappai.online/. Change where one goes and everyone who has it follows, at once.' : 'Each starts with grantappai.online/. If a project moves, its link follows it.' }), links());
    $('who').hidden = !me; $('who').textContent = me; $('who').onclick = function () { document.body.dataset.tab = 'controls'; $('devices') && $('devices').scrollIntoView({ block: 'center' }); };
    if (!me) {
      var mail = el('input', { type: 'email', autocomplete: 'email', required: true }), label = el('input', { maxlength: 40, required: true, placeholder: "Iman's phone", value: /Android|iPhone|iPad/.test(navigator.userAgent) ? 'Phone' : 'Computer' }), b = el('button', { type: 'submit', class: 'go', text: 'Email me a link' }), told = el('p', { class: 'sub', role: 'status' });
      var lock = !cfg.server ? el('div', {}, el('h2', { text: 'Controls' }), el('p', { class: 'sub', text: 'The control server is switched off.' })) : el('div', {}, el('h2', { text: 'Sign in to use the controls' }), el('p', { class: 'sub', text: 'Only the founder can. A link goes to the inbox; open it in this same browser. After that, this device stays signed in.' }), el('form', { class: 'unlock', onsubmit: async function (e) { e.preventDefault(); b.disabled = true; try { var v = secret(); await call('signin', { email: mail.value, challenge: await digest(v) }); localStorage.setItem('hub-ask', JSON.stringify({ v: v, label: label.value })); $('toast').textContent = ''; told.style.marginTop = '.8rem'; told.textContent = 'The link is on its way. Open it on this device, in this browser. It works once.'; } catch (x) { toast(x instanceof TypeError ? 'No answer from the control server. Check your connection.' : x.message); } b.disabled = false; } }, field('u-mail', 'Email', mail), field('u-name', 'Name for this device', label), b), told);
      d.className = 'locked'; d.replaceChildren(lock, linkPanel); return;
    }
    var to = choose([['all', 'Every app']].concat(cfg.projects.filter(function (p) { return ['jambgranted', 'firstclass', 'grantedsystems', 'papers'].includes(p.id); }).map(function (p) { return [p.id, p.name]; }))), msg = el('textarea', { maxlength: 200, required: true }), level = choose([['info', 'News'], ['warn', 'Warning']]), hours = choose([['24', '1 day'], ['3', '3 hours'], ['168', '1 week'], ['', 'Until I take it down']]), sendB = el('button', { type: 'submit', class: 'go', text: 'Send message' });
    var live = Object.keys(data.notices).map(function (id) { var n = data.notices[id]; return el('li', {}, el('div', {}, n.text, el('small', { text: nameOf(id) + (n.until ? ', until ' + when(n.until) : ', until you take it down') })), el('button', { type: 'button', text: 'Take down', onclick: function (e) { run(e.target, 'unnotice', { project: id }, 'Message taken down'); } })); });
    var broadcast = el('div', {}, el('h2', { text: 'Message students' }), el('p', { class: 'sub', text: 'Shows at the top of the app the next time each student is online.' }), el('form', { onsubmit: function (e) { e.preventDefault(); run(sendB, 'notice', { project: to.value, text: msg.value, level: level.value, hours: hours.value }, 'Message sent'); } }, field('n-to', 'To', to), field('n-text', 'Message', msg), el('div', { class: 'two' }, field('n-level', 'Kind', level), field('n-hours', 'Keep it up for', hours)), sendB), live.length ? el.apply(null, ['ul', { class: 'list' }].concat(live)) : '');
    var N = numbers || {}, fig = function (t, v, plus) { return el('div', {}, el('dt', { text: t }), el('dd', {}, v == null ? '…' : Number(v).toLocaleString('en-GB'), plus ? el('small', { text: '+' + plus + ' this week' }) : '')); };
    var people = el('div', {}, el('h2', { text: 'Numbers' }), el('p', { class: 'sub', text: 'Signed-up students and what they can use.' }), el('dl', { class: 'figures' }, fig('jambgranted students', N.jambgranted_students, N.jambgranted_week), fig('First Class students', N.firstclass_students, N.firstclass_week), fig('Questions in jambgranted', N.questions), fig('Questions students flagged', N.flags), fig('Premium students', N.premium), fig('Database size, MB', N.database_mb)), el('div', { class: 'doors' }, el('button', { type: 'button', text: 'Open the question desk', onclick: async function (e) { var j = await run(e.target, 'desk', {}, 'Opening the question desk'); if (j) location.href = j.url; } })));
    var foot = el('div', { class: 'wide' }, el('h2', { id: 'devices', text: 'Devices and consoles' }), el.apply(null, ['ul', { class: 'list' }].concat(((devices || {}).devices || []).map(function (x) { return el('li', {}, el('div', {}, x.label, el('small', { text: x.id === devices.you ? 'This device' : 'Last used ' + (x.seen_at ? ago(Date.parse(x.seen_at)) : 'never') })), el('button', { type: 'button', text: 'Sign out', 'aria-label': 'Sign out ' + x.label, onclick: async function (e) { if (e.target.textContent === 'Sign out') { e.target.textContent = 'Tap again to sign out'; return; } var j = await run(e.target, 'unpair', { id: x.id }, x.label + ' was signed out'); if (j) { if (x.id === devices.you) forget(); else { devices = j; deck(); } } } })); }))), el('div', { class: 'doors' }, doors()));
    d.className = ''; d.replaceChildren(broadcast, linkPanel, people, foot);
  }
  async function enter() { var j = await call('me'); me = j.label; deck(); var both = await Promise.allSettled([call('numbers'), call('devices')]); if (both[0].value) numbers = both[0].value; if (both[1].value) devices = both[1].value; deck(); draw(); }

  // ---- start
  document.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { document.body.dataset.tab = b.dataset.go; document.querySelectorAll('[data-go]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); scrollTo(0, 0); }; });
  var tick = function () { $('clock').textContent = new Date().toLocaleTimeString('en-GB', Object.assign({ hour: '2-digit', minute: '2-digit', second: '2-digit' }, zone)); }; tick(); setInterval(tick, 1000);
  try { cfg = await (await fetch('/hub/projects.json', { cache: 'no-cache' })).json(); } catch (e) { $('state').textContent = 'This page did not load fully. Check your connection and reload.'; return; }
  $('support').href = cfg.support; draw(); deck(); if (cfg.server) await arrive(); await load();
  $('check').onclick = async function () { var b = $('check'); b.disabled = true; document.body.classList.add('checking'); if (server && me) await run(b, 'check', {}, 'Checked'); else await checkHere(); document.body.classList.remove('checking'); b.disabled = false; };
  if (cfg.server && key) enter().catch(function () { if (key) toast('The controls did not answer. Reload to try again.'); });
  setInterval(function () { if (document.visibilityState === 'visible' && !document.querySelector('#lines form input:focus')) load(); }, 60000);
})();

(async function () {
  var LOG = 'https://raw.githubusercontent.com/artificialiman/UTMEDaily/hub-log/hub-log.json';
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function link(url, text) { var a = el('a', text || url.replace(/^https:\/\/|\/$/g, '')); a.href = url; return a; }
  /** one row: a name, a line under it, and something on the right */
  function row(list, name, under, right) {
    var li = el('li'), left = el('div'), small = el('small');
    left.append(el('b', name)); [].concat(under).forEach(function (u) { small.append(u); }); left.append(small); li.append(left); if (right) li.append(right); $(list).append(li);
  }
  var when = function (iso) { return new Date(iso.replace('Z', ':00Z')).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  var cfg;
  try { cfg = await (await fetch('/hub/projects.json', { cache: 'no-cache' })).json(); } catch (e) { $('summary').textContent = 'The list of sites did not load. Check your connection and reload.'; return; }
  var name = Object.fromEntries(cfg.projects.map(function (p) { return [p.id, p.name]; }));
  $('support').href = cfg.support;
  if (cfg.notice) { $('notice').textContent = cfg.notice; $('notice').hidden = false; }

  cfg.projects.forEach(function (p) { row('project-rows', p.name, [p.what, el('br'), link(p.url)].concat(p.other ? [el('br'), 'Also ', link(p.other)] : []), el('span', p.host, 'host')); });
  cfg.redirects.forEach(function (r) {
    var short = location.origin + '/go/' + r.from + '/', b = el('button', 'Copy', 'btn'); b.type = 'button'; b.setAttribute('aria-label', 'Copy the short link to ' + name[r.project]);
    b.onclick = function () { navigator.clipboard.writeText(short).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Not copied'; }).then(function () { setTimeout(function () { b.textContent = 'Copy'; }, 2000); }); };
    row('link-rows', short.replace(/^https?:\/\/|\/$/g, ''), ['Opens ' + name[r.project]], b);
  });

  // ---- is each site answering this phone? Across sites only "something answered" can be seen, not what it said.
  async function answers(u) {
    var stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, 10000);
    try { await fetch(u, { mode: 'no-cors', cache: 'no-store', signal: stop.signal }); return true; } catch (e) { return false; } finally { clearTimeout(t); }
  }
  var cells = {};
  cfg.projects.forEach(function (p) { cells[p.id] = el('span', 'Checking', 'state'); row('status-rows', p.name, [link(p.url)], cells[p.id]); });
  async function check() {
    $('again').disabled = true; $('summary').textContent = 'Checking each site from here.';
    if (navigator.onLine === false) { $('summary').textContent = 'You are offline, so the sites cannot be checked.'; cfg.projects.forEach(function (p) { cells[p.id].textContent = 'Not checked'; cells[p.id].className = 'state'; }); $('again').disabled = false; return; }
    var down = 0;
    await Promise.all(cfg.projects.map(async function (p) {
      var c = cells[p.id]; c.textContent = 'Checking'; c.className = 'state';
      var ok = await answers(p.url), alt = !ok && p.other && (await answers(p.other));
      if (!ok) down++;
      c.className = 'state ' + (ok ? 'up' : 'down'); c.textContent = ok ? 'Answering' : 'Not answering';
      if (alt) { c.textContent = 'Use '; c.append(link(p.other)); }
    }));
    $('summary').textContent = !down ? 'Every site is answering you.' : down === cfg.projects.length ? 'Nothing is answering. The fault is most likely your own connection.' : down + (down === 1 ? ' site is' : ' sites are') + ' not answering you.';
    $('again').disabled = false;
  }
  $('again').onclick = check; check();

  // ---- the record kept by GitHub Actions (hub/watch.py)
  try {
    var res = await fetch(LOG, { cache: 'no-cache' }); if (!res.ok) throw 0;
    var log = await res.json(), days = Object.keys(log.days);
    $('log-note').textContent = 'Checked from outside about twice an hour. Last check: ' + when(log.checked) + '. The share is of all checks since ' + new Date(days[0]).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.';
    cfg.projects.forEach(function (p) {
      var n = 0, up = 0; days.forEach(function (d) { var x = log.days[d][p.id]; if (x) { n += x[0]; up += x[1]; } });
      if (n) row('log-rows', p.name, [up + ' of ' + n + ' checks answered'], el('span', (Math.floor(1000 * up / n) / 10) + '%', 'state ' + (log.sites[p.id] && log.sites[p.id].up ? 'up' : 'down')));
    });
    log.events.slice(0, 50).forEach(function (e) { row('log-rows', (name[e.id] || e.id) + (e.up ? ' came back' : ' went down'), [when(e.at) + (e.up ? '' : ', ' + e.note)], el('span', e.up ? 'Up' : 'Down', 'state ' + (e.up ? 'up' : 'down'))); });
    if (!log.events.length) row('log-rows', 'No outages recorded', ['Going down and coming back are both written here.']);
  } catch (e) { $('log-note').textContent = 'The record did not load. It is kept on GitHub and may not have started yet.'; }
})();

// A short link. The control centre can send it somewhere else or show why a project is paused. If it says nothing, or does not answer in
// 2.5 seconds, the link opens the project's usual address, its other address if only that one answers, or says neither does.
(async function () {
  var d = document.body.dataset, say = document.getElementById('say'), help = document.getElementById('help'), urls = [d.url, d.other].filter(Boolean);
  function within(ms, url, init) { var stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, ms); return fetch(url, Object.assign({ signal: stop.signal }, init)).finally(function () { clearTimeout(t); }); }
  // The answer cannot be read across sites, only that something answered. That is enough to tell a dead address from a live one.
  function answers(u) { return within(8000, u, { mode: 'no-cors', cache: 'no-store' }).then(function () { return true; }, function () { return false; }); }
  if (navigator.onLine === false) { say.textContent = 'Your phone is offline. If you have the app installed, open it from your home screen.'; help.hidden = false; return; }
  if (d.server) {
    try {
      var c = await (await within(2500, d.server + '?lite=1')).json(), own = c.links && c.links[d.from], paused = c.modes && c.modes[d.project];
      if (own && /^https:\/\//.test(own)) urls.unshift(own);
      if (paused) { say.textContent = paused.text; help.hidden = false; help.querySelector('.btn').textContent = 'Open it anyway'; return; }
    } catch (e) { /* the usual address */ }
  }
  for (var i = 0; i < urls.length; i++) if (await answers(urls[i])) { location.replace(urls[i] + location.hash); return; }
  say.textContent = d.name + ' is not answering right now. Your own connection may be the cause. Try again in a few minutes.';
  help.hidden = false;
})();

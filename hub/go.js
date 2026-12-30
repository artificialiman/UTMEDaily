// A short link. It opens the project's address if that answers, its other address if only that one does, and says so if neither does.
(async function () {
  var d = document.body.dataset, urls = [d.url, d.other].filter(Boolean), say = document.getElementById('say'), help = document.getElementById('help');
  // The answer cannot be read across sites, only that something answered. That is enough to tell a dead address from a live one.
  function answers(u) {
    var stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, 8000);
    return fetch(u, { mode: 'no-cors', cache: 'no-store', signal: stop.signal }).then(function () { return true; }, function () { return false; }).finally(function () { clearTimeout(t); });
  }
  if (navigator.onLine === false) { say.textContent = 'Your phone is offline. If you have the app installed, open it from your home screen.'; help.hidden = false; return; }
  for (var i = 0; i < urls.length; i++) if (await answers(urls[i])) { location.replace(urls[i] + location.hash); return; }
  say.textContent = d.name + ' is not answering right now. Your own connection may be the cause. Try again in a few minutes.';
  help.hidden = false;
})();

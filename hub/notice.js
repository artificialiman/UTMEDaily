// Shows the message sent from the control centre for this site, if there is one. Silent when there is none or the server does not answer.
(async function () {
  try {
    var cfg = await (await fetch('/hub/projects.json')).json(); if (!cfg.server) return;
    var n = (await (await fetch(cfg.server + '?lite=1')).json()).notices, m = n.papers || n.all; if (!m || sessionStorage.getItem('notice') === String(m.at)) return;
    var b = document.createElement('div'), t = document.createElement('span'), x = document.createElement('button'); b.setAttribute('role', 'status'); t.textContent = m.text; x.textContent = 'Close'; x.type = 'button';
    b.style.cssText = 'display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:.8rem 1.25rem;font:500 1rem/1.45 system-ui,sans-serif;color:#1c1512;background:' + (m.level === 'warn' ? '#ffb59f' : '#f6ecdc');
    x.style.cssText = 'flex:none;min-height:40px;padding:0 .8rem;border:1px solid rgba(28,21,18,.35);border-radius:.5rem;background:none;color:inherit;font:inherit;cursor:pointer'; x.onclick = function () { b.remove(); try { sessionStorage.setItem('notice', String(m.at)); } catch (e) { /* it shows again next time */ } };
    b.append(t, x); document.body.prepend(b);
  } catch (e) { /* no message */ }
})();

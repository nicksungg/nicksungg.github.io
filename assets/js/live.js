// Live demos.
//
// The demos run on my workstation and are reached through tunnels whose
// addresses can change when the machine restarts. The workstation publishes the
// current addresses to live.json on the "live" branch of this repository; this
// script reads that file, checks from the visitor's browser whether each demo
// answers, and updates the page.
(function () {
  var REPO = 'nicksungg/nicksungg.github.io';
  var SOURCES = [
    { url: 'https://api.github.com/repos/' + REPO + '/contents/live.json?ref=live',
      headers: { Accept: 'application/vnd.github.raw+json' } },
    { url: 'https://raw.githubusercontent.com/' + REPO + '/live/live.json' },
    { url: 'live.json' }
  ];
  // One name per server. BlendedNet++ Structures has two: "mission" (from a
  // mission to designs) and "structures" (the 3D viewer and the Pareto explorer).
  var NAMES = ['blendednet', 'blendednetpp', 'structures', 'mission'];
  var TEXT = { checking: 'Checking…', live: 'Live now', off: 'Offline right now' };

  function fetchJson(src) {
    return fetch(src.url, { headers: src.headers || {}, cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(src.url + ' ' + r.status);
      return r.json();
    }).then(function (j) {
      if (!j || !j.demos) throw new Error('no demos in ' + src.url);
      return j;
    });
  }

  function loadAddresses() {
    return SOURCES.reduce(function (p, src) {
      return p.catch(function () { return fetchJson(src); });
    }, Promise.reject(new Error('start')));
  }

  // A demo counts as live if its icon loads. A tunnel that is down answers with
  // an error page, which fails to load as an image.
  function probe(url) {
    return new Promise(function (resolve) {
      if (!url) return resolve(false);
      var img = new Image();
      var done = false;
      function finish(ok) { if (!done) { done = true; resolve(ok); } }
      var timer = setTimeout(function () { finish(false); }, 10000);
      img.onload = function () { clearTimeout(timer); finish(true); };
      img.onerror = function () { clearTimeout(timer); finish(false); };
      img.src = url.replace(/\/$/, '') + '/favicon.ico?t=' + Date.now();
    });
  }

  function paint(el, state) {
    el.classList.remove('live', 'off');
    if (state !== 'checking') el.classList.add(state);
    el.textContent = TEXT[state];
  }

  function setStatus(name, state) {
    document.querySelectorAll('[data-demo-status="' + name + '"]').forEach(function (el) { paint(el, state); });
  }

  NAMES.forEach(function (n) { setStatus(n, 'checking'); });

  var ready = loadAddresses().then(function (data) {
    return Promise.all(NAMES.map(function (n) {
      var url = data.demos[n] && data.demos[n].url;
      return probe(url).then(function (ok) { return { name: n, url: url || null, live: ok }; });
    })).then(function (list) {
      var out = { updated: data.updated || null, demos: {} };
      list.forEach(function (d) { out.demos[d.name] = d; setStatus(d.name, d.live ? 'live' : 'off'); });
      return out;
    });
  }).catch(function () {
    var out = { updated: null, demos: {} };
    NAMES.forEach(function (n) { out.demos[n] = { name: n, url: null, live: false }; setStatus(n, 'off'); });
    return out;
  });

  window.LiveDemos = { ready: ready };

  // ---- demos.html: embed the selected demo ----
  var frames = document.querySelectorAll('[data-demo-frame]');
  if (!frames.length) return;

  var current = null; // the addresses and which demos answer, once known

  // A frame is found by data-demo-frame. It shows the demo named in
  // data-demo-name (the same name unless a view button changed it) at data-path.
  // A frame can also hold a recorded video of one demo (.demo-video, data-demo):
  // it is shown when the "Video" view is chosen, and in place of that demo when
  // the demo is offline.
  function mount(panel) {
    var id = panel.getAttribute('data-demo-frame');
    var name = panel.getAttribute('data-demo-name') || id;
    var path = panel.getAttribute('data-path') || '/';
    var d = current ? (current.demos[name] || { url: null, live: false }) : null;
    var off = panel.querySelector('.demo-off');
    var iframe = panel.querySelector('iframe');
    var video = panel.querySelector('.demo-video');
    var holder = panel.closest('[data-panel]') || document;

    var wantVideo = panel.getAttribute('data-view') === 'video';
    var insteadOfDemo = !!(video && d && !d.live && video.getAttribute('data-demo') === name);
    if (video) {
      video.hidden = !(wantVideo || insteadOfDemo);
      var note = video.querySelector('[data-offline-note]');
      if (note) note.hidden = !insteadOfDemo;
      var player = video.querySelector('video');
      if (video.hidden && player && !player.paused) player.pause();
    }
    if (!d) return; // still looking for the demos

    holder.querySelectorAll('[data-demo-status-of="' + id + '"]').forEach(function (el) { paint(el, d.live ? 'live' : 'off'); });
    holder.querySelectorAll('[data-demo-open="' + id + '"]').forEach(function (a) {
      if (d.live) { a.href = d.url + path; a.removeAttribute('aria-disabled'); a.hidden = false; }
      else { a.hidden = true; }
    });
    if (wantVideo) return; // the demo under the video stays as it is
    if (!d.live) { if (off) off.hidden = insteadOfDemo; if (iframe) iframe.removeAttribute('src'); return; }
    if (off) off.hidden = true;
    var target = d.url + path;
    if (iframe && iframe.getAttribute('src') !== target) iframe.setAttribute('src', target);
  }

  function mountVisible() {
    frames.forEach(function (panel) {
      var holder = panel.closest('[data-panel]');
      if (!holder || !holder.hidden) mount(panel);
    });
  }

  // Buttons that switch what one frame shows (BlendedNet++ Structures has four views).
  document.querySelectorAll('[data-demo-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var panel = document.querySelector('[data-demo-frame="' + btn.getAttribute('data-for') + '"]');
      if (!panel) return;
      var view = btn.getAttribute('data-demo-view');
      panel.setAttribute('data-view', view);
      if (btn.hasAttribute('data-demo-name')) panel.setAttribute('data-demo-name', btn.getAttribute('data-demo-name'));
      if (btn.hasAttribute('data-demo-path')) panel.setAttribute('data-path', btn.getAttribute('data-demo-path'));
      btn.parentNode.querySelectorAll('[data-demo-view]').forEach(function (b) {
        b.classList.toggle('demo', b === btn);
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      var holder = panel.closest('[data-panel]') || document;
      holder.querySelectorAll('[data-demo-help]').forEach(function (el) {
        el.hidden = el.getAttribute('data-demo-help').split(' ').indexOf(view) === -1;
      });
      mount(panel);
    });
  });

  ready.then(function (state) {
    current = state;
    mountVisible();
    document.addEventListener('tabchange', mountVisible);
  });
})();

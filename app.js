/*
 * app.js: DOM wiring for the Call Sheet app.
 * Relies on window.CallSheetLib from lib.js.
 */
(function () {
  'use strict';

  var L = window.CallSheetLib;
  var $ = function (id) { return document.getElementById(id); };

  var localSheet = L.loadSheet(window.localStorage);
  var sharedSheet = null; // non-null when viewing a #s=... read-only link
  var activeTab = 'edit';
  var lastParsed = null;

  // ---------- helpers ----------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    if (children) {
      children.forEach(function (c) {
        if (typeof c === 'string') node.appendChild(document.createTextNode(c));
        else if (c) node.appendChild(c);
      });
    }
    return node;
  }

  function currentSheet() {
    return sharedSheet || localSheet;
  }

  function cleanSheetForDisplay(s) {
    return {
      title: s.title.trim(),
      date: s.date,
      location: s.location.trim(),
      generalCall: s.generalCall,
      scenes: s.scenes.filter(function (x) {
        return x.number.trim() || x.description.trim() || x.time;
      }),
      cast: s.cast.filter(function (x) {
        return x.name.trim() || x.character.trim() || x.callTime;
      }),
    };
  }

  function persist() {
    var ok = L.saveSheet(localSheet, window.localStorage);
    var status = $('save-status');
    if (status) {
      status.textContent = ok
        ? 'Saved in this browser automatically.'
        : 'Could not save to browser storage (private mode or storage full).';
    }
  }

  // ---------- editor rendering ----------
  function syncDayInputs() {
    $('f-title').value = localSheet.title;
    $('f-date').value = localSheet.date;
    $('f-generalCall').value = localSheet.generalCall;
    $('f-location').value = localSheet.location;
  }

  function makeSceneRow(scene) {
    var numIn = el('input', {
      type: 'text',
      placeholder: 'Sc #',
      'aria-label': 'Scene number',
      maxlength: '20',
    });
    numIn.value = scene.number;
    numIn.addEventListener('input', function () {
      scene.number = numIn.value;
      persist();
    });

    var descIn = el('input', {
      type: 'text',
      className: 'row-desc',
      placeholder: 'Short description (e.g. INT. KITCHEN - Morning tea)',
      'aria-label': 'Scene description',
      maxlength: '500',
    });
    descIn.value = scene.description;
    descIn.addEventListener('input', function () {
      scene.description = descIn.value;
      persist();
    });

    var timeIn = el('input', {
      type: 'time',
      className: 'row-time',
      'aria-label': 'Scene time',
    });
    timeIn.value = scene.time;
    timeIn.addEventListener('input', function () {
      scene.time = timeIn.value;
      persist();
    });

    var delBtn = el('button', {
      type: 'button',
      className: 'icon-del',
      title: 'Remove scene',
      'aria-label': 'Remove scene',
      text: '×',
    });
    delBtn.addEventListener('click', function () {
      localSheet.scenes = localSheet.scenes.filter(function (s) { return s.id !== scene.id; });
      persist();
      renderSceneEditor();
    });

    return el('div', { className: 'edit-row scene-row' }, [numIn, descIn, timeIn, delBtn]);
  }

  function makeCastRow(member) {
    var nameIn = el('input', {
      type: 'text',
      placeholder: 'Actor name',
      'aria-label': 'Actor name',
      maxlength: '120',
    });
    nameIn.value = member.name;
    nameIn.addEventListener('input', function () {
      member.name = nameIn.value;
      persist();
    });

    var charIn = el('input', {
      type: 'text',
      className: 'row-char',
      placeholder: 'Character',
      'aria-label': 'Character',
      maxlength: '120',
    });
    charIn.value = member.character;
    charIn.addEventListener('input', function () {
      member.character = charIn.value;
      persist();
    });

    var timeIn = el('input', {
      type: 'time',
      className: 'row-time',
      'aria-label': 'Cast call time',
    });
    timeIn.value = member.callTime;
    timeIn.addEventListener('input', function () {
      member.callTime = timeIn.value;
      persist();
    });

    var delBtn = el('button', {
      type: 'button',
      className: 'icon-del',
      title: 'Remove cast member',
      'aria-label': 'Remove cast member',
      text: '×',
    });
    delBtn.addEventListener('click', function () {
      localSheet.cast = localSheet.cast.filter(function (c) { return c.id !== member.id; });
      persist();
      renderCastEditor();
    });

    return el('div', { className: 'edit-row cast-row' }, [nameIn, charIn, timeIn, delBtn]);
  }

  function renderSceneEditor() {
    var box = $('scene-list');
    box.innerHTML = '';
    if (!localSheet.scenes.length) {
      box.appendChild(el('p', { className: 'empty-hint', text: 'No scenes added yet.' }));
      return;
    }
    localSheet.scenes.forEach(function (s) { box.appendChild(makeSceneRow(s)); });
  }

  function renderCastEditor() {
    var box = $('cast-list');
    box.innerHTML = '';
    if (!localSheet.cast.length) {
      box.appendChild(el('p', { className: 'empty-hint', text: 'No cast added yet.' }));
      return;
    }
    localSheet.cast.forEach(function (c) { box.appendChild(makeCastRow(c)); });
  }

  function renderEditor() {
    syncDayInputs();
    renderSceneEditor();
    renderCastEditor();
  }

  // ---------- call sheet rendering ----------
  function renderCallSheet() {
    var s = cleanSheetForDisplay(currentSheet());
    var container = $('sheet');
    container.innerHTML = '';

    var titleText = s.title || 'Call Sheet';
    document.title = s.title ? s.title + ' — Call Sheet' : 'Call Sheet';

    // Header
    var dateLine = el('div', { className: 'meta-line' }, [
      el('span', { className: 'meta-label', text: 'Date' }),
      el('strong', { text: L.formatDate(s.date) || 'TBC' }),
    ]);

    var locChildren = [
      el('span', { className: 'meta-label', text: 'Location' }),
      el('span', { text: s.location || 'TBC' }),
    ];
    if (s.location) {
      locChildren.push(el('a', {
        className: 'map-link',
        href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.location),
        target: '_blank',
        rel: 'noopener',
        text: 'Maps ↗',
      }));
    }
    var locLine = el('div', { className: 'meta-line' }, locChildren);

    var head = el('header', { className: 'sheet-head' }, [
      el('div', { className: 'sheet-eyebrow', text: 'Call Sheet' }),
      el('h2', { className: 'sheet-title', text: titleText }),
      el('div', { className: 'day-strip' }, [
        el('div', { className: 'general-call-box' }, [
          el('span', { className: 'k', text: 'General Call' }),
          el('span', { className: 'v', text: L.formatTime(s.generalCall) }),
        ]),
        el('div', { className: 'day-meta' }, [dateLine, locLine]),
      ]),
    ]);
    container.appendChild(head);

    // Cast calls (sorted in time order)
    var sortedCast = L.sortByTime(s.cast, 'callTime');
    var castSec = el('section', { className: 'sheet-section' }, [
      el('h3', null, ['Cast Calls', el('span', { text: 'in time order' })]),
    ]);
    if (!sortedCast.length) {
      castSec.appendChild(el('p', { className: 'sheet-empty', text: 'No cast listed.' }));
    } else {
      var castUl = el('ul', { className: 'call-list' });
      sortedCast.forEach(function (c) {
        var mainParts = [el('span', { className: 'call-primary', text: c.name || 'Unnamed' })];
        if (c.character) {
          mainParts.push(el('span', { className: 'call-sub', text: ' — ' + c.character }));
        }
        castUl.appendChild(el('li', { className: 'call-item' }, [
          el('div', { className: 'call-time', text: L.formatTime(c.callTime) }),
          el('div', { className: 'call-main' }, mainParts),
        ]));
      });
      castSec.appendChild(castUl);
    }
    container.appendChild(castSec);

    // Scenes / schedule (sorted in time order)
    var sortedScenes = L.sortByTime(s.scenes, 'time');
    var sceneSec = el('section', { className: 'sheet-section' }, [
      el('h3', null, ['Schedule', el('span', { text: 'in time order' })]),
    ]);
    if (!sortedScenes.length) {
      sceneSec.appendChild(el('p', { className: 'sheet-empty', text: 'No scenes scheduled.' }));
    } else {
      var sceneUl = el('ul', { className: 'call-list' });
      sortedScenes.forEach(function (sc) {
        var mainParts = [];
        if (sc.number) {
          mainParts.push(el('span', { className: 'scene-badge', text: 'Sc ' + sc.number }));
        }
        mainParts.push(el('span', { text: sc.description || '—' }));
        sceneUl.appendChild(el('li', { className: 'call-item' }, [
          el('div', { className: 'call-time', text: L.formatTime(sc.time) }),
          el('div', { className: 'call-main' }, mainParts),
        ]));
      });
      sceneSec.appendChild(sceneUl);
    }
    container.appendChild(sceneSec);
  }

  // ---------- tabs & view switching ----------
  function setTab(tab) {
    activeTab = tab;
    var isEdit = tab === 'edit' && !sharedSheet;
    $('view-edit').hidden = !isEdit;
    $('view-sheet').hidden = isEdit;
    $('tabs').hidden = !!sharedSheet;
    $('shared-banner').hidden = !sharedSheet;

    Array.prototype.forEach.call($('tabs').querySelectorAll('button'), function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });

    if (!isEdit) {
      renderCallSheet();
    } else {
      $('share-box').hidden = true;
    }
  }

  // ---------- share link generation & reading ----------
  function baseUrl() {
    return window.location.href.split('#')[0];
  }

  function showShareBox(autoCopy) {
    var s = cleanSheetForDisplay(currentSheet());
    return L.encodeSheet(s).then(function (code) {
      var url = baseUrl() + '#s=' + code;
      $('share-box').hidden = false;
      $('share-url').value = url;
      $('open-url').href = url;

      var label = (s.title || 'Call Sheet') + (s.date ? ' (' + L.formatDate(s.date) + ')' : '');
      $('whatsapp-url').href = 'https://wa.me/?text=' + encodeURIComponent(label + '\n' + url);
      $('native-share').hidden = !navigator.share;

      var msg = '';
      if (window.location.protocol === 'file:') {
        msg = 'Note: you opened a local file. Deploy to GitHub Pages/Vercel so others can open the link on their phones.';
      }

      if (autoCopy && navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(url).then(function () {
          $('share-msg').textContent = (msg ? msg + ' ' : '') + 'Link copied to clipboard!';
        }).catch(function () {
          $('share-msg').textContent = msg || 'Copy the link above and send it to cast & crew.';
        });
      }
      $('share-msg').textContent = msg || 'Copy the link above and send it to cast & crew.';
    });
  }

  function checkUrlHash() {
    var hash = window.location.hash || '';
    if (hash.indexOf('#s=') !== 0) {
      sharedSheet = null;
      setTab(activeTab);
      return Promise.resolve();
    }
    var code = hash.slice(3);
    return L.decodeSheet(code).then(function (decoded) {
      if (!decoded) {
        sharedSheet = null;
        setTab('edit');
        window.alert('This call sheet link appears to be incomplete or corrupted.');
        return;
      }
      sharedSheet = decoded;
      $('share-box').hidden = true;
      setTab('sheet');
    });
  }

  // ---------- smart paste ----------
  function renderPastePreview(parsed) {
    var box = $('paste-preview');
    box.innerHTML = '';
    box.hidden = false;

    var foundBits = [];
    if (parsed.title) foundBits.push('production "' + parsed.title + '"');
    if (parsed.date) foundBits.push('date ' + parsed.date);
    if (parsed.generalCall) foundBits.push('general call ' + L.formatTime(parsed.generalCall));
    if (parsed.location) foundBits.push('location "' + parsed.location + '"');

    var total = parsed.scenes.length + parsed.cast.length + foundBits.length;
    if (!total) {
      box.appendChild(el('p', {
        text: 'Could not recognise any scenes or cast. Try lines like "12 INT. CAFE - Morning 08:30" or "Cast: Ana as Maria 07:00".',
      }));
      return;
    }

    var summary = 'Found ' + parsed.scenes.length + ' scene(s) and ' + parsed.cast.length + ' cast member(s)';
    if (foundBits.length) summary += ', plus ' + foundBits.join(', ');
    summary += '.';
    box.appendChild(el('strong', { text: summary }));

    if (parsed.scenes.length) {
      var sList = el('ul');
      parsed.scenes.forEach(function (sc) {
        var label = (sc.number ? 'Sc ' + sc.number + ': ' : '') +
          (sc.description || '—') + ' (' + L.formatTime(sc.time) + ')';
        sList.appendChild(el('li', { text: label }));
      });
      box.appendChild(sList);
    }

    if (parsed.cast.length) {
      var cList = el('ul');
      parsed.cast.forEach(function (c) {
        var label = c.name + (c.character ? ' as ' + c.character : '') + ' (' + L.formatTime(c.callTime) + ')';
        cList.appendChild(el('li', { text: label }));
      });
      box.appendChild(cList);
    }

    if (parsed.skipped.length) {
      box.appendChild(el('p', {
        className: 'hint',
        text: parsed.skipped.length + ' line(s) skipped: ' + parsed.skipped.join(' · '),
      }));
    }

    var addBtn = el('button', { type: 'button', text: 'Add to sheet' });
    addBtn.addEventListener('click', function () { applySmartPaste('add'); });

    var repBtn = el('button', { type: 'button', className: 'ghost', text: 'Replace sheet' });
    repBtn.addEventListener('click', function () { applySmartPaste('replace'); });

    box.appendChild(el('div', { className: 'preview-actions' }, [addBtn, repBtn]));
  }

  function applySmartPaste(mode) {
    if (!lastParsed) return;
    localSheet = L.applyParsed(localSheet, lastParsed, mode);
    lastParsed = null;
    persist();
    renderEditor();
    $('paste-text').value = '';
    $('paste-preview').hidden = true;
    $('smart-paste').open = false;
  }

  // ---------- event wiring ----------
  function init() {
    // Tabs
    $('tabs').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-tab]');
      if (btn) setTab(btn.getAttribute('data-tab'));
    });

    // Day fields
    ['title', 'date', 'generalCall', 'location'].forEach(function (field) {
      $('f-' + field).addEventListener('input', function (e) {
        localSheet[field] = e.target.value;
        persist();
      });
    });

    // Add rows
    $('add-scene').addEventListener('click', function () {
      var scene = { id: L.uid(), number: '', description: '', time: '' };
      localSheet.scenes.push(scene);
      persist();
      renderSceneEditor();
      var inputs = $('scene-list').querySelectorAll('.scene-row input');
      if (inputs.length >= 3) inputs[inputs.length - 3].focus();
    });

    $('add-cast').addEventListener('click', function () {
      var member = { id: L.uid(), name: '', character: '', callTime: '' };
      localSheet.cast.push(member);
      persist();
      renderCastEditor();
      var inputs = $('cast-list').querySelectorAll('.cast-row input');
      if (inputs.length >= 3) inputs[inputs.length - 3].focus();
    });

    // Smart paste
    $('paste-parse').addEventListener('click', function () {
      lastParsed = L.parseSceneList($('paste-text').value);
      renderPastePreview(lastParsed);
    });

    // Sample & clear
    $('load-sample').addEventListener('click', function () {
      localSheet = L.sampleSheet();
      persist();
      renderEditor();
    });

    $('clear-sheet').addEventListener('click', function () {
      if (!window.confirm('Clear the entire call sheet?')) return;
      localSheet = L.emptySheet();
      persist();
      renderEditor();
    });

    // Generate link (from editor) & Share (from sheet view)
    $('generate-link').addEventListener('click', function () {
      setTab('sheet');
      showShareBox(true);
    });

    $('share-btn').addEventListener('click', function () {
      if (!$('share-box').hidden) {
        $('share-box').hidden = true;
        return;
      }
      showShareBox(true);
    });

    $('copy-url').addEventListener('click', function () {
      var input = $('share-url');
      input.focus();
      input.select();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(input.value).then(function () {
          $('share-msg').textContent = 'Copied!';
        });
      } else {
        document.execCommand('copy');
        $('share-msg').textContent = 'Copied!';
      }
    });

    $('native-share').addEventListener('click', function () {
      var s = cleanSheetForDisplay(currentSheet());
      var url = $('share-url').value;
      if (navigator.share) {
        navigator.share({
          title: (s.title || 'Call Sheet'),
          text: (s.title || 'Call Sheet') + (s.date ? ' — ' + L.formatDate(s.date) : ''),
          url: url,
        }).catch(function () { /* user cancelled */ });
      }
    });

    $('print-btn').addEventListener('click', function () {
      window.print();
    });

    // Editable copy from a shared read-only link
    $('copy-to-mine').addEventListener('click', function () {
      if (!sharedSheet) return;
      localSheet = L.sanitizeSheet(sharedSheet) || L.emptySheet();
      sharedSheet = null;
      persist();
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      renderEditor();
      setTab('edit');
    });

    window.addEventListener('hashchange', checkUrlHash);

    renderEditor();
    checkUrlHash();
  }

  init();
})();

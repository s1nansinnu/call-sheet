/*
 * lib.js: pure logic for the call sheet (no DOM).
 * Works as a plain <script> in the browser (exposes window.CallSheetLib)
 * and as a CommonJS module in Node (for tests: `node --test`).
 */
(function (root) {
  'use strict';

  // ---------- ids ----------
  function uid() {
    // crypto.randomUUID is missing on non-HTTPS origins (e.g. phone on LAN IP), so fall back.
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      try { return crypto.randomUUID(); } catch (e) { /* fall through */ }
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  // ---------- time ----------
  function pad(n) { return String(n).padStart(2, '0'); }

  /** Normalise "8:30", "08.30", "0830", "6pm", "6:45 PM" -> "HH:MM" (24h). Returns null if invalid. */
  function normalizeTime(raw) {
    if (raw === null || raw === undefined) return null;
    var s = String(raw).trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return null;
    var m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?(am|pm|a|p)$/);
    if (m) {
      var h = Number(m[1]);
      var min = m[2] ? Number(m[2]) : 0;
      if (h < 1 || h > 12 || min > 59) return null;
      if (h === 12) h = 0;
      if (m[3][0] === 'p') h += 12;
      return pad(h) + ':' + pad(min);
    }
    m = s.match(/^(\d{1,2})[:.h](\d{2})$/) || s.match(/^(\d{2})(\d{2})$/);
    if (m) {
      var hh = Number(m[1]);
      var mm = Number(m[2]);
      if (hh > 23 || mm > 59) return null;
      return pad(hh) + ':' + pad(mm);
    }
    return null;
  }

  function toMinutes(t) {
    var n = normalizeTime(t);
    if (!n) return null;
    var parts = n.split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  /** "13:05" -> "1:05 PM"; invalid/empty -> "TBC" */
  function formatTime(t) {
    var n = normalizeTime(t);
    if (!n) return 'TBC';
    var parts = n.split(':').map(Number);
    var h = parts[0];
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + pad(parts[1]) + ' ' + ap;
  }

  /** Stable sort by a time field. Items without a valid time go last, original order kept on ties. */
  function sortByTime(items, key) {
    return items
      .map(function (it, i) { return { it: it, i: i, t: toMinutes(it[key]) }; })
      .sort(function (a, b) {
        if (a.t === null && b.t === null) return a.i - b.i;
        if (a.t === null) return 1;
        if (b.t === null) return -1;
        return a.t - b.t || a.i - b.i;
      })
      .map(function (x) { return x.it; });
  }

  /** "2026-12-15" -> "Tue, 15 Dec 2026" (local date, no timezone shift) */
  function formatDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    var p = iso.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  // ---------- model ----------
  function emptySheet() {
    return { title: '', date: '', location: '', generalCall: '', scenes: [], cast: [] };
  }

  function str(v, max) {
    return typeof v === 'string' ? v.slice(0, max || 200) : (typeof v === 'number' ? String(v) : '');
  }
  function isObj(o) { return !!o && typeof o === 'object'; }
  function arr(a) { return Array.isArray(a) ? a : []; }

  /** Validate untrusted data (localStorage / share links) into a clean CallSheet, or null. */
  function sanitizeSheet(x) {
    if (!isObj(x)) return null;
    return {
      title: str(x.title, 120),
      date: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : '',
      location: str(x.location, 300),
      generalCall: normalizeTime(x.generalCall) || '',
      scenes: arr(x.scenes).filter(isObj).map(function (s) {
        return {
          id: str(s.id, 60) || uid(),
          number: str(s.number, 20),
          description: str(s.description, 500),
          time: normalizeTime(s.time) || '',
        };
      }),
      cast: arr(x.cast).filter(isObj).map(function (c) {
        return {
          id: str(c.id, 60) || uid(),
          name: str(c.name, 120),
          character: str(c.character, 120),
          callTime: normalizeTime(c.callTime) || '',
        };
      }),
    };
  }

  function sampleSheet() {
    return sanitizeSheet({
      title: 'The Last Ferry',
      date: '2026-12-20',
      location: 'Fort Kochi Jetty, Kochi',
      generalCall: '06:30',
      scenes: [
        { number: '14A', description: 'EXT. JETTY - Maria waits for the last ferry (sunset)', time: '17:15' },
        { number: '12', description: 'INT. TEA STALL - Leo and Maria argue over the ticket', time: '08:00' },
        { number: '13', description: 'EXT. MARKET LANE - Leo chases the pickpocket', time: '11:30' },
      ],
      cast: [
        { name: 'Arjun Menon', character: 'Leo', callTime: '07:00' },
        { name: 'Ana Lopez', character: 'Maria', callTime: '06:45' },
        { name: 'Ravi Das', character: 'Pickpocket', callTime: '10:00' },
      ],
    });
  }

  // ---------- storage ----------
  var STORAGE_KEY = 'callsheet:v1';

  function loadSheet(storage) {
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptySheet();
      return sanitizeSheet(JSON.parse(raw)) || emptySheet();
    } catch (e) {
      return emptySheet();
    }
  }

  function saveSheet(sheet, storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(sheet));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------- share links ----------
  // The whole sheet lives in the URL hash: #s=<prefix><base64url>
  //   prefix "z" = deflate-compressed JSON (CompressionStream), "j" = plain JSON (fallback)
  function toB64Url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromB64Url(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pipeThrough(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream))
      .arrayBuffer()
      .then(function (buf) { return new Uint8Array(buf); });
  }

  // Compact array form keeps links short (no ids, short keys).
  function packSheet(s) {
    return {
      v: 1, t: s.title, d: s.date, l: s.location, g: s.generalCall,
      s: s.scenes.map(function (x) { return [x.number, x.description, x.time]; }),
      c: s.cast.map(function (x) { return [x.name, x.character, x.callTime]; }),
    };
  }

  function unpackSheet(p) {
    if (!isObj(p) || p.v !== 1) return null;
    return sanitizeSheet({
      title: p.t, date: p.d, location: p.l, generalCall: p.g,
      scenes: arr(p.s).map(function (a) {
        return Array.isArray(a) ? { number: a[0], description: a[1], time: a[2] } : null;
      }),
      cast: arr(p.c).map(function (a) {
        return Array.isArray(a) ? { name: a[0], character: a[1], callTime: a[2] } : null;
      }),
    });
  }

  var hasCompression = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

  /** CallSheet -> URL-safe string (Promise). */
  function encodeSheet(sheet) {
    var bytes = new TextEncoder().encode(JSON.stringify(packSheet(sheet)));
    if (!hasCompression) return Promise.resolve('j' + toB64Url(bytes));
    return pipeThrough(bytes, new CompressionStream('deflate')).then(function (z) {
      return 'z' + toB64Url(z);
    });
  }

  /** URL-safe string -> CallSheet | null (Promise). Never throws. */
  function decodeSheet(code) {
    return Promise.resolve()
      .then(function () {
        if (typeof code !== 'string' || code.length < 2) return null;
        var kind = code[0];
        var bytes = fromB64Url(code.slice(1));
        if (kind === 'j') return bytes;
        if (kind === 'z' && hasCompression) return pipeThrough(bytes, new DecompressionStream('deflate'));
        return null;
      })
      .then(function (bytes) {
        if (!bytes) return null;
        return unpackSheet(JSON.parse(new TextDecoder().decode(bytes)));
      })
      .catch(function () { return null; });
  }

  // ---------- smart paste (rule-based parser) ----------
  var TIME_RE = /\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b|\b\d{1,2}[:.]\d{2}\b|\b(?:[01]\d|2[0-3])[0-5]\d\b/gi;
  var SCENE_NUM_RE = /^(?:sc(?:ene)?\.?\s*#?\s*)?(\d{1,4}[a-z]{0,2})(?=$|[\s.:)\-–—|,])[\s.:)\-–—|,]*/i;

  /** Take the LAST time-looking token out of a string. */
  function extractTime(s) {
    var last = null;
    var m;
    TIME_RE.lastIndex = 0;
    while ((m = TIME_RE.exec(s)) !== null) last = { text: m[0], index: m.index };
    if (!last) return { time: '', rest: s };
    var t = normalizeTime(last.text);
    if (!t) return { time: '', rest: s };
    return { time: t, rest: s.slice(0, last.index) + ' ' + s.slice(last.index + last.text.length) };
  }

  function cleanSep(s) {
    return s
      .replace(/\s{2,}/g, ' ')
      .replace(/^[\s\-–—:|,;@]+/, '')
      .replace(/[\s\-–—:|,;@]+$/, '')
      .replace(/\(\s*\)/g, '')
      .trim();
  }

  function parseDateText(s) {
    s = s.trim();
    var iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    var d = iso ? new Date(+iso[1], +iso[2] - 1, +iso[3]) : new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseCastLine(body) {
    var tt = extractTime(body);
    var rest = cleanSep(tt.rest);
    var name = '';
    var character = '';
    var m;
    if ((m = rest.match(/^(.*?)\s+as\s+(.+)$/i))) {
      name = m[1]; character = m[2];
    } else if ((m = rest.match(/^(.*?)\s*\((.+)\)\s*$/))) {
      name = m[1]; character = m[2];
    } else {
      var parts = rest.split(/\s+[-–—|]\s+|\s*,\s*|\s*\/\s*/);
      name = parts[0] || '';
      character = parts.slice(1).join(' ');
    }
    name = cleanSep(name);
    character = cleanSep(character);
    if (!name) return null;
    return { id: uid(), name: name, character: character, callTime: tt.time };
  }

  function parseSceneLine(line, inSceneSection) {
    var num = '';
    var body = line;
    var m = line.match(SCENE_NUM_RE);
    if (m) { num = m[1].toUpperCase(); body = line.slice(m[0].length); }
    var tt = extractTime(body);
    var description = cleanSep(tt.rest);
    if (!num && !tt.time && !inSceneSection) return null;
    if (!num && !description) return null;
    return { id: uid(), number: num, description: description, time: tt.time };
  }

  /**
   * Turn free text into scenes + cast (+ optional day fields).
   * Understands lines like:
   *   Sc 12 - INT. KITCHEN - Maria confronts Leo - 08:30
   *   14A EXT. ROOFTOP sunset kiss 6:45pm
   *   Cast: Ana Lopez as Maria 07:00
   *   General call: 6:30am / Location: Fort Kochi / Date: 2026-12-20
   */
  function parseSceneList(text) {
    var out = { scenes: [], cast: [], skipped: [], generalCall: '', location: '', date: '', title: '' };
    var section = null;
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/^\s*(?:[•*·]|[-–—](?=\s))\s*/, '').trim();
      if (!line) return;
      var m;

      if (/^(?:scenes?|schedule|shooting schedule)\s*:?\s*$/i.test(line)) { section = 'scenes'; return; }
      if (/^(?:cast|talent|actors?)\s*:?\s*$/i.test(line)) { section = 'cast'; return; }

      if ((m = line.match(/^(?:(?:general|crew|unit)\s+)?call(?:\s+time)?\b\s*[:\-–]?\s*(.+)$/i))) {
        var gc = normalizeTime(m[1]) || extractTime(m[1]).time;
        if (gc) { out.generalCall = gc; return; }
      }
      if ((m = line.match(/^(?:location|loc|set|address)\s*[:\-–]\s*(.+)$/i))) { out.location = m[1].trim(); return; }
      if ((m = line.match(/^(?:date|shoot date|day)\s*[:\-–]\s*(.+)$/i))) {
        var d = parseDateText(m[1]);
        if (d) { out.date = d; return; }
      }
      if ((m = line.match(/^(?:title|production|project)\s*[:\-–]\s*(.+)$/i))) { out.title = m[1].trim(); return; }

      var castPrefix = line.match(/^(?:cast|actor|talent)\s*[:\-–]\s*/i);
      var startsWithScene = SCENE_NUM_RE.test(line);
      var looksLikeCast = castPrefix || section === 'cast' ||
        (!startsWithScene && /\s+as\s+/i.test(line)) ||
        (!startsWithScene && /^[^\d()]+\([^()]+\)/.test(line)); // "Name (Character) 7am"

      var item = looksLikeCast
        ? parseCastLine(castPrefix ? line.slice(castPrefix[0].length) : line)
        : parseSceneLine(line, section === 'scenes');

      if (!item) out.skipped.push(raw.trim());
      else if (looksLikeCast) out.cast.push(item);
      else out.scenes.push(item);
    });
    return out;
  }

  /** Merge a parse result into a sheet. mode: "add" (append, fill empty day fields) or "replace". */
  function applyParsed(sheet, parsed, mode) {
    var replace = mode === 'replace';
    function pick(oldV, newV) { return newV ? (replace || !oldV ? newV : oldV) : oldV; }
    return {
      title: pick(sheet.title, parsed.title),
      date: pick(sheet.date, parsed.date),
      location: pick(sheet.location, parsed.location),
      generalCall: pick(sheet.generalCall, parsed.generalCall),
      scenes: replace ? parsed.scenes.slice() : sheet.scenes.concat(parsed.scenes),
      cast: replace ? parsed.cast.slice() : sheet.cast.concat(parsed.cast),
    };
  }

  var api = {
    uid: uid,
    normalizeTime: normalizeTime,
    toMinutes: toMinutes,
    formatTime: formatTime,
    formatDate: formatDate,
    sortByTime: sortByTime,
    emptySheet: emptySheet,
    sampleSheet: sampleSheet,
    sanitizeSheet: sanitizeSheet,
    STORAGE_KEY: STORAGE_KEY,
    loadSheet: loadSheet,
    saveSheet: saveSheet,
    encodeSheet: encodeSheet,
    decodeSheet: decodeSheet,
    parseSceneList: parseSceneList,
    applyParsed: applyParsed,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CallSheetLib = api;
})(typeof window !== 'undefined' ? window : globalThis);

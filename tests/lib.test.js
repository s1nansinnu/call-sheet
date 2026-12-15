// Run with: node --test   (Node 18+; no dependencies)
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib.js');

test('normalizeTime handles common formats', () => {
  assert.equal(L.normalizeTime('8:30'), '08:30');
  assert.equal(L.normalizeTime('08.30'), '08:30');
  assert.equal(L.normalizeTime('0830'), '08:30');
  assert.equal(L.normalizeTime('6pm'), '18:00');
  assert.equal(L.normalizeTime('6:45 PM'), '18:45');
  assert.equal(L.normalizeTime('12am'), '00:00');
  assert.equal(L.normalizeTime('12:15pm'), '12:15');
  assert.equal(L.normalizeTime('25:00'), null);
  assert.equal(L.normalizeTime(''), null);
});

test('formatTime gives friendly 12h times', () => {
  assert.equal(L.formatTime('13:05'), '1:05 PM');
  assert.equal(L.formatTime('00:30'), '12:30 AM');
  assert.equal(L.formatTime(''), 'TBC');
});

test('sortByTime orders by time, untimed last, stable on ties', () => {
  const items = [
    { n: 'c', t: '' },
    { n: 'a', t: '18:00' },
    { n: 'b', t: '07:00' },
    { n: 'b2', t: '07:00' },
  ];
  assert.deepEqual(L.sortByTime(items, 't').map((x) => x.n), ['b', 'b2', 'a', 'c']);
});

test('share link round-trips a sheet', async () => {
  const sheet = L.sampleSheet();
  const code = await L.encodeSheet(sheet);
  assert.match(code, /^[zj][A-Za-z0-9_-]+$/);
  const back = await L.decodeSheet(code);
  assert.equal(back.title, sheet.title);
  assert.equal(back.location, sheet.location);
  assert.equal(back.generalCall, '06:30');
  assert.deepEqual(back.scenes.map((s) => s.number), sheet.scenes.map((s) => s.number));
  assert.deepEqual(back.cast.map((c) => c.name), sheet.cast.map((c) => c.name));
});

test('share link survives non-ASCII text', async () => {
  const sheet = { ...L.emptySheet(), title: 'Café — കൊച്ചി 🎬' };
  const back = await L.decodeSheet(await L.encodeSheet(sheet));
  assert.equal(back.title, 'Café — കൊച്ചി 🎬');
});

test('decodeSheet returns null for garbage', async () => {
  assert.equal(await L.decodeSheet('zNOT_VALID'), null);
  assert.equal(await L.decodeSheet(''), null);
  assert.equal(await L.decodeSheet('x123'), null);
});

test('storage falls back to an empty sheet on bad data', () => {
  const store = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
  assert.deepEqual(L.loadSheet(store), L.emptySheet());
  store.data[L.STORAGE_KEY] = '{not json';
  assert.deepEqual(L.loadSheet(store), L.emptySheet());
  const s = L.sampleSheet();
  assert.equal(L.saveSheet(s, store), true);
  assert.deepEqual(L.loadSheet(store), s);
});

test('parser reads scenes, cast and day info from plain text', () => {
  const text = `
    Date: 2026-12-20
    Location: Fort Kochi Jetty
    General call 6:30am
    Sc 12 - INT. KITCHEN - Maria confronts Leo - 08:30
    14A EXT. ROOFTOP sunset kiss 6:45pm
    Cast: Ana Lopez as Maria 07:00
    Arjun Menon (Leo) 7:15am
    hello world
  `;
  const r = L.parseSceneList(text);
  assert.equal(r.date, '2026-12-20');
  assert.equal(r.location, 'Fort Kochi Jetty');
  assert.equal(r.generalCall, '06:30');

  assert.equal(r.scenes.length, 2);
  assert.deepEqual(
    r.scenes.map(({ number, description, time }) => ({ number, description, time })),
    [
      { number: '12', description: 'INT. KITCHEN - Maria confronts Leo', time: '08:30' },
      { number: '14A', description: 'EXT. ROOFTOP sunset kiss', time: '18:45' },
    ],
  );

  assert.deepEqual(
    r.cast.map(({ name, character, callTime }) => ({ name, character, callTime })),
    [
      { name: 'Ana Lopez', character: 'Maria', callTime: '07:00' },
      { name: 'Arjun Menon', character: 'Leo', callTime: '07:15' },
    ],
  );
  assert.deepEqual(r.skipped, ['hello world']);
});

test('parser uses section headers', () => {
  const r = L.parseSceneList('SCENES\n5 Opening shot 9:00\nLunch 13:00\nCAST\nPriya Nair - Doctor - 8am');
  assert.equal(r.scenes.length, 2);
  assert.equal(r.scenes[1].description, 'Lunch');
  assert.equal(r.cast[0].character, 'Doctor');
  assert.equal(r.cast[0].callTime, '08:00');
});

test('applyParsed add vs replace', () => {
  const base = L.sampleSheet();
  const parsed = L.parseSceneList('Location: Studio 4\n99 New scene 10:00');
  const added = L.applyParsed(base, parsed, 'add');
  assert.equal(added.location, base.location); // keeps existing in add mode
  assert.equal(added.scenes.length, base.scenes.length + 1);
  const replaced = L.applyParsed(base, parsed, 'replace');
  assert.equal(replaced.location, 'Studio 4');
  assert.equal(replaced.scenes.length, 1);
  assert.equal(replaced.cast.length, 0);
});

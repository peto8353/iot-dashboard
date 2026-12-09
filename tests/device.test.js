/**
 * Automatizované testy logiky zariadenia (data/js/device.js).
 *
 * Spustenie:  node --test tests/device.test.js   alebo   make test
 *
 * Používa sa vstavaný testovací modul Node.js (node:test),
 * takže netreba inštalovať žiadne ďalšie balíčky.
 * Testy nepotrebujú prehliadač ani fyzickú dosku ESP8266.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const SmartHome = require(path.join(__dirname, '..', 'data', 'js', 'device.js'));

/** Generátor "náhody", ktorý vždy vráti 0.5 => šum je nulový. */
const noNoise = () => 0.5;

/* ---------- Ovládanie zariadení ---------- */

test('zapnutie a vypnutie zariadenia zmení jeho stav', () => {
  let state = SmartHome.createInitialState();
  assert.equal(state.devices.light, false);

  state = SmartHome.setDevice(state, 'light', true);
  assert.equal(state.devices.light, true);

  state = SmartHome.toggleDevice(state, 'light');
  assert.equal(state.devices.light, false);
});

test('zmena stavu nemení pôvodný objekt (nemennosť)', () => {
  const original = SmartHome.createInitialState();
  const changed = SmartHome.setDevice(original, 'heating', true);

  assert.equal(original.devices.heating, false);
  assert.equal(changed.devices.heating, true);
});

test('neznáme zariadenie alebo neplatný stav vyhodí chybu', () => {
  const state = SmartHome.createInitialState();
  assert.throws(() => SmartHome.setDevice(state, 'toaster', true), /Neznáme zariadenie/);
  assert.throws(() => SmartHome.setDevice(state, 'light', 'yes'), /true alebo false/);
});

test('zapnuté kúrenie zvýši spotrebu energie', () => {
  const off = SmartHome.createInitialState();
  const on = SmartHome.setDevice(off, 'heating', true);
  assert.ok(on.sensors.power > off.sensors.power + 1000);
});

/* ---------- Nastavenie hodnôt a neplatné vstupy ---------- */

test('nastavenie cieľovej teploty v povolenom rozsahu', () => {
  const state = SmartHome.setSetting(SmartHome.createInitialState(), 'targetTemperature', 24);
  assert.equal(state.settings.targetTemperature, 24);
});

test('desatinná čiarka sa akceptuje a hodnota sa zaokrúhli na krok 0.5', () => {
  const state = SmartHome.setSetting(SmartHome.createInitialState(), 'targetTemperature', '22,3');
  assert.equal(state.settings.targetTemperature, 22.5);
});

test('neplatný text sa odmietne', () => {
  const result = SmartHome.validateSetting('targetTemperature', 'abc');
  assert.equal(result.valid, false);
  assert.match(result.error, /platné číslo/);

  assert.equal(SmartHome.validateSetting('targetTemperature', '').valid, false);
  assert.equal(SmartHome.validateSetting('targetTemperature', null).valid, false);
});

test('hodnoty mimo povoleného rozsahu sa odmietnu', () => {
  const state = SmartHome.createInitialState();
  assert.throws(() => SmartHome.setSetting(state, 'targetTemperature', 40), /rozsahu 16 – 28/);
  assert.throws(() => SmartHome.setSetting(state, 'targetTemperature', 15.5), /rozsahu/);
  assert.throws(() => SmartHome.setSetting(state, 'brightness', 101), /rozsahu 0 – 100/);
  assert.throws(() => SmartHome.setSetting(state, 'brightness', -5), /rozsahu/);
});

test('hraničné hodnoty rozsahu sú povolené', () => {
  assert.equal(SmartHome.validateSetting('targetTemperature', 16).valid, true);
  assert.equal(SmartHome.validateSetting('targetTemperature', 28).valid, true);
  assert.equal(SmartHome.validateSetting('brightness', 0).valid, true);
  assert.equal(SmartHome.validateSetting('brightness', 100).valid, true);
});

/* ---------- Simulácia senzorov ---------- */

test('kúrenie zvyšuje teplotu, kým nedosiahne cieľovú hodnotu', () => {
  let state = SmartHome.createInitialState();
  state = SmartHome.setDevice(state, 'heating', true);
  const start = state.sensors.temperature;

  state = SmartHome.simulateStep(state, noNoise);
  assert.ok(state.sensors.temperature > start);
});

test('ventilácia znižuje koncentráciu CO2', () => {
  let state = SmartHome.setDevice(SmartHome.createInitialState(), 'ventilation', true);
  const start = state.sensors.co2;

  for (let i = 0; i < 5; i++) {
    state = SmartHome.simulateStep(state, noNoise);
  }
  assert.ok(state.sensors.co2 < start);
});

test('simulácia nikdy neprekročí fyzikálne rozsahy senzorov', () => {
  let state = SmartHome.createInitialState();
  const alwaysMax = () => 1; // najväčší možný šum
  for (let i = 0; i < 1000; i++) {
    state = SmartHome.simulateStep(state, alwaysMax);
  }
  for (const [name, range] of Object.entries(SmartHome.SENSOR_RANGES)) {
    const value = state.sensors[name];
    assert.ok(value >= range.min && value <= range.max, `${name} = ${value}`);
  }
});

test('vyhodnotenie hodnôt senzorov (ok / warn / alert)', () => {
  assert.equal(SmartHome.evaluateSensor('co2', 600).level, 'ok');
  assert.equal(SmartHome.evaluateSensor('co2', 1200).level, 'warn');
  assert.equal(SmartHome.evaluateSensor('co2', 1800).level, 'alert');
  assert.equal(SmartHome.evaluateSensor('temperature', NaN).level, 'alert');
});

/* ---------- Nedostupnosť zariadenia ---------- */

test('offline zariadenie neprijíma príkazy a neposiela nové údaje', () => {
  const offline = SmartHome.setOnline(SmartHome.createInitialState(), false);

  assert.throws(() => SmartHome.setDevice(offline, 'light', true), /nedostupné/);
  assert.throws(() => SmartHome.setSetting(offline, 'brightness', 50), /nedostupné/);

  const after = SmartHome.simulateStep(offline, noNoise);
  assert.deepEqual(after.sensors, offline.sensors);
});

/* ---------- JSON ---------- */

test('stav sa dá previesť do JSON a späť bez straty údajov', () => {
  const state = SmartHome.setDevice(SmartHome.createInitialState(), 'light', true);
  const restored = SmartHome.fromJSON(SmartHome.toJSON(state));
  assert.deepEqual(restored, state);
});

test('neplatný alebo neúplný JSON sa odmietne', () => {
  assert.throws(() => SmartHome.fromJSON('{ toto nie je json'), /Neplatný formát JSON/);
  assert.throws(() => SmartHome.fromJSON('[]'), /objekt/);
  assert.throws(() => SmartHome.fromJSON('{"online": true}'), /sensors/);

  const bad = SmartHome.createInitialState();
  bad.settings.targetTemperature = 99;
  assert.throws(() => SmartHome.fromJSON(JSON.stringify(bad)), /targetTemperature/);
});

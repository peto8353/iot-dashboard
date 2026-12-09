/**
 * device.js – logika simulovaného IoT zariadenia (inteligentná domácnosť).
 *
 * Tento súbor NEPRACUJE s HTML (DOM). Obsahuje iba "čistú" logiku:
 *   - stav zariadenia vo formáte JSON,
 *   - zapínanie a vypínanie zariadení,
 *   - nastavenie číselných hodnôt a kontrolu neplatných vstupov,
 *   - simuláciu zmeny hodnôt senzorov,
 *   - vyhodnotenie nameraných hodnôt.
 *
 * Vďaka tomu sa dá rovnaký kód použiť v prehliadači (app.js)
 * aj v automatizovaných testoch v Node.js (tests/).
 *
 * Funkcie nemenia pôvodný stav – vždy vrátia novú kópiu stavu.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api; // Node.js (testy)
  } else {
    root.SmartHome = api; // prehliadač: window.SmartHome
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------
   * Konštanty
   * ------------------------------------------------------------------ */

  /** Zariadenia, ktoré sa dajú zapnúť a vypnúť. */
  const DEVICES = ['light', 'heating', 'ventilation'];

  /** Povolené rozsahy nastaviteľných hodnôt. */
  const LIMITS = Object.freeze({
    targetTemperature: { min: 16, max: 28, step: 0.5 },
    brightness: { min: 0, max: 100, step: 5 }
  });

  /** Fyzikálne rozsahy senzorov (simulácia ich neprekročí). */
  const SENSOR_RANGES = Object.freeze({
    temperature: { min: 10, max: 35 },
    humidity: { min: 20, max: 90 },
    co2: { min: 400, max: 2500 },
    power: { min: 0, max: 3000 }
  });

  /** Spotreba jednotlivých zariadení vo wattoch. */
  const POWER = Object.freeze({
    base: 80, // chladnička, router, ESP8266...
    light: 60, // pri 100 % jase
    heating: 1500,
    ventilation: 45
  });

  /* ------------------------------------------------------------------
   * Pomocné funkcie
   * ------------------------------------------------------------------ */

  /** Obmedzí hodnotu do intervalu <min, max>. */
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** Zaokrúhli číslo na zadaný počet desatinných miest. */
  function round(value, decimals) {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  /** Vytvorí hlbokú kópiu stavu (stav obsahuje iba JSON údaje). */
  function clone(state) {
    return JSON.parse(JSON.stringify(state));
  }

  /** Vráti kópiu stavu s aktualizovaným časom poslednej zmeny. */
  function touch(state, now) {
    state.updatedAt = new Date(now === undefined ? Date.now() : now).toISOString();
    return state;
  }

  /**
   * Prevedie vstup na číslo. Akceptuje aj desatinnú čiarku ("21,5").
   * Pri neplatnom vstupe vráti NaN.
   */
  function parseNumber(input) {
    if (typeof input === 'number') {
      return input;
    }
    if (typeof input !== 'string') {
      return NaN;
    }
    const text = input.trim().replace(',', '.');
    // Povolený je iba zápis čísla, napr. "21", "-3", "21.5"
    if (!/^-?\d+(\.\d+)?$/.test(text)) {
      return NaN;
    }
    return Number(text);
  }

  /* ------------------------------------------------------------------
   * Stav zariadenia
   * ------------------------------------------------------------------ */

  /** Vytvorí počiatočný stav zariadenia. */
  function createInitialState(now) {
    return touch(
      {
        deviceId: 'esp8266-smart-home',
        online: true,
        sensors: {
          temperature: 20.5, // °C
          humidity: 45, // %
          co2: 650, // ppm
          power: POWER.base // W
        },
        devices: {
          light: false,
          heating: false,
          ventilation: false
        },
        settings: {
          targetTemperature: 21, // °C
          brightness: 70 // %
        }
      },
      now
    );
  }

  /** Vyhodí chybu, ak zariadenie nie je dostupné. */
  function assertOnline(state) {
    if (!state.online) {
      throw new Error('Zariadenie je nedostupné (offline).');
    }
  }

  /**
   * Zapne alebo vypne zariadenie.
   * @param {object} state  aktuálny stav
   * @param {string} name   'light' | 'heating' | 'ventilation'
   * @param {boolean} on    true = zapnúť, false = vypnúť
   */
  function setDevice(state, name, on) {
    assertOnline(state);
    if (!DEVICES.includes(name)) {
      throw new Error('Neznáme zariadenie: ' + name);
    }
    if (typeof on !== 'boolean') {
      throw new Error('Stav zariadenia musí byť true alebo false.');
    }
    const next = clone(state);
    next.devices[name] = on;
    next.sensors.power = computePower(next);
    return touch(next);
  }

  /** Prepne zariadenie do opačného stavu. */
  function toggleDevice(state, name) {
    if (!DEVICES.includes(name)) {
      throw new Error('Neznáme zariadenie: ' + name);
    }
    return setDevice(state, name, !state.devices[name]);
  }

  /** Nastaví dostupnosť zariadenia (simulácia výpadku). */
  function setOnline(state, online) {
    const next = clone(state);
    next.online = Boolean(online);
    return touch(next);
  }

  /* ------------------------------------------------------------------
   * Validácia a nastavenie číselných hodnôt
   * ------------------------------------------------------------------ */

  /**
   * Skontroluje číselnú hodnotu podľa limitov v LIMITS.
   * @returns {{valid: boolean, value: number|null, error: string|null}}
   */
  function validateSetting(name, input) {
    const limit = LIMITS[name];
    if (!limit) {
      return { valid: false, value: null, error: 'Neznáme nastavenie: ' + name };
    }

    const value = parseNumber(input);
    if (Number.isNaN(value) || !Number.isFinite(value)) {
      return { valid: false, value: null, error: 'Zadajte platné číslo.' };
    }
    if (value < limit.min || value > limit.max) {
      return {
        valid: false,
        value: null,
        error: 'Hodnota musí byť v rozsahu ' + limit.min + ' – ' + limit.max + '.'
      };
    }

    // Zaokrúhlenie na povolený krok (napr. 21.3 -> 21.5)
    const stepped = Math.round(value / limit.step) * limit.step;
    return { valid: true, value: round(stepped, 1), error: null };
  }

  /** Nastaví číselnú hodnotu. Pri neplatnom vstupe vyhodí chybu. */
  function setSetting(state, name, input) {
    assertOnline(state);
    const result = validateSetting(name, input);
    if (!result.valid) {
      throw new Error(result.error);
    }
    const next = clone(state);
    next.settings[name] = result.value;
    next.sensors.power = computePower(next);
    return touch(next);
  }

  /* ------------------------------------------------------------------
   * Simulácia senzorov
   * ------------------------------------------------------------------ */

  /** Vypočíta aktuálnu spotrebu podľa zapnutých zariadení. */
  function computePower(state) {
    let watts = POWER.base;
    if (state.devices.light) {
      watts += POWER.light * (state.settings.brightness / 100);
    }
    if (state.devices.heating) {
      watts += POWER.heating;
    }
    if (state.devices.ventilation) {
      watts += POWER.ventilation;
    }
    return Math.round(watts);
  }

  /**
   * Jeden krok simulácie – zmení hodnoty senzorov.
   * Hodnoty reagujú na zapnuté zariadenia a obsahujú náhodný šum.
   *
   * @param {object}   state   aktuálny stav
   * @param {function} random  generátor náhodných čísel 0..1
   *                           (v testoch ho nahradíme konštantou)
   */
  function simulateStep(state, random) {
    const rnd = typeof random === 'function' ? random : Math.random;
    // Ak je zariadenie offline, nové údaje neprichádzajú
    if (!state.online) {
      return clone(state);
    }

    const next = clone(state);
    const s = next.sensors;
    const d = next.devices;
    const noise = function (size) {
      return (rnd() - 0.5) * 2 * size; // náhodné číslo v intervale <-size, size>
    };

    // Teplota: kúrenie ohrieva k cieľovej teplote, inak sa izba pomaly ochladzuje
    if (d.heating && s.temperature < next.settings.targetTemperature) {
      s.temperature += 0.3;
    } else if (!d.heating) {
      s.temperature -= 0.05;
    }
    s.temperature += noise(0.1);

    // Vlhkosť: ventilácia ju znižuje, inak mierne kolíše
    s.humidity += (d.ventilation ? -0.8 : 0.1) + noise(0.5);

    // CO2: ventilácia ho rýchlo znižuje, v uzavretej miestnosti stúpa
    s.co2 += (d.ventilation ? -40 : 8) + noise(10);

    // Spotreba: podľa zapnutých zariadení + malý šum
    s.power = computePower(next) + noise(5);

    // Obmedzenie na fyzikálne rozsahy a zaokrúhlenie
    s.temperature = round(clamp(s.temperature, SENSOR_RANGES.temperature.min, SENSOR_RANGES.temperature.max), 1);
    s.humidity = round(clamp(s.humidity, SENSOR_RANGES.humidity.min, SENSOR_RANGES.humidity.max), 0);
    s.co2 = Math.round(clamp(s.co2, SENSOR_RANGES.co2.min, SENSOR_RANGES.co2.max));
    s.power = Math.round(clamp(s.power, SENSOR_RANGES.power.min, SENSOR_RANGES.power.max));

    return touch(next);
  }

  /* ------------------------------------------------------------------
   * Vyhodnotenie hodnôt senzorov
   * ------------------------------------------------------------------ */

  /**
   * Vyhodnotí hodnotu senzora.
   * @returns {{level: 'ok'|'warn'|'alert', message: string}}
   */
  function evaluateSensor(name, value) {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      return { level: 'alert', message: 'Neplatný údaj zo senzora' };
    }
    switch (name) {
      case 'temperature':
        if (value < 17) return { level: 'alert', message: 'Príliš chladno' };
        if (value > 26) return { level: 'alert', message: 'Príliš teplo' };
        if (value < 19 || value > 24) return { level: 'warn', message: 'Mimo komfortnej zóny' };
        return { level: 'ok', message: 'Príjemná teplota' };
      case 'humidity':
        if (value < 30 || value > 70) return { level: 'alert', message: 'Nevhodná vlhkosť' };
        if (value < 40 || value > 60) return { level: 'warn', message: 'Mierne mimo optima' };
        return { level: 'ok', message: 'Optimálna vlhkosť' };
      case 'co2':
        if (value > 1400) return { level: 'alert', message: 'Vyvetrajte!' };
        if (value > 1000) return { level: 'warn', message: 'Zvýšená koncentrácia' };
        return { level: 'ok', message: 'Čistý vzduch' };
      case 'power':
        if (value > 2000) return { level: 'alert', message: 'Vysoká spotreba' };
        if (value > 1000) return { level: 'warn', message: 'Zvýšená spotreba' };
        return { level: 'ok', message: 'Bežná spotreba' };
      default:
        return { level: 'warn', message: 'Neznámy senzor' };
    }
  }

  /* ------------------------------------------------------------------
   * JSON – export a import stavu
   * ------------------------------------------------------------------ */

  /** Prevedie stav na formátovaný JSON text. */
  function toJSON(state) {
    return JSON.stringify(state, null, 2);
  }

  /**
   * Načíta stav z JSON textu (napr. odpoveď z ESP8266 /api/state).
   * Overí štruktúru a typy hodnôt; pri chybe vyhodí výnimku.
   */
  function fromJSON(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error('Neplatný formát JSON.');
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('JSON musí obsahovať objekt so stavom zariadenia.');
    }
    if (typeof data.online !== 'boolean') {
      throw new Error('Chýba alebo je neplatná položka "online".');
    }
    ['sensors', 'devices', 'settings'].forEach(function (key) {
      if (!data[key] || typeof data[key] !== 'object') {
        throw new Error('Chýba časť "' + key + '".');
      }
    });
    Object.keys(SENSOR_RANGES).forEach(function (key) {
      if (typeof data.sensors[key] !== 'number' || Number.isNaN(data.sensors[key])) {
        throw new Error('Neplatná hodnota senzora "' + key + '".');
      }
    });
    DEVICES.forEach(function (key) {
      if (typeof data.devices[key] !== 'boolean') {
        throw new Error('Neplatný stav zariadenia "' + key + '".');
      }
    });
    Object.keys(LIMITS).forEach(function (key) {
      if (!validateSetting(key, data.settings[key]).valid) {
        throw new Error('Neplatné nastavenie "' + key + '".');
      }
    });

    return data;
  }

  /* ------------------------------------------------------------------
   * Verejné rozhranie modulu
   * ------------------------------------------------------------------ */
  return {
    DEVICES: DEVICES,
    LIMITS: LIMITS,
    SENSOR_RANGES: SENSOR_RANGES,
    parseNumber: parseNumber,
    createInitialState: createInitialState,
    setDevice: setDevice,
    toggleDevice: toggleDevice,
    setOnline: setOnline,
    validateSetting: validateSetting,
    setSetting: setSetting,
    computePower: computePower,
    simulateStep: simulateStep,
    evaluateSensor: evaluateSensor,
    toJSON: toJSON,
    fromJSON: fromJSON
  };
});

/**
 * app.js – prepojenie logiky zariadenia (device.js) s webovým rozhraním.
 *
 * Úlohy tohto súboru:
 *   1. uchovávať aktuálny stav zariadenia,
 *   2. reagovať na akcie používateľa (prepínače, posuvníky, formulár),
 *   3. pravidelne spúšťať simuláciu senzorov,
 *   4. vykresliť stav do HTML bez opätovného načítania stránky.
 *
 * Neskôr na ESP8266: namiesto simulateStep() sa stav bude načítavať
 * cez fetch('/api/state') a zmeny posielať cez POST na '/api/...'.
 */
(function () {
  'use strict';

  const SmartHome = window.SmartHome;

  /** Ako často sa aktualizujú hodnoty senzorov (ms). */
  const UPDATE_INTERVAL = 2000;

  /** Slovenské názvy stavov zariadení. */
  const STATE_LABELS = { true: 'Zapnuté', false: 'Vypnuté' };

  /** Aktuálny stav zariadenia (jediný zdroj pravdy pre rozhranie). */
  let state = SmartHome.createInitialState();

  /* ------------------------------------------------------------------
   * Odkazy na HTML prvky
   * ------------------------------------------------------------------ */
  const $ = function (id) {
    return document.getElementById(id);
  };

  const el = {
    connectionStatus: $('connection-status'),
    connectionToggle: $('connection-toggle'),
    settingsForm: $('settings-form'),
    targetRange: $('target-temperature'),
    targetInput: $('target-temperature-input'),
    targetOutput: $('target-temperature-output'),
    targetError: $('target-temperature-error'),
    brightnessRange: $('brightness'),
    brightnessOutput: $('brightness-output'),
    json: $('state-json'),
    lastUpdate: $('last-update')
  };

  /* ------------------------------------------------------------------
   * Vykreslenie stavu do HTML
   * ------------------------------------------------------------------ */

  /** Zobrazí hodnoty senzorov a ich vyhodnotenie. */
  function renderSensors() {
    Object.keys(state.sensors).forEach(function (name) {
      const value = state.sensors[name];
      const card = document.querySelector('[data-sensor="' + name + '"]');
      const result = SmartHome.evaluateSensor(name, value);

      $('value-' + name).textContent = name === 'temperature' ? value.toFixed(1) : String(value);
      $('hint-' + name).textContent = state.online ? result.message : 'Údaje nie sú dostupné';

      card.classList.remove('sensor--ok', 'sensor--warn', 'sensor--alert');
      if (state.online) {
        card.classList.add('sensor--' + result.level);
      }
    });
  }

  /** Zobrazí stav zariadení (prepínače, text, zvýraznenie). */
  function renderDevices() {
    SmartHome.DEVICES.forEach(function (name) {
      const on = state.devices[name];
      const toggle = $('toggle-' + name);

      toggle.checked = on;
      toggle.disabled = !state.online;
      $('state-' + name).textContent = STATE_LABELS[on];
      toggle.closest('.device').classList.toggle('device--on', on);
    });
  }

  /** Zobrazí aktuálne nastavenia (posuvníky a ich hodnoty). */
  function renderSettings() {
    const target = state.settings.targetTemperature;
    const brightness = state.settings.brightness;

    el.targetRange.value = target;
    el.targetOutput.textContent = target.toFixed(1);
    el.brightnessRange.value = brightness;
    el.brightnessOutput.textContent = brightness;

    // Ovládacie prvky sú pri výpadku zablokované
    el.settingsForm.querySelectorAll('input, button').forEach(function (input) {
      input.disabled = !state.online;
    });
  }

  /** Zobrazí stav pripojenia. */
  function renderConnection() {
    el.connectionStatus.textContent = state.online ? 'Online' : 'Offline';
    el.connectionStatus.classList.toggle('status--online', state.online);
    el.connectionStatus.classList.toggle('status--offline', !state.online);
    el.connectionToggle.textContent = state.online ? 'Simulovať výpadok' : 'Obnoviť spojenie';
    document.body.classList.toggle('is-offline', !state.online);
  }

  /** Zobrazí stav vo formáte JSON a čas poslednej aktualizácie. */
  function renderJson() {
    el.json.textContent = SmartHome.toJSON(state);
    el.lastUpdate.dateTime = state.updatedAt;
    el.lastUpdate.textContent = new Date(state.updatedAt).toLocaleTimeString('sk-SK');
  }

  /** Prekreslí celé rozhranie podľa aktuálneho stavu. */
  function render() {
    renderConnection();
    renderSensors();
    renderDevices();
    renderSettings();
    renderJson();
  }

  /* ------------------------------------------------------------------
   * Zobrazenie chyby pri cieľovej teplote
   * ------------------------------------------------------------------ */
  function showTargetError(message) {
    el.targetError.textContent = message || '';
    el.targetInput.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  /**
   * Bezpečne vykoná zmenu stavu. Ak logika vyhodí chybu
   * (neplatný vstup, zariadenie offline), stav sa nezmení.
   */
  function update(action) {
    try {
      state = action(state);
      return true;
    } catch (error) {
      console.warn(error.message);
      return false;
    } finally {
      render();
    }
  }

  /* ------------------------------------------------------------------
   * Udalosti od používateľa
   * ------------------------------------------------------------------ */

  // Prepínače zariadení
  SmartHome.DEVICES.forEach(function (name) {
    $('toggle-' + name).addEventListener('change', function (event) {
      const on = event.target.checked;
      update(function (s) {
        return SmartHome.setDevice(s, name, on);
      });
    });
  });

  // Posuvník cieľovej teploty: počas ťahania iba ukazuje hodnotu,
  // po uvoľnení ju nastaví v zariadení
  el.targetRange.addEventListener('input', function () {
    el.targetOutput.textContent = Number(el.targetRange.value).toFixed(1);
    el.targetInput.value = el.targetRange.value;
    showTargetError('');
  });
  el.targetRange.addEventListener('change', function () {
    update(function (s) {
      return SmartHome.setSetting(s, 'targetTemperature', el.targetRange.value);
    });
  });

  // Číselné pole: priebežná kontrola počas písania
  el.targetInput.addEventListener('input', function () {
    const result = SmartHome.validateSetting('targetTemperature', el.targetInput.value);
    showTargetError(result.valid ? '' : result.error);
  });

  // Odoslanie formulára (tlačidlo Nastaviť alebo Enter)
  el.settingsForm.addEventListener('submit', function (event) {
    event.preventDefault(); // stránka sa nesmie znovu načítať
    const result = SmartHome.validateSetting('targetTemperature', el.targetInput.value);
    if (!result.valid) {
      showTargetError(result.error);
      return;
    }
    showTargetError('');
    if (update(function (s) {
      return SmartHome.setSetting(s, 'targetTemperature', result.value);
    })) {
      el.targetInput.value = result.value; // zobraziť zaokrúhlenú hodnotu
    }
  });

  // Posuvník jasu
  el.brightnessRange.addEventListener('input', function () {
    el.brightnessOutput.textContent = el.brightnessRange.value;
  });
  el.brightnessRange.addEventListener('change', function () {
    update(function (s) {
      return SmartHome.setSetting(s, 'brightness', el.brightnessRange.value);
    });
  });

  // Simulácia výpadku a obnovenia spojenia
  el.connectionToggle.addEventListener('click', function () {
    update(function (s) {
      return SmartHome.setOnline(s, !s.online);
    });
  });

  /* ------------------------------------------------------------------
   * Spustenie
   * ------------------------------------------------------------------ */
  render();

  // Automatická simulácia senzorov – údaje sa menia bez obnovenia stránky
  setInterval(function () {
    if (state.online) {
      state = SmartHome.simulateStep(state);
      render();
    }
  }, UPDATE_INTERVAL);
})();

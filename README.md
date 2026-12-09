# IoT Dashboard – Inteligentná domácnosť

[![CI](https://github.com/peto8353/iot-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/peto8353/iot-dashboard/actions/workflows/ci.yml)

**Autor:** Peter Pavlík

Webové používateľské rozhranie na monitorovanie a ovládanie inteligentnej domácnosti
postavenej na vývojovej doske **ESP8266**. Rozhranie funguje aj bez fyzickej dosky,
pretože správanie zariadenia a hodnoty senzorov sú simulované softvérovo.

![Snímka obrazovky – desktop](docs/screenshot.png)

<p align="center">
  <img src="docs/screenshot-mobile.png" alt="Snímka obrazovky – mobil" width="300">
</p>

---

## Obsah

1. [Opis témy a účel zariadenia](#opis-témy-a-účel-zariadenia)
2. [Implementované funkcie](#implementované-funkcie)
3. [Použité technológie](#použité-technológie)
4. [Štruktúra projektu](#štruktúra-projektu)
5. [Inštalácia potrebných nástrojov](#inštalácia-potrebných-nástrojov)
6. [Lokálne spustenie](#lokálne-spustenie)
7. [Príkazy Makefile](#príkazy-makefile)
8. [Automatizované testovanie](#automatizované-testovanie)
9. [Kontinuálna integrácia (CI)](#kontinuálna-integrácia-ci)
10. [Formát stavu zariadenia (JSON)](#formát-stavu-zariadenia-json)
11. [Budúce prepojenie s ESP8266](#budúce-prepojenie-s-esp8266)

---

## Opis témy a účel zariadenia

Zariadenie predstavuje **riadiacu jednotku inteligentnej domácnosti** (napr. obývačky).
Doska ESP8266 by v reálnom nasadení:

- merala **teplotu, vlhkosť, koncentráciu CO₂** a **spotrebu elektrickej energie**,
- spínala cez relé **osvetlenie, kúrenie a ventiláciu**,
- regulovala **jas osvetlenia** (PWM) a udržiavala **cieľovú teplotu**,
- poskytovala toto webové rozhranie cez vlastný webový server v lokálnej Wi-Fi sieti.

Používateľ tak z počítača alebo mobilu vidí aktuálny stav domácnosti a môže ho ovládať.

## Implementované funkcie

| Požiadavka | Riešenie |
|---|---|
| 3+ merané veličiny | teplota (°C), vlhkosť (%), CO₂ (ppm), spotreba (W) |
| 2+ ovládacie prvky zap/vyp | osvetlenie, kúrenie, ventilácia (prepínače) |
| nastavenie číselnej hodnoty | posuvník + textové pole cieľovej teploty (16–28 °C), posuvník jasu (0–100 %) |
| dynamická aktualizácia | hodnoty sa prekresľujú každé 2 s bez obnovenia stránky |
| automatická simulácia | kúrenie zvyšuje teplotu k cieľovej hodnote, ventilácia znižuje CO₂ a vlhkosť, spotreba sa počíta zo zapnutých zariadení, náhodný šum |
| stav zariadení | text „Zapnuté/Vypnuté“, farebné zvýraznenie, indikátor Online/Offline |
| JSON | celý stav zariadenia je JSON objekt, zobrazuje sa živo v rozhraní; import s kontrolou štruktúry |
| neplatné vstupy | text, prázdna hodnota a hodnoty mimo rozsahu sa odmietnu s chybovou hláškou; podporovaná desatinná čiarka; zaokrúhlenie na krok 0,5 |
| nedostupnosť zariadenia | tlačidlo „Simulovať výpadok“ – rozhranie prejde do režimu offline a zablokuje ovládanie |
| vyhodnotenie hodnôt | farebné označenie kariet senzorov (v poriadku / upozornenie / alarm) |
| responzivita | mobile-first rozloženie, mriežka 1 → 2 stĺpce, tmavý režim podľa systému |
| prístupnosť | sémantické HTML, popisy pre čítačky obrazovky, `aria-live`, ovládanie klávesnicou |

## Použité technológie

- **HTML5, CSS3, JavaScript (ES2015+)** – bez knižníc a frameworkov (malá veľkosť pre ESP8266)
- **Node.js** – lokálny server, kontrola kódu, build a testy (iba vstavané moduly, žiadne `npm install`)
- **node:test** – vstavaný testovací framework Node.js
- **GNU Make** – automatizácia úloh
- **Git a GitHub** – správa verzií, vetvy, Pull Requesty
- **GitHub Actions** – kontinuálna integrácia
- **ESP8266 + LittleFS + PlatformIO** – cieľová platforma (budúce nasadenie)

## Štruktúra projektu

```
iot-dashboard/
├── .github/
│   └── workflows/
│       └── ci.yml          # GitHub Actions – check, test, build
├── data/                   # webové súbory (neskôr LittleFS na ESP8266)
│   ├── index.html          # štruktúra stránky
│   ├── css/
│   │   └── style.css       # vizuálny štýl, responzivita
│   └── js/
│       ├── device.js       # logika zariadenia: stav (JSON), simulácia, validácia
│       └── app.js          # prepojenie logiky s HTML, udalosti, vykresľovanie
├── docs/                   # snímky obrazovky pre README
├── scripts/                # pomocné Node.js skripty volané z Makefile
│   ├── server.js           # lokálny webový server
│   ├── check.js            # kontrola syntaxe HTML/CSS/JS
│   ├── build.js            # príprava dist/ (+ .gz súbory)
│   └── clean.js            # odstránenie dist/
├── tests/
│   └── device.test.js      # automatizované testy (16 testov)
├── .gitattributes          # jednotné konce riadkov (LF)
├── .gitignore              # vylúčené súbory (dist/, node_modules/, .env …)
├── Makefile                # automatizácia úloh
└── README.md
```

Logika zariadenia (`device.js`) je zámerne oddelená od práce s HTML (`app.js`).
Vďaka tomu sa dá testovať v Node.js bez prehliadača a pri prechode na ESP8266
stačí vymeniť zdroj údajov.

## Inštalácia potrebných nástrojov

Potrebné sú **Git**, **Node.js** (verzia 20 alebo novšia) a **GNU Make**.

### Windows 10/11 (PowerShell)

```powershell
winget install Git.Git
winget install OpenJS.NodeJS.LTS
winget install ezwinports.make
```

Po inštalácii zatvorte a znova otvorte terminál (VS Code), aby sa načítala premenná PATH.

### Linux (Debian/Ubuntu)

```bash
sudo apt update
sudo apt install git make nodejs
```

### Overenie

```
git --version
node --version
make --version
```

## Lokálne spustenie

```bash
git clone https://github.com/peto8353/iot-dashboard.git
cd iot-dashboard
make run
```

Potom otvorte v prehliadači **http://localhost:8000**. Server sa zastaví klávesmi `Ctrl+C`.
Iný port: `make run PORT=8080`.

Stránku je možné otvoriť aj priamo dvojklikom na `data/index.html` (bez servera).

## Príkazy Makefile

| Príkaz | Funkcia |
|---|---|
| `make help` | zobrazí zoznam dostupných príkazov (predvolený cieľ) |
| `make run` | spustí lokálny webový server pre adresár `data/` (port 8000) |
| `make check` | skontroluje syntax JavaScriptu (`node --check`), povinné prvky HTML (doctype, lang, viewport, title), existenciu odkazovaných súborov, duplicitné `id` a zátvorky v CSS |
| `make test` | spustí automatizované testy (`node --test`) |
| `make build` | najprv spustí `check`, potom skopíruje `data/` do `dist/`, ku každému textovému súboru vytvorí komprimovanú verziu `.gz` a súbor `manifest.json` |
| `make clean` | odstráni vygenerovaný adresár `dist/` |
| `make all` | `check` + `test` + `build` (rovnaký postup ako v CI) |

Všetky ciele sú označené ako `.PHONY`, pretože nevytvárajú súbory s rovnakým názvom.
Ciele volajú Node.js skripty zo `scripts/`, preto fungujú rovnako na Windows aj Linuxe.
Ak ktorýkoľvek krok zlyhá, `make` skončí s nenulovým návratovým kódom.

## Automatizované testovanie

Testy sú v súbore `tests/device.test.js` a používajú vstavaný modul **`node:test`**
a **`node:assert`** – netreba inštalovať žiadne balíčky, prehliadač ani dosku ESP8266.

```bash
make test
```

Overované oblasti (16 testov):

- **ovládanie zariadení** – zapnutie/vypnutie, nemennosť pôvodného stavu, nárast spotreby pri kúrení,
- **neplatné vstupy** – neznáme zariadenie, nesprávny typ, text `abc`, prázdna hodnota, `null`,
- **rozsahy** – hodnoty mimo rozsahu sa odmietnu, hraničné hodnoty 16/28 °C a 0/100 % sú povolené,
- **desatinná čiarka** – `"22,3"` sa prevedie a zaokrúhli na `22.5`,
- **simulácia senzorov** – kúrenie zvyšuje teplotu, ventilácia znižuje CO₂, ani po 1000 krokoch
  hodnoty neprekročia fyzikálne rozsahy,
- **vyhodnotenie** – úrovne ok / warn / alert,
- **nedostupnosť zariadenia** – offline zariadenie odmieta príkazy a neposiela nové údaje,
- **JSON** – prevod tam a späť bez straty údajov, odmietnutie poškodeného alebo neúplného JSON.

Simulácia používa náhodný šum. V testoch sa generátor náhody nahrádza funkciou,
ktorá vždy vráti `0.5` (nulový šum), takže výsledky sú opakovateľné.

## Kontinuálna integrácia (CI)

Konfigurácia je v súbore [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
Workflow sa spustí automaticky pri:

- **push** do ľubovoľnej vetvy,
- **pull_request** do vetvy `main`,
- ručne na záložke *Actions* (`workflow_dispatch`).

Postup (na virtuálnom počítači `ubuntu-latest`):

1. `actions/checkout` – získanie zdrojového kódu,
2. `actions/setup-node` – príprava Node.js 24,
3. `make check` – kontrola zdrojového kódu,
4. `make test` – automatizované testy,
5. `make build` – príprava `dist/`,
6. uloženie `dist/` ako artefakt (na stiahnutie 7 dní).

Ak niektorý krok zlyhá, ďalšie sa nevykonajú a beh je označený ako neúspešný (červený).
Aktuálny stav ukazuje odznak **CI** na začiatku tohto súboru.

## Formát stavu zariadenia (JSON)

```json
{
  "deviceId": "esp8266-smart-home",
  "online": true,
  "sensors": {
    "temperature": 21.4,
    "humidity": 45,
    "co2": 650,
    "power": 122
  },
  "devices": {
    "light": true,
    "heating": false,
    "ventilation": false
  },
  "settings": {
    "targetTemperature": 21.5,
    "brightness": 70
  },
  "updatedAt": "2026-12-09T20:00:00.000Z"
}
```

Rovnaký formát bude posielať aj doska ESP8266, takže rozhranie sa pri nasadení nemusí meniť.

## Budúce prepojenie s ESP8266

1. **Projekt PlatformIO** – vytvorí sa projekt pre dosku (napr. `nodemcuv2`, framework Arduino).
   Adresár `data/` je už pripravený na umiestnenie, ktoré PlatformIO očakáva.
2. **Súborový systém LittleFS** – v `platformio.ini` sa nastaví `board_build.filesystem = littlefs`
   a obsah `dist/` (vrátane `.gz` súborov) sa nahrá príkazom *Upload Filesystem Image*
   (`pio run -t uploadfs`).
3. **Webový server na doske** – knižnica `ESPAsyncWebServer` bude posielať súbory z LittleFS
   (`serveStatic("/", LittleFS, "/")`); ak existuje verzia `.gz`, pošle ju automaticky
   a ušetrí sa prenos aj pamäť.
4. **REST API** (formát JSON, knižnica `ArduinoJson`):
   - `GET  /api/state` – aktuálny stav (rovnaká štruktúra ako vyššie),
   - `POST /api/device` – napr. `{"name": "light", "on": true}`,
   - `POST /api/settings` – napr. `{"name": "targetTemperature", "value": 22.5}`.
   Doska bude kontrolovať rozsahy rovnako ako `validateSetting()` v `device.js`.
5. **Úprava `app.js`** – namiesto `simulateStep()` sa stav bude pravidelne načítavať cez
   `fetch('/api/state')` a výsledok sa overí funkciou `fromJSON()`. Ak požiadavka zlyhá
   alebo vyprší čas, zavolá sa `setOnline(state, false)` – rozhranie prejde do režimu offline,
   ktorý je už dnes implementovaný. Pre okamžité aktualizácie je možné doplniť WebSocket.
6. **Hardvér** – napr. senzor teploty a vlhkosti DHT22/BME280, senzor CO₂ MH-Z19,
   meranie prúdu INA219/ACS712, relé pre kúrenie a ventiláciu, PWM pre jas LED osvetlenia.
   Prístupové údaje k Wi-Fi budú v súbore `.env` / `secrets.h`, ktorý je v `.gitignore`.

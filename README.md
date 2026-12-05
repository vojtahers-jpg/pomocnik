# Pomocník – osobní úkoly a přehled podnikání

Osobní PWA pro správu úkolů, celá v češtině. Funguje offline, synchronizuje se přes Firebase
a připomínky posílá jako push notifikace i při zavřené aplikaci (i na iPhonu z ikony na ploše).

Vychází z projektu [munimx/Folio](https://github.com/munimx/Folio) (licence MIT).

## Co umí

- **Zadávání přirozenou řečí** – napiš třeba
  `zavolat zubaři ve čtvrtek v 9 a připomenout 15 minut předem na 20 minut`
  a appka rozpozná termín, připomínku i odhad trvání. Rozumí:
  - dnům: *dnes, zítra, pozítří, v pondělí … v neděli, příští středu, za tři dny, za týden, 24. 12., 15. ledna*
  - časům: *v 9, v 9 ráno, ve 3 odpoledne, v 6 večer, v 18:30, v 9.30, v půl 3, v poledne, 17h, za 2 hodiny*
    (hodina 1–5 bez upřesnění = odpoledne, „v 3“ → 15:00)
  - připomínkám: *připomenout / připomeň mi 15 minut / hodinu / den předem, 30 min předem*
  - odhadu trvání: *na 30 minut, na hodinu, zabere půl hodiny*
  - funguje i bez diakritiky (*ve ctvrtek*)
- **Odhad doby trvání** u každého úkolu (rychlé volby 15/30/60/90 min nebo vlastní číslo)
- **Statistiky na úvodní obrazovce** – splněno dnes / za 7 dní / za 30 dní a kolik minut zbývá
  na dnešní (a zpožděné) úkoly podle odhadu
- **Připomínky** přes push notifikace (Firebase Cloud Messaging + Cloudflare Worker)
- Seznamy (Osobní, Práce, Pochůzky + vlastní), hvězdičky, opakování, poznámky, kalendář,
  gesta (přejetí doprava = hotovo, doleva = smazat)
- **Ovládání palcem** – na telefonu jsou seznamy a filtry dole, všechny ovládací prvky mají aspoň 44 px

## Jak to funguje

```
GitHub Pages (PWA)  ──►  Firestore (úkoly, nastavení)
        │
        └── naplánuje připomínku ──►  Cloudflare Worker (KV + cron každé 2 min)
                                              │
                                              └──►  FCM  ──►  push na telefon
```

Appka připomínku plánuje dvakrát: lokálně (když je otevřená) a na Cloudflare Worker,
který ji doručí i při zavřené appce. Na iPhonu je Worker jediná spolehlivá cesta,
protože iOS appku na pozadí uspí.

---

## Nastavení krok za krokem

Budeš potřebovat účty: **Google (Firebase)**, **Cloudflare** (zdarma) a **GitHub**.

### 1. Firebase projekt

1. Otevři <https://console.firebase.google.com> → **Přidat projekt** (Google Analytics nepotřebuješ).
2. **Build → Authentication → Začít** → v záložce *Sign-in method* zapni **Anonymous**
   (volitelně i **Google**, pokud chceš synchronizaci mezi zařízeními).
3. **Authentication → Settings → Authorized domains** → přidej `TVUJ-UCET.github.io`.
4. **Build → Firestore Database → Vytvořit databázi** → režim *production*, region např. `eur3 (europe-west)`.
5. Nahraj bezpečnostní pravidla (každý uživatel vidí jen svoje úkoly). V kořeni projektu:
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add      # vyber svůj projekt
   npx firebase-tools deploy --only firestore:rules,firestore:indexes
   ```
   (Nebo obsah souboru `firestore.rules` vlož ručně do *Firestore → Pravidla*.)
6. **Nastavení projektu (ozubené kolo) → Obecné → Vaše aplikace → Web (`</>`)** → zaregistruj appku.
   Zobrazí se `firebaseConfig` – hodnoty budeš potřebovat v kroku 4.

### 2. VAPID klíč (Web Push)

**Nastavení projektu → Cloud Messaging → Web Push certificates → Generate key pair.**
Zkopíruj *Key pair* – to je `VITE_FIREBASE_VAPID_KEY`.

Ve stejné záložce ověř, že je **Firebase Cloud Messaging API (V1)** povolené (u nových projektů je).

### 3. Cloudflare Worker (připomínky při zavřené appce)

1. Ve Firebase: **Nastavení projektu → Účty služeb → Vygenerovat nový soukromý klíč** (stáhne se JSON).
2. V terminálu:
   ```bash
   cd workers/notifier
   npm install
   npx wrangler login
   npx wrangler kv namespace create POMOCNIK_KV
   ```
3. Vypsané `id` vlož do `workers/notifier/wrangler.toml` místo `SEM_VLOZ_ID_KV_NAMESPACE`
   a v témže souboru nastav `APP_URL = "https://TVUJ-UCET.github.io/pomocnik/"`.
4. Nastav tajné hodnoty (každý příkaz se zeptá na hodnotu):
   ```bash
   openssl rand -hex 24                         # vygeneruje náhodný API klíč, zkopíruj si ho
   npx wrangler secret put API_KEY              # vlož vygenerovaný klíč
   npx wrangler secret put FIREBASE_PROJECT_ID  # project_id z JSON
   npx wrangler secret put FIREBASE_CLIENT_EMAIL # client_email z JSON
   npx wrangler secret put FIREBASE_PRIVATE_KEY  # private_key z JSON (celý, včetně BEGIN/END)
   npx wrangler deploy
   ```
5. `wrangler deploy` vypíše adresu (`https://pomocnik-notifier.<něco>.workers.dev`) – to je `VITE_WORKER_URL`.

> API klíč Workeru je vidět ve zdrojovém kódu appky. Pro osobní použití to stačí –
> Worker přijímá požadavky jen z adresy tvé appky a umí jen naplánovat/zrušit připomínku.

### 4. GitHub Pages

1. Vytvoř na GitHubu repozitář **`pomocnik`** a nahraj do něj tento projekt (větev `main`).
   Pokud repozitář pojmenuješ jinak, adresa i `APP_URL` se změní na `…github.io/JINY-NAZEV/`.
2. **Settings → Pages → Source: GitHub Actions.**
3. **Settings → Secrets and variables → Actions → New repository secret** – přidej:

   | Secret | Odkud |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | firebaseConfig → `apiKey` |
   | `VITE_FIREBASE_AUTH_DOMAIN` | firebaseConfig → `authDomain` |
   | `VITE_FIREBASE_PROJECT_ID` | firebaseConfig → `projectId` |
   | `VITE_FIREBASE_STORAGE_BUCKET` | firebaseConfig → `storageBucket` |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | firebaseConfig → `messagingSenderId` |
   | `VITE_FIREBASE_APP_ID` | firebaseConfig → `appId` |
   | `VITE_FIREBASE_VAPID_KEY` | krok 2 |
   | `VITE_WORKER_URL` | krok 3.5 |
   | `VITE_WORKER_API_KEY` | API klíč z kroku 3.4 |

4. **Actions → Nasazení na GitHub Pages → Run workflow** (nebo stačí push do `main`).
   Appka poběží na `https://TVUJ-UCET.github.io/pomocnik/`.

### 5. Přidání na plochu iPhonu

Push notifikace na iPhonu vyžadují **iOS 16.4 nebo novější** a appku **otevřenou z ikony na ploše**
(v Safari samotném notifikace nefungují).

1. Otevři v **Safari** adresu `https://TVUJ-UCET.github.io/pomocnik/`.
2. Klepni na **Sdílet** (čtvereček se šipkou) → **Přidat na plochu** → **Přidat**.
3. Zavři Safari a otevři **Pomocníka z ikony na ploše**.
4. Klepni na **Zapnout připomínky** (pruh nad seznamem, nebo *Nastavení → Připomínky → Zapnout*)
   a v systémovém dotazu zvol **Povolit**.
5. Ověř, že vše funguje: *Nastavení → Připomínky → Zkušební připomínka za 2 minuty*,
   pak appku **zavři** (přejeď ji v přepínači aplikací pryč). Do 2–4 minut by měla přijít notifikace.

Řádek *Doručení při zavřené appce* v Nastavení musí ukazovat **připraveno**. Pokud ukazuje
*chybí Worker*, chybí `VITE_WORKER_URL` / `VITE_WORKER_API_KEY` v secrets.

**Omezení:** připomínka může přijít až o ~2 minuty později (cron Workeru běží každé 2 minuty
kvůli bezplatnému limitu Cloudflare KV). V režimu *Soustředění* může iOS notifikace ztlumit.
Když appku z plochy smažeš, oprávnění zmizí a musíš ho po novém přidání povolit znovu.

---

## Vývoj

```bash
npm install
cp .env.example .env.local   # doplň hodnoty z Firebase
npm run dev                  # → http://localhost:5173/pomocnik/
npm test                     # testy parseru a statistik
npm run build
```

Bez vyplněného `.env.local` se appka spustí, ale úkoly se nikam neuloží.

### Struktura

```
src/
├── components/
│   ├── AddTask.tsx         Panel pro přidání úkolu (zadávání přirozenou řečí)
│   ├── DurationPicker.tsx  Volba odhadu trvání
│   ├── Stats.tsx           Statistiky na úvodní obrazovce
│   ├── PushBanner.tsx      Výzva k zapnutí připomínek / návod pro iPhone
│   ├── TaskItem.tsx, TaskList.tsx, ListSwitcher.tsx, FilterBar.tsx,
│   ├── CalendarView.tsx, DateTimePicker.tsx, NoteEditor.tsx, Settings.tsx
├── hooks/
│   ├── useAuth.ts          Firebase Auth (anonymně + Google)
│   ├── useTasks.ts         Úkoly ve Firestore
│   └── useNotifications.ts Oprávnění k notifikacím, FCM token, detekce iOS
├── lib/
│   ├── parseCs.ts          Český parser přirozeného jazyka (+ testy)
│   ├── stats.ts            Výpočet statistik (+ testy)
│   ├── cs.ts               Sdílené české texty, skloňování
│   ├── scheduler.ts        Plánování připomínek (lokálně + Worker)
│   └── firebase.ts, firestore.ts, markdown.tsx
└── sw.ts                   Service worker (offline cache + push)
workers/notifier/           Cloudflare Worker – odesílá push přes FCM v1
```

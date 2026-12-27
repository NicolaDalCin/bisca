# Bisca Online

Applicazione mobile multiplayer in tempo reale (**React Native + Expo Router + TypeScript**) con backend autoritativo (**Node.js + Express + Socket.io**) e video/voce peer-to-peer integrata (**WebRTC**).

Include 5 giochi di carte con architettura modulare (`BaseGameEngine`):
- **Briscola** (2 o 4 giocatori a coppie, partita secca o al meglio di 3)
- **Scopa** (2 o 4 giocatori a coppie, prese esatte, scelta manuale combinazioni, Scope e calcolo 4 punti standard)
- **Tressette** (2 o 4 giocatori a coppie, obbligo di seme, punteggio a terzi, 21 o 31 punti)
- **Durak** (2-4 giocatori, modalità *Podkidnoy* con mazzo francese 36 o 52 carte)
- **Bisca / Oh Hell** (2-4 giocatori, dichiarazioni prese con regola del mazziere, turni salita/discesa configurabili)

---

## Struttura del Progetto

```text
bisca-online/
├── Dockerfile              # Build container di produzione per Google Cloud Run / qualsiasi host Docker
├── render.yaml             # Blueprint opzionale per deploy 1-click su Render
├── shared/                 # Tipi TypeScript, mazzi (40 trevigiane, 36/52 francesi), protocollo Socket.io
├── server/                 # Node.js + Express + Socket.io + motori di gioco lato server
│   └── src/
│       ├── engine/         # BaseGameEngine, Briscola, Scopa, Tressette, Durak, Bisca, GameFactory
│       ├── rooms/          # RoomManager (stanze private, riconnessione automatica, bot, signaling WebRTC)
│       └── __tests__/      # Test automatici Vitest su tutti e 5 i giochi + Socket.io reconnect
└── mobile/                 # App Android/iOS standalone (auto-contenuta per EAS Build)
    ├── packages/shared/    # Copia vendored di @bisca/shared (sincronizzabile con `npm run sync:shared`)
    ├── app/                # Schermate Expo Router (index.tsx, room/[code].tsx)
    ├── src/
    │   ├── components/     # Carte SVG Trevigiane/Francesi, Tavolo verde, Lobby, Modali
    │   ├── hooks/          # useSocket (cloud HTTPS + auto-reconnect), useWebRTC, useSoundAndHaptics (expo-audio)
    │   └── theme/          # Design tokens tavolo verde scuro & ottone
    ├── app.json            # Permessi fotocamera/microfono, deep link biscaonline://, plugin WebRTC/expo-audio
    ├── eas.json            # Profilo `preview` configurato per generare un `.apk` installabile direttamente
    └── .npmrc              # legacy-peer-deps=true per compatibilità npm su EAS Build
```

---

## Installazione Standalone Android (`.apk` Cloud — senza PC locale né Expo Go)

Il progetto è già configurato perché l'app non punti mai a `localhost` o a IP locali e perché `mobile/` sia completamente auto-contenuta durante la build cloud EAS.

### 1. Pubblica il backend Socket.io online (URL HTTPS pubblico)

- **Google Cloud Run (consigliato con `Dockerfile` incluso):** deploy diretto del container su porta `8080`, con supporto HTTPS/WSS nativo per Socket.io.
- **Render (alternativa con `render.yaml`):** importa il repository su Render come *Blueprint* e ottieni un URL pubblico `https://...onrender.com`.

Verifica il backend aprendo `https://<TUO-URL-CLOUD>/health`.

### 2. Genera il file `.apk` installabile con EAS Build

Il profilo **`preview`** in `mobile/eas.json` è configurato con `"distribution": "internal"` e `"android": { "buildType": "apk" }` (non `.aab`).

1. Crea un account gratuito su [expo.dev](https://expo.dev).
2. Inserisci l'URL HTTPS pubblico del backend in `mobile/eas.json` sotto `build.preview.env.EXPO_PUBLIC_SERVER_URL`.
   *(In alternativa puoi anche inserirlo o aggiornarlo in qualsiasi momento direttamente dentro l'app toccando l'icona del server nella schermata Home.)*
3. *(Opzionale per videochiamate 4G/5G sotto doppio NAT)* Aggiungi in `eas.json` -> `env`:
   - `EXPO_PUBLIC_TURN_URL`
   - `EXPO_PUBLIC_TURN_USERNAME`
   - `EXPO_PUBLIC_TURN_PASSWORD`
4. Lancia la build cloud dell'`.apk`:
   ```bash
   cd mobile
   npm install -g eas-cli
   eas login
   eas build -p android --profile preview
   ```
5. Al termine della build, EAS fornisce un **link diretto e QR code** per scaricare e installare l'`.apk` su qualsiasi smartphone Android.

---

## Sviluppo e Test del Backend

Dalla root `bisca-online`:

```bash
npm install
npm run build:server
npm test
```

Se modifichi i tipi in `shared/src/`, sincronizza la copia vendored dentro `mobile/` prima di lanciare una nuova build APK:

```bash
npm run sync:shared
```

---

## Opzionale: Sviluppo Locale su Emulatore / Dev Client

Se in futuro vuoi modificare il codice in locale:
- Backend: `npm run dev:server` (ascolta su `http://0.0.0.0:4000`, health check `/health`).
- App mobile: `cd mobile && npm install && npx expo start --dev-client` (per WebRTC nativo) oppure `npx expo start` (senza video nativo in Expo Go).

# Bisca Online

Applicazione mobile Android/iOS (**React Native + Expo Router + TypeScript**) **serverless e offline-ready**, con logica di gioco interamente locale sul dispositivo, **multiplayer diretto Peer-to-Peer** via **WebRTC DataChannel** (zero server backend da mantenere acceso), video/voce integrata e **Bot a 3 livelli di difficoltà** con **Card Tracker + ISMCTS**.

Include 5 giochi di carte con architettura modulare (`BaseGameEngine` in `shared/src/`):
- **Briscola** (2 o 4 giocatori a coppie, partita secca o al meglio di 3)
- **Scopa** (2 o 4 giocatori a coppie, prese esatte, scelta manuale combinazioni, Scope e 4 punti standard)
- **Tressette** (2 o 4 giocatori a coppie, obbligo di seme, punteggio a terzi, 21 o 31 punti)
- **Bisca Trevigiana** (2–4 giocatori, **mazzo da 40 carte trevigiane**, dichiarazioni con regola del mazziere e switch **Asso di Denari / Ori**: *carta più alta* o *carta più bassa*)
- **Durak** (2–4 giocatori, modalità *Podkidnoy* con mazzo francese da 36 o 52 carte)

---

## Architettura

```text
bisca-online/
├── .github/workflows/
│   └── build-apk.yml       # Build automatica APK Android ad ogni push (usa ANDROID_HOME di ubuntu-latest)
├── shared/src/             # Core condiviso puro TypeScript (sincronizzato in mobile/packages/shared/src)
│   ├── engine/             # BaseGameEngine, Briscola, Scopa, Tressette, Durak, Bisca, GameFactory
│   ├── ai/                 # CardTracker (deduzione semi mancanti/carte uscite) & BotBrain (3 livelli + ISMCTS)
│   ├── deck.ts             # Mazzi 40 trevigiane, 36/52 francesi
│   └── types.ts            # Tipi condivisi, regole Bisca, BotDifficulty, messaggi P2P DataChannel
└── mobile/                 # App Android/iOS 100% client-side (zero dipendenze da Socket.io / server)
    ├── packages/shared/    # Copia vendored sincronizzata con `npm run sync:shared`
    ├── app/                # Schermate Expo Router: index.tsx (Home Quick Play + P2P), room/[code].tsx
    └── src/
        ├── p2p/            # LocalRoomController (Host), SignalingClient (handshake WebRTC), useP2PSession
        ├── components/     # Carte SVG Trevigiane/Francesi, FeltBackground, PlayerSeat, RoomLobby, GameTable
        ├── hooks/          # useSoundAndHaptics (expo-audio + expo-haptics)
        └── theme/          # Design system "Circolo Italiano Moderno" + useResponsiveLayout
```

*(La cartella `server/` rimane solo come riferimento legacy/host dei test Vitest; l'app mobile non la utilizza né richiede alcun backend esterno.)*

---

## Modalità Offline & Multiplayer P2P

- **Offline immediato (Bot locali):** dalla Home puoi scegliere gioco, numero giocatori (2–4), difficoltà bot e regola Asso di Denari (per Bisca) e premere **Gioca Subito**, senza connessione internet.
- **Multiplayer tra telefoni (Senza Server):** un telefono crea la stanza (**Host**, gestisce lo stato autoritativo in locale con `LocalRoomController` e può mescolare amici + bot con difficoltà personalizzate per singolo seat); gli amici inseriscono il codice a 5 caratteri ed entrano via **WebRTC DataChannel** diretto.
  - Il signaling iniziale (`OFFER`/`ANSWER` non-trickle) usa il canale pubblico gratuito `ntfy.sh` solo per lo scambio dei due pacchetti SDP; poi tutto il gioco e audio/video viaggiano P2P tra i dispositivi.

---

## Livelli dei Bot

Ogni bot può essere impostato singolarmente nella lobby:
1. **Principiante:** rispetta sempre le regole legali, ma sceglie mosse quasi casuali.
2. **Intermedio:** tattica di base immediata senza tenere memoria del mazzo (protegge briscole/carichi, calcola la regola dell'Asso di Denari a Bisca, fa chiamate realistiche).
3. **Esperto (Pro):** utilizza **`CardTracker`** (traccia tutte le carte uscite, carte sul tavolo, briscola in fondo al mazzo, pescate scoperte a Tressette 2p, carte raccolte a Durak e **semi mancanti dedotti** quando un avversario non risponde) abbinato a **`BotBrain`** con **ISMCTS / determinizzazioni multiple asincrone** (budget max ~520 ms, yield ogni 10 iterazioni per mantenere fluida la UI Android, valutazione robusta `80% media + 20% coda peggiore`).

---

## Build APK Android (Automatica su GitHub Actions)

Ogni push su `main` attiva [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml) che:
1. Sincronizza `shared/src/` in `mobile/packages/shared/src/`.
2. Esegue `npx expo prebuild --platform android --clean` e `./gradlew assembleRelease` usando Java 17 e l'`ANDROID_HOME` preinstallato su `ubuntu-latest`.
3. Carica `bisca-online.apk` come Artifact e aggiorna automaticamente la Release rolling **`latest-apk`**:
   - Download diretto ultimo APK: `https://github.com/NicolaDalCin/bisca/releases/download/latest-apk/bisca-online.apk`

---

## Verifica e Test

Dalla root del repository:

```bash
npm run sync:shared
npm run build:shared
npm test
cd mobile && npm run typecheck && npx expo-doctor
```

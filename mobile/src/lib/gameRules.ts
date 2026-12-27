import { GameType } from '@bisca/shared';

export interface GameMeta {
  id: GameType;
  title: string;
  shortTitle: string;
  subtitle: string;
  playersLabel: string;
  defaultDeckStyle: 'trevigiane' | 'francesi';
  allowedCounts: (2 | 3 | 4)[];
  rules: string[];
}

export const GAMES_META: Record<GameType, GameMeta> = {
  briscola: {
    id: 'briscola',
    title: 'Briscola',
    shortTitle: 'Briscola',
    subtitle: 'Classica italiana da 40 carte',
    playersLabel: '2 o 4 (2v2)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'Valori: Asso 11, Tre 10, Re 4, Cavallo 3, Fante 2 (totale 120 punti).',
      'Nessun obbligo di rispondere al seme: la Briscola batte tutti gli altri semi.',
      'Dopo ogni presa il vincitore pesca per primo. Vince chi supera 60 punti.',
    ],
  },
  scopa: {
    id: 'scopa',
    title: 'Scopa',
    shortTitle: 'Scopa',
    subtitle: 'Prese esatte, Scope e Settebello',
    playersLabel: '2 o 4 (2v2)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'Una carta prende una singola carta di pari valore (prioritaria) oppure una combinazione la cui somma è uguale.',
      'Con più combinazioni possibili puoi scegliere manualmente quale prendere.',
      'Svuotare il tavolo (tranne sull’ultima carta della smazzata) vale +1 Scopa.',
      'Punti: Carte (+1), Denari (+1), Settebello 7 di Denari (+1), Primiera (+1) + Scope.',
    ],
  },
  tressette: {
    id: 'tressette',
    title: 'Tressette',
    shortTitle: 'Tressette',
    subtitle: 'Obbligo di seme e punti a terzi',
    playersLabel: '2 o 4 (2v2)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'Ordine di forza: 3 > 2 > Asso > Re > Cavallo > Fante > 7 > 6 > 5 > 4.',
      'Obbligo rigoroso di rispondere al seme di mano, se posseduto.',
      'Punti: Asso = 1 pt; Tre, Due e Figure = 1/3 di punto; ultima presa = +1 pt.',
      'Vince chi raggiunge per primo 21 o 31 punti (in 2 si pesca una carta scoperta dopo ogni presa).',
    ],
  },
  durak: {
    id: 'durak',
    title: 'Durak',
    shortTitle: 'Durak',
    subtitle: 'Podkidnoy · mazzo francese 36/52',
    playersLabel: '2 - 4 giocatori',
    defaultDeckStyle: 'francesi',
    allowedCounts: [2, 3, 4],
    rules: [
      'Mazzo da 36 carte francesi (dal 6 all’Asso) o 52 carte. Ultima carta scoperta = Briscola.',
      'Il difensore deve battere l’attacco con una carta più alta dello stesso seme o con una briscola.',
      'Gli attaccanti possono "buttare dentro" altre carte con lo stesso valore presente sul tavolo.',
      'Se non puoi difendere tocca "Prendi" e salti il turno; altrimenti "Bito" e poi attacchi tu.',
      'L’ultimo rimasto con carte in mano è il Durak!',
    ],
  },
  bisca: {
    id: 'bisca',
    title: 'Bisca Trevigiana',
    shortTitle: 'Bisca',
    subtitle: '40 carte trevigiane · dichiarazioni',
    playersLabel: '2 - 4 giocatori',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Mazzo da 40 carte trevigiane (Coppe, Denari/Ori, Bastoni, Spade) con Briscola scoperta a ogni mano.',
      'Asso di Denari (Ori) configurabile prima della partita: carta più alta (batte tutto, anche la Briscola) oppure carta più bassa (perde da tutto).',
      'Prima di giocare dichiari quante prese farai; il mazziere non può far quadrare la somma esatta delle prese.',
      'Obbligo di rispondere al seme di mano se posseduto.',
      'Prese indovinate: +10 + (2 × prese). Errore: -2 × differenza.',
    ],
  },
};

export const GAME_LIST: GameMeta[] = [
  GAMES_META.briscola,
  GAMES_META.scopa,
  GAMES_META.tressette,
  GAMES_META.bisca,
  GAMES_META.durak,
];

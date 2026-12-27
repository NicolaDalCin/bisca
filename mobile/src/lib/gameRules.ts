import { GameType } from '@bisca/shared';

export interface GameMeta {
  id: GameType;
  title: string;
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
    subtitle: 'Classica italiana a 40 carte',
    playersLabel: '2 o 4 (a coppie)',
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
    subtitle: 'Prese esatte, Scope e Settebello',
    playersLabel: '2 o 4 (a coppie)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'Una carta prende una singola carta di pari valore (prioritaria) oppure una combinazione di carte la cui somma è uguale.',
      'Se ci sono più combinazioni possibili, puoi scegliere manualmente quale prendere.',
      'Svuotare il tavolo (tranne sull’ultima carta della mano) vale +1 Scopa.',
      'Punti di smazzata: Carte (+1), Denari (+1), Settebello 7♦ (+1), Primiera (+1) + Scope.',
    ],
  },
  tressette: {
    id: 'tressette',
    title: 'Tressette',
    subtitle: 'Obbligo di seme e punteggio a terzi',
    playersLabel: '2 o 4 (a coppie)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'Ordine di forza: 3 > 2 > Asso > Re > Cavallo > Fante > 7 > 6 > 5 > 4.',
      'Obbligo rigoroso di rispondere al seme giocato per primo, se posseduto.',
      'Punti: Asso = 1 pt; Tre, Due e Figure = 1/3 di punto; ultima presa = +1 pt.',
      'Vince chi raggiunge per primo 21 o 31 punti (in 2 si pesca una carta scoperta dopo ogni presa).',
    ],
  },
  durak: {
    id: 'durak',
    title: 'Durak',
    subtitle: 'Podkidnoy con mazzo francese 36/52',
    playersLabel: '2 - 4 giocatori',
    defaultDeckStyle: 'francesi',
    allowedCounts: [2, 3, 4],
    rules: [
      'Mazzo da 36 carte francesi (dal 6 all’Asso) o 52 carte. Ultima carta scoperta = Briscola.',
      'L’attaccante gioca una carta; il difensore deve batterla con una carta più alta dello stesso seme o con una briscola.',
      'Gli attaccanti possono "buttare dentro" altre carte con lo stesso valore già presente sul tavolo.',
      'Se il difensore non può o non vuole difendere clicca "Prendi" e salta il turno; altrimenti "Bito" e difende poi attacca.',
      'L’ultimo rimasto con carte in mano è il Durak!',
    ],
  },
  bisca: {
    id: 'bisca',
    title: 'Bisca (Oh Hell)',
    subtitle: 'Dichiarazioni, briscola e salita/discesa',
    playersLabel: '2 - 4 giocatori',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Ogni turno cambia il numero di carte distribuite (es. 1 → 5 → 1) con una Briscola scoperta.',
      'Prima di giocare ognuno dichiara quante prese prevede di fare; il mazziere non può chiamare un numero che faccia quadrare la somma esatta.',
      'Obbligo di rispondere al seme di mano se possibile; la Briscola vince sugli altri semi.',
      'Prese indovinate esattamente: +10 + (2 × prese). Errore: -2 × differenza.',
    ],
  },
};

export const GAME_LIST: GameMeta[] = [
  GAMES_META.briscola,
  GAMES_META.scopa,
  GAMES_META.tressette,
  GAMES_META.durak,
  GAMES_META.bisca,
];

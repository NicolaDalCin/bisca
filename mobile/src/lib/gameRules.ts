import { GameType } from '@bisca/shared';

export interface GameMeta {
  id: GameType;
  title: string;
  shortTitle: string;
  subtitle: string;
  playersLabel: string;
  defaultDeckStyle: 'trevigiane';
  allowedCounts: (2 | 3 | 4 | 5)[];
  rules: string[];
}

export const GAMES_META: Record<GameType, GameMeta> = {
  briscola: {
    id: 'briscola',
    title: 'Briscola',
    shortTitle: 'Briscola',
    subtitle: 'Carte Trevisane · 2, 3 o 4 giocatori',
    playersLabel: '2, 3 o 4',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Valori: Asso 11, Tre 10, Re 4, Cavallo 3, Fante 2 (totale 120 punti).',
      'In 3 giocatori si toglie automaticamente un 2 casuale dal mazzo (39 carte: tutti contro tutti).',
      'In 4 giocatori si gioca a coppie (2 vs 2) con il tuo compagno evidenziato in azzurro.',
      'I punti restano nascosti durante la mano e si scoprono alla fine.',
    ],
  },
  briscola5: {
    id: 'briscola5',
    title: 'Briscola a 5',
    shortTitle: 'Briscola 5',
    subtitle: 'Chiamata + Briscola dopo il 1° giro',
    playersLabel: '5 giocatori',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [5],
    rules: [
      'Tutte e 40 le Carte Trevisane vengono date fuori subito (8 a testa).',
      'Fase Asta: chiama da 61 a 120 o passa (col microfono acceso puoi parlare a voce!).',
      'Il Chiamante indica prima la carta del Compagno (Socio segreto). Il 1° giro si gioca SENZA Briscola.',
      'Finito il 1° giro, il Chiamante decide il seme di Briscola per il resto della mano!',
      'Chiamante + Socio devono raggiungere il punteggio chiamato contro i 3 Difensori.',
    ],
  },
  scopa: {
    id: 'scopa',
    title: 'Scopa',
    shortTitle: 'Scopa',
    subtitle: 'Asso piglia tutto · 4g Scopone',
    playersLabel: '2 o 4 (2v2)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'Asso Piglia Tutto: giocando un Asso quando ci sono carte in tavola raccogli tutto il tavolo!',
      'In 2 giocatori: 3 carte a testa + 4 sul tavolo con pesca dal mazzo.',
      'In 4 giocatori (Scopone a coppie): tutte e 40 le carte vengono date fuori subito (10 a testa).',
      'Punti svelati alla fine: Carte (+1), Denari (+1), Settebello (+1), Primiera (+1) + Scope.',
    ],
  },
  tressette: {
    id: 'tressette',
    title: 'Tressette',
    shortTitle: 'Tressette',
    subtitle: 'Obbligo di seme · 2, 3 o 4 giocatori',
    playersLabel: '2, 3 o 4',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Ordine di forza: 3 > 2 > Asso > Re > Cavallo > Fante > 7 > 6 > 5 > 4.',
      'In 3 giocatori si toglie un 2 casuale e si danno 13 carte a testa (tutti contro tutti).',
      'Obbligo rigoroso di rispondere al seme di mano, se posseduto.',
      'Punti: Asso = 1 pt; Tre, Due e Figure = 1/3 di punto; ultima presa = +1 pt (partita ai 21 o 31).',
    ],
  },
  bisca: {
    id: 'bisca',
    title: 'Bisca Trevigiana',
    shortTitle: 'Bisca',
    subtitle: '3 vite · 1 carta al buio · Asso a scelta',
    playersLabel: '2 - 4 g.',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Gerarchia fissa dei semi: Denari > Spade > Coppe > Bastoni (a parità di seme: Asso, 3, Re, Cavallo, Fante, 7..2).',
      'Asso di Denari: chi lo gioca decide SUL MOMENTO se farlo valere più di tutto (MAX) o meno di tutto (ZERO).',
      'Mano con 1 carta (al buio): NON vedi la tua carta ma vedi quelle di tutti gli altri!',
      'La somma delle mani chiamate deve essere diversa dalle carte date (almeno uno perde vite!).',
      'Tutti partono con 3 vite: per ogni presa di scarto perdi 1 vita. Vince l’ultimo rimasto in gioco!',
    ],
  },
  durak: {
    id: 'durak',
    title: 'Durak',
    shortTitle: 'Durak',
    subtitle: 'Podkidnoy · 40 Carte Trevisane',
    playersLabel: '2 - 4 g.',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Si gioca esclusivamente con le 40 Carte Trevisane (ordine: 2 < 3 < 4 < 5 < 6 < 7 < Fante < Cavallo < Re < Asso).',
      'Il difensore deve battere l’attacco con una carta più alta dello stesso seme o con una briscola.',
      'Gli attaccanti possono "buttare dentro" altre carte con lo stesso valore già sul tavolo.',
      'Se non puoi difendere tocca "Prendi" e salti il turno; altrimenti "Bito" e poi attacchi tu.',
      'L’ultimo rimasto con carte in mano è il Durak!',
    ],
  },
};

export const GAME_LIST: GameMeta[] = [
  GAMES_META.briscola,
  GAMES_META.briscola5,
  GAMES_META.scopa,
  GAMES_META.tressette,
  GAMES_META.bisca,
  GAMES_META.durak,
];

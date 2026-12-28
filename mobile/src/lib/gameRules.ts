import { GameType, PlayerCount } from '@bisca/shared';

export interface GameMeta {
  id: GameType;
  title: string;
  shortTitle: string;
  subtitle: string;
  playersLabel: string;
  defaultDeckStyle: 'trevigiane';
  allowedCounts: PlayerCount[];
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
    subtitle: 'Asso piglia tutto · Re Bello · Napoli',
    playersLabel: '2 o 4 (2v2)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'Asso Piglia Tutto: raccoglie tutte le carte in tavola (su tavolo vuoto prende se stesso, senza fare Scopa).',
      'In 2 giocatori: 3 carte a testa + 4 sul tavolo; in 4 (Scopone): tutte e 40 le carte subito (10 a testa).',
      'Napoli estesa: Asso, Due e Tre di Denari valgono +3 pt, più +1 pt per ogni Denari consecutivo successivo (fino a +10 pt).',
      'Punti finali: Carte (+1), Denari (+1), Settebello (+1), Re Bello (+1), Napoli (+3..10), Primiera (+1) + Scope.',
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
    subtitle: 'Fino a 8 g. · 5→1 carte · +1 vita su 3+',
    playersLabel: '2 - 8 g.',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4, 5, 6, 7, 8],
    rules: [
      'Da 2 fino a 8 giocatori (con 8 giocatori nella mano da 5 carte sono in gioco tutte e 40 le carte!).',
      'Si parte da 5 carte a scendere (5 → 4 → 3 → 2 → 1). Gerarchia fissa: Denari > Spade > Coppe > Bastoni.',
      'Asso di Denari: chi lo gioca decide SUL MOMENTO se farlo valere più di tutto (MAX) o meno di tutto (ZERO).',
      'Mano da 1 carta (al buio): NON vedi la tua carta ma vedi quelle degli altri; al tuo turno toccala per scoprirla!',
      'Tutti partono da 3 vite (-1 per presa di scarto), ma se chiami 3 o più e azzecchi guadagni +1 vita!',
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

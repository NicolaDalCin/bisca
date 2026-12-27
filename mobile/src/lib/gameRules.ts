import { GameType } from '@bisca/shared';

export interface GameMeta {
  id: GameType;
  title: string;
  shortTitle: string;
  subtitle: string;
  playersLabel: string;
  defaultDeckStyle: 'trevigiane' | 'francesi';
  allowedCounts: (2 | 3 | 4 | 5)[];
  rules: string[];
}

export const GAMES_META: Record<GameType, GameMeta> = {
  briscola: {
    id: 'briscola',
    title: 'Briscola',
    shortTitle: 'Briscola',
    subtitle: 'Classica italiana · 2, 3 o 4 giocatori',
    playersLabel: '2, 3 o 4',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Valori: Asso 11, Tre 10, Re 4, Cavallo 3, Fante 2 (totale 120 punti).',
      'In 3 giocatori si toglie automaticamente un 2 casuale dal mazzo (39 carte: tutti contro tutti).',
      'In 4 giocatori si gioca a coppie (2 vs 2). Nessun obbligo di rispondere al seme.',
      'Dopo ogni presa il vincitore pesca per primo. I punti si scoprono solo alla fine.',
    ],
  },
  briscola5: {
    id: 'briscola5',
    title: 'Briscola a 5',
    shortTitle: 'Briscola 5',
    subtitle: 'Chiamata del Socio · asta vocale o touch',
    playersLabel: '5 giocatori',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [5],
    rules: [
      'Tutte e 40 le carte vengono distribuite subito (8 carte a testa per i 5 giocatori).',
      'Fase Asta: a turno si chiama un punteggio da 61 a 120 o si passa. Se accendi il microfono puoi dire il numero o "Passo" a voce!',
      'Chi vince l’asta (Chiamante) dichiara la carta di Briscola: chi la possiede è il Socio segreto fino a quando la carta non viene giocata.',
      'Chiamante + Socio devono raggiungere almeno il punteggio chiamato contro i 3 Difensori.',
    ],
  },
  scopa: {
    id: 'scopa',
    title: 'Scopa',
    shortTitle: 'Scopa',
    subtitle: '2g classica · 4g Scopone (40 carte subito)',
    playersLabel: '2 o 4 (2v2)',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 4],
    rules: [
      'In 2 giocatori: 3 carte a testa + 4 sul tavolo con distribuzione dal mazzo.',
      'In 4 giocatori (Scopone Scientifico a coppie): tutte e 40 le carte vengono date fuori in un colpo solo (10 carte a testa, tavolo iniziale vuoto).',
      'Una carta prende una singola carta di pari valore (prioritaria) oppure una combinazione con somma uguale.',
      'Punti svelati a fine smazzata: Carte (+1), Denari (+1), Settebello (+1), Primiera (+1) + Scope.',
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
      'In 3 giocatori si toglie un 2 casuale dal mazzo e si danno 13 carte a testa (tutti contro tutti).',
      'Obbligo rigoroso di rispondere al seme di mano, se posseduto.',
      'Punti: Asso = 1 pt; Tre, Due e Figure = 1/3 di punto; ultima presa = +1 pt. Si gioca ai 21 o 31 punti.',
    ],
  },
  bisca: {
    id: 'bisca',
    title: 'Bisca Trevigiana',
    shortTitle: 'Bisca',
    subtitle: '40 carte trevisane · dichiarazioni',
    playersLabel: '2 - 4 g.',
    defaultDeckStyle: 'trevigiane',
    allowedCounts: [2, 3, 4],
    rules: [
      'Mazzo da 40 carte trevisane (Coppe, Denari/Ori, Bastoni, Spade) con Briscola scoperta a ogni mano.',
      'Asso di Denari (Ori) configurabile prima della partita: carta più alta (batte tutto, anche la Briscola) oppure carta più bassa (perde da tutto).',
      'Prima di giocare dichiari quante prese farai; il mazziere non può far quadrare la somma esatta delle prese.',
      'Obbligo di rispondere al seme di mano se posseduto.',
      'Prese indovinate: +10 + (2 × prese). Errore: -2 × differenza.',
    ],
  },
  durak: {
    id: 'durak',
    title: 'Durak',
    shortTitle: 'Durak',
    subtitle: 'Podkidnoy · mazzo francese 36/52',
    playersLabel: '2 - 4 g.',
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
};

export const GAME_LIST: GameMeta[] = [
  GAMES_META.briscola,
  GAMES_META.briscola5,
  GAMES_META.scopa,
  GAMES_META.tressette,
  GAMES_META.bisca,
  GAMES_META.durak,
];

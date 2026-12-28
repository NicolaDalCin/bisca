import { GameType, GameVariants, Player } from '../types';
import { BaseGameEngine } from './BaseGameEngine';
import { BiscaEngine } from './BiscaEngine';
import { Briscola5Engine } from './Briscola5Engine';
import { BriscolaEngine } from './BriscolaEngine';
import { DurakEngine } from './DurakEngine';
import { ScopaEngine } from './ScopaEngine';
import { TressetteEngine } from './TressetteEngine';

export function createGameEngine(
  gameType: GameType,
  players: Player[],
  variants: GameVariants
): BaseGameEngine {
  switch (gameType) {
    case 'briscola':
      return new BriscolaEngine(players, variants);
    case 'briscola5':
      return new Briscola5Engine(players, variants);
    case 'scopa':
      return new ScopaEngine(players, variants);
    case 'tressette':
      return new TressetteEngine(players, variants);
    case 'durak':
      return new DurakEngine(players, variants);
    case 'bisca':
      return new BiscaEngine(players, variants);
    default: {
      const exhaustive: never = gameType;
      throw new Error(`Gioco non supportato: ${exhaustive}`);
    }
  }
}

export function validatePlayerCountForGame(gameType: GameType, count: number): string | null {
  if (gameType === 'briscola5') {
    if (count !== 5) {
      return 'Briscola a 5 richiede esattamente 5 giocatori.';
    }
    return null;
  }
  if (gameType === 'scopa') {
    if (count !== 2 && count !== 4) {
      return 'Scopa richiede esattamente 2 o 4 giocatori (Scopone 2v2).';
    }
    return null;
  }
  if (gameType === 'briscola' || gameType === 'tressette') {
    if (count !== 2 && count !== 3 && count !== 4) {
      return `${gameType.charAt(0).toUpperCase() + gameType.slice(1)} richiede 2, 3 o 4 giocatori.`;
    }
    return null;
  }
  if (gameType === 'bisca') {
    if (count < 2 || count > 8) {
      return 'Bisca richiede da 2 a 8 giocatori.';
    }
    return null;
  }
  if (count < 2 || count > 4) {
    return `${gameType.charAt(0).toUpperCase() + gameType.slice(1)} richiede da 2 a 4 giocatori.`;
  }
  return null;
}

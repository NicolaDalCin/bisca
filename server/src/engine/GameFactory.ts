import { GameType, GameVariants, Player } from '@bisca/shared';
import { BaseGameEngine } from './BaseGameEngine';
import { BiscaEngine } from './BiscaEngine';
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
  if (gameType === 'briscola' || gameType === 'scopa' || gameType === 'tressette') {
    if (count !== 2 && count !== 4) {
      return `${gameType.charAt(0).toUpperCase() + gameType.slice(1)} richiede esattamente 2 o 4 giocatori (a coppie).`;
    }
    return null;
  }
  if (count < 2 || count > 4) {
    return `${gameType.charAt(0).toUpperCase() + gameType.slice(1)} richiede da 2 a 4 giocatori.`;
  }
  return null;
}

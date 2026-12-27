import AsyncStorage from '@react-native-async-storage/async-storage';
import { BotDifficulty, DeckStyle } from '@bisca/shared';
import { AVATAR_COLORS, AVATAR_ICONS } from '../theme/tokens';

const STORAGE_KEYS = {
  PLAYER_ID: '@bisca/playerId',
  NICKNAME: '@bisca/nickname',
  AVATAR_COLOR: '@bisca/avatarColor',
  AVATAR_ICON: '@bisca/avatarIcon',
  DECK_STYLE: '@bisca/deckStyle',
  SOUND_MUTED: '@bisca/soundMuted',
  BOT_DIFFICULTY: '@bisca/botDifficulty',
};

export interface LocalPlayerProfile {
  playerId: string;
  nickname: string;
  avatarColor: string;
  avatarIcon: string;
  deckStyle: DeckStyle;
  soundMuted: boolean;
  defaultBotDifficulty: BotDifficulty;
}

function generatePlayerId(): string {
  const randomPart = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `pl-${Date.now().toString(36)}-${randomPart()}${randomPart()}`;
}

export function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export async function loadPlayerProfile(): Promise<LocalPlayerProfile> {
  const entries = await AsyncStorage.multiGet(Object.values(STORAGE_KEYS));
  const map = new Map(entries);

  let playerId = map.get(STORAGE_KEYS.PLAYER_ID);
  if (!playerId) {
    playerId = generatePlayerId();
    await AsyncStorage.setItem(STORAGE_KEYS.PLAYER_ID, playerId);
  }

  const rawDiff = map.get(STORAGE_KEYS.BOT_DIFFICULTY);
  const defaultBotDifficulty: BotDifficulty =
    rawDiff === 'easy' || rawDiff === 'medium' || rawDiff === 'expert' ? rawDiff : 'medium';

  return {
    playerId,
    nickname: map.get(STORAGE_KEYS.NICKNAME) ?? '',
    avatarColor: map.get(STORAGE_KEYS.AVATAR_COLOR) ?? AVATAR_COLORS[0],
    avatarIcon: map.get(STORAGE_KEYS.AVATAR_ICON) ?? AVATAR_ICONS[0],
    deckStyle: (map.get(STORAGE_KEYS.DECK_STYLE) as DeckStyle) || 'trevigiane',
    soundMuted: map.get(STORAGE_KEYS.SOUND_MUTED) === 'true',
    defaultBotDifficulty,
  };
}

export async function savePlayerProfile(partial: Partial<LocalPlayerProfile>): Promise<void> {
  const pairs: [string, string][] = [];
  if (partial.nickname !== undefined) pairs.push([STORAGE_KEYS.NICKNAME, partial.nickname]);
  if (partial.avatarColor !== undefined) pairs.push([STORAGE_KEYS.AVATAR_COLOR, partial.avatarColor]);
  if (partial.avatarIcon !== undefined) pairs.push([STORAGE_KEYS.AVATAR_ICON, partial.avatarIcon]);
  if (partial.deckStyle !== undefined) pairs.push([STORAGE_KEYS.DECK_STYLE, partial.deckStyle]);
  if (partial.soundMuted !== undefined) {
    pairs.push([STORAGE_KEYS.SOUND_MUTED, partial.soundMuted ? 'true' : 'false']);
  }
  if (partial.defaultBotDifficulty !== undefined) {
    pairs.push([STORAGE_KEYS.BOT_DIFFICULTY, partial.defaultBotDifficulty]);
  }
  if (pairs.length > 0) {
    await AsyncStorage.multiSet(pairs);
  }
}

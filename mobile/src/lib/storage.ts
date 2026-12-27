import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { DeckStyle } from '@bisca/shared';
import { AVATAR_COLORS, AVATAR_ICONS } from '../theme/tokens';

const STORAGE_KEYS = {
  PLAYER_ID: '@bisca/playerId',
  NICKNAME: '@bisca/nickname',
  AVATAR_COLOR: '@bisca/avatarColor',
  AVATAR_ICON: '@bisca/avatarIcon',
  SERVER_URL: '@bisca/serverUrl',
  DECK_STYLE: '@bisca/deckStyle',
  SOUND_MUTED: '@bisca/soundMuted',
};

export interface LocalPlayerProfile {
  playerId: string;
  nickname: string;
  avatarColor: string;
  avatarIcon: string;
  serverUrl: string;
  deckStyle: DeckStyle;
  soundMuted: boolean;
}

const LOCAL_OR_PLACEHOLDER_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '10.0.2.2',
  '10.0.3.2',
  'your-bisca-server.onrender.com',
  'example.com',
]);

const PRIVATE_HOST_PATTERNS = [
  /^192\.168\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /\.local$/,
  /\.example\.com$/,
];

export function isLocalOrPlaceholderUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (!/^https?:\/\//i.test(trimmed)) return true;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (!host) return true;
    if (LOCAL_OR_PLACEHOLDER_HOSTS.has(host)) return true;
    if (PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) return true;
    return false;
  } catch {
    return true;
  }
}

export function isValidCloudServerUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || isLocalOrPlaceholderUrl(trimmed)) return false;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function generatePlayerId(): string {
  const randomPart = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `pl-${Date.now().toString(36)}-${randomPart()}${randomPart()}`;
}

export function getDefaultServerUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_SERVER_URL;
  const extraUrl = (Constants.expoConfig?.extra as { serverUrl?: string } | undefined)?.serverUrl;
  const candidate = (envUrl || extraUrl || '').trim().replace(/\/$/, '');

  if (candidate && !isLocalOrPlaceholderUrl(candidate)) {
    return candidate;
  }
  return '';
}

export async function loadPlayerProfile(): Promise<LocalPlayerProfile> {
  const entries = await AsyncStorage.multiGet(Object.values(STORAGE_KEYS));
  const map = new Map(entries);

  let playerId = map.get(STORAGE_KEYS.PLAYER_ID);
  if (!playerId) {
    playerId = generatePlayerId();
    await AsyncStorage.setItem(STORAGE_KEYS.PLAYER_ID, playerId);
  }

  const storedServerUrl = (map.get(STORAGE_KEYS.SERVER_URL) ?? '').trim().replace(/\/$/, '');
  const serverUrl =
    storedServerUrl && !isLocalOrPlaceholderUrl(storedServerUrl)
      ? storedServerUrl
      : getDefaultServerUrl();

  return {
    playerId,
    nickname: map.get(STORAGE_KEYS.NICKNAME) ?? '',
    avatarColor: map.get(STORAGE_KEYS.AVATAR_COLOR) ?? AVATAR_COLORS[0],
    avatarIcon: map.get(STORAGE_KEYS.AVATAR_ICON) ?? AVATAR_ICONS[0],
    serverUrl,
    deckStyle: (map.get(STORAGE_KEYS.DECK_STYLE) as DeckStyle) || 'trevigiane',
    soundMuted: map.get(STORAGE_KEYS.SOUND_MUTED) === 'true',
  };
}

export async function savePlayerProfile(partial: Partial<LocalPlayerProfile>): Promise<void> {
  const pairs: [string, string][] = [];
  if (partial.nickname !== undefined) pairs.push([STORAGE_KEYS.NICKNAME, partial.nickname]);
  if (partial.avatarColor !== undefined) pairs.push([STORAGE_KEYS.AVATAR_COLOR, partial.avatarColor]);
  if (partial.avatarIcon !== undefined) pairs.push([STORAGE_KEYS.AVATAR_ICON, partial.avatarIcon]);
  if (partial.serverUrl !== undefined) {
    pairs.push([STORAGE_KEYS.SERVER_URL, partial.serverUrl.trim().replace(/\/$/, '')]);
  }
  if (partial.deckStyle !== undefined) pairs.push([STORAGE_KEYS.DECK_STYLE, partial.deckStyle]);
  if (partial.soundMuted !== undefined) {
    pairs.push([STORAGE_KEYS.SOUND_MUTED, partial.soundMuted ? 'true' : 'false']);
  }
  if (pairs.length > 0) {
    await AsyncStorage.multiSet(pairs);
  }
}

import { useCallback, useEffect, useRef } from 'react';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

export type SoundEffectName = 'card_play' | 'trick_win' | 'scopa' | 'turn';

const SOUND_SOURCES: Record<SoundEffectName, number> = {
  card_play: require('../../assets/sounds/card_play.wav'),
  trick_win: require('../../assets/sounds/trick_win.wav'),
  scopa: require('../../assets/sounds/scopa.wav'),
  turn: require('../../assets/sounds/turn.wav'),
};

export function useSoundAndHaptics(muted: boolean) {
  const playersRef = useRef<Partial<Record<SoundEffectName, AudioPlayer>>>({});
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    let mounted = true;

    async function preload() {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          interruptionMode: 'mixWithOthers',
        });
        for (const key of Object.keys(SOUND_SOURCES) as SoundEffectName[]) {
          if (!mounted) return;
          const player = createAudioPlayer(SOUND_SOURCES[key]);
          player.volume = 0.75;
          playersRef.current[key] = player;
        }
      } catch {
        // Audio preload optional in headless/simulator environments
      }
    }

    preload();

    return () => {
      mounted = false;
      Object.values(playersRef.current).forEach((p) => {
        try {
          p?.remove();
        } catch {
          // Ignore cleanup errors
        }
      });
      playersRef.current = {};
    };
  }, []);

  const playSound = useCallback(async (name: SoundEffectName) => {
    if (mutedRef.current) return;
    try {
      const player = playersRef.current[name];
      if (player) {
        await player.seekTo(0);
        player.play();
      }
    } catch {
      // Ignore playback interruption
    }
  }, []);

  const triggerCardHaptic = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const triggerCaptureHaptic = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }, []);

  const triggerScopaHaptic = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  const triggerErrorHaptic = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  }, []);

  return {
    playSound,
    triggerCardHaptic,
    triggerCaptureHaptic,
    triggerScopaHaptic,
    triggerErrorHaptic,
  };
}

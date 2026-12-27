import { useCallback, useEffect, useRef, useState } from 'react';
import { GameAction } from '@bisca/shared';
import {
  parseVoiceAuctionTranscript,
  validateVoiceAuctionCommand,
} from '../lib/voiceBidParser';

let SpeechMod: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mod = require('expo-speech-recognition');
  SpeechMod = mod?.ExpoSpeechRecognitionModule ?? null;
} catch {
  SpeechMod = null;
}

const CONTEXTUAL_HINTS = [
  'passo',
  'lascio',
  'sessantuno',
  'sessantadue',
  'sessantacinque',
  'settanta',
  'settantacinque',
  'ottanta',
  'novanta',
  'cento',
  'centoventi',
];

interface UseVoiceAuctionParams {
  /** Active only when gameType === 'briscola5', phase === 'bidding', isMyTurn, and mic is ON */
  active: boolean;
  minNextBid: number;
  canPass: boolean;
  onValidAction: (action: GameAction) => void;
}

export interface VoiceAuctionState {
  supported: boolean;
  listening: boolean;
  transcript: string;
  feedback: string | null;
  feedbackIsError: boolean;
}

export function useVoiceAuction({
  active,
  minNextBid,
  canPass,
  onValidAction,
}: UseVoiceAuctionParams): VoiceAuctionState {
  const supported = Boolean(SpeechMod && typeof SpeechMod.start === 'function');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  const submittedForTurnRef = useRef(false);
  const activeRef = useRef(active);
  const minBidRef = useRef(minNextBid);
  const canPassRef = useRef(canPass);
  const onValidRef = useRef(onValidAction);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  activeRef.current = active;
  minBidRef.current = minNextBid;
  canPassRef.current = canPass;
  onValidRef.current = onValidAction;

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopRecognizer = useCallback(() => {
    clearRestartTimer();
    if (!supported) return;
    try {
      SpeechMod.stop?.();
    } catch {
      // ignore if already stopped
    }
    setListening(false);
  }, [clearRestartTimer, supported]);

  const startRecognizer = useCallback(async () => {
    if (!supported || !activeRef.current || submittedForTurnRef.current) return;
    try {
      if (typeof SpeechMod.requestPermissionsAsync === 'function') {
        const perm = await SpeechMod.requestPermissionsAsync();
        if (!perm?.granted) {
          setFeedback('Permesso microfono/voce non concesso.');
          setFeedbackIsError(true);
          return;
        }
      }
      if (!activeRef.current || submittedForTurnRef.current) return;
      SpeechMod.start({
        lang: 'it-IT',
        interimResults: true,
        continuous: false,
        maxAlternatives: 3,
        contextualStrings: CONTEXTUAL_HINTS,
      });
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [supported]);

  useEffect(() => {
    if (!supported) return;

    const resultSub = SpeechMod.addListener?.('result', (ev: any) => {
      if (!activeRef.current || submittedForTurnRef.current) return;
      const results: { transcript?: string }[] = ev?.results ?? [];
      if (results.length === 0) return;

      const primaryText = results[0]?.transcript ?? '';
      setTranscript(primaryText);

      // Try all returned alternatives (improves numeric recognition accuracy)
      for (const alt of results) {
        const parsed = parseVoiceAuctionTranscript(alt?.transcript ?? '');
        if (!parsed) continue;

        const check = validateVoiceAuctionCommand(
          parsed,
          minBidRef.current,
          canPassRef.current
        );

        if (check.valid) {
          // Only commit interim results immediately if final OR clearly complete number/pass
          if (ev?.isFinal || parsed.kind === 'pass' || parsed.value >= 61) {
            submittedForTurnRef.current = true;
            setFeedback(check.label);
            setFeedbackIsError(false);
            stopRecognizer();
            onValidRef.current(check.action);
            return;
          }
        } else if (ev?.isFinal) {
          setFeedback(check.reason);
          setFeedbackIsError(true);
          return;
        }
      }
    });

    const endSub = SpeechMod.addListener?.('end', () => {
      setListening(false);
      if (activeRef.current && !submittedForTurnRef.current) {
        clearRestartTimer();
        restartTimerRef.current = setTimeout(() => {
          if (activeRef.current && !submittedForTurnRef.current) {
            startRecognizer();
          }
        }, 450);
      }
    });

    const errorSub = SpeechMod.addListener?.('error', (ev: any) => {
      setListening(false);
      const code = ev?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setFeedback('Riconoscimento vocale non attivo sul dispositivo.');
        setFeedbackIsError(true);
        return;
      }
      // On no-speech / speech-timeout, gently restart listening while it's still our auction turn
      if (activeRef.current && !submittedForTurnRef.current) {
        clearRestartTimer();
        restartTimerRef.current = setTimeout(() => {
          if (activeRef.current && !submittedForTurnRef.current) {
            startRecognizer();
          }
        }, 700);
      }
    });

    return () => {
      resultSub?.remove?.();
      endSub?.remove?.();
      errorSub?.remove?.();
    };
  }, [clearRestartTimer, startRecognizer, stopRecognizer, supported]);

  useEffect(() => {
    if (active) {
      submittedForTurnRef.current = false;
      setTranscript('');
      setFeedback(null);
      setFeedbackIsError(false);
      startRecognizer();
    } else {
      stopRecognizer();
      setTranscript('');
      setFeedback(null);
      setFeedbackIsError(false);
    }

    return () => {
      stopRecognizer();
    };
  }, [active, minNextBid, startRecognizer, stopRecognizer]);

  return {
    supported,
    listening,
    transcript,
    feedback,
    feedbackIsError,
  };
}

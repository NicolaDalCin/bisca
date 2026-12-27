export type ParsedVoiceAuctionCommand =
  | { kind: 'pass'; raw: string }
  | { kind: 'bid'; value: number; raw: string };

const ITALIAN_UNITS: Record<string, number> = {
  uno: 1,
  un: 1,
  due: 2,
  tre: 3,
  quattro: 4,
  cinque: 5,
  sei: 6,
  sette: 7,
  otto: 8,
  nove: 9,
};

const ITALIAN_TENS: Record<string, number> = {
  sessanta: 60,
  sessant: 60,
  settanta: 70,
  settant: 70,
  ottanta: 80,
  ottant: 80,
  novanta: 90,
  novant: 90,
};

const ITALIAN_TEENS: Record<string, number> = {
  dieci: 10,
  undici: 11,
  dodici: 12,
  tredici: 13,
  quattordici: 14,
  quindici: 15,
  sedici: 16,
  diciassette: 17,
  diciotto: 18,
  diciannove: 19,
  venti: 20,
};

const PASS_KEYWORDS = /\b(passo|lascio|salto|rinuncio|basta|non chiamo|niente)\b/i;

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseItalianNumberWord(token: string): number | null {
  if (/^\d{1,3}$/.test(token)) {
    const n = parseInt(token, 10);
    return Number.isFinite(n) ? n : null;
  }

  // Exact "cento" or "cento..." compounds (100..120)
  if (token === 'cento') return 100;
  if (token.startsWith('cento')) {
    const rest = token.slice(5);
    if (rest in ITALIAN_UNITS) return 100 + ITALIAN_UNITS[rest];
    if (rest in ITALIAN_TEENS) return 100 + ITALIAN_TEENS[rest];
  }

  // Exact tens (sessanta, settanta, ottanta, novanta) or compound (sessantuno, settantacinque, ottantotto...)
  for (const [prefix, tensVal] of Object.entries(ITALIAN_TENS)) {
    if (token === prefix && prefix.endsWith('a')) {
      return tensVal;
    }
    if (token.startsWith(prefix) && token.length > prefix.length) {
      const unitPart = token.slice(prefix.length);
      if (unitPart in ITALIAN_UNITS) {
        return tensVal + ITALIAN_UNITS[unitPart];
      }
    }
  }

  return null;
}

/**
 * Parses an Italian speech transcript during Briscola a 5 auction into either a PASS or a numeric BID.
 * Checks digits (e.g. "65", "chiamo 72") and spoken Italian numbers ("sessantacinque", "cento cinque", "centoventi").
 */
export function parseVoiceAuctionTranscript(
  transcript: string
): ParsedVoiceAuctionCommand | null {
  const clean = normalizeText(transcript);
  if (!clean) return null;

  if (PASS_KEYWORDS.test(clean)) {
    return { kind: 'pass', raw: transcript.trim() };
  }

  // 1. Direct digits anywhere in the transcript (take the last spoken number if corrected mid-sentence)
  const digitMatches = clean.match(/\b\d{2,3}\b/g);
  if (digitMatches && digitMatches.length > 0) {
    for (let i = digitMatches.length - 1; i >= 0; i--) {
      const val = parseInt(digitMatches[i], 10);
      if (val >= 1 && val <= 150) {
        return { kind: 'bid', value: val, raw: transcript.trim() };
      }
    }
  }

  // 2. Spoken Italian words (including split forms like "cento cinque" or "sessanta tre")
  const tokens = clean.split(' ');
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : '';

    if (prev === 'cento') {
      if (t in ITALIAN_UNITS) {
        return { kind: 'bid', value: 100 + ITALIAN_UNITS[t], raw: transcript.trim() };
      }
      if (t in ITALIAN_TEENS) {
        return { kind: 'bid', value: 100 + ITALIAN_TEENS[t], raw: transcript.trim() };
      }
    }

    if (prev in ITALIAN_TENS && t in ITALIAN_UNITS) {
      return {
        kind: 'bid',
        value: ITALIAN_TENS[prev] + ITALIAN_UNITS[t],
        raw: transcript.trim(),
      };
    }

    const single = parseItalianNumberWord(t);
    if (single !== null) {
      return { kind: 'bid', value: single, raw: transcript.trim() };
    }
  }

  return null;
}

export function validateVoiceAuctionCommand(
  cmd: ParsedVoiceAuctionCommand,
  minNextBid: number,
  canPass: boolean
):
  | { valid: true; action: { type: 'BRISCOLA5_PASS' } | { type: 'BRISCOLA5_BID'; bid: number }; label: string }
  | { valid: false; reason: string } {
  if (cmd.kind === 'pass') {
    if (!canPass) {
      return {
        valid: false,
        reason: 'Tutti gli altri hanno passato: devi chiamare almeno 61!',
      };
    }
    return {
      valid: true,
      action: { type: 'BRISCOLA5_PASS' },
      label: 'Passo (vocale)',
    };
  }

  if (cmd.value < minNextBid) {
    return {
      valid: false,
      reason: `Hai detto ${cmd.value}: serve almeno ${minNextBid} (o di’ "Passo").`,
    };
  }
  if (cmd.value > 120) {
    return {
      valid: false,
      reason: `Hai detto ${cmd.value}: il massimo è 120.`,
    };
  }

  return {
    valid: true,
    action: { type: 'BRISCOLA5_BID', bid: cmd.value },
    label: `Chiamata vocale: ${cmd.value}!`,
  };
}

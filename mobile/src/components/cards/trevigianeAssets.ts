import { ImageSourcePropType } from 'react-native';
import { ItalianSuit } from '@bisca/shared';

export const TREVIGIANE_BACK: ImageSourcePropType = require('../../../assets/cards/trevigiane/back.png');

export const TREVIGIANE_CARDS: Record<ItalianSuit, Record<number, ImageSourcePropType>> = {
  denari: {
    1: require('../../../assets/cards/trevigiane/denari_1.png'),
    2: require('../../../assets/cards/trevigiane/denari_2.png'),
    3: require('../../../assets/cards/trevigiane/denari_3.png'),
    4: require('../../../assets/cards/trevigiane/denari_4.png'),
    5: require('../../../assets/cards/trevigiane/denari_5.png'),
    6: require('../../../assets/cards/trevigiane/denari_6.png'),
    7: require('../../../assets/cards/trevigiane/denari_7.png'),
    8: require('../../../assets/cards/trevigiane/denari_8.png'),
    9: require('../../../assets/cards/trevigiane/denari_9.png'),
    10: require('../../../assets/cards/trevigiane/denari_10.png'),
  },
  coppe: {
    1: require('../../../assets/cards/trevigiane/coppe_1.png'),
    2: require('../../../assets/cards/trevigiane/coppe_2.png'),
    3: require('../../../assets/cards/trevigiane/coppe_3.png'),
    4: require('../../../assets/cards/trevigiane/coppe_4.png'),
    5: require('../../../assets/cards/trevigiane/coppe_5.png'),
    6: require('../../../assets/cards/trevigiane/coppe_6.png'),
    7: require('../../../assets/cards/trevigiane/coppe_7.png'),
    8: require('../../../assets/cards/trevigiane/coppe_8.png'),
    9: require('../../../assets/cards/trevigiane/coppe_9.png'),
    10: require('../../../assets/cards/trevigiane/coppe_10.png'),
  },
  spade: {
    1: require('../../../assets/cards/trevigiane/spade_1.png'),
    2: require('../../../assets/cards/trevigiane/spade_2.png'),
    3: require('../../../assets/cards/trevigiane/spade_3.png'),
    4: require('../../../assets/cards/trevigiane/spade_4.png'),
    5: require('../../../assets/cards/trevigiane/spade_5.png'),
    6: require('../../../assets/cards/trevigiane/spade_6.png'),
    7: require('../../../assets/cards/trevigiane/spade_7.png'),
    8: require('../../../assets/cards/trevigiane/spade_8.png'),
    9: require('../../../assets/cards/trevigiane/spade_9.png'),
    10: require('../../../assets/cards/trevigiane/spade_10.png'),
  },
  bastoni: {
    1: require('../../../assets/cards/trevigiane/bastoni_1.png'),
    2: require('../../../assets/cards/trevigiane/bastoni_2.png'),
    3: require('../../../assets/cards/trevigiane/bastoni_3.png'),
    4: require('../../../assets/cards/trevigiane/bastoni_4.png'),
    5: require('../../../assets/cards/trevigiane/bastoni_5.png'),
    6: require('../../../assets/cards/trevigiane/bastoni_6.png'),
    7: require('../../../assets/cards/trevigiane/bastoni_7.png'),
    8: require('../../../assets/cards/trevigiane/bastoni_8.png'),
    9: require('../../../assets/cards/trevigiane/bastoni_9.png'),
    10: require('../../../assets/cards/trevigiane/bastoni_10.png'),
  },
};

export function getTrevigianeCardImage(suit: string, rank: number): ImageSourcePropType | null {
  const s = suit as ItalianSuit;
  if (!(s in TREVIGIANE_CARDS)) return null;
  const clampedRank = rank === 14 ? 1 : rank >= 11 && rank <= 13 ? rank - 3 : rank;
  return TREVIGIANE_CARDS[s]?.[clampedRank] ?? null;
}

import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, DeckStyle, getCardFullNameIT } from '@bisca/shared';
import { COLORS, RADIUS } from '../../theme/tokens';
import { PlayingCard } from '../cards/PlayingCard';

interface ScopaCaptureModalProps {
  visible: boolean;
  playedCard: Card;
  options: Card[][];
  deckStyle: DeckStyle;
  onSelect: (optionIndex: number) => void;
}

export const ScopaCaptureModal: React.FC<ScopaCaptureModalProps> = ({
  visible,
  playedCard,
  options,
  deckStyle,
  onSelect,
}) => {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Scegli la presa</Text>
          <Text style={styles.subtitle}>
            Hai giocato {getCardFullNameIT(playedCard)}. Quale combinazione vuoi prendere?
          </Text>

          <ScrollView contentContainerStyle={styles.optionsList}>
            {options.map((combo, idx) => (
              <Pressable
                key={idx}
                onPress={() => onSelect(idx)}
                style={({ pressed }) => [
                  styles.optionRow,
                  pressed && styles.optionRowPressed,
                ]}
              >
                <View style={styles.cardsRow}>
                  {combo.map((card) => (
                    <PlayingCard
                      key={card.id}
                      card={card}
                      deckStyle={deckStyle}
                      size="sm"
                    />
                  ))}
                </View>
                <Text style={styles.optionLabel}>
                  {combo.map((c) => getCardFullNameIT(c)).join(' + ')}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 12, 8, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: COLORS.goldDim,
    padding: 18,
  },
  title: {
    color: COLORS.gold,
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  optionsList: {
    gap: 10,
  },
  optionRow: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    alignItems: 'center',
    gap: 8,
  },
  optionRowPressed: {
    borderColor: COLORS.gold,
    backgroundColor: '#1E4634',
  },
  cardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  optionLabel: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
});

import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GameType } from '@bisca/shared';
import { GAMES_META } from '../../lib/gameRules';
import { COLORS, RADIUS } from '../../theme/tokens';

interface RulesModalProps {
  visible: boolean;
  gameType: GameType;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ visible, gameType, onClose }) => {
  const meta = GAMES_META[gameType];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Regole · {meta.title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={COLORS.textSecondary} />
            </Pressable>
          </View>
          <Text style={styles.subtitle}>{meta.subtitle}</Text>

          <ScrollView contentContainerStyle={styles.list}>
            {meta.rules.map((rule, i) => (
              <View key={i} style={styles.ruleItem}>
                <View style={styles.bullet}>
                  <Text style={styles.bulletText}>{i + 1}</Text>
                </View>
                <Text style={styles.ruleText}>{rule}</Text>
              </View>
            ))}
          </ScrollView>

          <Pressable style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Ho capito</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 12, 8, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 18,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: COLORS.gold,
    fontSize: 18,
    fontWeight: '800',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  list: {
    gap: 10,
    paddingVertical: 6,
  },
  ruleItem: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  bullet: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  bulletText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '800',
  },
  ruleText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 13.5,
    lineHeight: 19,
  },
  closeBtn: {
    backgroundColor: COLORS.gold,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginTop: 4,
  },
  closeBtnText: {
    color: '#1A1405',
    fontWeight: '800',
    fontSize: 14,
  },
});

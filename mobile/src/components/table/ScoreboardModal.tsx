import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GameClientView, Player } from '@bisca/shared';
import { COLORS, RADIUS } from '../../theme/tokens';

interface ScoreboardModalProps {
  visible: boolean;
  view: GameClientView;
  players: Player[];
  isHost: boolean;
  onNextRound: () => void;
  onRematch: () => void;
  onReturnLobby: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  visible,
  view,
  players,
  isHost,
  onNextRound,
  onRematch,
  onReturnLobby,
}) => {
  const isGameOver = view.phase === 'game_over';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Ionicons
              name={isGameOver ? 'trophy' : 'ribbon'}
              size={30}
              color={COLORS.gold}
            />
            <Text style={styles.title}>
              {isGameOver
                ? view.winnerLabel || 'Partita conclusa'
                : `Fine Mano ${view.roundNumber}`}
            </Text>
            <Text style={styles.subtitle}>{view.lastActionText}</Text>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={{ gap: 10 }}>
            {/* BRISCOLA BREAKDOWN */}
            {view.gameType === 'briscola' && view.specific.briscolaBreakdown && (
              <View style={styles.tableBox}>
                {view.specific.briscolaBreakdown.map((row) => (
                  <View key={row.key} style={styles.statRow}>
                    <Text style={styles.statLabel}>{row.label}</Text>
                    <View style={styles.statRight}>
                      <Text style={styles.statBig}>{row.roundPoints} pt</Text>
                      {(view.specific.briscolaTargetSets ?? 1) > 1 && (
                        <Text style={styles.statSub}>Mani: {row.setsWon}</Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* SCOPA BREAKDOWN */}
            {view.gameType === 'scopa' && view.specific.scopaBreakdown && (
              <View style={styles.tableBox}>
                {view.specific.scopaBreakdown.map((b) => (
                  <View key={b.key} style={styles.scopaBlock}>
                    <View style={styles.statRow}>
                      <Text style={styles.statLabel}>{b.label}</Text>
                      <Text style={styles.statBig}>
                        +{b.totalRoundPoints} (Tot: {b.cumulativeScore})
                      </Text>
                    </View>
                    <Text style={styles.detailLine}>
                      Carte: {b.cardsCount} ({b.pointsCards ? '+1' : '0'}) · Denari: {b.denariCount} ({b.pointsDenari ? '+1' : '0'})
                    </Text>
                    <Text style={styles.detailLine}>
                      Settebello: {b.hasSettebello ? 'Sì (+1)' : 'No'} · Primiera: {b.primieraScore} ({b.pointsPrimiera ? '+1' : '0'}) · Scope: {b.scopeCount}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* TRESSETTE BREAKDOWN */}
            {view.gameType === 'tressette' && view.specific.tressetteBreakdown && (
              <View style={styles.tableBox}>
                {view.specific.tressetteBreakdown.map((b) => (
                  <View key={b.key} style={styles.scopaBlock}>
                    <View style={styles.statRow}>
                      <Text style={styles.statLabel}>{b.label}</Text>
                      <Text style={styles.statBig}>
                        +{b.roundPoints} pt (Tot: {b.cumulativeScore}/{view.specific.tressetteTargetScore ?? 21})
                      </Text>
                    </View>
                    <Text style={styles.detailLine}>
                      Terzi accumulati: {b.rawThirds}/3{b.gotLastTrick ? ' (incl. Ultima presa +1)' : ''}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* DURAK RESULT */}
            {view.gameType === 'durak' && view.specific.durak && (
              <View style={styles.tableBox}>
                {players.map((p) => {
                  const isDurak = view.specific.durak?.durakPlayerId === p.id;
                  return (
                    <View key={p.id} style={styles.statRow}>
                      <Text style={styles.statLabel}>{p.nickname}</Text>
                      <Text
                        style={[
                          styles.statBig,
                          { color: isDurak ? COLORS.danger : COLORS.success },
                        ]}
                      >
                        {isDurak ? 'DURAK' : 'SALVO'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {/* BISCA (OH HELL) STANDINGS */}
            {view.gameType === 'bisca' && view.specific.bisca && (
              <View style={styles.tableBox}>
                {[...players]
                  .sort((a, b) => (view.scores[b.id] ?? 0) - (view.scores[a.id] ?? 0))
                  .map((p, idx) => {
                    const lastRound =
                      view.specific.bisca?.roundHistory[
                        view.specific.bisca.roundHistory.length - 1
                      ];
                    const res = lastRound?.results[p.id];
                    return (
                      <View key={p.id} style={styles.scopaBlock}>
                        <View style={styles.statRow}>
                          <Text style={styles.statLabel}>
                            #{idx + 1} {p.nickname}
                          </Text>
                          <Text style={styles.statBig}>{view.scores[p.id] ?? 0} pt</Text>
                        </View>
                        {res && (
                          <Text style={styles.detailLine}>
                            Dichiarate: {res.bid} · Fatte: {res.tricks} ({res.delta >= 0 ? `+${res.delta}` : res.delta} pt)
                          </Text>
                        )}
                      </View>
                    );
                  })}
              </View>
            )}
          </ScrollView>

          <View style={styles.actions}>
            {!isGameOver && (
              <Pressable style={styles.primaryBtn} onPress={onNextRound}>
                <Text style={styles.primaryBtnText}>Prossima Mano</Text>
              </Pressable>
            )}

            {isGameOver && isHost && (
              <Pressable style={styles.primaryBtn} onPress={onRematch}>
                <Text style={styles.primaryBtnText}>Rivincita</Text>
              </Pressable>
            )}

            {isHost ? (
              <Pressable style={styles.secondaryBtn} onPress={onReturnLobby}>
                <Text style={styles.secondaryBtnText}>Torna in Lobby</Text>
              </Pressable>
            ) : (
              isGameOver && (
                <Text style={styles.waitingHost}>
                  In attesa che l’host avvii una rivincita o torni in lobby...
                </Text>
              )
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 12, 8, 0.84)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: COLORS.goldDim,
    padding: 20,
    gap: 14,
  },
  header: {
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: COLORS.gold,
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  body: {
    maxHeight: 300,
  },
  tableBox: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    gap: 10,
  },
  scopaBlock: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    paddingBottom: 8,
    gap: 3,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statLabel: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  statRight: {
    alignItems: 'flex-end',
  },
  statBig: {
    color: COLORS.gold,
    fontSize: 15,
    fontWeight: '800',
  },
  statSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  detailLine: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    backgroundColor: COLORS.gold,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#1A1405',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryBtn: {
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  waitingHost: {
    color: COLORS.textMuted,
    fontSize: 12,
    textAlign: 'center',
  },
});

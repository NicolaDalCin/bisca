import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GameClientView, getCardFullNameIT, Player } from '@bisca/shared';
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
          {/* Celebratory reveal header */}
          <View style={styles.header}>
            <View style={styles.trophyCircle}>
              <Ionicons
                name={isGameOver ? 'trophy' : 'ribbon'}
                size={28}
                color={COLORS.goldBright}
              />
            </View>
            <Text style={styles.eyebrow}>
              {isGameOver ? 'RISULTATO FINALE' : `CONTEGGIO MANO ${view.roundNumber}`}
            </Text>
            <Text style={styles.title}>
              {isGameOver
                ? view.winnerLabel || 'Partita conclusa'
                : view.gameType === 'briscola5' && view.winnerLabel
                  ? `Vincono ${view.winnerLabel}`
                  : 'Punti svelati!'}
            </Text>
            <Text style={styles.subtitle}>{view.lastActionText}</Text>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* BRISCOLA A 5 BREAKDOWN */}
            {view.gameType === 'briscola5' && view.specific.briscola5?.breakdown && (
              <>
                {(() => {
                  const br = view.specific.briscola5!.breakdown!;
                  return (
                    <>
                      <View
                        style={[
                          styles.scoreRowCard,
                          br.callerWon ? styles.scoreRowWinner : styles.scoreRowDanger,
                        ]}
                      >
                        <View style={styles.statRow}>
                          <Text style={styles.statLabel}>
                            Chiamata: {getCardFullNameIT(br.calledCard)}
                          </Text>
                          <Text style={styles.statBig}>Obiettivo {br.targetBid} pt</Text>
                        </View>
                        <Text style={styles.detailLine}>
                          Chiamante{br.isSoloCall ? ' (da solo)' : ' + Socio'}:{' '}
                          {br.callerTeamPoints} pt · Difensori: {br.defendersPoints} pt
                        </Text>
                      </View>

                      {br.deltas.map((d) => {
                        const positive = d.delta > 0;
                        return (
                          <View
                            key={d.playerId}
                            style={[
                              styles.scoreRowCard,
                              positive && styles.scoreRowWinner,
                            ]}
                          >
                            <View style={styles.statRow}>
                              <View style={styles.labelRow}>
                                <Text style={styles.statLabel}>{d.label}</Text>
                                <View style={styles.miniPill}>
                                  <Text style={styles.miniPillText}>{d.role}</Text>
                                </View>
                              </View>
                              <View style={styles.statRight}>
                                <Text
                                  style={[
                                    styles.statBig,
                                    { color: positive ? COLORS.success : '#FCA5A5' },
                                  ]}
                                >
                                  {d.delta >= 0 ? `+${d.delta}` : d.delta}
                                </Text>
                                <Text style={styles.statSub}>Totale: {d.totalScore}</Text>
                              </View>
                            </View>
                          </View>
                        );
                      })}
                    </>
                  );
                })()}
              </>
            )}

            {/* BRISCOLA BREAKDOWN */}
            {view.gameType === 'briscola' && view.specific.briscolaBreakdown && (
              <>
                {(() => {
                  const rows = view.specific.briscolaBreakdown!;
                  const maxPts = Math.max(...rows.map((r) => r.roundPoints));
                  const topCount = rows.filter((r) => r.roundPoints === maxPts).length;
                  return rows.map((row) => {
                    const isTop = row.roundPoints === maxPts && topCount === 1;
                    const pct = Math.min(100, Math.round((row.roundPoints / 120) * 100));
                    return (
                      <View
                        key={row.key}
                        style={[styles.scoreRowCard, isTop && styles.scoreRowWinner]}
                      >
                        <View style={styles.statRow}>
                          <View style={styles.labelRow}>
                            {isTop && (
                              <Ionicons name="trophy" size={14} color={COLORS.gold} />
                            )}
                            <Text style={styles.statLabel}>{row.label}</Text>
                          </View>
                          <View style={styles.statRight}>
                            <Text style={[styles.statBig, isTop && { color: COLORS.goldBright }]}>
                              {row.roundPoints} pt
                            </Text>
                            {(view.specific.briscolaTargetSets ?? 1) > 1 && (
                              <Text style={styles.statSub}>Mani vinte: {row.setsWon}</Text>
                            )}
                          </View>
                        </View>
                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                width: `${pct}%`,
                                backgroundColor: isTop ? COLORS.gold : COLORS.textMuted,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  });
                })()}
              </>
            )}

            {/* SCOPA BREAKDOWN */}
            {view.gameType === 'scopa' && view.specific.scopaBreakdown && (
              <>
                {view.specific.scopaBreakdown.map((b) => {
                  const maxTot = Math.max(
                    ...view.specific.scopaBreakdown!.map((x) => x.cumulativeScore)
                  );
                  const isTop = b.cumulativeScore === maxTot && maxTot > 0;
                  return (
                    <View
                      key={b.key}
                      style={[styles.scoreRowCard, isTop && styles.scoreRowWinner]}
                    >
                      <View style={styles.statRow}>
                        <Text style={styles.statLabel}>{b.label}</Text>
                        <View style={styles.statRight}>
                          <Text style={styles.statBig}>{b.cumulativeScore} pt</Text>
                          <Text style={styles.statSub}>+{b.totalRoundPoints} in questa mano</Text>
                        </View>
                      </View>
                      <View style={styles.chipWrap}>
                        <View style={[styles.miniPill, b.pointsCards > 0 && styles.miniPillHit]}>
                          <Text style={styles.miniPillText}>Carte {b.cardsCount}</Text>
                        </View>
                        <View style={[styles.miniPill, b.pointsDenari > 0 && styles.miniPillHit]}>
                          <Text style={styles.miniPillText}>Denari {b.denariCount}</Text>
                        </View>
                        <View style={[styles.miniPill, b.hasSettebello && styles.miniPillHit]}>
                          <Text style={styles.miniPillText}>
                            Settebello {b.hasSettebello ? '+1' : 'No'}
                          </Text>
                        </View>
                        <View style={[styles.miniPill, b.hasReBello && styles.miniPillHit]}>
                          <Text style={styles.miniPillText}>
                            Re Bello {b.hasReBello ? '+1' : 'No'}
                          </Text>
                        </View>
                        <View style={[styles.miniPill, b.napoliCount >= 3 && styles.miniPillHit]}>
                          <Text style={styles.miniPillText}>
                            {b.napoliCount >= 3
                              ? `Napoli (1–${b.napoliCount}) +${b.pointsNapoli} pt`
                              : 'Napoli No'}
                          </Text>
                        </View>
                        <View style={[styles.miniPill, b.pointsPrimiera > 0 && styles.miniPillHit]}>
                          <Text style={styles.miniPillText}>Primiera {b.primieraScore}</Text>
                        </View>
                        {b.scopeCount > 0 && (
                          <View style={[styles.miniPill, styles.miniPillHit]}>
                            <Text style={styles.miniPillText}>Scope +{b.scopeCount}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {/* TRESSETTE BREAKDOWN */}
            {view.gameType === 'tressette' && view.specific.tressetteBreakdown && (
              <>
                {view.specific.tressetteBreakdown.map((b) => {
                  const target = view.specific.tressetteTargetScore ?? 21;
                  const maxTot = Math.max(
                    ...view.specific.tressetteBreakdown!.map((x) => x.cumulativeScore)
                  );
                  const isTop = b.cumulativeScore === maxTot && maxTot > 0;
                  return (
                    <View
                      key={b.key}
                      style={[styles.scoreRowCard, isTop && styles.scoreRowWinner]}
                    >
                      <View style={styles.statRow}>
                        <Text style={styles.statLabel}>{b.label}</Text>
                        <View style={styles.statRight}>
                          <Text style={styles.statBig}>
                            {b.cumulativeScore}/{target} pt
                          </Text>
                          <Text style={styles.statSub}>+{b.roundPoints} in questa mano</Text>
                        </View>
                      </View>
                      <Text style={styles.detailLine}>
                        Figure e Assi: {b.rawThirds}/3
                        {b.gotLastTrick ? ' · Ultima presa (+1)' : ''}
                      </Text>
                    </View>
                  );
                })}
              </>
            )}

            {/* DURAK RESULT */}
            {view.gameType === 'durak' && view.specific.durak && (
              <>
                {players.map((p) => {
                  const isDurak = view.specific.durak?.durakPlayerId === p.id;
                  return (
                    <View
                      key={p.id}
                      style={[
                        styles.scoreRowCard,
                        isDurak ? styles.scoreRowDanger : styles.scoreRowWinner,
                      ]}
                    >
                      <View style={styles.statRow}>
                        <Text style={styles.statLabel}>{p.nickname}</Text>
                        <View
                          style={[
                            styles.badgePill,
                            {
                              backgroundColor: isDurak
                                ? COLORS.dangerSoft
                                : COLORS.successSoft,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgePillText,
                              { color: isDurak ? '#FCA5A5' : COLORS.success },
                            ]}
                          >
                            {isDurak ? 'DURAK' : 'SALVO'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {/* BISCA TREVIGIANA (3 VITE + BONUS +1 SU 3+) STANDINGS */}
            {view.gameType === 'bisca' && view.specific.bisca && (
              <>
                {[...players]
                  .sort(
                    (a, b) =>
                      (view.specific.bisca?.lives[b.id] ?? 0) -
                      (view.specific.bisca?.lives[a.id] ?? 0)
                  )
                  .map((p, idx) => {
                    const lastRound =
                      view.specific.bisca?.roundHistory[
                        view.specific.bisca.roundHistory.length - 1
                      ];
                    const res = lastRound?.results[p.id];
                    const lives = view.specific.bisca?.lives[p.id] ?? 0;
                    const eliminated = lives <= 0;
                    const gainedBonus = Boolean(res && res.livesGained > 0 && !eliminated);
                    const hit = Boolean(res && res.livesLost === 0 && !eliminated);
                    const hearts =
                      lives <= 0
                        ? '💀'
                        : lives <= 5
                          ? '❤️'.repeat(lives) + '🖤'.repeat(Math.max(0, 3 - lives))
                          : `❤️ ×${lives}`;
                    return (
                      <View
                        key={p.id}
                        style={[
                          styles.scoreRowCard,
                          (gainedBonus || (idx === 0 && !eliminated)) && styles.scoreRowWinner,
                          eliminated && styles.scoreRowDanger,
                        ]}
                      >
                        <View style={styles.statRow}>
                          <View style={styles.labelRow}>
                            <Text style={styles.rankIndex}>{idx + 1}°</Text>
                            <Text style={styles.statLabel}>{p.nickname}</Text>
                          </View>
                          <Text style={styles.statBig}>{hearts}</Text>
                        </View>
                        {res && (
                          <View style={styles.biscaDeltaRow}>
                            <Text style={styles.detailLine}>
                              {eliminated && res.livesLost === 0
                                ? 'Già eliminato'
                                : `Chiamate ${res.bid} · Fatte ${res.tricks}`}
                            </Text>
                            <Text
                              style={[
                                styles.deltaTag,
                                {
                                  color: gainedBonus
                                    ? COLORS.goldBright
                                    : hit
                                      ? COLORS.success
                                      : '#FCA5A5',
                                },
                              ]}
                            >
                              {eliminated
                                ? 'ELIMINATO'
                                : gainedBonus
                                  ? `+1 vita! (chiamata da ${res.bid} azzeccata)`
                                  : res.livesLost === 0
                                    ? 'Salvo!'
                                    : `-${res.livesLost} ${res.livesLost === 1 ? 'vita' : 'vite'}`}
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })}
              </>
            )}
          </ScrollView>

          <View style={styles.actions}>
            {!isGameOver && (
              <Pressable style={styles.primaryBtn} onPress={onNextRound}>
                <Text style={styles.primaryBtnText}>Prossima Mano</Text>
                <Ionicons name="arrow-forward" size={16} color="#1A1405" />
              </Pressable>
            )}

            {isGameOver && isHost && (
              <Pressable style={styles.primaryBtn} onPress={onRematch}>
                <Ionicons name="refresh" size={16} color="#1A1405" />
                <Text style={styles.primaryBtnText}>Gioca Ancora</Text>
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
    backgroundColor: 'rgba(3, 12, 8, 0.86)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    backgroundColor: '#0C2118',
    borderRadius: RADIUS.xxl,
    borderWidth: 1.4,
    borderColor: 'rgba(227, 182, 91, 0.45)',
    padding: 20,
    gap: 14,
  },
  header: {
    alignItems: 'center',
    gap: 4,
  },
  trophyCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(227, 182, 91, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(227, 182, 91, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  eyebrow: {
    color: COLORS.gold,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 17,
  },
  body: {
    maxHeight: 320,
  },
  bodyContent: {
    gap: 8,
  },
  scoreRowCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
  },
  scoreRowWinner: {
    backgroundColor: 'rgba(227, 182, 91, 0.10)',
    borderColor: 'rgba(227, 182, 91, 0.38)',
  },
  scoreRowDanger: {
    backgroundColor: 'rgba(224, 85, 85, 0.10)',
    borderColor: 'rgba(224, 85, 85, 0.35)',
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  rankIndex: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '900',
    width: 22,
  },
  statLabel: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '800',
  },
  statRight: {
    alignItems: 'flex-end',
  },
  statBig: {
    color: COLORS.gold,
    fontSize: 17,
    fontWeight: '900',
  },
  statSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  miniPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  miniPillHit: {
    backgroundColor: 'rgba(227, 182, 91, 0.22)',
  },
  miniPillText: {
    color: COLORS.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  detailLine: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  biscaDeltaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  deltaTag: {
    fontSize: 12,
    fontWeight: '800',
  },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgePillText: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  actions: {
    gap: 9,
    marginTop: 2,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.gold,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
  },
  primaryBtnText: {
    color: '#1A1405',
    fontSize: 15,
    fontWeight: '900',
  },
  secondaryBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 12,
    borderRadius: RADIUS.lg,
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

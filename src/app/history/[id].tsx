import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sessionReport } from '@/coach/context';
import { CardioCard, StrengthCard } from '@/components/entry-cards';
import { MuscleMap } from '@/components/muscle-map';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, SectionHeader, Stat, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock, formatDate, formatDistance, formatNumber, formatTime, formatVolume, parseClock } from '@/lib/format';
import { setsPerMuscle } from '@/lib/muscles';
import { cardioCalories, sessionDurationMin, sessionPRs, summarizeSession } from '@/lib/stats';
import type { Session } from '@/lib/types';
import { useGym } from '@/store/gym';

export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const session = useGym((s) => s.sessions.find((x) => x.id === id));
  const sessions = useGym((s) => s.sessions);
  const prefs = useGym((s) => s.prefs);
  const remove = useGym((s) => s.deleteSession);

  const extra = useMemo(() => {
    if (!session) return null;
    let kcal = 0;
    const hr: number[] = [];
    for (const e of session.entries) {
      if (e.kind !== 'cardio') continue;
      kcal += cardioCalories(e, prefs.bodyWeightKg) ?? 0;
      for (const seg of e.segments) if (seg.heartRate) hr.push(seg.heartRate);
      if (e.avgHeartRate) hr.push(e.avgHeartRate);
    }
    return {
      sum: summarizeSession(session),
      prs: sessionPRs(sessions, session, prefs.weightUnit),
      muscles: setsPerMuscle([session]),
      kcal,
      avgHr: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : undefined,
    };
  }, [session, sessions, prefs]);

  if (!session || !extra) {
    return (
      <View style={[styles.missing, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary">This session no longer exists.</ThemedText>
      </View>
    );
  }
  const { sum, prs, muscles, kcal, avgHr } = extra;
  const hasLifts = sum.sets > 0;

  return (
    <>
      <Stack.Screen options={{ title: session.title }} />
      <ScrollView
        style={background}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            {formatDate(session.startedAt)}, {formatTime(session.startedAt)}
            {session.endedAt == null ? ' · in progress' : ` – ${formatTime(session.endedAt)}`}
          </ThemedText>
          <View style={styles.grid}>
            <Stat label="Minutes" value={String(Math.round(sessionDurationMin(session)))} />
            <Stat label="Exercises" value={String(sum.exercises)} />
            <Stat label="Sets" value={String(sum.sets)} />
          </View>
          <View style={styles.grid}>
            <Stat label="Reps" value={String(sum.reps)} />
            <Stat label={`Volume (${prefs.weightUnit})`} value={formatVolume(sum.volumeKg, prefs).replace(/ (kg|lb)$/, '')} />
            <Stat label="PBs" value={String(prs.length)} />
          </View>
          {sum.cardioMin > 0 ? (
            <View style={styles.grid}>
              <Stat label="Cardio (min)" value={String(Math.round(sum.cardioMin))} />
              <Stat label="Distance" value={sum.cardioKm ? formatDistance(sum.cardioKm, prefs) : '—'} />
              <Stat label={avgHr ? 'Avg HR (bpm)' : 'Cardio kcal'} value={avgHr ? String(avgHr) : kcal ? `~${Math.round(kcal)}` : '—'} />
            </View>
          ) : null}
          {session.notes ? <ThemedText type="small">{session.notes}</ThemedText> : null}
        </Card>

        {prs.length ? (
          <Card>
            <ThemedText type="heading">New PBs</ThemedText>
            {prs.map((p) => (
              <ThemedText key={p.exercise} type="small">
                🏆 {p.exercise}: estimated 1RM {formatNumber(p.e1rm)} {prefs.weightUnit} (was {formatNumber(p.previous)})
              </ThemedText>
            ))}
          </Card>
        ) : null}

        {hasLifts ? (
          <Card>
            <ThemedText type="heading">Muscles worked</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Hard sets this session (helper muscles count half).
            </ThemedText>
            <MuscleMap sets={muscles} />
          </Card>
        ) : null}

        <SectionHeader title="Exercises" />
        {session.entries.map((e) =>
          e.kind === 'strength' ? (
            <StrengthCard key={e.id} entry={e} sessionId={session.id} prefs={prefs} />
          ) : (
            <CardioCard key={e.id} entry={e} sessionId={session.id} prefs={prefs} />
          ),
        )}
        <ThemedText type="caption" themeColor="textSecondary" style={styles.hint}>
          Tap a set number to mark it warm-up or failure; long-press a set to delete it.
        </ThemedText>

        <EditTimes session={session} />

        {session.entries.some((e) => e.kind === 'strength') ? (
          <Button
            title="Save as routine"
            kind="secondary"
            icon={{ ios: 'list.bullet.rectangle', web: 'list_alt', android: 'list_alt' }}
            onPress={() => router.push({ pathname: '/workout/routine', params: { fromSession: session.id } })}
          />
        ) : null}
        <Button
          title="Share with an AI"
          kind="secondary"
          icon={{ ios: 'square.and.arrow.up', web: 'ios_share', android: 'share' }}
          onPress={() => Share.share({ message: sessionReport(useGym.getState(), session, prefs) }).catch(() => {})}
        />
        <ThemedText type="caption" themeColor="textSecondary" style={styles.hint}>
          Sends a written summary of this workout and your recent training. Paste it into Claude or any AI for a second opinion.
        </ThemedText>
        <Button
          title="Delete session"
          kind="danger"
          onPress={() =>
            confirm('Delete this session?', `${session.title} on ${formatDate(session.startedAt)} will be removed.`, () => {
              remove(session.id);
              router.back();
            })
          }
        />
      </ScrollView>
    </>
  );
}

/** Fix start/end after the fact, e.g. when you started the session late. */
function EditTimes({ session }: { session: Session }) {
  const setTimes = useGym((s) => s.setSessionTimes);
  const [start, setStart] = useState(formatClock(session.startedAt));
  const [end, setEnd] = useState(session.endedAt != null ? formatClock(session.endedAt) : '');
  const [error, setError] = useState('');

  const save = () => {
    const startedAt = parseClock(start, session.startedAt);
    let endedAt = session.endedAt == null ? null : parseClock(end, session.startedAt);
    if (startedAt == null || (session.endedAt != null && endedAt == null)) return setError('Use 24-hour times like 18:05.');
    // An end earlier than the start means the session ran past midnight.
    if (endedAt != null && endedAt < startedAt) endedAt += 24 * 60 * 60 * 1000;
    setTimes(session.id, startedAt, endedAt);
    setError('');
  };

  return (
    <Card>
      <ThemedText type="heading">Session times</ThemedText>
      <ThemedText type="caption" themeColor="textSecondary">
        Started the workout late or forgot to finish it? Correct the times here.
      </ThemedText>
      <View style={styles.row}>
        <Field label="Started" value={start} onChangeText={setStart} placeholder="18:05" keyboardType="numbers-and-punctuation" />
        {session.endedAt != null ? <Field label="Finished" value={end} onChangeText={setEnd} placeholder="19:10" keyboardType="numbers-and-punctuation" /> : null}
        <Button title="Save" compact onPress={save} style={styles.saveBtn} />
      </View>
      {error ? (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  grid: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  saveBtn: { minHeight: 44 },
  hint: { textAlign: 'center' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

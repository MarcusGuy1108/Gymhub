import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sendToCoach } from '@/coach';
import { AddSetRow, AreaBadge, BarbellHelp, CardioCard, StrengthCard } from '@/components/entry-cards';
import { MuscleMap } from '@/components/muscle-map';
import { TreadmillPrograms } from '@/components/program-card';
import { CardioPicker, ExercisePicker } from '@/components/pickers';
import { RestTimer } from '@/components/rest-timer';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Icon, SectionHeader, Stat, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, formatDuration, formatMinutes, formatNumber, formatVolume } from '@/lib/format';
import { sameExercise } from '@/lib/exercises';
import { sessionAlerts, setsPerMuscle, weeklyAlerts, type MuscleAlert } from '@/lib/muscles';
import { weekSummary } from '@/lib/progress';
import { describeTarget, planLine, type Routine } from '@/lib/routines';
import { nextSetHint, sessionDurationMin, summarizeSession } from '@/lib/stats';
import type { RoutineExercise, Session } from '@/lib/types';
import { convertWeight } from '@/lib/units';
import { useActiveSession, useGym } from '@/store/gym';

const QUICK_STARTS = ['Push day', 'Pull day', 'Leg day', 'Upper body', 'Cardio'];

export default function WorkoutScreen() {
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const session = useActiveSession();
  const lastDone = useGym((s) => s.sessions.find((x) => x.endedAt != null));

  return (
    <ScrollView
        style={background}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
        {session ? <ActiveWorkout session={session} /> : <StartWorkout last={lastDone} />}
    </ScrollView>
  );
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Over/under-training warnings, labelled in words rather than colour alone. */
function Alerts({ alerts }: { alerts: MuscleAlert[] }) {
  if (!alerts.length) return null;
  return (
    <Card>
      {alerts.map((a) => (
        <View key={`${a.muscle}-${a.kind}`} style={styles.alertRow}>
          <Icon
            name={a.kind === 'over' ? { ios: 'exclamationmark.triangle.fill', web: 'warning', android: 'warning' } : { ios: 'arrow.down.circle', web: 'south', android: 'south' }}
            size={16}
            color="accent"
          />
          <ThemedText type="small" style={styles.flex}>
            <ThemedText type="smallBold">{a.kind === 'over' ? 'Overworked · ' : 'Underworked · '}</ThemedText>
            {a.text}
          </ThemedText>
        </View>
      ))}
    </Card>
  );
}

function WeekReview({ now }: { now: number }) {
  const sessions = useGym((s) => s.sessions);
  const foodLog = useGym((s) => s.foodLog);
  const weights = useGym((s) => s.weights);
  const prefs = useGym((s) => s.prefs);
  const w = useMemo(() => weekSummary({ sessions, foodLog, weights }, prefs, now), [sessions, foodLog, weights, prefs, now]);
  const lines: string[] = [];
  if (w.cardioMin) lines.push(`Cardio ${formatDuration(w.cardioMin)} · ≈${w.burnedKcal} kcal burned`);
  if (w.prs.length) lines.push(`PBs: ${w.prs.join(', ')}`);
  if (w.avgKcal != null) lines.push(`Food: ${w.avgKcal} kcal and ${w.avgProtein} g protein a day on average (${w.foodDays} day${w.foodDays === 1 ? '' : 's'} logged)`);
  if (w.weightChange != null) lines.push(`Body weight trend ${w.weightChange >= 0 ? '+' : ''}${formatNumber(convertWeight(w.weightChange, 'kg', prefs.weightUnit))} ${prefs.weightUnit}`);
  return (
    <Card>
      <ThemedText type="heading">Week in review</ThemedText>
      <View style={styles.stats}>
        <Stat label="Workouts" value={String(w.sessions)} />
        <Stat label="Sets" value={String(w.sets)} />
        <Stat
          label={w.volumeChange != null ? `Volume · ${w.volumeChange >= 0 ? '+' : ''}${Math.round(w.volumeChange * 100)}%` : `Volume (${prefs.weightUnit})`}
          value={formatVolume(w.volumeKg, prefs).replace(/ (kg|lb)$/, '')}
        />
      </View>
      {lines.map((l) => (
        <ThemedText key={l} type="small" themeColor="textSecondary">
          {l}
        </ThemedText>
      ))}
    </Card>
  );
}

function ThisWeek() {
  const sessions = useGym((s) => s.sessions);
  const now = useNow(true, 60_000);
  const { sets, alerts } = useMemo(
    () => ({ sets: setsPerMuscle(sessions, now - WEEK_MS, now + 1), alerts: weeklyAlerts(sessions, now) }),
    [sessions, now],
  );
  if (!sessions.length) return null;
  return (
    <>
      <SectionHeader title="Last 7 days" />
      <WeekReview now={now} />
      <Alerts alerts={alerts} />
      <Card>
        <ThemedText type="heading">Muscles worked</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          Hard sets per muscle (warm-ups excluded; helper muscles count half). Aim for about 10–20 a week.
        </ThemedText>
        <MuscleMap sets={sets} weekly />
      </Card>
    </>
  );
}

function StartWorkout({ last }: { last?: Session }) {
  const dispatch = useGym((s) => s.dispatch);
  const prefs = useGym((s) => s.prefs);
  const start = (title?: string) => dispatch({ type: 'start_session', title });

  return (
    <View style={styles.stack}>
      <Card>
        <ThemedText type="subtitle">No workout in progress</ThemedText>
        <ThemedText themeColor="textSecondary">
          Start one here, or just tell the Coach what you’re doing and it’ll start one for you.
        </ThemedText>
        <Button title="Start workout" icon={{ ios: 'play.fill', web: 'play_arrow', android: 'play_arrow' }} onPress={() => start()} />
        <View style={styles.chips}>
          {QUICK_STARTS.map((t) => (
            <Chip key={t} label={t} tone="accent" onPress={() => start(t)} />
          ))}
        </View>
      </Card>
      <Routines />
      <TreadmillPrograms />
      {last ? (
        <>
          <SectionHeader title="Last workout" />
          <Card onPress={() => router.push({ pathname: '/history/[id]', params: { id: last.id } })}>
            <ThemedText type="heading">{last.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {formatDate(last.startedAt)} · {formatDuration(sessionDurationMin(last))}
            </ThemedText>
            <SummaryStats session={last} volumeUnit={prefs.weightUnit} />
          </Card>
        </>
      ) : null}
      <ThisWeek />
    </View>
  );
}

function Routines() {
  const routines = useGym((s) => s.routines);
  const startRoutine = useGym((s) => s.startRoutine);
  const sorted = useMemo(() => [...routines].sort((a, b) => (b.usedAt ?? 0) - (a.usedAt ?? 0)), [routines]);
  const edit = (r?: Routine) => router.push({ pathname: '/workout/routine', params: r ? { id: r.id } : {} });
  return (
    <>
      <SectionHeader title="Routines" right={<Button title="New" kind="ghost" compact icon={{ ios: 'plus', web: 'add', android: 'add' }} onPress={() => edit()} />} />
      {sorted.length ? (
        sorted.map((r) => (
          <Card key={r.id}>
            <View style={styles.row}>
              <ThemedText type="heading" style={styles.flex}>
                {r.name}
              </ThemedText>
              <Button title="Edit" kind="ghost" compact onPress={() => edit(r)} />
              <Button title="Start" compact icon={{ ios: 'play.fill', web: 'play_arrow', android: 'play_arrow' }} onPress={() => startRoutine(r)} />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {r.exercises.map((e) => `${e.exercise} ${describeTarget(e)}`).join(' · ')}
            </ThemedText>
          </Card>
        ))
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          Save a workout as a routine (from History, or New) to start it in one tap with targets that go up as you get stronger.
        </ThemedText>
      )}
    </>
  );
}

function SummaryStats({ session, volumeUnit }: { session: Session; volumeUnit: 'kg' | 'lb' }) {
  const sum = summarizeSession(session);
  return (
    <View style={styles.stats}>
      <Stat label="Sets" value={String(sum.sets)} />
      <Stat label={`Volume (${volumeUnit})`} value={formatVolume(sum.volumeKg, { weightUnit: volumeUnit }).replace(/ (kg|lb)$/, '')} />
      <Stat label="Cardio (min)" value={String(Math.round(sum.cardioMin))} />
    </View>
  );
}

function ActiveWorkout({ session }: { session: Session }) {
  const theme = useTheme();
  const prefs = useGym((s) => s.prefs);
  const dispatch = useGym((s) => s.dispatch);
  const rename = useGym((s) => s.renameSession);
  const now = useNow();
  const [pickExercise, setPickExercise] = useState(false);
  const [pickCardio, setPickCardio] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [title, setTitle] = useState(session.title);

  const sessions = useGym((s) => s.sessions);
  const hasPending = pending && !session.entries.some((e) => e.kind === 'strength' && e.exercise.toLowerCase() === pending.toLowerCase());
  const upNext = (session.plan ?? []).filter((p) => !session.entries.some((e) => e.kind === 'strength' && sameExercise(e.exercise, p.exercise)));
  const targetFor = (exercise: string) => {
    const p = planFor(session, exercise);
    return p ? planLine(sessions, p, prefs.weightUnit, session.id).text : undefined;
  };
  const alerts = useMemo(() => sessionAlerts(session), [session]);
  const askCoach = () => {
    sendToCoach('Look at my workout so far and give me 2–3 quick pointers: what’s going well, what to do next, and anything to watch out for.');
    router.navigate('/');
  };

  return (
    <View style={styles.stack}>
      <RestTimer />
      <Card>
        <View style={styles.row}>
          {editingTitle ? (
            <TextInput
              value={title}
              onChangeText={setTitle}
              autoFocus
              onBlur={() => {
                rename(session.id, title);
                setEditingTitle(false);
              }}
              onSubmitEditing={() => {
                rename(session.id, title);
                setEditingTitle(false);
              }}
              style={[styles.titleInput, { color: theme.text, borderColor: theme.border }]}
            />
          ) : (
            <Pressable onPress={() => setEditingTitle(true)} style={[styles.row, styles.flex]}>
              <ThemedText type="heading">{session.title}</ThemedText>
              <Icon name={{ ios: 'pencil', web: 'edit', android: 'edit' }} size={14} color="textSecondary" />
            </Pressable>
          )}
          <ThemedText type="stat" themeColor="accent">
            {formatMinutes((now - session.startedAt) / 60000)}
          </ThemedText>
        </View>
        <SummaryStats session={session} volumeUnit={prefs.weightUnit} />
        <View style={styles.row}>
          <Button title="Ask coach for tips" kind="secondary" compact icon={{ ios: 'sparkles', web: 'auto_awesome', android: 'auto_awesome' }} onPress={askCoach} style={styles.flex} />
          <Button
            title="Edit times"
            kind="ghost"
            compact
            icon={{ ios: 'clock', web: 'schedule', android: 'schedule' }}
            onPress={() => router.push({ pathname: '/history/[id]', params: { id: session.id } })}
          />
        </View>
      </Card>

      <Alerts alerts={alerts} />

      {session.entries.length === 0 && !hasPending ? (
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          Nothing logged yet. Add an exercise below, or tell the Coach.
        </ThemedText>
      ) : null}

      {session.entries.map((e, i) =>
        e.kind === 'strength' ? (
          <StrengthCard
            key={e.id}
            entry={e}
            sessionId={session.id}
            editable
            prefs={prefs}
            target={targetFor(e.exercise)}
            canSuperset={session.entries.slice(0, i).some((x) => x.kind === 'strength')}
          />
        ) : (
          <CardioCard key={e.id} entry={e} sessionId={session.id} editable prefs={prefs} />
        ),
      )}

      {upNext.length ? <SectionHeader title={`Up next · ${upNext.length} left`} /> : null}
      {upNext.map((p) => (
        <PlannedExercise key={p.exercise} plan={p} session={session} />
      ))}

      {hasPending ? <PendingExercise name={pending} sessionId={session.id} unit={prefs.weightUnit} onCancel={() => setPending(null)} /> : null}

      <TreadmillPrograms />

      <View style={styles.actions}>
        <Button title="Exercise" kind="secondary" icon={{ ios: 'dumbbell.fill', web: 'fitness_center', android: 'fitness_center' }} onPress={() => setPickExercise(true)} style={styles.flex} />
        <Button title="Cardio" kind="secondary" icon={{ ios: 'figure.run', web: 'directions_run', android: 'directions_run' }} onPress={() => setPickCardio(true)} style={styles.flex} />
      </View>
      <Button
        title="Finish workout"
        icon={{ ios: 'flag.checkered', web: 'sports_score', android: 'sports_score' }}
        onPress={() => confirm('Finish workout?', `Wrap up "${session.title}".`, () => dispatch({ type: 'finish_session' }), 'Finish')}
      />

      <ExercisePicker visible={pickExercise} onClose={() => setPickExercise(false)} onPick={setPending} />
      <CardioPicker visible={pickCardio} onClose={() => setPickCardio(false)} />
    </View>
  );
}

function planFor(session: Session, exercise: string): RoutineExercise | undefined {
  return session.plan?.find((p) => sameExercise(p.exercise, exercise));
}

function PlannedExercise({ plan, session }: { plan: RoutineExercise; session: Session }) {
  const dispatch = useGym((s) => s.dispatch);
  const sessions = useGym((s) => s.sessions);
  const unit = useGym((s) => s.prefs.weightUnit);
  const { text, target } = useMemo(() => planLine(sessions, plan, unit, session.id), [sessions, plan, unit, session.id]);
  return (
    <Card>
      <View style={styles.row}>
        <AreaBadge exercise={plan.exercise} />
        <ThemedText type="heading" style={styles.flex}>
          {plan.exercise}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {text}
      </ThemedText>
      <AddSetRow hint={target} unit={target?.unit ?? unit} onAdd={(set) => dispatch({ type: 'log_sets', exercise: plan.exercise, sets: [set] })} />
      <BarbellHelp exercise={plan.exercise} weight={target?.weight} unit={unit} />
    </Card>
  );
}

function PendingExercise({ name, sessionId, unit, onCancel }: { name: string; sessionId: string; unit: 'kg' | 'lb'; onCancel: () => void }) {
  const dispatch = useGym((s) => s.dispatch);
  const sessions = useGym((s) => s.sessions);
  const hint = useMemo(() => nextSetHint(sessions, sessionId, name), [sessions, sessionId, name]);
  return (
    <Card>
      <View style={styles.row}>
        <AreaBadge exercise={name} />
        <ThemedText type="heading" themeColor="accent" style={styles.flex}>
          {name}
        </ThemedText>
        <Pressable onPress={onCancel} hitSlop={8}>
          <ThemedText type="small" themeColor="textSecondary">
            Cancel
          </ThemedText>
        </Pressable>
      </View>
      <AddSetRow hint={hint} unit={hint?.unit ?? unit} onAdd={(set) => dispatch({ type: 'log_sets', exercise: name, sets: [set] })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  stack: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  stats: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.one },
  actions: { flexDirection: 'row', gap: Spacing.two },
  empty: { textAlign: 'center', paddingVertical: Spacing.three },
  titleInput: { flex: 1, fontSize: 17, fontWeight: '600', borderBottomWidth: 1, paddingVertical: 4 },
  alertRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
});

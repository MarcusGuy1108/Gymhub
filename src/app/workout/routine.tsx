import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AreaBadge } from '@/components/entry-cards';
import { ExercisePicker } from '@/components/pickers';
import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, SectionHeader, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { nextGroupLetter, routineFromSession } from '@/lib/routines';
import type { RoutineExercise } from '@/lib/types';
import { useGym } from '@/store/gym';

/** A whole-number field that commits on blur, falling back to the old value if what's typed is out of range. */
function IntField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const v = Math.round(Number(text));
    const ok = text.trim() !== '' && Number.isFinite(v) && v >= min && v <= max;
    setText(String(ok ? v : value));
    if (ok && v !== value) onCommit(v);
  };
  return <Field label={label} value={text} onChangeText={setText} onBlur={commit} onSubmitEditing={commit} keyboardType="number-pad" containerStyle={styles.flex} />;
}

/** Create or edit a routine; `fromSession` pre-fills it from a finished workout. */
export default function RoutineEditor() {
  const params = useLocalSearchParams<{ id?: string; fromSession?: string }>();
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const existing = useGym((s) => s.routines.find((r) => r.id === params.id));
  const source = useGym((s) => s.sessions.find((x) => x.id === params.fromSession));
  const saveRoutine = useGym((s) => s.saveRoutine);
  const deleteRoutine = useGym((s) => s.deleteRoutine);
  const [initial] = useState(() => existing ?? (source ? routineFromSession(source) : { name: '', exercises: [] }));
  const [name, setName] = useState(initial.name);
  const [exercises, setExercises] = useState<RoutineExercise[]>(initial.exercises);
  const [picking, setPicking] = useState(false);

  const patch = (i: number, p: Partial<RoutineExercise>) => setExercises(exercises.map((e, j) => (j === i ? { ...e, ...p } : e)));
  const move = (i: number, by: number) => {
    const next = [...exercises];
    const [e] = next.splice(i, 1);
    next.splice(i + by, 0, e);
    setExercises(next);
  };
  const toggleSuperset = (i: number) => {
    const prev = exercises[i - 1];
    if (exercises[i].superset) return patch(i, { superset: undefined });
    const letter = prev.superset ?? nextGroupLetter(exercises.map((e) => e.superset));
    setExercises(exercises.map((e, j) => (j === i || j === i - 1 ? { ...e, superset: letter } : e)));
  };

  const valid = name.trim() !== '' && exercises.length > 0;
  const save = () => {
    if (!valid) return;
    saveRoutine({ id: existing?.id, name: name.trim(), exercises, usedAt: existing?.usedAt });
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Edit routine' : 'New routine' }} />
      <ScrollView
        style={background}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
        <Card>
          <Field label="Routine name" value={name} onChangeText={setName} placeholder="e.g. Push day A" />
          <ThemedText type="caption" themeColor="textSecondary">
            Targets go up as you progress: hit the top of the rep range on every set and the next session suggests a small weight jump.
          </ThemedText>
        </Card>

        <SectionHeader title={`Exercises (${exercises.length})`} right={<Button title="Add" kind="ghost" compact icon={{ ios: 'plus', web: 'add', android: 'add' }} onPress={() => setPicking(true)} />} />
        {exercises.map((e, i) => (
          <Card key={`${i}-${e.exercise}`}>
            <View style={styles.row}>
              <AreaBadge exercise={e.exercise} />
              <ThemedText type="heading" style={styles.flex}>
                {e.exercise}
              </ThemedText>
              {e.superset ? (
                <ThemedText type="caption" themeColor="cardio">
                  Superset {e.superset}
                </ThemedText>
              ) : null}
            </View>
            <View style={styles.row}>
              <IntField label="Sets" value={e.sets} min={1} max={20} onCommit={(v) => patch(i, { sets: v })} />
              <IntField label="Reps from" value={e.repsMin} min={1} max={e.repsMax} onCommit={(v) => patch(i, { repsMin: v })} />
              <IntField label="to" value={e.repsMax} min={e.repsMin} max={100} onCommit={(v) => patch(i, { repsMax: v })} />
            </View>
            <View style={styles.tools}>
              {i > 0 ? <Button title={e.superset ? 'Leave superset' : 'Superset with above'} kind="ghost" compact onPress={() => toggleSuperset(i)} /> : null}
              {i > 0 ? <Button title="Move up" kind="ghost" compact onPress={() => move(i, -1)} /> : null}
              {i < exercises.length - 1 ? <Button title="Move down" kind="ghost" compact onPress={() => move(i, 1)} /> : null}
              <Button title="Remove" kind="ghost" compact onPress={() => setExercises(exercises.filter((_, j) => j !== i))} />
            </View>
          </Card>
        ))}
        {!exercises.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            Add the exercises in the order you do them.
          </ThemedText>
        ) : null}

        <Button title="Save routine" disabled={!valid} onPress={save} />
        {existing ? (
          <Button
            title="Delete routine"
            kind="danger"
            onPress={() =>
              confirm('Delete this routine?', 'Workouts you did from it stay in your history.', () => {
                deleteRoutine(existing.id);
                router.back();
              })
            }
          />
        ) : null}
      </ScrollView>
      <ExercisePicker
        visible={picking}
        onClose={() => setPicking(false)}
        onPick={(exercise) => setExercises([...exercises, { exercise, sets: 3, repsMin: 8, repsMax: 12 }])}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
});

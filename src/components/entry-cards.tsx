import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState, type ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CARDIO_LABELS, usesLevel, usesSpeed } from '@/lib/exercises';
import { formatCardioTotals, formatMinutes, formatNumber, formatSegment, formatSet } from '@/lib/format';
import { areaFor, type BodyArea } from '@/lib/muscles';
import { describePlates, usesBarbell, warmupSets } from '@/lib/routines';
import { DEFAULT_MAX_HR, describeZones, zoneRange } from '@/lib/zones';
import { cardioCalories, currentSegment, e1rm, isWorkSet, nextSetHint } from '@/lib/stats';
import type { CardioEntry, Prefs, SetKind, StrengthEntry, StrengthSet, WeightUnit } from '@/lib/types';
import { KM_PER_MILE, speedUnitFor } from '@/lib/units';
import { useGym } from '@/store/gym';

import { ThemedText } from './themed-text';
import { Button, Card, Chip, Field, Icon, confirm } from './ui';

const num = (s: string): number | undefined => {
  const v = parseFloat(s.replace(',', '.'));
  return Number.isFinite(v) ? v : undefined;
};

const AREA_ICON: Record<BodyArea, ComponentProps<typeof Icon>['name']> = {
  Chest: { ios: 'figure.strengthtraining.traditional', web: 'fitness_center', android: 'fitness_center' },
  Back: { ios: 'figure.rower', web: 'rowing', android: 'rowing' },
  Shoulders: { ios: 'figure.arms.open', web: 'accessibility_new', android: 'accessibility_new' },
  Arms: { ios: 'dumbbell.fill', web: 'fitness_center', android: 'fitness_center' },
  Legs: { ios: 'figure.step.training', web: 'directions_walk', android: 'directions_walk' },
  Core: { ios: 'figure.core.training', web: 'self_improvement', android: 'self_improvement' },
  Other: { ios: 'dumbbell', web: 'fitness_center', android: 'fitness_center' },
};

/** Icon + label so exercises are easy to tell apart at a glance. */
export function AreaBadge({ exercise }: { exercise: string }) {
  const theme = useTheme();
  const area = areaFor(exercise);
  return (
    <View style={[styles.area, { backgroundColor: theme.accentSoft }]}>
      <Icon name={AREA_ICON[area]} size={13} color="accent" />
      <ThemedText type="caption" themeColor="accent">
        {area}
      </ThemedText>
    </View>
  );
}

const NEXT_KIND: Record<string, SetKind | undefined> = { normal: 'warmup', warmup: 'failure', failure: undefined };

/** Warm-up ramp and plates per side for a barbell lift, shown on request. */
export function BarbellHelp({ exercise, weight, unit }: { exercise: string; weight?: number | null; unit: WeightUnit }) {
  const [open, setOpen] = useState(false);
  if (!usesBarbell(exercise)) return null;
  return (
    <View style={styles.help}>
      <Button title={open ? 'Hide warm-up & plates' : 'Warm-up & plates'} kind="ghost" compact icon={{ ios: 'scalemass', web: 'scale', android: 'scale' }} onPress={() => setOpen(!open)} />
      {open ? (
        weight ? (
          <>
            {warmupSets(weight, unit).map((w) => (
              <ThemedText key={w.weight} type="mono" themeColor="textSecondary">
                W {formatNumber(w.weight, 2)} {unit} × {w.reps} · {describePlates(w.weight, unit)}
              </ThemedText>
            ))}
            <ThemedText type="mono">
              {formatNumber(weight, 2)} {unit} · {describePlates(weight, unit)}
            </ThemedText>
          </>
        ) : (
          <ThemedText type="caption" themeColor="textSecondary">
            Log a set or type a weight to see the ramp.
          </ThemedText>
        )
      ) : null}
    </View>
  );
}

export function StrengthCard({
  entry,
  sessionId,
  editable,
  prefs,
  target,
  canSuperset,
}: {
  entry: StrengthEntry;
  sessionId?: string;
  editable?: boolean;
  prefs: Prefs;
  /** The routine's target, e.g. "3 × 6–8 · go for 82.5 kg × 6" */
  target?: string;
  /** There's a strength exercise above this one to superset with */
  canSuperset?: boolean;
}) {
  const theme = useTheme();
  const setSuperset = useGym((s) => s.setSuperset);
  const removeSet = useGym((s) => s.deleteSet);
  const setKind = useGym((s) => s.setSetKind);
  const dispatch = useGym((s) => s.dispatch);
  const sessions = useGym((s) => s.sessions);
  const hint = useMemo(() => nextSetHint(sessions, sessionId, entry.exercise), [sessions, sessionId, entry.exercise]);
  const last = entry.sets[entry.sets.length - 1];
  const best = entry.sets.filter(isWorkSet).reduce((m, s) => Math.max(m, e1rm(s)), 0);
  let workNo = 0;

  return (
    <Card>
      <Pressable onPress={() => router.push({ pathname: '/history/exercise/[name]', params: { name: entry.exercise } })} style={styles.titleRow}>
        <AreaBadge exercise={entry.exercise} />
        <ThemedText type="heading" themeColor="accent" style={styles.flex}>
          {entry.exercise}
        </ThemedText>
        {entry.superset ? (
          <ThemedText type="caption" themeColor="cardio">
            Superset {entry.superset}
          </ThemedText>
        ) : null}
        {best > 0 ? (
          <ThemedText type="caption" themeColor="textSecondary">
            e1RM {formatNumber(best)} {last?.unit}
          </ThemedText>
        ) : null}
      </Pressable>
      {target ? (
        <ThemedText type="small" themeColor="textSecondary">
          Target {target}
        </ThemedText>
      ) : null}
      {entry.sets.map((s, i) => {
        const label = s.kind === 'warmup' ? 'W' : s.kind === 'failure' ? 'F' : String(++workNo);
        const describe = `${entry.exercise} set ${i + 1}: ${formatSet(s)}`;
        return (
          <Pressable
            key={s.id}
            disabled={!sessionId}
            onLongPress={() => sessionId && confirm('Delete set?', describe, () => removeSet(sessionId, entry.id, s.id))}
            style={[styles.setRow, { borderTopColor: theme.border }]}>
            <Pressable
              disabled={!sessionId}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Set type: ${s.kind ?? 'normal'}. Tap to change.`}
              onPress={() => sessionId && setKind(sessionId, entry.id, s.id, NEXT_KIND[s.kind ?? 'normal'])}
              style={[styles.setNum, { backgroundColor: s.kind === 'failure' ? theme.danger : s.kind === 'warmup' ? theme.backgroundSelected : theme.backgroundElement }]}>
              <ThemedText type="caption" style={s.kind === 'failure' ? { color: theme.card } : undefined}>
                {label}
              </ThemedText>
            </Pressable>
            <ThemedText type="mono" style={styles.flex} themeColor={s.kind === 'warmup' ? 'textSecondary' : 'text'}>
              {formatSet({ ...s, kind: undefined })}
            </ThemedText>
            {sessionId ? (
              <Pressable hitSlop={8} accessibilityLabel="Delete set" onPress={() => confirm('Delete set?', describe, () => removeSet(sessionId, entry.id, s.id))}>
                <Icon name={{ ios: 'xmark', web: 'close', android: 'close' }} size={12} color="textSecondary" />
              </Pressable>
            ) : null}
          </Pressable>
        );
      })}
      {editable && entry.sets.length ? (
        <ThemedText type="caption" themeColor="textSecondary">
          Tap a set number to mark it W (warm-up) or F (to failure).
        </ThemedText>
      ) : null}
      {entry.notes ? (
        <ThemedText type="small" themeColor="textSecondary">
          {entry.notes}
        </ThemedText>
      ) : null}
      {editable ? (
        <AddSetRow
          hint={hint}
          unit={last?.unit ?? hint?.unit ?? prefs.weightUnit}
          onAdd={(set) => dispatch({ type: 'log_sets', exercise: entry.exercise, sets: [set] })}
        />
      ) : null}
      {editable && sessionId ? (
        <View style={styles.tools}>
          <BarbellHelp exercise={entry.exercise} weight={hint?.weight} unit={last?.unit ?? prefs.weightUnit} />
          {canSuperset || entry.superset ? (
            <Button
              title={entry.superset ? 'Leave superset' : 'Superset with above'}
              kind="ghost"
              compact
              icon={{ ios: 'link', web: 'link', android: 'link' }}
              onPress={() => setSuperset(sessionId, entry.id, !entry.superset)}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/**
 * Weight and reps inputs. Last time's numbers show as placeholders and are
 * used as-is if you tap Add without typing; the fields clear after each set.
 */
export function AddSetRow({ hint, unit, onAdd }: { hint?: Pick<StrengthSet, 'weight' | 'reps'>; unit: StrengthSet['unit']; onAdd: (set: { reps: number; weight: number | null; unit: StrengthSet['unit'] }) => void }) {
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const r = num(reps) ?? hint?.reps;
  const add = () => {
    if (!r) return;
    onAdd({ reps: r, weight: weight.trim() ? (num(weight) ?? null) : (hint?.weight ?? null), unit });
    setWeight('');
    setReps('');
  };
  return (
    <View style={styles.inputRow}>
      <Field label={`Weight (${unit})`} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder={hint?.weight != null ? formatNumber(hint.weight, 2) : 'BW'} />
      <Field label="Reps" value={reps} onChangeText={setReps} keyboardType="number-pad" placeholder={hint ? String(hint.reps) : '8'} />
      <Button title="Add set" compact icon={{ ios: 'plus', web: 'add', android: 'add' }} onPress={add} disabled={!r} style={styles.addBtn} />
    </View>
  );
}

export function CardioCard({ entry, sessionId, editable, prefs }: { entry: CardioEntry; sessionId?: string; editable?: boolean; prefs: Prefs }) {
  const removeEntry = useGym((s) => s.deleteEntry);
  const kcal = cardioCalories(entry, prefs.bodyWeightKg);
  const running = !entry.finished;

  return (
    <Card>
      <View style={styles.titleRow}>
        <Icon name={{ ios: 'figure.run', web: 'directions_run', android: 'directions_run' }} size={16} color="cardio" />
        <ThemedText type="heading" themeColor="cardio" style={styles.flex}>
          {CARDIO_LABELS[entry.activity]}
          {running ? ' · live' : ''}
        </ThemedText>
        {sessionId ? (
          <Pressable hitSlop={8} accessibilityLabel="Delete cardio" onPress={() => confirm('Delete cardio?', `${CARDIO_LABELS[entry.activity]} · ${formatCardioTotals(entry, prefs)}`, () => removeEntry(sessionId, entry.id))}>
            <Icon name={{ ios: 'trash', web: 'delete', android: 'delete' }} size={15} color="textSecondary" />
          </Pressable>
        ) : null}
      </View>
      <ThemedText type="smallBold">
        {formatCardioTotals(entry, prefs)}
        {kcal != null ? ` · ~${Math.round(kcal)} kcal` : ''}
        {entry.avgHeartRate ? ` · ${entry.avgHeartRate} bpm avg` : ''}
      </ThemedText>
      {entry.segments.map((seg) => (
        <ThemedText key={seg.id} type="mono" themeColor="textSecondary">
          {formatSegment(seg, entry, prefs)}
        </ThemedText>
      ))}
      {describeZones(entry.zoneSec) ? (
        <ThemedText type="small" themeColor="textSecondary">
          Time in zone · {describeZones(entry.zoneSec)}
        </ThemedText>
      ) : null}
      {editable && running ? <ZonePicker entry={entry} maxHr={prefs.maxHr ?? DEFAULT_MAX_HR} /> : null}
      {entry.notes ? (
        <ThemedText type="small" themeColor="textSecondary">
          {entry.notes}
        </ThemedText>
      ) : null}
      {editable && running ? <CardioUpdateRow entry={entry} prefs={prefs} /> : null}
    </Card>
  );
}

/** Pick a heart-rate zone to hold; GymHub nudges when the strap says you've drifted out. */
function ZonePicker({ entry, maxHr }: { entry: CardioEntry; maxHr: number }) {
  const setTargetZone = useGym((s) => s.setTargetZone);
  const zone = entry.targetZone;
  return (
    <View style={styles.help}>
      <ThemedText type="caption" themeColor="textSecondary">
        {zone ? `Holding zone ${zone}: ${zoneRange(zone, maxHr).join('–')} bpm. You'll get a nudge if you drift out.` : 'Aim for a heart-rate zone? Needs Live heart rate on.'}
      </ThemedText>
      <View style={styles.tools}>
        {[2, 3, 4].map((z) => (
          <Chip key={z} label={`Zone ${z}`} tone="cardio" selected={zone === z} onPress={() => setTargetZone(entry.id, zone === z ? undefined : z)} />
        ))}
      </View>
    </View>
  );
}

function CardioUpdateRow({ entry, prefs }: { entry: CardioEntry; prefs: Prefs }) {
  const theme = useTheme();
  const dispatch = useGym((s) => s.dispatch);
  const seg = currentSegment(entry);
  const toPref = (kmh: number) => (prefs.distanceUnit === 'mi' ? kmh / KM_PER_MILE : kmh);
  const [minutes, setMinutes] = useState('');
  const [speed, setSpeed] = useState(seg?.speedKmh != null ? formatNumber(toPref(seg.speedKmh)) : '');
  const [incline, setIncline] = useState(seg?.incline != null ? String(seg.incline) : '');
  const [level, setLevel] = useState(seg?.level != null ? String(seg.level) : '');
  const speedOk = usesSpeed(entry.activity);
  const levelOk = usesLevel(entry.activity);

  const update = (finished?: boolean) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    dispatch({
      type: 'cardio_update',
      activity: entry.activity,
      atMin: num(minutes),
      speed: speedOk ? num(speed) : undefined,
      speedUnit: speedUnitFor(prefs),
      incline: speedOk ? num(incline) : undefined,
      level: levelOk ? num(level) : undefined,
      finished,
    });
    setMinutes('');
  };

  const label = CARDIO_LABELS[entry.activity].toLowerCase();
  return (
    <View style={[styles.updateBox, { borderTopColor: theme.border }]}>
      <ThemedText type="smallBold">Changed the {label} settings?</ThemedText>
      <ThemedText type="caption" themeColor="textSecondary">
        Type what the machine shows now and tap Save. It starts a new stretch from that time, so your timeline stays accurate.
      </ThemedText>
      <View style={styles.inputRow}>
        <Field label="Time in (min)" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" placeholder={formatMinutes(entry.lastAtMin)} />
        {speedOk ? <Field label="Incline %" value={incline} onChangeText={setIncline} keyboardType="decimal-pad" placeholder="0" /> : null}
        {speedOk ? <Field label={speedUnitFor(prefs)} value={speed} onChangeText={setSpeed} keyboardType="decimal-pad" placeholder="5" /> : null}
        {levelOk ? <Field label="Level" value={level} onChangeText={setLevel} keyboardType="decimal-pad" placeholder="8" /> : null}
      </View>
      <Button title="Save new settings" icon={{ ios: 'arrow.triangle.2.circlepath', web: 'sync', android: 'sync' }} onPress={() => update()} />
      <View style={styles.finishRow}>
        <Button
          title={`Finish ${label}…`}
          kind="ghost"
          compact
          icon={{ ios: 'flag.checkered', web: 'sports_score', android: 'sports_score' }}
          onPress={() => confirm(`Finish ${label}?`, 'This stops the cardio timer. Use Save new settings if you only changed speed or incline.', () => update(true), 'Finish')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
  setNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  area: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 999 },
  finishRow: { alignItems: 'flex-end', marginTop: Spacing.two },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  addBtn: { minHeight: 44 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: Spacing.two },
  help: { gap: 4 },
  updateBox: { gap: Spacing.two, marginTop: Spacing.two, paddingTop: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
});

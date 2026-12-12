import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenBackground } from '@/components/screen-background';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, SectionHeader, Segmented, confirm } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { backupToFile, importFromFile } from '@/store/files';
import { MODELS, useGym } from '@/store/gym';
import { enableHealth } from '@/store/health';
import { connectHeartRate, disconnectHeartRate, useHeartRate } from '@/store/heart-rate';
import { getApiKey, setApiKey } from '@/store/secure';

export default function SettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const background = useScreenBackground();
  const prefs = useGym((s) => s.prefs);
  const setPrefs = useGym((s) => s.setPrefs);
  const model = useGym((s) => s.model);
  const setModel = useGym((s) => s.setModel);
  const speak = useGym((s) => s.speakReplies);
  const setSpeak = useGym((s) => s.setSpeakReplies);
  const hrOn = useGym((s) => s.heartRateMonitor);
  const setHrOn = useGym((s) => s.setHeartRateMonitor);
  const hr = useHeartRate();
  const sessions = useGym((s) => s.sessions);
  const clearChat = useGym((s) => s.clearChat);
  const resetAll = useGym((s) => s.resetAll);

  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [keyDraft, setKeyDraft] = useState('');
  const [bodyWeight, setBodyWeight] = useState(String(prefs.bodyWeightKg));
  const [kcalGoal, setKcalGoal] = useState(prefs.kcalGoal ? String(prefs.kcalGoal) : '');
  const [maxHr, setMaxHr] = useState(prefs.maxHr ? String(prefs.maxHr) : '');
  const [proteinGoal, setProteinGoal] = useState(prefs.proteinGoal ? String(prefs.proteinGoal) : '');
  const [healthError, setHealthError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      getApiKey().then(setSavedKey);
    }, []),
  );

  const saveKey = async () => {
    await setApiKey(keyDraft);
    setSavedKey(keyDraft.trim() || null);
    setKeyDraft('');
  };

  const restSeconds = useGym((s) => s.restSeconds);
  const setRestSeconds = useGym((s) => s.setRestSeconds);
  const backgroundStyle = useGym((s) => s.background);
  const setBackground = useGym((s) => s.setBackground);
  const [dataMsg, setDataMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const runData = (job: () => Promise<string | null | void>) =>
    job()
      .then((text) => text && setDataMsg({ text }))
      .catch((e) => setDataMsg({ text: String((e as Error)?.message ?? e), error: true }));

  return (
    <ScrollView
      style={background}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + BottomTabInset + Spacing.four }]}>
      <SectionHeader title="Coach" />
      <Card>
        <ThemedText type="heading">Anthropic API key</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Only needed for the Claude models below. The key is stored in your iPhone’s Keychain and only sent to Anthropic.
        </ThemedText>
        {savedKey ? (
          <View style={styles.row}>
            <ThemedText type="mono" style={styles.flex}>
              {savedKey.slice(0, 10)}…{savedKey.slice(-4)}
            </ThemedText>
            <Button title="Remove" kind="danger" compact onPress={() => confirm('Remove API key?', 'The Coach will switch to offline mode.', async () => { await setApiKey(null); setSavedKey(null); }, 'Remove')} />
          </View>
        ) : (
          <View style={styles.row}>
            <Field value={keyDraft} onChangeText={setKeyDraft} placeholder="sk-ant-…" secureTextEntry autoCapitalize="none" autoCorrect={false} />
            <Button title="Save" compact onPress={saveKey} disabled={!keyDraft.trim()} style={styles.saveBtn} />
          </View>
        )}
        <Pressable onPress={() => Linking.openURL('https://console.anthropic.com/settings/keys')}>
          <ThemedText type="small" themeColor="accent">
            Get a key at console.anthropic.com →
          </ThemedText>
        </Pressable>
      </Card>

      <Card>
        <ThemedText type="heading">Model</ThemedText>
        {MODELS.map((m) => (
          <Pressable key={m.id} onPress={() => setModel(m.id)} style={[styles.option, { borderTopColor: theme.border }]} accessibilityRole="radio" accessibilityState={{ selected: m.id === model }}>
            <View style={styles.flex}>
              <ThemedText type="smallBold">{m.label}</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                {m.blurb}
              </ThemedText>
            </View>
            <View style={[styles.radio, { borderColor: m.id === model ? theme.accent : theme.border }]}>
              {m.id === model ? <View style={[styles.radioDot, { backgroundColor: theme.accent }]} /> : null}
            </View>
          </Pressable>
        ))}
      </Card>

      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <ThemedText type="heading">Read replies aloud</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Hands-free on the treadmill — pair with keyboard dictation.
            </ThemedText>
          </View>
          <Switch value={speak} onValueChange={setSpeak} trackColor={{ true: theme.accent }} />
        </View>
      </Card>

      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <ThemedText type="heading">Live heart rate</ThemedText>
            <ThemedText type="small" themeColor={hr.status === 'error' ? 'danger' : 'textSecondary'}>
              {hr.status === 'connected'
                ? `${hr.device} · ${hr.bpm ?? '–'} bpm`
                : hr.status === 'searching'
                  ? 'Looking for your strap…'
                  : hr.status === 'error'
                    ? hr.error
                    : 'Reads your Whoop or any Bluetooth heart-rate strap. Works alongside noop.'}
            </ThemedText>
          </View>
          <Switch
            value={hrOn}
            onValueChange={(on) => {
              setHrOn(on);
              if (on) connectHeartRate();
              else disconnectHeartRate();
            }}
            trackColor={{ true: theme.accent }}
          />
        </View>
        {hrOn && hr.status === 'error' ? <Button title="Try again" kind="secondary" compact onPress={connectHeartRate} /> : null}
        <Field
          label="Max heart rate (bpm), for zones"
          value={maxHr}
          onChangeText={setMaxHr}
          onBlur={() => {
            const v = Math.round(parseFloat(maxHr));
            if (v >= 120 && v <= 230) setPrefs({ maxHr: v });
            else if (!maxHr.trim()) setPrefs({ maxHr: undefined });
            else setMaxHr(prefs.maxHr ? String(prefs.maxHr) : '');
          }}
          keyboardType="number-pad"
          placeholder="190 if empty (roughly 220 minus your age)"
        />
      </Card>

      {Platform.OS === 'ios' ? (
        <Card>
          <View style={styles.row}>
            <View style={styles.flex}>
              <ThemedText type="heading">Apple Health</ThemedText>
              <ThemedText type="small" themeColor={healthError ? 'danger' : 'textSecondary'}>
                {healthError ?? 'Saves finished workouts, food and weigh-ins to Health, and brings in weigh-ins from a smart scale.'}
              </ThemedText>
            </View>
            <Switch
              value={!!prefs.appleHealth}
              onValueChange={async (v) => {
                setHealthError(null);
                if (!v) return setPrefs({ appleHealth: false });
                const r = await enableHealth();
                if (!r.ok) setHealthError(r.error ?? 'Apple Health isn’t available.');
              }}
              trackColor={{ true: theme.accent }}
            />
          </View>
        </Card>
      ) : null}

      <SectionHeader title="Units" />
      <Card>
        <ThemedText type="smallBold">Weight</ThemedText>
        <Segmented
          value={prefs.weightUnit}
          onChange={(weightUnit) => setPrefs({ weightUnit })}
          options={[
            { value: 'kg', label: 'kg' },
            { value: 'lb', label: 'lb' },
          ]}
        />
        <ThemedText type="smallBold">Distance & speed</ThemedText>
        <Segmented
          value={prefs.distanceUnit}
          onChange={(distanceUnit) => setPrefs({ distanceUnit })}
          options={[
            { value: 'km', label: 'km · km/h' },
            { value: 'mi', label: 'miles · mph' },
          ]}
        />
        <View style={styles.row}>
          <Field
            label="Body weight (kg) — for calorie estimates"
            value={bodyWeight}
            onChangeText={setBodyWeight}
            onEndEditing={() => {
              const v = parseFloat(bodyWeight.replace(',', '.'));
              if (v > 20 && v < 400) setPrefs({ bodyWeightKg: v });
              else setBodyWeight(String(prefs.bodyWeightKg));
            }}
            keyboardType="decimal-pad"
          />
        </View>
      </Card>

      <SectionHeader title="Food" />
      <Card>
        <Field
          label="Daily calorie goal (kcal)"
          value={kcalGoal}
          onChangeText={setKcalGoal}
          onEndEditing={() => {
            const v = Math.round(parseFloat(kcalGoal.replace(',', '.')));
            if (v >= 500 && v <= 10000) setPrefs({ kcalGoal: v });
            else if (!kcalGoal.trim()) setPrefs({ kcalGoal: undefined });
            else setKcalGoal(prefs.kcalGoal ? String(prefs.kcalGoal) : '');
          }}
          keyboardType="number-pad"
          placeholder="e.g. 2400 (leave empty for none)"
        />
        <Field
          label="Daily protein goal (g)"
          value={proteinGoal}
          onChangeText={setProteinGoal}
          onBlur={() => {
            const v = Math.round(parseFloat(proteinGoal.replace(',', '.')));
            if (v >= 20 && v <= 500) setPrefs({ proteinGoal: v });
            else if (!proteinGoal.trim()) setPrefs({ proteinGoal: undefined });
            else setProteinGoal(prefs.proteinGoal ? String(prefs.proteinGoal) : '');
          }}
          keyboardType="number-pad"
          placeholder={`e.g. ${Math.round(prefs.bodyWeightKg * 1.8)} (1.6–2.2 g per kg of body weight)`}
        />
      </Card>

      <SectionHeader title="Workout" />
      <Card>
        <ThemedText type="heading">Rest timer</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Starts after each working set and alerts you when it’s time to go again, even with the phone locked.
        </ThemedText>
        <Segmented
          value={String(restSeconds)}
          onChange={(v) => setRestSeconds(Number(v))}
          options={[
            { value: '0', label: 'Off' },
            { value: '60', label: '1:00' },
            { value: '90', label: '1:30' },
            { value: '120', label: '2:00' },
            { value: '180', label: '3:00' },
          ]}
        />
      </Card>

      <SectionHeader title="Look" />
      <Card>
        <ThemedText type="heading">Background</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Random gives you a new soft design every time you open the app.
        </ThemedText>
        <Segmented
          value={backgroundStyle}
          onChange={setBackground}
          options={[
            { value: 'random', label: 'Random' },
            { value: 'gradient', label: 'Gradient' },
            { value: 'plain', label: 'Plain' },
          ]}
        />
      </Card>

      <SectionHeader title="Data" />
      <Card>
        <ThemedText type="small" themeColor="textSecondary">
          {sessions.length} session{sessions.length === 1 ? '' : 's'} stored on this device.
        </ThemedText>
        <Button title="Back up workouts…" kind="secondary" icon={{ ios: 'icloud.and.arrow.up', web: 'cloud_upload', android: 'cloud_upload' }} onPress={() => runData(backupToFile)} />
        <ThemedText type="caption" themeColor="textSecondary">
          Saves a backup file. Choose “Save to Files” to keep it in iCloud Drive or Google Drive. GymHub also saves one automatically each day (last 7 kept) in Files → On My iPhone → GymHub → Backups.
        </ThemedText>
        <Button title="Restore or import…" kind="secondary" icon={{ ios: 'square.and.arrow.down', web: 'upload_file', android: 'upload_file' }} onPress={() => runData(importFromFile)} />
        <ThemedText type="caption" themeColor="textSecondary">
          Pick a GymHub backup, or a Hevy workouts export (Hevy → Settings → Export & Import Data → Export Data). Workouts you already have are skipped.
        </ThemedText>
        {dataMsg ? (
          <ThemedText type="small" themeColor={dataMsg.error ? 'danger' : 'success'}>
            {dataMsg.text}
          </ThemedText>
        ) : null}
        <Button title="Clear coach chat" kind="secondary" onPress={() => confirm('Clear chat?', 'Your workouts are kept.', clearChat, 'Clear')} />
        <Button title="Erase all data" kind="danger" onPress={() => confirm('Erase everything?', 'All workouts, food, chat and settings on this device will be deleted.', resetAll, 'Erase')} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  saveBtn: { minHeight: 44 },
  option: { flexDirection: 'row', alignItems: 'center', paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: Spacing.two },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
});

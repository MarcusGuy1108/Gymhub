import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';

import { makeBackup, parseBackup } from '@/lib/backup';
import { parseHevyCsv } from '@/lib/hevy';

import { useGym } from './gym';

/** Write a backup file and open the share sheet, so it can be saved to iCloud Drive, Google Drive, etc. */
export async function backupToFile(): Promise<void> {
  const file = new File(Paths.cache, `gymhub-backup-${new Date().toISOString().slice(0, 10)}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(makeBackup(useGym.getState()));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save GymHub backup' });
}

/** Pick a GymHub backup (.json) or a Hevy export (.csv) and merge it in. Returns a message for the user. */
export async function importFromFile(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/csv', 'text/comma-separated-values', 'text/plain'] });
  if (picked.canceled) return null;
  const text = await picked.result.text();
  const isBackup = text.trimStart().startsWith('{');
  const { sessions, foods, foodLog, routines, weights, skipped } = isBackup
    ? parseBackup(text)
    : { sessions: parseHevyCsv(text), foods: [], foodLog: [], routines: [], weights: [], skipped: 0 };
  const added = useGym.getState().importSessions(sessions);
  const meals = useGym.getState().importFood(foods, foodLog);
  useGym.getState().importExtras(routines, weights);
  const source = isBackup ? 'backup' : 'Hevy export';
  const parts = [`Imported ${added} workout${added === 1 ? '' : 's'}${meals ? ` and ${meals} food entr${meals === 1 ? 'y' : 'ies'}` : ''} from the ${source}.`];
  if (sessions.length > added) parts.push(`${sessions.length - added} were already here.`);
  if (skipped) parts.push(`${skipped} couldn’t be read.`);
  return parts.join(' ');
}

const KEEP = 7;

/**
 * Once a day, save a backup into the app's own folder (Files → On My iPhone →
 * GymHub → Backups), keeping the last week. Restore picks from there too.
 */
export async function autoBackup(now = new Date()): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const dir = new Directory(Paths.document, 'Backups');
    if (!dir.exists) dir.create();
    const name = `gymhub-${now.toISOString().slice(0, 10)}.json`;
    const file = new File(dir, name);
    const state = useGym.getState();
    if (file.exists || !state.sessions.length) return;
    file.create();
    await file.write(makeBackup(state, now));
    const old = dir
      .list()
      .filter((f): f is File => f instanceof File && /^gymhub-\d{4}-\d{2}-\d{2}\.json$/.test(f.name))
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(KEEP);
    old.forEach((f) => f.delete());
  } catch {
    // Best effort: a failed automatic backup shouldn't get in the way of a workout.
  }
}

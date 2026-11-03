import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { makeBackup, parseBackup } from '@/lib/backup';
import { parseHevyCsv } from '@/lib/hevy';

import { useGym } from './gym';

/** Write a backup file and open the share sheet, so it can be saved to iCloud Drive, Google Drive, etc. */
export async function backupToFile(): Promise<void> {
  const file = new File(Paths.cache, `gymhub-backup-${new Date().toISOString().slice(0, 10)}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(makeBackup(useGym.getState().sessions));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save GymHub backup' });
}

/** Pick a GymHub backup (.json) or a Hevy export (.csv) and merge it in. Returns a message for the user. */
export async function importFromFile(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json', 'text/csv', 'text/comma-separated-values', 'text/plain'] });
  if (picked.canceled) return null;
  const text = await picked.result.text();
  const isBackup = text.trimStart().startsWith('{');
  const { sessions, skipped } = isBackup ? parseBackup(text) : { sessions: parseHevyCsv(text), skipped: 0 };
  const added = useGym.getState().importSessions(sessions);
  const source = isBackup ? 'backup' : 'Hevy export';
  const parts = [`Imported ${added} workout${added === 1 ? '' : 's'} from the ${source}.`];
  if (sessions.length > added) parts.push(`${sessions.length - added} were already here.`);
  if (skipped) parts.push(`${skipped} couldn’t be read.`);
  return parts.join(' ');
}

import * as Haptics from 'expo-haptics';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { EXERCISE_NAMES } from '@/lib/exercises';

import { Icon } from './ui';

// Gym words the recogniser might otherwise mishear.
const HINTS = [...EXERCISE_NAMES.slice(0, 40), 'incline', 'treadmill', 'RPE', 'superset', 'warm-up', 'kilos', 'reps', 'k'];

function available(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/**
 * Talk to the coach: hold to talk and let go to send, or tap once to start and
 * again to send. Words appear in the message box as you speak.
 */
export function MicButton({ onText, onSend, onError }: { onText: (t: string) => void; onSend: (t: string) => void; onError: (msg: string) => void }) {
  const theme = useTheme();
  const [listening, setListening] = useState(false);
  const transcript = useRef('');
  const sendOnEnd = useRef(false);
  const pressedAt = useRef(0);
  const startedHere = useRef(false);
  const [canUse] = useState(available);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('result', (e) => {
    transcript.current = e.results[0]?.transcript ?? transcript.current;
    onText(transcript.current);
  });
  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    const t = transcript.current.trim();
    transcript.current = '';
    if (sendOnEnd.current && t) onSend(t);
    sendOnEnd.current = false;
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (e.error === 'aborted' || e.error === 'no-speech') return;
    onError(e.error === 'not-allowed' ? 'GymHub needs the microphone and speech recognition (Settings → GymHub).' : `Couldn't listen: ${e.message}`);
  });

  if (!canUse) return null;

  const start = async () => {
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) return onError('GymHub needs the microphone and speech recognition (Settings → GymHub).');
    transcript.current = '';
    sendOnEnd.current = false;
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    ExpoSpeechRecognitionModule.start({
      interimResults: true,
      continuous: true,
      contextualStrings: HINTS,
      iosTaskHint: 'dictation',
      // Keep the user's music playing while they talk.
      iosCategory: { category: 'playAndRecord', categoryOptions: ['defaultToSpeaker', 'allowBluetooth', 'mixWithOthers'], mode: 'measurement' },
    });
  };
  const finish = () => {
    sendOnEnd.current = true;
    ExpoSpeechRecognitionModule.stop();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={listening ? 'Stop and send' : 'Talk to the coach'}
      accessibilityHint="Hold to talk and let go to send, or tap to start and tap again to send"
      onPressIn={() => {
        pressedAt.current = Date.now();
        startedHere.current = !listening;
        if (!listening) start();
      }}
      onPressOut={() => {
        // Holding is push-to-talk (send on release); a quick tap starts, and the next tap sends.
        const held = Date.now() - pressedAt.current > 400;
        if (!startedHere.current || held) finish();
      }}
      style={[styles.mic, { backgroundColor: listening ? theme.danger : theme.backgroundElement }]}>
      <Icon name={{ ios: listening ? 'waveform' : 'mic.fill', web: 'mic', android: 'mic' }} size={18} color={listening ? 'accentText' : 'accent'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mic: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});

import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, monospacedDigit, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

export type RestActivityProps = { exercise: string; startedAt: number; until: number };

// Runs in the widget extension: no imports or module-level values are available in here.
const RestActivity = (props: RestActivityProps, env: LiveActivityEnvironment) => {
  'widget';
  const accent = env.isLuminanceReduced ? '#FFFFFF' : '#FF7A2E';
  const range = { lower: new Date(props.startedAt), upper: new Date(props.until) };
  const clock = (size: number) => (
    <Text timerInterval={range} countsDown modifiers={[font({ size, weight: 'bold' }), monospacedDigit(), foregroundStyle(accent)]} />
  );
  return {
    banner: (
      <VStack modifiers={[padding({ all: 14 })]}>
        <HStack>
          <Image systemName="timer" color={accent} />
          <Text modifiers={[font({ weight: 'semibold' })]}>Rest</Text>
          <Spacer />
          {clock(28)}
        </HStack>
        <ProgressView timerInterval={range} countsDown modifiers={[tint(accent)]} />
        <Text modifiers={[font({ size: 13 })]}>Next: {props.exercise}</Text>
      </VStack>
    ),
    compactLeading: <Image systemName="timer" color={accent} />,
    compactTrailing: clock(14),
    minimal: <Image systemName="timer" color={accent} />,
    expandedLeading: (
      <VStack modifiers={[padding({ all: 8 })]}>
        <Image systemName="dumbbell.fill" color={accent} />
        <Text modifiers={[font({ size: 12 })]}>Rest</Text>
      </VStack>
    ),
    expandedTrailing: <VStack modifiers={[padding({ all: 8 })]}>{clock(24)}</VStack>,
    expandedBottom: (
      <VStack modifiers={[padding({ horizontal: 12, bottom: 8 })]}>
        <ProgressView timerInterval={range} countsDown modifiers={[tint(accent)]} />
        <Text modifiers={[font({ size: 13 })]}>Next: {props.exercise}</Text>
      </VStack>
    ),
  };
};

export default createLiveActivity('RestTimer', RestActivity);

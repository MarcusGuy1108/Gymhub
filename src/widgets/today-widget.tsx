import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, monospacedDigit, tint } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

export type TodayProps = {
  kcal: number;
  kcalGoal: number;
  protein: number;
  proteinGoal: number;
  workoutsThisWeek: number;
  lastWorkout: string;
};

// Runs in the widget extension: no imports or module-level values are available in here.
const TodayWidget = (p: TodayProps, env: WidgetEnvironment) => {
  'widget';
  const accent = '#FF7A2E';
  const green = '#34C759';
  const bg = env.colorScheme === 'dark' ? '#17120F' : '#FFF8F3';
  const kcalLine = p.kcalGoal ? `${p.kcal} / ${p.kcalGoal}` : `${p.kcal}`;
  const proteinLine = p.proteinGoal ? `${p.protein} / ${p.proteinGoal} g` : `${p.protein} g`;
  const weekLine = `${p.workoutsThisWeek} workout${p.workoutsThisWeek === 1 ? '' : 's'} this week`;

  if (env.widgetFamily === 'accessoryRectangular' || env.widgetFamily === 'accessoryInline') {
    return (
      <VStack modifiers={[containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ weight: 'semibold', size: 13 })]}>{kcalLine} kcal</Text>
        <Text modifiers={[font({ size: 12 })]}>Protein {proteinLine}</Text>
        <Text modifiers={[font({ size: 12 })]}>{weekLine}</Text>
      </VStack>
    );
  }

  const food = (
    <VStack alignment="leading">
      <Text modifiers={[font({ size: 12 }), foregroundStyle('secondary')]}>Calories</Text>
      <Text modifiers={[font({ size: 20, weight: 'bold' }), monospacedDigit()]}>{kcalLine}</Text>
      {p.kcalGoal ? <ProgressView value={Math.min(1, p.kcal / p.kcalGoal)} modifiers={[tint(accent)]} /> : null}
      <Text modifiers={[font({ size: 12 }), foregroundStyle('secondary')]}>Protein</Text>
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), monospacedDigit()]}>{proteinLine}</Text>
      {p.proteinGoal ? <ProgressView value={Math.min(1, p.protein / p.proteinGoal)} modifiers={[tint(green)]} /> : null}
    </VStack>
  );

  if (env.widgetFamily === 'systemSmall') {
    return <VStack modifiers={[containerBackground(bg, 'widget')]}>{food}</VStack>;
  }
  return (
    <HStack modifiers={[containerBackground(bg, 'widget')]}>
      {food}
      <Spacer />
      <VStack alignment="leading">
        <Text modifiers={[font({ size: 12 }), foregroundStyle('secondary')]}>Training</Text>
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(accent)]}>{weekLine}</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle('secondary')]}>Last: {p.lastWorkout}</Text>
      </VStack>
    </HStack>
  );
};

export default createWidget('Today', TodayWidget, { kcal: 0, kcalGoal: 0, protein: 0, proteinGoal: 0, workoutsThisWeek: 0, lastWorkout: '—' });

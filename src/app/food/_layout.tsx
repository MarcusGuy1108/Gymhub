import { Stack } from 'expo-router';

export default function FoodLayout() {
  return (
    <Stack screenOptions={{ headerLargeTitleShadowVisible: false }}>
      <Stack.Screen name="index" options={{ title: 'Food', headerLargeTitleEnabled: true }} />
      <Stack.Screen name="add" options={{ title: 'Add food' }} />
      <Stack.Screen name="item" options={{ title: 'Food' }} />
      <Stack.Screen name="meal" options={{ title: 'Custom meal' }} />
    </Stack>
  );
}

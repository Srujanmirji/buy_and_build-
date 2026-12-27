import { useState } from 'react';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AreaGuide } from '@/features/estate/AreaGuide';
import { CityPicker } from '@/features/home/CityPicker';
import { useCity } from '@/features/home/useCity';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Chip } from '@/features/ui/Chip';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { useColors } from '@/lib/useColors';

/** Homes by area, pushed from Discover. Buy or Rent lives in the URL (project rule). */
export default function Areas() {
  const tabSpace = useTabBarSpace();
  const c = useColors();
  const { deal } = useLocalSearchParams<{ deal?: string }>();
  const isRent = deal === 'rent' || deal === 'pg';
  const { city, isReady, choose } = useCity();
  const [isPickingCity, setPickingCity] = useState(false);
  const { isScrolled, scrolling } = useScrolled();

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        {...scrolling}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.surface }}
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        <ScreenHeader leading="back" title="Homes by area">
          <View style={styles.pills}>
            <Chip
              label="Buy"
              isSelected={!isRent}
              isOnHeader
              onPress={() => router.setParams({ deal: 'buy' })}
            />
            <Chip
              label="Rent"
              isSelected={isRent}
              isOnHeader
              onPress={() => router.setParams({ deal: 'rent' })}
            />
            {isReady ? (
              <Chip
                label={city.name}
                accessibilityLabel={`City, ${city.name}`}
                trailingIcon="chevronDown"
                isSelected={false}
                onPress={() => setPickingCity(true)}
              />
            ) : null}
          </View>
        </ScreenHeader>
        {isReady ? <AreaGuide purpose={isRent ? 'rent' : 'sale'} city={city} /> : null}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <CityPicker
        isVisible={isPickingCity}
        chosen={city}
        onChoose={(next) => {
          setPickingCity(false);
          choose(next);
        }}
        onClose={() => setPickingCity(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

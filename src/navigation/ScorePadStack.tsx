import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import HistoryScreen from '../screens/ScorePad/HistoryScreen';
import RoundDetailScreen from '../screens/ScorePad/RoundDetailScreen';
import ScorePadScreen from '../screens/ScorePad/ScorePadScreen';
import StatsScreen from '../screens/ScorePad/StatsScreen';
import { colors } from '../theme/colors';
import { ScorePadStackParamList } from './types';

const Stack = createNativeStackNavigator<ScorePadStackParamList>();

function HeaderActions({
  onStats,
  onHistory,
}: {
  onStats: () => void;
  onHistory: () => void;
}) {
  return (
    <View style={styles.headerActions}>
      <Pressable
        onPress={onStats}
        accessibilityRole="button"
        accessibilityLabel="查看射手統計"
        hitSlop={10}
        style={styles.headerAction}
      >
        <Text style={styles.headerActionText}>統計</Text>
      </Pressable>
      <Pressable
        onPress={onHistory}
        accessibilityRole="button"
        accessibilityLabel="查看歷史紀錄"
        hitSlop={10}
        style={styles.headerAction}
      >
        <Text style={styles.headerActionText}>紀錄</Text>
      </Pressable>
    </View>
  );
}

export default function ScorePadStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.hkustBlue,
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen
        name="ActiveRound"
        component={ScorePadScreen}
        options={({ navigation }) => ({
          title: '計分',
          headerRight: () => (
            <HeaderActions
              onStats={() => navigation.navigate('Stats')}
              onHistory={() => navigation.navigate('History')}
            />
          ),
        })}
      />
      <Stack.Screen name="History" component={HistoryScreen} options={{ title: '歷史紀錄' }} />
      <Stack.Screen name="RoundDetail" component={RoundDetailScreen} options={{ title: '回合詳情' }} />
      <Stack.Screen name="Stats" component={StatsScreen} options={{ title: '射手統計' }} />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerAction: { paddingHorizontal: 4, paddingVertical: 6, marginLeft: 6 },
  headerActionText: { color: colors.hkustBlue, fontSize: 16, fontWeight: '700' },
});

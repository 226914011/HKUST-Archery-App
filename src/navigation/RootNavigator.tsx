import React from 'react';
import {
  CalendarClock,
  Calendar as CalendarIcon,
  MessageSquare,
  Target,
} from 'lucide-react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';

import ScorePadStack from './ScorePadStack';
import ForumScreen from '../screens/Forum/ForumScreen';
import CalendarScreen from '../screens/Calendar/CalendarScreen';
import PracticeScreen from '../screens/Practice/PracticeScreen';
import { colors } from '../theme/colors';

const Tab = createBottomTabNavigator();

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarIcon: ({ color, size }) => {
            if (route.name === 'ScorePad') {
              return <Target color={color} size={size} />;
            } else if (route.name === 'Forum') {
              return <MessageSquare color={color} size={size} />;
            } else if (route.name === 'Practice') {
              return <CalendarClock color={color} size={size} />;
            }
            return <CalendarIcon color={color} size={size} />;
          },
          tabBarActiveTintColor: colors.hkustBlue,
          tabBarInactiveTintColor: colors.textMuted,
        })}
      >
        <Tab.Screen name="ScorePad" component={ScorePadStack} options={{ title: '計分' }} />
        <Tab.Screen
          name="Practice"
          component={PracticeScreen}
          options={{ title: '練習', headerShown: true, headerTitle: '練習行事曆' }}
        />
        <Tab.Screen
          name="Calendar"
          component={CalendarScreen}
          options={{ title: '賽事', headerShown: true, headerTitle: 'HKAA 賽事' }}
        />
        <Tab.Screen
          name="Forum"
          component={ForumScreen}
          options={{ title: '論壇', headerShown: true, headerTitle: '論壇' }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

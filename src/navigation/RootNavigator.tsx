import React from 'react';
import { Target, MessageSquare, Calendar as CalendarIcon } from 'lucide-react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';

import ScorePadStack from './ScorePadStack';
import ForumScreen from '../screens/Forum/ForumScreen';
import CalendarScreen from '../screens/Calendar/CalendarScreen';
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
            }
            return <CalendarIcon color={color} size={size} />;
          },
          tabBarActiveTintColor: colors.hkustBlue,
          tabBarInactiveTintColor: colors.textMuted,
        })}
      >
        <Tab.Screen name="ScorePad" component={ScorePadStack} options={{ title: 'Score' }} />
        <Tab.Screen
          name="Forum"
          component={ForumScreen}
          options={{ title: 'Forum', headerShown: true }}
        />
        <Tab.Screen
          name="Calendar"
          component={CalendarScreen}
          options={{ title: 'Calendar', headerShown: true, headerTitle: 'HKAA 賽事' }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

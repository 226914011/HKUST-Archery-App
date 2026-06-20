import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { Target, MessageSquare, Calendar as CalendarIcon } from 'lucide-react-native';

import ScorePadScreen from '../screens/ScorePad/ScorePadScreen';
import ForumScreen from '../screens/Forum/ForumScreen';
import CalendarScreen from '../screens/Calendar/CalendarScreen';

const Tab = createBottomTabNavigator();

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: ({ color, size }) => {
            if (route.name === 'ScorePad') {
              return <Target color={color} size={size} />;
            } else if (route.name === 'Forum') {
              return <MessageSquare color={color} size={size} />;
            } else if (route.name === 'Calendar') {
              return <CalendarIcon color={color} size={size} />;
            }
          },
          tabBarActiveTintColor: '#004A99', // HKUST Blue
          tabBarInactiveTintColor: 'gray',
        })}
      >
        <Tab.Screen name="ScorePad" component={ScorePadScreen} options={{ title: 'Score' }} />
        <Tab.Screen name="Forum" component={ForumScreen} options={{ title: 'Forum' }} />
        <Tab.Screen name="Calendar" component={CalendarScreen} options={{ title: 'Calendar' }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
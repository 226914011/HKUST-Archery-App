import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';
import { buildMonthGrid, WEEKDAY_LABELS } from '../selectors';

interface Props {
  year: number;
  month: number;
  /** 今天的 YYYY-MM-DD，用來畫外框 */
  today: string;
  selectedDate: string | null;
  /** 有賽事的日期，畫藍點 */
  markedDates: ReadonlySet<string>;
  /** 公眾假期，日期標紅 */
  holidayDates: ReadonlySet<string>;
  onSelectDate: (date: string) => void;
}

export default function MonthGrid({
  year,
  month,
  today,
  selectedDate,
  markedDates,
  holidayDates,
  onSelectDate,
}: Props) {
  const weeks = buildMonthGrid(year, month);

  return (
    <View style={styles.container}>
      <View style={styles.weekRow}>
        {WEEKDAY_LABELS.map((label) => (
          <Text key={label} style={styles.weekday}>
            {label}
          </Text>
        ))}
      </View>

      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={styles.weekRow}>
          {week.map((date, dayIndex) => {
            if (date === null) {
              return <View key={`blank-${weekIndex}-${dayIndex}`} style={styles.cell} />;
            }

            const isToday = date === today;
            const isSelected = date === selectedDate;
            const hasEvents = markedDates.has(date);
            const isHoliday = holidayDates.has(date);

            return (
              <Pressable
                key={date}
                onPress={() => onSelectDate(date)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${date}${hasEvents ? '，有賽事' : ''}${isHoliday ? '，公眾假期' : ''}`}
                style={styles.cell}
              >
                <View
                  style={[
                    styles.dayBadge,
                    isToday && !isSelected && styles.dayBadgeToday,
                    isSelected && styles.dayBadgeSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      isHoliday && styles.dayTextHoliday,
                      hasEvents && styles.dayTextMarked,
                      isToday && !isSelected && styles.dayTextToday,
                      isSelected && styles.dayTextSelected,
                    ]}
                  >
                    {Number(date.slice(8, 10))}
                  </Text>
                </View>
                <View
                  style={[
                    styles.dot,
                    hasEvents && styles.dotEvent,
                    !hasEvents && isHoliday && styles.dotHoliday,
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 6 },
  weekRow: { flexDirection: 'row' },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    paddingVertical: 6,
  },
  cell: { flex: 1, alignItems: 'center', paddingVertical: 3 },
  dayBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBadgeToday: { borderWidth: 1, borderColor: colors.hkustBlue },
  dayBadgeSelected: { backgroundColor: colors.hkustBlue },
  dayText: { fontSize: 14, color: colors.text },
  dayTextHoliday: { color: colors.danger },
  dayTextMarked: { fontWeight: '800' },
  dayTextToday: { color: colors.hkustBlue, fontWeight: '700' },
  dayTextSelected: { color: colors.textOnDark, fontWeight: '800' },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 2, backgroundColor: 'transparent' },
  dotEvent: { backgroundColor: colors.hkustBlue },
  dotHoliday: { backgroundColor: colors.danger },
});

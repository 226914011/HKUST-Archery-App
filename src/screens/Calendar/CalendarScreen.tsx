import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import calendarJson from '../../data/hkaa-calendar.json';
import {
  eventDays,
  eventTitle,
  formatEventDates,
  formatEventTime,
  groupByMonth,
  shortDate,
  splitEvents,
  todayIso,
} from '../../features/calendar/selectors';
import { HkaaCalendar, HkaaEvent } from '../../features/calendar/types';
import { colors } from '../../theme/colors';
import { formatDateTime } from '../../utils/format';

// 賽程是打包進來的 JSON，所以沒有載入中、沒有錯誤、也沒有網路請求。
const calendar = calendarJson as unknown as HkaaCalendar;

function eventKey(event: HkaaEvent): string {
  return `${event.startDate}-${event.lot ?? event.titleEn ?? event.titleZh}`;
}

export default function CalendarScreen() {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const { upcoming, past } = useMemo(
    () => splitEvents(calendar.events, todayIso()),
    [],
  );

  function toggle(event: HkaaEvent) {
    const key = eventKey(event);
    setExpandedKey((current) => (current === key ? null : key));
  }

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.headerMeta}>
          {calendar.source.season ? `${calendar.source.season} 年度 · ` : ''}
          共 {calendar.events.length} 場 · 同步於 {formatDateTime(calendar.source.syncedAt)}
        </Text>
      </View>

      <Section
        title="即將舉行"
        events={upcoming}
        emptyHint="這季的行事曆沒有接下來的賽事，或官方尚未公布。"
        expandedKey={expandedKey}
        onToggle={toggle}
      />

      <Section
        title="已完結"
        events={past}
        emptyHint="還沒有已完結的賽事。"
        expandedKey={expandedKey}
        onToggle={toggle}
        dimmed
      />

      <Text style={styles.footnote}>
        資料來自中國香港射箭總會官方時間表 PDF。康文署有最終批核權，賽事日期或會調整，
        報名前請以官網公布為準。
      </Text>
    </ScrollView>
  );
}

interface SectionProps {
  title: string;
  events: HkaaEvent[];
  emptyHint: string;
  expandedKey: string | null;
  onToggle: (event: HkaaEvent) => void;
  dimmed?: boolean;
}

function Section({ title, events, emptyHint, expandedKey, onToggle, dimmed = false }: SectionProps) {
  const groups = groupByMonth(events);

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionCount}>{events.length}</Text>
      </View>

      {events.length === 0 ? (
        <Text style={styles.emptyHint}>{emptyHint}</Text>
      ) : (
        groups.map((group) => (
          <View key={group.key}>
            <Text style={styles.monthLabel}>{group.label}</Text>
            {group.events.map((event) => (
              <EventRow
                key={eventKey(event)}
                event={event}
                expanded={expandedKey === eventKey(event)}
                onPress={() => onToggle(event)}
                dimmed={dimmed}
              />
            ))}
          </View>
        ))
      )}
    </View>
  );
}

interface RowProps {
  event: HkaaEvent;
  expanded: boolean;
  onPress: () => void;
  dimmed: boolean;
}

function EventRow({ event, expanded, onPress, dimmed }: RowProps) {
  const time = formatEventTime(event);
  const days = eventDays(event);

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${eventTitle(event)}，${formatEventDates(event)}${event.venue ? `，${event.venue}` : ''}`}
        accessibilityHint={expanded ? '收起詳細賽程' : '展開詳細賽程'}
        style={({ pressed }) => [styles.cardHeader, pressed && styles.cardPressed]}
      >
        <View style={styles.dateBlock}>
          <Text style={[styles.dateText, dimmed && styles.dimmedText]}>
            {formatEventDates(event)}
          </Text>
          {event.multiDay ? <Text style={styles.multiDayTag}>多日</Text> : null}
        </View>

        <View style={styles.cardBody}>
          <Text style={[styles.eventTitle, dimmed && styles.dimmedText]} numberOfLines={2}>
            {eventTitle(event)}
          </Text>
          <Text style={styles.eventMeta} numberOfLines={1}>
            {[event.venue, time].filter(Boolean).join(' · ')}
          </Text>
        </View>

        <Text style={styles.chevron}>{expanded ? '▾' : '▸'}</Text>
      </Pressable>

      {expanded ? (
        <View style={styles.detail}>
          {days.length === 0 ? (
            <Text style={styles.detailMeta}>官方時間表沒有提供逐日賽程。</Text>
          ) : (
            days.map((day) => (
              <View key={`${day.date}-${day.division ?? ''}`} style={styles.detailRow}>
                <Text style={styles.detailDate}>{shortDate(day.date)}</Text>
                <View style={styles.detailTextBlock}>
                  <Text style={styles.detailDivision}>{day.division ?? '—'}</Text>
                  {day.format ? <Text style={styles.detailFormat}>{day.format}</Text> : null}
                </View>
              </View>
            ))
          )}

          <View style={styles.detailFooter}>
            {event.organizer ? <Text style={styles.detailMeta}>籌備：{event.organizer}</Text> : null}
            {event.membershipEligible !== null ? (
              <Text style={styles.detailMeta}>
                可扣優惠會籍次數：{event.membershipEligible ? '是' : '否'}
              </Text>
            ) : null}
            {event.remarks ? <Text style={styles.detailMeta}>備註：{event.remarks}</Text> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 32 },

  header: { marginBottom: 6 },
  headerMeta: { fontSize: 12, color: colors.textMuted, marginTop: 4 },

  section: { marginTop: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  sectionCount: {
    marginLeft: 8,
    fontSize: 12,
    fontWeight: '700',
    color: colors.hkustBlue,
    backgroundColor: colors.hkustBlueSoft,
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 9,
    overflow: 'hidden',
  },
  emptyHint: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },

  monthLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    marginTop: 10,
    marginBottom: 6,
  },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
    overflow: 'hidden',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  cardPressed: { backgroundColor: '#F0F3F8' },

  dateBlock: { width: 68 },
  dateText: { fontSize: 15, fontWeight: '800', color: colors.hkustBlue },
  dimmedText: { color: colors.textMuted },
  multiDayTag: {
    fontSize: 10,
    color: colors.textMuted,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 6,
    paddingHorizontal: 4,
    alignSelf: 'flex-start',
    marginTop: 3,
    overflow: 'hidden',
  },

  cardBody: { flex: 1, paddingRight: 6 },
  eventTitle: { fontSize: 15, fontWeight: '700', color: colors.text, lineHeight: 20 },
  eventMeta: { fontSize: 12, color: colors.textMuted, marginTop: 3 },

  chevron: { fontSize: 14, color: colors.textMuted, width: 16, textAlign: 'center' },

  detail: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  detailRow: { flexDirection: 'row', paddingVertical: 4 },
  detailDate: { width: 46, fontSize: 12, fontWeight: '700', color: colors.textMuted },
  detailTextBlock: { flex: 1 },
  detailDivision: { fontSize: 13, fontWeight: '700', color: colors.text },
  detailFormat: { fontSize: 12, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
  detailFooter: { marginTop: 8, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  detailMeta: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },

  footnote: { fontSize: 11, color: colors.textMuted, lineHeight: 17, marginTop: 24 },
});

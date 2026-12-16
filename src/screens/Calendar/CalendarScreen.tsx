import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import calendarJson from '../../data/hkaa-calendar.json';
import LinkifiedText from '../../features/calendar/components/LinkifiedText';
import MonthGrid from '../../features/calendar/components/MonthGrid';
import OfficialLink from '../../features/calendar/components/OfficialLink';
import {
  eventDates,
  eventDays,
  eventsOnDate,
  eventTitle,
  formatDayTime,
  formatDeadline,
  formatEventDates,
  formatEventTime,
  formatLongDate,
  groupByMonth,
  holidayFor,
  monthKey,
  monthLabel,
  monthOf,
  shortDate,
  shiftMonth,
  splitEvents,
  todayIso,
} from '../../features/calendar/selectors';
import { HkaaCalendar, HkaaDay, HkaaEvent } from '../../features/calendar/types';
import { CalendarOrigin, useCalendarData } from '../../features/calendar/useCalendarData';
import { colors } from '../../theme/colors';
import { formatDateTime } from '../../utils/format';

const BUNDLED_CALENDAR = calendarJson as unknown as HkaaCalendar;

/** 所有「真的有賽事」的日期（跨日賽事只標實際比賽的那幾天） */
function buildMarkedDates(calendar: HkaaCalendar): ReadonlySet<string> {
  const dates = new Set<string>();
  for (const event of calendar.events) {
    for (const date of eventDates(event)) dates.add(date);
  }
  return dates;
}

/**
 * 進來某個月時要先選哪一天。
 * 優先序：今天（若當天有賽事）→ 本月下一個有賽事的日子 → 本月第一個有賽事的日子。
 * 這樣第一次打開就有東西看，而不是一句「這天沒有賽事」。
 */
function initialDateForMonth(
  year: number,
  month: number,
  today: string,
  marked: ReadonlySet<string>,
): string | null {
  const key = monthKey(year, month);
  const dates = Array.from(marked)
    .filter((date) => date.startsWith(key))
    .sort();

  if (dates.includes(today)) return today;
  return dates.find((date) => date >= today) ?? dates[0] ?? null;
}

const ORIGIN_LABEL: Record<CalendarOrigin, string> = {
  bundled: '內建資料',
  cached: '上次同步的快取',
  remote: '已連線更新',
  live: '官網即時抓取（無組別賽制）',
};

type Mode = 'month' | 'list';

function eventKey(event: HkaaEvent): string {
  return `${event.startDate}-${event.lot ?? event.titleEn ?? event.titleZh}`;
}

export default function CalendarScreen() {
  const { calendar, origin, refreshing, error, refresh } = useCalendarData();

  const today = useMemo(() => todayIso(), []);
  const [mode, setMode] = useState<Mode>('month');
  const [cursor, setCursor] = useState(() => monthOf(today));
  const [selectedDate, setSelectedDate] = useState<string | null>(() => {
    const start = monthOf(today);
    return initialDateForMonth(start.year, start.month, today, buildMarkedDates(BUNDLED_CALENDAR));
  });
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const holidays = calendar.holidays ?? [];
  const markedDates = useMemo(() => buildMarkedDates(calendar), [calendar]);
  const holidayDates = useMemo(
    () => new Set(holidays.map((holiday) => holiday.date)),
    [holidays],
  );

  const currentMonthKey = monthKey(cursor.year, cursor.month);

  const monthDates = useMemo(
    () => Array.from(markedDates).filter((date) => date.startsWith(currentMonthKey)),
    [markedDates, currentMonthKey],
  );

  const dayEvents = useMemo(
    () => (selectedDate ? eventsOnDate(calendar.events, selectedDate) : []),
    [calendar, selectedDate],
  );

  const { upcoming, past } = useMemo(
    () => splitEvents(calendar.events, today),
    [calendar, today],
  );

  function changeMonth(delta: number) {
    const next = shiftMonth(cursor.year, cursor.month, delta);
    setCursor(next);
    setSelectedDate(initialDateForMonth(next.year, next.month, today, markedDates));
  }

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.headerRow}>
        <Text style={styles.headerMeta}>
          {calendar.source.season ? `${calendar.source.season} 年度 · ` : ''}
          共 {calendar.events.length} 場 · {holidays.length} 天假期 · 同步於{' '}
          {formatDateTime(calendar.source.syncedAt)}
        </Text>

        <Pressable
          onPress={refresh}
          disabled={refreshing}
          accessibilityRole="button"
          accessibilityLabel="重新整理賽程"
          hitSlop={10}
          style={styles.refreshButton}
        >
          <Text style={styles.refreshText}>{refreshing ? '更新中…' : '重新整理'}</Text>
        </Pressable>
      </View>

      <Text style={styles.originLine}>來源：{ORIGIN_LABEL[origin]}</Text>
      {error ? <Text style={styles.originError}>更新失敗：{error}</Text> : null}

      <View style={styles.segmented}>
        <Segment label="月曆" active={mode === 'month'} onPress={() => setMode('month')} />
        <Segment label="清單" active={mode === 'list'} onPress={() => setMode('list')} />
      </View>

      {mode === 'month' ? (
        <>
          <View style={styles.monthHeader}>
            <Pressable
              onPress={() => changeMonth(-1)}
              accessibilityRole="button"
              accessibilityLabel="上一個月"
              hitSlop={12}
              style={styles.monthArrow}
            >
              <Text style={styles.monthArrowText}>‹</Text>
            </Pressable>

            <View style={styles.monthTitleBlock}>
              <Text style={styles.monthTitle}>{monthLabel(cursor.year, cursor.month)}</Text>
              <Text style={styles.monthSubtitle}>
                {monthDates.length > 0 ? `${monthDates.length} 個賽事日` : '這個月沒有賽事'}
              </Text>
            </View>

            <Pressable
              onPress={() => changeMonth(1)}
              accessibilityRole="button"
              accessibilityLabel="下一個月"
              hitSlop={12}
              style={styles.monthArrow}
            >
              <Text style={styles.monthArrowText}>›</Text>
            </Pressable>
          </View>

          <MonthGrid
            year={cursor.year}
            month={cursor.month}
            today={today}
            selectedDate={selectedDate}
            markedDates={markedDates}
            holidayDates={holidayDates}
            onSelectDate={setSelectedDate}
          />

          <View style={styles.daySection}>
            <Text style={styles.dayHeading}>
              {selectedDate ? formatLongDate(selectedDate) : '點日期查看當日賽事'}
            </Text>

            {selectedDate && holidayFor(holidays, selectedDate) ? (
              <View style={styles.holidayChip}>
                <Text style={styles.holidayChipText}>
                  公眾假期 · {holidayFor(holidays, selectedDate)}
                </Text>
              </View>
            ) : null}

            {selectedDate === null ? null : dayEvents.length === 0 ? (
              <Text style={styles.emptyHint}>這天沒有賽事。</Text>
            ) : (
              dayEvents.map(({ event, day }) => (
                <DayEventCard key={eventKey(event)} event={event} day={day} />
              ))
            )}
          </View>
        </>
      ) : (
        <>
          <Section
            title="即將舉行"
            events={upcoming}
            emptyHint="這季的行事曆沒有接下來的賽事，或官方尚未公布。"
            expandedKey={expandedKey}
            onToggle={(event) =>
              setExpandedKey((current) => (current === eventKey(event) ? null : eventKey(event)))
            }
          />

          <Section
            title="已完結"
            events={past}
            emptyHint="還沒有已完結的賽事。"
            expandedKey={expandedKey}
            onToggle={(event) =>
              setExpandedKey((current) => (current === eventKey(event) ? null : eventKey(event)))
            }
            dimmed
          />
        </>
      )}

      <Text style={styles.footnote}>
        資料來自中國香港射箭總會官方時間表 PDF。康文署有最終批核權，賽事日期或會調整，
        報名前請以官網公布為準。
      </Text>
    </ScrollView>
  );
}

function Segment({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.segment, active && styles.segmentActive]}
    >
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
    </Pressable>
  );
}

/** 月曆下方：當天賽事的精簡卡片 */
function DayEventCard({ event, day }: { event: HkaaEvent; day: HkaaDay | null }) {
  const division = day?.division ?? event.division ?? null;
  const format = day?.format ?? event.format ?? null;
  const time = (day ? formatDayTime(day) : null) ?? formatEventTime(event);
  const deadline = formatDeadline(event.registrationDeadline);
  const meta = [event.venue, time].filter(Boolean).join(' · ');
  const announcements = event.announcements ?? [];

  return (
    <View style={[styles.card, styles.cardPadded]}>
      <Text style={styles.eventTitle}>{eventTitle(event)}</Text>
      {meta ? <Text style={styles.eventMeta}>{meta}</Text> : null}
      {division ? <Text style={styles.dayDivision}>{division}</Text> : null}
      {format ? <Text style={styles.dayFormat}>{format}</Text> : null}
      {deadline ? <Text style={styles.deadline}>報名截止 {deadline}</Text> : null}
      {announcements.map((note) => (
        <LinkifiedText key={note} text={`· ${note}`} style={styles.announcement} />
      ))}
      {event.organizer ? <Text style={styles.dayMeta}>籌備：{event.organizer}</Text> : null}
      {event.url ? <OfficialLink url={event.url} style={styles.dayLink} /> : null}
    </View>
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
            <Text style={styles.monthGroupLabel}>{group.label}</Text>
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

      {/* 連結放在可展開的標題區外面，才不會跟「展開／收起」的點擊打架 */}
      {event.url ? (
        <View style={styles.linkRow}>
          <OfficialLink url={event.url} />
        </View>
      ) : null}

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
                  {formatDayTime(day) ? (
                    <Text style={styles.detailFormat}>{formatDayTime(day)}</Text>
                  ) : null}
                </View>
              </View>
            ))
          )}

          <View style={styles.detailFooter}>
            {formatDeadline(event.registrationDeadline) ? (
              <Text style={styles.detailDeadline}>
                報名截止 {formatDeadline(event.registrationDeadline)}
              </Text>
            ) : null}
            {(event.announcements ?? []).map((note) => (
              <LinkifiedText key={note} text={`· ${note}`} style={styles.detailMeta} />
            ))}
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

  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  headerMeta: { fontSize: 12, color: colors.textMuted, flex: 1, paddingRight: 8 },
  refreshButton: { paddingVertical: 2, paddingHorizontal: 4 },
  refreshText: { fontSize: 12, fontWeight: '700', color: colors.hkustBlue },
  originLine: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
  originError: { fontSize: 11, color: colors.danger, marginTop: 2, lineHeight: 16 },

  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginTop: 12,
  },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  segmentActive: { backgroundColor: colors.hkustBlue },
  segmentText: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  segmentTextActive: { color: colors.textOnDark },

  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  monthArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  monthArrowText: { fontSize: 26, color: colors.hkustBlue, fontWeight: '700', lineHeight: 30 },
  monthTitleBlock: { alignItems: 'center' },
  monthTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  monthSubtitle: { fontSize: 11, color: colors.textMuted, marginTop: 2 },

  daySection: { marginTop: 16 },
  dayHeading: { fontSize: 14, fontWeight: '800', color: colors.text, marginBottom: 8 },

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

  monthGroupLabel: {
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
  cardPadded: { padding: 12 },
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

  dayDivision: { fontSize: 13, fontWeight: '700', color: colors.text, marginTop: 8 },
  dayFormat: { fontSize: 12, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
  dayMeta: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  dayLink: { marginTop: 8 },
  linkRow: { paddingHorizontal: 12, paddingBottom: 10 },
  deadline: { fontSize: 12, fontWeight: '700', color: colors.danger, marginTop: 8 },
  announcement: { fontSize: 12, color: colors.textMuted, marginTop: 3, lineHeight: 17 },

  holidayChip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.dangerSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 10,
  },
  holidayChipText: { fontSize: 12, fontWeight: '700', color: colors.danger },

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
  detailDeadline: { fontSize: 12, fontWeight: '700', color: colors.danger, lineHeight: 18 },
  detailMeta: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },

  footnote: { fontSize: 11, color: colors.textMuted, lineHeight: 17, marginTop: 24 },
});

import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  formatPracticeDate,
  formatShortPracticeDate,
  isValidIsoDate,
  isValidTime,
  kindLabel,
  monthLabel,
  statusLabel,
} from '../../features/practice/schedule';
import { PracticeRepository } from '../../features/practice/storage';
import {
  PracticeEvent,
  PracticeEventStatus,
  PracticeException,
  PracticeExceptionType,
} from '../../features/practice/types';
import { usePracticeSchedule } from '../../features/practice/usePracticeSchedule';
import { colors } from '../../theme/colors';

export interface PracticeScreenProps {
  /** 測試／預覽用：注入 repository；App 不傳，預設使用 AsyncStorage */
  repository?: PracticeRepository;
  /** 測試／預覽用：覆寫「今天」（YYYY-MM-DD） */
  today?: string;
  /** 測試／預覽用：初始顯示的年 */
  initialYear?: number;
  /** 測試／預覽用：初始顯示的月（1–12） */
  initialMonth?: number;
}

const EXCEPTION_TYPE_OPTIONS: { value: PracticeExceptionType; label: string }[] = [
  { value: 'cancel', label: '取消' },
  { value: 'reschedule', label: '改期' },
  { value: 'pause', label: '暫停' },
  { value: 'special', label: '特殊練習' },
];

function createExceptionId(type: PracticeExceptionType): string {
  return `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatTimeRange(startTime?: string, endTime?: string): string | null {
  if (startTime !== undefined && endTime !== undefined) return `${startTime} - ${endTime}`;
  if (startTime !== undefined) return startTime;
  if (endTime !== undefined) return `- ${endTime}`;
  return null;
}

export default function PracticeScreen(props: PracticeScreenProps = {}) {
  // 所有 hooks 都必須在任何提前 return 之前（這個畫面沒有任何提前 return）
  const controller = usePracticeSchedule({
    repository: props.repository,
    today: props.today,
    initialYear: props.initialYear,
    initialMonth: props.initialMonth,
  });
  const { settings, schedule, today, loading, error } = controller;

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [draftType, setDraftType] = useState<PracticeExceptionType>('cancel');
  const [draftDate, setDraftDate] = useState('');
  const [draftNewDate, setDraftNewDate] = useState('');
  const [draftEndDate, setDraftEndDate] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftStartTime, setDraftStartTime] = useState('');
  const [draftEndTime, setDraftEndTime] = useState('');
  const [draftVenue, setDraftVenue] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [announcementModalVisible, setAnnouncementModalVisible] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState('');

  function openAddModal() {
    setDraftType('cancel');
    setDraftDate(today);
    setDraftNewDate('');
    setDraftEndDate(today);
    setDraftTitle('');
    setDraftStartTime('');
    setDraftEndTime('');
    setDraftVenue('');
    setDraftNote('');
    setFormError(null);
    setAddModalVisible(true);
  }

  function closeAddModal() {
    setAddModalVisible(false);
    setFormError(null);
  }

  function openAnnouncementModal() {
    setAnnouncementDraft(settings.announcement?.message ?? '');
    setAnnouncementModalVisible(true);
  }

  async function submitException() {
    setFormError(null);
    const date = draftDate.trim();
    if (!isValidIsoDate(date)) {
      setFormError('日期格式需為 YYYY-MM-DD，例如 2026-01-04');
      return;
    }

    const createdAt = new Date().toISOString();
    const id = createExceptionId(draftType);
    const note = draftNote.trim() === '' ? undefined : draftNote.trim();
    let exception: PracticeException;

    if (draftType === 'cancel') {
      exception = { id, type: 'cancel', date, createdAt };
    } else if (draftType === 'reschedule') {
      const newDate = draftNewDate.trim();
      if (!isValidIsoDate(newDate)) {
        setFormError('新日期格式需為 YYYY-MM-DD，例如 2026-01-05');
        return;
      }
      if (newDate === date) {
        setFormError('新日期不可與原定日期相同');
        return;
      }
      exception = { id, type: 'reschedule', date, newDate, createdAt };
    } else if (draftType === 'pause') {
      const endDate = draftEndDate.trim();
      if (!isValidIsoDate(endDate)) {
        setFormError('結束日期格式需為 YYYY-MM-DD，例如 2026-01-11');
        return;
      }
      if (endDate < date) {
        setFormError('結束日期不可早於開始日期');
        return;
      }
      exception = { id, type: 'pause', startDate: date, endDate, createdAt };
    } else {
      const title = draftTitle.trim();
      if (title === '') {
        setFormError('請輸入練習名稱');
        return;
      }
      const startTime = draftStartTime.trim();
      const endTime = draftEndTime.trim();
      if (startTime !== '' && !isValidTime(startTime)) {
        setFormError('開始時間格式需為 HH:mm，例如 09:00');
        return;
      }
      if (endTime !== '' && !isValidTime(endTime)) {
        setFormError('結束時間格式需為 HH:mm，例如 11:00');
        return;
      }
      if (startTime !== '' && endTime !== '' && endTime < startTime) {
        setFormError('結束時間不可早於開始時間');
        return;
      }
      exception = { id, type: 'special', date, title, createdAt };
      if (startTime !== '') exception.startTime = startTime;
      if (endTime !== '') exception.endTime = endTime;
      if (draftVenue.trim() !== '') exception.venue = draftVenue.trim();
    }

    if (note !== undefined) exception.note = note;

    setSaving(true);
    const ok = await controller.setException(exception);
    setSaving(false);
    if (!ok) {
      setFormError('儲存失敗，請再試一次');
      return;
    }
    closeAddModal();
  }

  function confirmDelete(event: PracticeEvent) {
    const exceptionId = event.exceptionId;
    if (exceptionId === undefined) return;
    Alert.alert(
      '刪除例外',
      `確定要刪除「${event.title}」的例外嗎？相關的改期／取消會一併還原。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '刪除',
          style: 'destructive',
          onPress: () => {
            void controller.removeException(exceptionId);
          },
        },
      ],
    );
  }

  async function saveAnnouncement() {
    const text = announcementDraft.trim();
    const ok = await controller.updateAnnouncement(text === '' ? null : text);
    if (ok) setAnnouncementModalVisible(false);
  }

  const dateFieldLabel =
    draftType === 'pause' ? '開始日期' : draftType === 'reschedule' ? '原定日期' : '日期';

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.screenTitle}>社團練習</Text>
          <Text style={styles.todayText}>今天：{formatPracticeDate(today)}</Text>
        </View>

        {error !== null ? <Text style={styles.errorText}>{error}</Text> : null}

        <View style={styles.monthHeader}>
          <Pressable
            onPress={controller.goToPreviousMonth}
            accessibilityRole="button"
            accessibilityLabel="上一個月"
            hitSlop={12}
            style={styles.monthArrow}
          >
            <Text style={styles.monthArrowText}>‹</Text>
          </Pressable>

          <View style={styles.monthTitleBlock}>
            <Text style={styles.monthTitle}>{monthLabel(controller.year, controller.month)}</Text>
            <Text style={styles.monthSubtitle}>
              {schedule.events.length > 0
                ? `這個月共 ${schedule.events.length} 項練習`
                : '這個月沒有練習'}
            </Text>
          </View>

          <Pressable
            onPress={controller.goToNextMonth}
            accessibilityRole="button"
            accessibilityLabel="下一個月"
            hitSlop={12}
            style={styles.monthArrow}
          >
            <Text style={styles.monthArrowText}>›</Text>
          </Pressable>
        </View>

        {schedule.announcement !== null ? (
          <View style={styles.announcementCard}>
            <Text style={styles.announcementLabel}>公告</Text>
            <Text style={styles.announcementText}>{schedule.announcement.message}</Text>
          </View>
        ) : null}

        <View style={styles.actionRow}>
          <Pressable
            onPress={openAddModal}
            accessibilityRole="button"
            accessibilityLabel="新增例外"
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>新增例外</Text>
          </Pressable>

          <Pressable
            onPress={openAnnouncementModal}
            accessibilityRole="button"
            accessibilityLabel="編輯公告"
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>編輯公告</Text>
          </Pressable>
        </View>

        {loading ? (
          <Text style={styles.emptyHint}>載入中…</Text>
        ) : schedule.events.length === 0 ? (
          <Text style={styles.emptyHint}>這個月沒有練習。</Text>
        ) : (
          schedule.events.map((event) => (
            <PracticeEventCard
              key={event.id}
              event={event}
              today={today}
              onDelete={confirmDelete}
            />
          ))
        )}

        <Text style={styles.footnote}>
          固定練習為每週日（本科生練習）與每週二（全員練習）。例外與公告只存在這部手機，
          重新安裝 App 或清除資料後會消失。
        </Text>
      </ScrollView>

      <Modal
        visible={addModalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeAddModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>新增例外</Text>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>類型</Text>
              <View style={styles.segmentRow}>
                {EXCEPTION_TYPE_OPTIONS.map((option) => {
                  const active = draftType === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => {
                        setDraftType(option.value);
                        setFormError(null);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`例外類型：${option.label}`}
                      style={[styles.typeOption, active && styles.typeOptionActive]}
                    >
                      <Text style={[styles.typeOptionText, active && styles.typeOptionTextActive]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>{dateFieldLabel}</Text>
              <TextInput
                value={draftDate}
                onChangeText={setDraftDate}
                accessibilityLabel={dateFieldLabel}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />

              {draftType === 'reschedule' ? (
                <>
                  <Text style={styles.fieldLabel}>新日期</Text>
                  <TextInput
                    value={draftNewDate}
                    onChangeText={setDraftNewDate}
                    accessibilityLabel="新日期"
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                </>
              ) : null}

              {draftType === 'pause' ? (
                <>
                  <Text style={styles.fieldLabel}>結束日期</Text>
                  <TextInput
                    value={draftEndDate}
                    onChangeText={setDraftEndDate}
                    accessibilityLabel="結束日期"
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                </>
              ) : null}

              {draftType === 'special' ? (
                <>
                  <Text style={styles.fieldLabel}>練習名稱</Text>
                  <TextInput
                    value={draftTitle}
                    onChangeText={setDraftTitle}
                    accessibilityLabel="練習名稱"
                    placeholder="例如：迎新練習"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                  />

                  <Text style={styles.fieldLabel}>開始時間（HH:mm，選填）</Text>
                  <TextInput
                    value={draftStartTime}
                    onChangeText={setDraftStartTime}
                    accessibilityLabel="開始時間（HH:mm，選填）"
                    placeholder="09:00"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />

                  <Text style={styles.fieldLabel}>結束時間（HH:mm，選填）</Text>
                  <TextInput
                    value={draftEndTime}
                    onChangeText={setDraftEndTime}
                    accessibilityLabel="結束時間（HH:mm，選填）"
                    placeholder="11:00"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />

                  <Text style={styles.fieldLabel}>地點（選填）</Text>
                  <TextInput
                    value={draftVenue}
                    onChangeText={setDraftVenue}
                    accessibilityLabel="地點（選填）"
                    placeholder="例如：HKUST 射箭場"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                  />
                </>
              ) : null}

              <Text style={styles.fieldLabel}>備註（選填）</Text>
              <TextInput
                value={draftNote}
                onChangeText={setDraftNote}
                accessibilityLabel="備註（選填）"
                placeholder="例如：改到一號場"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />

              {formError !== null ? <Text style={styles.formError}>{formError}</Text> : null}
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable
                onPress={closeAddModal}
                accessibilityRole="button"
                accessibilityLabel="關閉新增例外"
                style={styles.modalCancelButton}
              >
                <Text style={styles.modalCancelText}>關閉</Text>
              </Pressable>
              <Pressable
                onPress={submitException}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="儲存例外"
                style={[styles.modalSaveButton, saving && styles.modalSaveButtonDisabled]}
              >
                <Text style={styles.modalSaveText}>{saving ? '儲存中…' : '儲存'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={announcementModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setAnnouncementModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>編輯公告</Text>
            <Text style={styles.fieldLabel}>公告內容（留空即清除公告）</Text>
            <TextInput
              value={announcementDraft}
              onChangeText={setAnnouncementDraft}
              accessibilityLabel="公告內容"
              placeholder="例如：考試週練習暫停"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.input, styles.multilineInput]}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setAnnouncementModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="關閉公告編輯"
                style={styles.modalCancelButton}
              >
                <Text style={styles.modalCancelText}>關閉</Text>
              </Pressable>
              <Pressable
                onPress={saveAnnouncement}
                accessibilityRole="button"
                accessibilityLabel="儲存公告"
                style={styles.modalSaveButton}
              >
                <Text style={styles.modalSaveText}>儲存</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

interface PracticeEventCardProps {
  event: PracticeEvent;
  today: string;
  onDelete: (event: PracticeEvent) => void;
}

function PracticeEventCard({ event, today, onDelete }: PracticeEventCardProps) {
  const isToday = event.date === today;
  const timeRange = formatTimeRange(event.startTime, event.endTime);
  const meta = [timeRange, event.venue].filter(Boolean).join(' · ');

  return (
    <View style={[styles.card, event.status === 'cancelled' && styles.cardCancelled]}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardDate}>{formatPracticeDate(event.date)}</Text>
        {isToday ? <Text style={styles.todayBadge}>今天</Text> : null}
      </View>

      <View style={styles.badgeRow}>
        <Text style={styles.typeBadge}>{kindLabel(event.kind)}</Text>
        <Text style={[styles.statusBadge, statusBadgeStyle(event.status)]}>
          {statusLabel(event.status)}
        </Text>
      </View>

      <Text style={[styles.cardTitle, event.status === 'cancelled' && styles.cardTitleCancelled]}>
        {event.title}
      </Text>

      {meta !== '' ? <Text style={styles.cardMeta}>{meta}</Text> : null}
      {event.movedTo !== undefined ? (
        <Text style={styles.rescheduleNote}>改期至 {formatPracticeDate(event.movedTo)}</Text>
      ) : null}
      {event.movedFrom !== undefined ? (
        <Text style={styles.rescheduleNote}>原定 {formatPracticeDate(event.movedFrom)}</Text>
      ) : null}
      {event.note !== undefined ? <Text style={styles.cardNote}>備註：{event.note}</Text> : null}

      {event.exceptionId !== undefined ? (
        <Pressable
          onPress={() => onDelete(event)}
          accessibilityRole="button"
          accessibilityLabel={`刪除例外 ${formatShortPracticeDate(event.date)} ${event.title}`}
          hitSlop={8}
          style={styles.deleteButton}
        >
          <Text style={styles.deleteText}>刪除例外</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function statusBadgeStyle(status: PracticeEventStatus) {
  switch (status) {
    case 'cancelled':
      return styles.statusBadgeCancelled;
    case 'rescheduled':
      return styles.statusBadgeRescheduled;
    case 'paused':
      return styles.statusBadgePaused;
    case 'special':
      return styles.statusBadgeSpecial;
    case 'scheduled':
      return styles.statusBadgeScheduled;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 14, paddingBottom: 32 },

  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  screenTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  todayText: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
  errorText: { fontSize: 12, color: colors.danger, marginTop: 8, lineHeight: 17 },

  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  monthArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  monthArrowText: { fontSize: 26, color: colors.hkustBlue, fontWeight: '700', lineHeight: 30 },
  monthTitleBlock: { alignItems: 'center' },
  monthTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  monthSubtitle: { fontSize: 11, color: colors.textMuted, marginTop: 2 },

  announcementCard: {
    backgroundColor: colors.hkustBlueSoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hkustBlue,
    padding: 12,
    marginTop: 12,
  },
  announcementLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.hkustBlue,
    marginBottom: 4,
  },
  announcementText: { fontSize: 13, color: colors.text, lineHeight: 19 },

  actionRow: { flexDirection: 'row', marginTop: 12 },
  primaryButton: {
    backgroundColor: colors.hkustBlue,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginRight: 8,
  },
  primaryButtonText: { color: colors.textOnDark, fontSize: 13, fontWeight: '700' },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.hkustBlue,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  secondaryButtonText: { color: colors.hkustBlue, fontSize: 13, fontWeight: '700' },

  emptyHint: { fontSize: 13, color: colors.textMuted, lineHeight: 19, marginTop: 16 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginTop: 10,
  },
  cardCancelled: { backgroundColor: '#FAFBFD' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardDate: { fontSize: 14, fontWeight: '800', color: colors.hkustBlue },
  todayBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textOnDark,
    backgroundColor: colors.success,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },

  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  typeBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.hkustBlue,
    backgroundColor: colors.hkustBlueSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
    marginRight: 6,
    marginBottom: 4,
  },
  statusBadge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 4,
  },
  statusBadgeScheduled: { color: colors.success, backgroundColor: '#EAF5EB' },
  statusBadgeCancelled: { color: colors.danger, backgroundColor: colors.dangerSoft },
  statusBadgeRescheduled: { color: colors.hkustBlue, backgroundColor: colors.hkustBlueSoft },
  statusBadgePaused: { color: colors.textMuted, backgroundColor: '#EEF1F5' },
  statusBadgeSpecial: { color: '#7A4F01', backgroundColor: '#FFF3D6' },

  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 4, lineHeight: 20 },
  cardTitleCancelled: { color: colors.textMuted, textDecorationLine: 'line-through' },
  cardMeta: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  rescheduleNote: { fontSize: 12, fontWeight: '700', color: colors.hkustBlue, marginTop: 6 },
  cardNote: { fontSize: 12, color: colors.textMuted, marginTop: 4, lineHeight: 17 },

  deleteButton: { alignSelf: 'flex-start', marginTop: 8 },
  deleteText: { fontSize: 12, fontWeight: '700', color: colors.danger },

  footnote: { fontSize: 11, color: colors.textMuted, lineHeight: 17, marginTop: 24 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 22, 28, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    paddingBottom: 24,
    maxHeight: '90%',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 10 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  multilineInput: { minHeight: 88, textAlignVertical: 'top' },

  segmentRow: { flexDirection: 'row', flexWrap: 'wrap' },
  typeOption: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 6,
  },
  typeOptionActive: { backgroundColor: colors.hkustBlue, borderColor: colors.hkustBlue },
  typeOptionText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  typeOptionTextActive: { color: colors.textOnDark },

  formError: { fontSize: 12, color: colors.danger, marginTop: 10, lineHeight: 17 },

  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16 },
  modalCancelButton: { paddingVertical: 10, paddingHorizontal: 14, marginRight: 8 },
  modalCancelText: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  modalSaveButton: {
    backgroundColor: colors.hkustBlue,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  modalSaveButtonDisabled: { opacity: 0.5 },
  modalSaveText: { fontSize: 14, fontWeight: '700', color: colors.textOnDark },
});

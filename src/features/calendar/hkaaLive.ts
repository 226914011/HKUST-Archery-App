/**
 * 在 App 裡直接解析 HKAA 官網的「本地賽事資訊」分類頁。
 *
 * 這是**降級備援**：只有在 GitHub Pages 上的 JSON 讀不到時才會用到。
 *
 * 為什麼要自己寫一份解析器
 * ------------------------
 * 正常情況下手機會去抓 `docs/hkaa-calendar.json`（由 GitHub Actions 每天產生，
 * 內含 PDF 的組別與賽制）。但那個檔案如果拿不到（換網路、Pages 掛掉、repo 改設定），
 * 畫面不應該變空 —— 這時直接讀官網的 HTML 至少能拿到日期、名稱、場地、時間與公告。
 *
 * 限制：手機端不可能解析 PDF，所以這條路**沒有組別／賽制**，公告也可能被截短。
 * 官網改版時這裡會壞，壞了就退回快取。
 */

import { HkaaCalendar, HkaaEvent } from './types';
import { fetchWithTimeout } from './net';

export const HKAA_EVENTS_URL =
  'https://www.archery.org.hk/category/' +
  '%E8%B3%87%E8%A8%8A%E5%88%86%E9%A1%9E/' +
  '%E6%9C%AC%E5%9C%B0%E8%B3%BD%E4%BA%8B%E8%B3%87%E8%A8%8A';

const NODE_SPLIT_RE = /<div id="node-\d+" class="node[^"]*node-type-event[^"]*"/g;
const TITLE_RE = /<h2 class="title"><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h2>/;
const FIELD_ITEM_RE = /<div class="field-item [^"]*">([\s\S]*?)<\/div>/g;
const PARAGRAPH_RE = /<p[^>]*>([\s\S]*?)<\/p>/g;
const TAG_RE = /<[^>]+>/g;
const CFEMAIL_RE = /<a[^>]+href="[^"]*?\/cdn-cgi\/l\/email-protection#([0-9a-fA-F]+)"[^>]*>[\s\S]*?<\/a>/g;
const UPDATE_SUFFIX_RE = /\s*[（(]\s*更新\s*[:：].*?[)）]\s*$/;

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function decodeCfEmail(encoded: string): string {
  const bytes: number[] = [];
  for (let index = 0; index < encoded.length; index += 2) {
    bytes.push(parseInt(encoded.slice(index, index + 2), 16));
  }
  if (bytes.length === 0) return '';

  const key = bytes[0];
  return bytes
    .slice(1)
    .map((byte) => String.fromCharCode(byte ^ key))
    .join('');
}

function stripTags(raw: string): string {
  // 官網也用了 Cloudflare 郵件保護，不解碼就會顯示 [email protected]
  const withoutEmails = raw.replace(CFEMAIL_RE, (_, encoded: string) => decodeCfEmail(encoded));
  return decodeEntities(withoutEmails.replace(TAG_RE, ' ')).replace(/\s+/g, ' ').trim();
}

function toIso(year: number, month: number, day: number): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

interface ParsedDay {
  date: string;
  startTime: string | null;
  endTime: string | null;
}

function parseDays(chunk: string): ParsedDay[] {
  const days: ParsedDay[] = [];
  FIELD_ITEM_RE.lastIndex = 0;

  for (const match of chunk.matchAll(FIELD_ITEM_RE)) {
    const item = match[1];
    const dateMatch = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(stripTags(item));
    if (!dateMatch) continue;

    const [, day, month, year] = dateMatch;
    const start = /date-display-start">([\d:]+)/.exec(item);
    const end = /date-display-end">([\d:]+)/.exec(item);

    days.push({
      date: toIso(Number(year), Number(month), Number(day)),
      startTime: start ? start[1] : null,
      endTime: end ? end[1] : null,
    });
  }

  return days;
}

function parseAnnouncements(chunk: string): string[] {
  const contentIndex = chunk.indexOf('<div class="content clearfix">');
  const actionsIndex = chunk.indexOf('<div class="actions');
  if (contentIndex < 0 || actionsIndex <= contentIndex) return [];

  const content = chunk.slice(contentIndex, actionsIndex);
  const notes: string[] = [];

  for (const match of content.matchAll(PARAGRAPH_RE)) {
    const text = stripTags(match[1]);
    if (!text || text.includes('活動日期')) continue;
    if (!notes.includes(text)) notes.push(text);
  }

  return notes;
}

/**
 * 把分類頁的 HTML 轉成跟 JSON 一樣的形狀，讓畫面完全不用改。
 * 解析不到任何賽事時回 null（呼叫端會退回快取，而不是把日曆清空）。
 */
export function parseHkaaCategoryHtml(html: string, syncedAt: string): HkaaCalendar | null {
  const chunks = html.split(NODE_SPLIT_RE).slice(1);
  const events: HkaaEvent[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const titleMatch = TITLE_RE.exec(chunk);
    if (!titleMatch) continue;

    const [, href, rawTitle] = titleMatch;
    const title = stripTags(rawTitle).replace(UPDATE_SUFFIX_RE, '').trim();
    if (!title || seen.has(title)) continue;

    const days = parseDays(chunk);
    if (days.length === 0) continue;

    const dates = days.map((day) => day.date).sort();
    const announcements = parseAnnouncements(chunk);

    events.push({
      lot: null,
      titleZh: title,
      titleEn: null,
      venueCode: null,
      venue: null,
      organizer: null,
      sanctioned: true,
      remarks: null,
      startTime: days[0].startTime,
      endTime: days[0].endTime,
      membershipEligible: null,
      startDate: dates[0],
      endDate: dates[dates.length - 1],
      multiDay: dates.length > 1,
      days: days.map((day) => ({
        date: day.date,
        division: null,
        format: null,
        startTime: day.startTime,
        endTime: day.endTime,
      })),
      url: href.startsWith('http') ? href : `https://www.archery.org.hk${href}`,
      announcements,
      registrationDeadline: null,
      sources: ['live'],
    });

    seen.add(title);
  }

  if (events.length === 0) return null;

  events.sort((a, b) => a.startDate.localeCompare(b.startDate));

  return {
    source: {
      url: HKAA_EVENTS_URL,
      label: '即時抓取官網',
      season: null,
      syncedAt,
    },
    eventCount: events.length,
    events,
    holidays: [],
  };
}

/** 直接抓官網並解析；失敗時丟出例外，由呼叫端決定要不要退回快取 */
export async function fetchHkaaLiveCalendar(now: Date = new Date()): Promise<HkaaCalendar> {
  const response = await fetchWithTimeout(HKAA_EVENTS_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`官網回應 ${response.status}`);

  const html = await response.text();
  const calendar = parseHkaaCategoryHtml(html, now.toISOString());

  if (!calendar) throw new Error('官網版面可能改了，解析不到賽事');
  return calendar;
}

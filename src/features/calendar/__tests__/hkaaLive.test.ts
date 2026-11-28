import { parseHkaaCategoryHtml } from '../hkaaLive';

// 依照官網實際的 Drupal 結構縮寫：一個 node-type-event 區塊代表一場賽事，
// 日期放在 field-item 裡，跨日賽事會有多個 field-item。
const CF_EMAIL = '422a292323022330212a27303b6c2d30256c2a29'; // hkaa@archery.org.hk

const HTML = `
<div class="view-content">
  <div id="node-240563" class="node sticky node-teaser node-type-event">
    <h2 class="title"><a href="/content/abc">北區青少年室外射箭公開賽 (更新: 17.11.2026)</a></h2>
    <div class="content clearfix">
      <div class="field field-type-date field-field-event-date">
        <div class="field-label">活動日期:&nbsp;</div>
        <div class="field-items">
          <div class="field-item odd">
            <span class="date-display-single">Sun, 29/11/2026 - <span class="date-display-start">08:00</span><span class="date-display-separator"> - </span><span class="date-display-end">18:00</span></span>
          </div>
          <div class="field-item even">
            <span class="date-display-single">Mon, 30/11/2026 - <span class="date-display-start">09:00</span><span class="date-display-end">17:00</span></span>
          </div>
        </div>
      </div>
      <p><strong>已上載比賽流程</strong></p>
      <p>電郵至 <a href="/cdn-cgi/l/email-protection#${CF_EMAIL}">[email&#160;protected]</a></p>
    </div>
    <div class="actions clearfix"><ul><li><a href="#attachments">2 個附加檔案</a></li></ul></div>
  </div>
  <div id="node-240564" class="node sticky node-teaser node-type-event">
    <h2 class="title"><a href="/content/def">單日賽事</a></h2>
    <div class="content clearfix">
      <div class="field-items">
        <div class="field-item odd">
          <span class="date-display-single">Fri, 25/12/2026 - <span class="date-display-start">07:00</span><span class="date-display-end">12:00</span></span>
        </div>
      </div>
    </div>
    <div class="actions clearfix"></div>
  </div>
</div>
`;

describe('parseHkaaCategoryHtml', () => {
  const calendar = parseHkaaCategoryHtml(HTML, '2026-11-28T02:00:00.000Z');

  it('解析出兩場賽事', () => {
    expect(calendar).not.toBeNull();
    expect(calendar?.eventCount).toBe(2);
  });

  it('去掉「(更新: …)」這種後綴', () => {
    expect(calendar?.events[0].titleZh).toBe('北區青少年室外射箭公開賽');
  });

  it('跨日賽事把每個日期都收進來，並算出起訖', () => {
    const event = calendar?.events[0];
    expect(event?.days).toHaveLength(2);
    expect(event?.startDate).toBe('2026-11-29');
    expect(event?.endDate).toBe('2026-11-30');
    expect(event?.multiDay).toBe(true);
  });

  it('保留每日時間', () => {
    expect(calendar?.events[0].days?.[0]).toMatchObject({ startTime: '08:00', endTime: '18:00' });
    expect(calendar?.events[0].days?.[1]).toMatchObject({ startTime: '09:00', endTime: '17:00' });
  });

  it('公告會去掉 HTML，並還原 Cloudflare 保護的電郵', () => {
    const notes = calendar?.events[0].announcements ?? [];
    expect(notes).toContain('已上載比賽流程');
    expect(notes.some((note) => note.includes('hkaa@archery.org.hk'))).toBe(true);
  });

  it('連結補成絕對網址', () => {
    expect(calendar?.events[0].url).toBe('https://www.archery.org.hk/content/abc');
  });

  it('單日賽事 multiDay 為 false，且依日期排序', () => {
    expect(calendar?.events[1].multiDay).toBe(false);
    expect(calendar?.events[1].startDate).toBe('2026-12-25');
    expect(calendar?.events.map((event) => event.startDate)).toEqual(['2026-11-29', '2026-12-25']);
  });

  it('即時抓取沒有組別與賽制（PDF 才有的資料）', () => {
    expect(calendar?.events[0].days?.[0].division).toBeNull();
    expect(calendar?.events[0].days?.[0].format).toBeNull();
  });

  it('解析不到任何賽事時回 null，讓呼叫端退回快取', () => {
    expect(parseHkaaCategoryHtml('<html><body>改版了</body></html>', '2026-11-28T00:00:00Z')).toBeNull();
  });
});

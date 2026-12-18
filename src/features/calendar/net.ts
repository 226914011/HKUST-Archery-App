/**
 * 賽程資料的網路輔助。
 *
 * React Native 的 fetch 沒有預設 timeout：遇到不回 RST 的位址（黑洞 IP、
 * 訊號很差的網絡）時，Promise 可以懸很久，畫面就一直停在「更新中…」。
 * 每個遠端來源各自限時，逾時就讓上層轉下一層降級。
 */

export const CALENDAR_FETCH_TIMEOUT_MS = 10_000;

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = CALENDAR_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`連線超過 ${Math.round(timeoutMs / 1000)} 秒未回應`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 產生本機唯一 id。
 *
 * 不需要密碼學強度：這些 id 只在本機 AsyncStorage 內辨識回合／組／箭，
 * 但必須在同一支手機上不重複，因此組合時間戳、遞增序號與亂數。
 */

let counter = 0;

export function createId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  const time = Date.now().toString(36);
  const seq = counter.toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${time}_${seq}${rand}`;
}

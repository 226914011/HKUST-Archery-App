/**
 * 導航的參數型別。集中一處，畫面與導航器都從這裡取，
 * 改路由時 TypeScript 會把所有漏改的地方標出來。
 */

export type ScorePadStackParamList = {
  ActiveRound: undefined;
  History: undefined;
  RoundDetail: { roundId: string };
  Stats: undefined;
};

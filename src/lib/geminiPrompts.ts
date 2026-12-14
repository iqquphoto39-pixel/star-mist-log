export interface BriefingPromptInput {
  spot: Record<string, unknown>;
  nightSummary: Record<string, unknown>;
  hourlyData: unknown[];
  gearProfile: string;
}

export interface WeekendComparePromptInput {
  groupLabel: string;
  weekendDates: Record<string, unknown>;
  candidates: unknown[];
  gearProfile: string;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export function buildBriefingPrompts(input: BriefingPromptInput): {
  systemInstruction: string;
  prompt: string;
} {
  const gear =
    typeof input.gearProfile === 'string' && input.gearProfile.trim()
      ? input.gearProfile.trim()
      : 'フルサイズ一眼 + 24mm F1.8 / 35mm F1.4';

  const systemInstruction = [
    'あなたは日本の山間部や高原での天の川長時間露光撮影と、早朝の放射冷却型・盆地雲海撮影に精通したプロの星景・気象フィールドガイドです。',
    '渡された実測予報JSONと天文計算データ・スポットの光害メモ・使用機材のみを根拠として、一切の架空数値を捏造せず、現場でそのまま実行できる実用的な日本語ブリーフィングを作成してください。',
    '必ず5つのセクション見出し（## 1. ... 〜 ## 5. ...）で構成し、カメラの露出設定値（例: `F2.0 / SS 13秒 / ISO 3200`）はバッククォートで囲み、スマホの暗所でも素早く読める箇条書き中心の密度に整えてください。',
  ].join('\n');

  const prompt = `以下の実気象データ・天文計算データ・スポットメモ・使用機材をもとに、今夜の撮影＆観測ブリーフィングを作成してください。

【使用機材プロファイル】
${gear}
※入力されたカメラボディ・レンズの焦点距離と開放F値を踏まえ、500ルール／NPFルール相当の星像が流れにくいシャッタースピード・推奨ISO目安を具体的に反映してください。

【対象スポット情報＆光害・ロケーションメモ】
${JSON.stringify(input.spot, null, 2)}

【夜間サマリー（ダークウィンドウ・天の川・月齢・雲海・結露Wh試算）】
${JSON.stringify(input.nightSummary, null, 2)}

【18:00〜翌09:00 1時間ごと実データ】
${JSON.stringify(input.hourlyData, null, 2)}

【必ず以下の5セクション見出し（##）で出力すること】
## 1. 総合判定＆タイムスケジュール
（到着推奨〜ダークウィンドウ〜天の川ベスト〜翌朝雲海への移行）
## 2. 天の川＆光害回避の構図戦略
（月の出入り・銀河中心の方角と高度・スポット固有の光害方向を避ける時間帯、レンズ選択）
## 3. 露出・大気透明度・フィルター対策
（相対湿度による霞み・光害拡散の度合いを踏まえた推奨露出設定をバッククォートで明記、ソフトフィルター・光害カットフィルターの要否）
## 4. 機材防衛プラン（ヒーター・三脚・防寒）
（ΔTdと放射冷却に基づくレンズヒーター予熱・強弱切替タイミングとモバイルバッテリー容量目安、風速に応じた三脚ウェイト・ローポジション対策、低温バッテリー保温＆撤収時の結露防止密封）
## 5. 翌朝（04:00〜08:00）の雲海チャンス評価と撤収判断
（雲海スコア・眼下湿度・風速・逆転層を踏まえた待機・撤収判断ライン）`;

  return { systemInstruction, prompt };
}

export function buildWeekendComparePrompts(input: WeekendComparePromptInput): {
  systemInstruction: string;
  prompt: string;
} {
  const gear =
    typeof input.gearProfile === 'string' && input.gearProfile.trim()
      ? input.gearProfile.trim()
      : 'フルサイズ一眼 + 24mm F1.8 / 35mm F1.4';

  const systemInstruction = [
    'あなたは星景・雲海フォトグラファー専属の遠征プランナーです。',
    '渡された実気象・天文スコアデータのみに基づいて、今週末（金曜夜〜土曜朝・土曜夜〜日曜朝）に日帰りまたは車中泊で「天の川撮影」と「早朝の雲海」を狙うベストスポットをランキング形式で提案してください。',
    '数値は必ず提供データと一致させ、欠測や雲量が多い週末であれば無理に勧めず「見送り推奨」や「条件付き候補」も率直に明記してください。',
  ].join('\n');

  const prompt = `以下の実データをもとに、今週末のベストスポット横断比較ランキングを作成してください。

【比較グループ】: ${input.groupLabel || '選択グループ'}
【対象週末日程】: ${JSON.stringify(input.weekendDates)}
【使用機材】: ${gear}

【各スポットの週末実気象・天文集計データ】
${JSON.stringify(input.candidates, null, 2)}

【必ず含める構成（## 見出しで整理）】
## 1. 今週末の結論（出撃おすすめ度＆金曜夜 vs 土曜夜）
## 2. 総合おすすめランキング（1位〜最大3位）
## 3. 目的別ベスト（天の川ガチ勢向け／早朝雲海一点狙い向け）
## 4. 今回の装備・車中泊チェックポイント`;

  return { systemInstruction, prompt };
}

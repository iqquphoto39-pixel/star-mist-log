# 星霧観測ログ (star-mist-log)

実気象データ（Open-Meteo）・高精度天文計算（`astronomy-engine`）・Gemini AI（BYOK 対応）を組み合わせた、**一眼レフ天の川撮影＆盆地雲海予測ピンポイント気象 Web アプリ**です。

> 本プロジェクトは個人の趣味・非商用オープンソースソフトウェア（MIT License）として公開しています。

## デモ＆リポジトリ

- **Hugging Face Spaces（無料デモ）**: https://huggingface.co/spaces/iqquphotographer/star-mist-log
- **GitHub リポジトリ**: https://github.com/iqquphoto39-pixel/star-mist-log

## 主な特徴

- **天の川・星景スコア（7日間・1時間ごと）**: 高層・中層・低層雲量、天文薄明（ダークウィンドウ）、月齢・月の高度、銀河中心の方角・高度を統合して撮影適性を数値化します。
- **盆地雲海スコア（2点座標比較）**: 展望地と眼下盆地底の 2 座標（`lat/lon` と `basinLat/basinLon`）の湿度・露点差・925hPa/850hPa 気温（逆転層）・風速を組み合わせて早朝の雲海発生ポテンシャルを評価します。
- **機材防衛アラート**:
  - **結露リスク（ΔTd）**: レンズヒーター予熱・強弱切替の目安と推定消費電力量（Wh）を算出
  - **風速アラート**: 長秒露光ブレ・三脚ウェイト要否の目安
  - **低温・凍結アラート**: バッテリー保温・撤収時の結露防止密封の注意喚起
- **暗所撮影向け UI**: 赤色光（ナイトビジョン）モード、断面図 SVG、方位コンパス SVG、年間カレンダー、PWA 対応。
- **スポット管理＆週末横断比較**: ブラウザの `localStorage` に独自スポットを保存（Google マップ座標 1 行ペースト・Open-Meteo 地名検索・JSON エクスポート／インポート対応）。
- **Gemini AI フィールドブリーフィング（BYOK）**: ご自身の Gemini API キーをブラウザに設定することで、実データに基づくタイムスケジュール・露出目安・機材防衛プランを生成できます（API キーはブラウザの `localStorage` のみに保存され、Google Gemini API へ直接送信されます）。

## ローカルでの起動方法

### 1. 依存関係のインストール

```bash
npm install
```

### 2. 開発サーバー起動（フロントエンド＋ローカルAPIサーバー）

```bash
npm run dev
```

ブラウザで `http://localhost:3000` を開きます。

- 気象・天文・スコア機能は API キー不要ですぐに利用できます（初期プリセットには公式出典付きの全国有名観望地：美星天文台・西表石垣国立公園・野辺山高原・美幌峠・桂浜・ふもとっぱら・竹田城跡・国見ヶ丘を収録しています）。
- Gemini AI ブリーフィングは、画面上の「API キー設定」からご自身の Gemini / OpenRouter API キーを入力（BYOK）して利用します。セルフホストで `.env` にサーバー側の `GEMINI_API_KEY` を設定する場合は、第三者による無断利用を防ぐため `APP_PIN` の設定が必須です（未設定のままだと `/api/gemini/*` は HTTP 503 で停止します）。

### 3. 静的サイトとしてビルド（Hugging Face Static Space 等）

```bash
npm run build:hf
```

`dist/` に生成された静的ファイル一式をそのままホスティングできます。

## Hugging Face Spaces（Static Space）へのデプロイ手順

1. Hugging Face で **Static** SDK の新規 Space を作成します。
2. `npm run build:hf` を実行し、`dist/` の中身と Space 用 `README.md`（同梱の `README.hf.md` を参考）をアップロード、または Git 経由で push します。
3. 静的配信のためサーバー維持費・API 課金リスクなしで無料デモとして公開できます。

## データ出典・ライセンス・非商用利用について

- **気象・標高・地名検索データ**: [Weather data by Open-Meteo.com](https://open-meteo.com/)（CC BY 4.0）
  - Open-Meteo の無料 API は**非商用利用のみ**（1日 10,000 リクエスト未満、広告・課金・商用プロモーション不可）が条件です。商用目的で利用する場合は [Open-Meteo Commercial Plan](https://open-meteo.com/en/pricing) の契約が必要です。
- **天文計算**: [astronomy-engine](https://github.com/cosinekitty/astronomy)
- **本リポジトリのライセンス**: [MIT License](./LICENSE)

## 免責事項

本アプリが表示する気象予測・雲海スコア・天文計算・AI ブリーフィングは撮影計画の補助情報であり、天候の急変や現地の安全・撮影成果を保証するものではありません。山間部・夜間・冬季の撮影にあたっては、最新の気象庁情報および現地の安全確認を優先してください。

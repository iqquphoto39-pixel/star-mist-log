---
title: 星霧観測ログ (star-mist-log)
emoji: 🌌
colorFrom: indigo
colorTo: blue
sdk: static
app_file: index.html
pinned: false
license: mit
short_description: 天の川撮影＆盆地雲海予測ピンポイント気象Webアプリ
---

# 星霧観測ログ (star-mist-log) — 無料デモ

GitHub リポジトリ: [iqquphoto39-pixel/star-mist-log](https://github.com/iqquphoto39-pixel/star-mist-log)

実気象データ（[Open-Meteo.com](https://open-meteo.com/) / CC BY 4.0）と高精度天文計算（`astronomy-engine`）を組み合わせた、一眼レフ天の川撮影＆盆地雲海予測ピンポイント気象 Web アプリです。

- 気象予報・雲海スコア・結露アラート・年間カレンダー・独自スポット登録はすべて無料でそのまま利用できます（初期プリセットには公式出典付きの全国有名観望地を収録しています）。
- Gemini AI ブリーフィング機能を利用する場合は、アプリ内の設定画面からご自身の Gemini / OpenRouter API キー（BYOK）を入力してください（キーはブラウザの `localStorage` のみに保存されます。セルフホストでサーバー側に `GEMINI_API_KEY` を置く場合のみ `APP_PIN` が必須です）。

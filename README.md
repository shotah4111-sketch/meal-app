# 食事管理アプリ

食事を記録して、カロリーとPFC（たんぱく質・脂質・炭水化物）を自動計算するWebアプリです。

- 公開ページ：https://shotah4111-sketch.github.io/meal-app/
- 作成者：百本翔太

## できること

- 朝食・昼食・夕食・間食ごとに食品を記録（茶碗1杯、1個、小鉢1皿などの目安量で入力可）
- 1日の合計カロリーとPFCを目標と比べて表示
- 7日・30日のカロリーとPFCの推移をグラフで表示
- 性別・年齢・身長・体重・活動量から、カロリーとPFCの目標を自動計算
- 年齢・性別に合わせて、ビタミン・ミネラルなど16項目の摂取量を必要量と比較（第2版）
- 記録はブラウザ内（localStorage）に保存

## 使っているもの

- HTML / CSS / JavaScript（フレームワークなし）
- [Chart.js](https://www.chartjs.org/)（グラフ）
- 食品データ：[文部科学省 日本食品標準成分表（八訂）増補2023年](https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html)（全2,538食品、`data/foods.json`）
- 必要量：[厚生労働省 日本人の食事摂取基準（2025年版）](https://www.mhlw.go.jp/stf/newpage_44138.html)（`nutrients.js`）

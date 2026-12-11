// 1日に必要な量（18歳以上）
// 出典：厚生労働省「日本人の食事摂取基準（2025年版）」
// 推奨量があるものは推奨量、ないものは目安量、食物繊維・食塩・カリウムは目標量を使う。
// 年齢区分の順番：18-29, 30-49, 50-64, 65-74, 75以上
const AGE_GROUPS = ['18-29', '30-49', '50-64', '65-74', '75-'];
const AGE_LABELS = { '18-29': '18〜29歳', '30-49': '30〜49歳', '50-64': '50〜64歳', '65-74': '65〜74歳', '75-': '75歳以上' };

// kind：min＝これ以上とりたい、max＝これ未満におさえたい
const MICRO = [
  { key: 'fib', name: '食物繊維', unit: 'g', kind: 'min', basis: '目標量', m: [20, 22, 22, 21, 20], f: [18, 18, 18, 18, 17] },
  { key: 'salt', name: '食塩相当量', unit: 'g', kind: 'max', basis: '目標量', m: [7.5, 7.5, 7.5, 7.5, 7.5], f: [6.5, 6.5, 6.5, 6.5, 6.5] },
  { key: 'k', name: 'カリウム', unit: 'mg', kind: 'min', basis: '目標量', m: [3000, 3000, 3000, 3000, 3000], f: [2600, 2600, 2600, 2600, 2600] },
  { key: 'ca', name: 'カルシウム', unit: 'mg', kind: 'min', basis: '推奨量', m: [800, 750, 750, 750, 750], f: [650, 650, 650, 650, 600] },
  { key: 'mg', name: 'マグネシウム', unit: 'mg', kind: 'min', basis: '推奨量', m: [340, 380, 370, 350, 330], f: [280, 290, 290, 280, 270] },
  { key: 'fe', name: '鉄', unit: 'mg', kind: 'min', basis: '推奨量', m: [7.0, 7.5, 7.0, 7.0, 6.5], f: [6.0, 6.0, 6.0, 6.0, 5.5], fMens: [10.0, 10.5, 10.5, null, null] },
  { key: 'zn', name: '亜鉛', unit: 'mg', kind: 'min', basis: '推奨量', m: [9.0, 9.5, 9.5, 9.0, 9.0], f: [7.5, 8.0, 8.0, 7.5, 7.0] },
  { key: 'vitA', name: 'ビタミンA', unit: 'µg', kind: 'min', basis: '推奨量', m: [850, 900, 900, 850, 800], f: [650, 700, 700, 700, 650] },
  { key: 'vitD', name: 'ビタミンD', unit: 'µg', kind: 'min', basis: '目安量', m: [9.0, 9.0, 9.0, 9.0, 9.0], f: [9.0, 9.0, 9.0, 9.0, 9.0] },
  { key: 'vitE', name: 'ビタミンE', unit: 'mg', kind: 'min', basis: '目安量', m: [6.5, 6.5, 6.5, 7.5, 7.0], f: [5.0, 6.0, 6.0, 7.0, 6.0] },
  { key: 'vitB1', name: 'ビタミンB1', unit: 'mg', kind: 'min', basis: '推奨量', m: [1.1, 1.2, 1.1, 1.0, 1.0], f: [0.8, 0.9, 0.8, 0.8, 0.7] },
  { key: 'vitB2', name: 'ビタミンB2', unit: 'mg', kind: 'min', basis: '推奨量', m: [1.6, 1.7, 1.6, 1.4, 1.4], f: [1.2, 1.2, 1.2, 1.1, 1.1] },
  { key: 'vitB6', name: 'ビタミンB6', unit: 'mg', kind: 'min', basis: '推奨量', m: [1.5, 1.5, 1.5, 1.4, 1.4], f: [1.2, 1.2, 1.2, 1.2, 1.2] },
  { key: 'vitB12', name: 'ビタミンB12', unit: 'µg', kind: 'min', basis: '目安量', m: [4.0, 4.0, 4.0, 4.0, 4.0], f: [4.0, 4.0, 4.0, 4.0, 4.0] },
  { key: 'folate', name: '葉酸', unit: 'µg', kind: 'min', basis: '推奨量', m: [240, 240, 240, 240, 240], f: [240, 240, 240, 240, 240] },
  { key: 'vitC', name: 'ビタミンC', unit: 'mg', kind: 'min', basis: '推奨量', m: [100, 100, 100, 100, 100], f: [100, 100, 100, 100, 100] },
];

// たんぱく質の推奨量（g）。目標の初期値に使う
const PROTEIN_RDA = { m: [65, 65, 65, 60, 60], f: [50, 50, 50, 50, 50] };

// プロフィールに合う必要量を返す
function requirement(n, profile) {
  const i = Math.max(0, AGE_GROUPS.indexOf(profile.age));
  if (profile.sex === 'f' && profile.mens && n.fMens && n.fMens[i] != null) return n.fMens[i];
  return (profile.sex === 'f' ? n.f : n.m)[i];
}

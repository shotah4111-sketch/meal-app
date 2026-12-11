// 食事管理アプリ（第1版）
// データはブラウザの localStorage に保存する。

const MEALS = [
  { key: 'breakfast', label: '朝食' },
  { key: 'lunch', label: '昼食' },
  { key: 'dinner', label: '夕食' },
  { key: 'snack', label: '間食' },
];
const STORE_RECORDS = 'mealapp.records';
const STORE_GOALS = 'mealapp.goals';
const STORE_PROFILE = 'mealapp.profile';
const DEFAULT_GOALS = { kcal: 2200, p: 80, f: 60, c: 300 };

let foods = [];          // 食品データ（foods.json）
let foodById = {};
let records = load(STORE_RECORDS, []);   // {id, date, meal, foodId, grams}
let goals = load(STORE_GOALS, DEFAULT_GOALS);
let profile = load(STORE_PROFILE, null);   // {sex, age, mens}。未設定なら null
let currentDate = today();
let editing = null;      // 編集中の記録（新規なら {meal}）
let pickedFood = null;
let chartRange = 7;
let kcalChart = null, pfcChart = null;

// ---------- 保存と読み込み ----------
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function save() {
  localStorage.setItem(STORE_RECORDS, JSON.stringify(records));
  localStorage.setItem(STORE_GOALS, JSON.stringify(goals));
  if (profile) localStorage.setItem(STORE_PROFILE, JSON.stringify(profile));
}

// ---------- 日付 ----------
function fmt(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function today() { return fmt(new Date()); }
function shiftDate(s, n) {
  const d = new Date(s + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return fmt(d);
}
function jpDate(s) {
  const d = new Date(s + 'T00:00:00');
  return `${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`;
}

// ---------- 栄養計算 ----------
function nutrients(rec) {
  const f = foodById[rec.foodId];
  if (!f) return { kcal: 0, p: 0, f: 0, c: 0 };
  const r = rec.grams / 100;
  return { kcal: (f.kcal || 0) * r, p: (f.p || 0) * r, f: (f.f || 0) * r, c: (f.c || 0) * r };
}
function sum(list) {
  return list.reduce((a, rec) => {
    const n = nutrients(rec);
    a.kcal += n.kcal; a.p += n.p; a.f += n.f; a.c += n.c;
    return a;
  }, { kcal: 0, p: 0, f: 0, c: 0 });
}
function recordsOn(date) { return records.filter(r => r.date === date); }
const r0 = n => Math.round(n);
const r1 = n => Math.round(n * 10) / 10;

// ビタミン・ミネラルの合計（未測定の値は0として扱う）
function sumMicro(list) {
  const t = {};
  for (const n of MICRO) t[n.key] = 0;
  for (const rec of list) {
    const f = foodById[rec.foodId];
    if (!f) continue;
    for (const n of MICRO) t[n.key] += (f[n.key] || 0) * rec.grams / 100;
  }
  return t;
}
function fmtNum(v) { return v >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10); }

// ---------- 食品検索 ----------
// カタカナをひらがなにそろえ、全角半角と空白の違いを無視する
function norm(s) {
  return s.normalize('NFKC')
    .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s（）()［］\[\]＜＞<>]/g, '')
    .toLowerCase();
}
// よく使う呼び方を成分表の名前に寄せる（空白区切りはすべて含む食品を探す）
const ALIASES = {
  'ごはん': 'こめ めし', 'ご飯': 'こめ めし', '白米': 'こめ めし 精白米', '玄米': 'こめ めし 玄米',
  '卵': '鶏卵', 'たまご': '鶏卵', '玉子': '鶏卵', '牛乳': '普通牛乳',
  '鶏肉': 'にわとり', 'とり肉': 'にわとり', '鶏むね': 'にわとり むね', 'むね肉': 'にわとり むね', '鶏もも': 'にわとり もも', 'もも肉': 'にわとり もも', 'ささみ': 'にわとり ささ',
  '豚肉': 'ぶた', '牛肉': 'うし', '鮭': 'さけ', 'さけ': 'しろさけ', 'ツナ': 'まぐろ 缶詰', 'パン': 'パン類', '豆腐': '豆腐', 'パスタ': 'スパゲッティ',
};
// よく食べる食品は検索結果の上位に出す
const POPULAR = ['01088', '01085', '12004', '11220', '11221', '11227', '11123', '11129', '11046', '01026', '01039', '01128',
  '01048', '01064', '13003', '04046', '04032', '04033', '07107', '07148', '06061', '06182', '10134', '13025', '01004',
  '02007', '06263', '10263', '13040', '17045', '17042', '06153', '06212', '02017'];
function search(q) {
  q = q.trim();
  if (!q) return [];
  const terms = (ALIASES[q] || q).split(/\s+/).map(norm).filter(Boolean);
  const hits = [];
  for (const f of foods) {
    if (terms.every(t => f._n.includes(t))) {
      let score = f._n.indexOf(terms[0]) + f.name.length / 100;
      const pop = POPULAR.indexOf(f.id);
      if (pop >= 0) score = -1000 + pop;
      else if (/ 生$/.test(f.name)) score -= 5;
      hits.push({ f, score });
    }
  }
  hits.sort((a, b) => a.score - b.score);
  return hits.slice(0, 40).map(h => h.f);
}

// ---------- 共通：PFCの行 ----------
const PFC = [['p', 'たんぱく質', 'P'], ['f', '脂質', 'F'], ['c', '炭水化物', 'C']];
const pct = (v, g) => (g > 0 ? Math.min(100, (v / g) * 100) : 0);
function renderToday(t) {
  document.getElementById('day-total').textContent = r0(t.kcal);
  document.getElementById('day-goal').textContent = goals.kcal;
  const remain = goals.kcal - t.kcal;
  const pill = document.getElementById('day-remain');
  pill.textContent = remain >= 0 ? `あと ${r0(remain)} kcal` : `${r0(-remain)} kcal オーバー`;
  pill.classList.toggle('over', remain < 0);
  const bar = document.getElementById('day-bar');
  bar.style.width = pct(t.kcal, goals.kcal) + '%';
  bar.classList.toggle('over', remain < 0);
  document.getElementById('day-pfc').innerHTML = PFC.map(([k, name, s]) =>
    `<div><span class="name">${s} ${name}</span><span class="val">${r0(t[k])} / ${goals[k]}g</span>
     <div class="bar"><div class="${t[k] > goals[k] ? 'over' : ''}" style="width:${pct(t[k], goals[k])}%;background:var(--${k})"></div></div></div>`).join('');
}

// 表示用に、先頭の分類名（例：（キャベツ類））を省く
const shortName = n => n.replace(/^（[^）]*）\s*/, '');

// ---------- 記録画面 ----------
function renderLog() {
  document.getElementById('date-input').value = currentDate;
  const dayRecs = recordsOn(currentDate);
  renderToday(sum(dayRecs));
  const box = document.getElementById('meals');
  box.innerHTML = '';
  for (const m of MEALS) {
    const list = dayRecs.filter(r => r.meal === m.key);
    const sec = document.createElement('div');
    sec.className = 'meal';
    sec.innerHTML = `<div class="meal-head"><strong>${m.label}</strong><span>${r0(sum(list).kcal)} kcal</span></div>`;
    const ul = document.createElement('ul');
    for (const rec of list) {
      const f = foodById[rec.foodId];
      const li = document.createElement('li');
      li.innerHTML = `<span><span class="fname"></span><span class="g"></span></span><span class="kc">${r0(nutrients(rec).kcal)} kcal</span>`;
      li.querySelector('.fname').textContent = f ? shortName(f.name) : '（不明な食品）';
      li.querySelector('.g').textContent = amountText(rec);
      li.onclick = () => openAdd({ ...rec });
      ul.appendChild(li);
    }
    sec.appendChild(ul);
    const add = document.createElement('button');
    add.className = 'add-btn';
    add.textContent = '＋ 追加';
    add.onclick = () => openAdd({ meal: m.key });
    sec.appendChild(add);
    box.appendChild(sec);
  }
}

// ---------- 目安量（グラム以外の単位） ----------
// 数値は可食部の目安。食品名に合う最初のルールを使い、なければ食品群の目安を使う。
const UNIT_RULES = [
  [/こめ 水稲めし/, [['茶碗1杯（普通）', 150], ['茶碗1杯（小盛り）', 100], ['茶碗1杯（大盛り）', 250], ['どんぶり1杯', 250], ['おにぎり1個', 110], ['炊いたご飯 1合分', 330]]],
  [/こめ 水稲穀粒/, [['お米 1合（炊く前）', 150]]],
  [/鶏卵 全卵/, [['1個（M）', 50], ['1個（L）', 60]]],
  [/食パン/, [['6枚切り 1枚', 60], ['8枚切り 1枚', 45], ['4枚切り 1枚', 90]]],
  [/うどん ゆで|中華めん ゆで/, [['1玉', 230]]],
  [/そば ゆで/, [['1玉', 200]]],
  [/スパゲッティ ゆで/, [['1人前（乾麺100g分）', 220]]],
  [/普通牛乳|豆乳/, [['コップ1杯', 210], ['大さじ1', 15]]],
  [/納豆/, [['1パック', 45]]],
  [/豆腐/, [['1丁', 300], ['1/2丁', 150], ['1/4丁（冷奴）', 75]]],
  [/バナナ/, [['1本', 100]]],
  [/りんご/, [['1個', 250], ['1/4個', 60]]],
  [/みかん/, [['1個', 80]]],
  [/ミニトマト/, [['1個', 10]]],
  [/トマト 果実/, [['1個', 150], ['1/4個', 40]]],
  [/キャベツ/, [['千切り ひとつかみ', 30], ['葉1枚', 50]]],
  [/レタス/, [['葉1枚', 30], ['ひとつかみ', 20]]],
  [/たまねぎ/, [['1個', 180], ['1/4個', 45]]],
  [/にんじん/, [['1本', 150], ['1/3本', 50]]],
  [/じゃがいも/, [['1個', 130]]],
  [/ブロッコリー/, [['小房1個', 15], ['小鉢1皿', 70]]],
  [/きゅうり/, [['1本', 100]]],
  [/ヨーグルト/, [['1カップ', 100]]],
  [/チーズ/, [['1切れ', 18]]],
  [/にわとり.*むね/, [['1枚', 250], ['1/2枚', 125]]],
  [/にわとり.*もも/, [['1枚', 250], ['1/2枚', 125]]],
  [/ささみ/, [['1本', 50]]],
  [/しろさけ|さけ/, [['1切れ', 80]]],
  [/まぐろ.*缶詰/, [['1缶', 70]]],
  [/マヨネーズ/, [['大さじ1', 12], ['小さじ1', 4]]],
  [/みそ/, [['大さじ1', 18], ['みそ汁1杯分', 12]]],
  [/しょうゆ/, [['大さじ1', 18], ['小さじ1', 6]]],
  [/砂糖|上白糖/, [['大さじ1', 9], ['小さじ1', 3]]],
];
const GROUP_UNITS = {
  '野菜類': [['小鉢1皿', 70], ['大皿1皿', 140], ['ひとつかみ', 30]],
  '果実類': [['小鉢1皿', 80]],
  'きのこ類': [['1パック', 100], ['ひとつかみ', 30]],
  '藻類': [['小鉢1皿', 30]],
  'いも及びでん粉類': [['小鉢1皿', 80], ['中1個', 130]],
  '豆類': [['小鉢1皿', 60]],
  '肉類': [['1人前', 100], ['薄切り1枚', 20]],
  '魚介類': [['1切れ', 80], ['1人前', 100]],
  '乳類': [['コップ1杯', 210]],
  'し好飲料類': [['コップ1杯', 200], ['缶1本（350ml）', 350]],
  '油脂類': [['大さじ1', 12], ['小さじ1', 4]],
  '調味料及び香辛料類': [['大さじ1', 15], ['小さじ1', 5]],
  '穀類': [['1人前', 100]],
  '菓子類': [['1個', 50]],
  '種実類': [['ひとつかみ', 20]],
};
function unitsFor(f) {
  const rule = UNIT_RULES.find(([re]) => re.test(f.name));
  const list = rule ? rule[1] : (GROUP_UNITS[f.group] || []);
  return [...list.map(([label, g]) => ({ label, g })), { label: 'グラム', g: 1 }];
}
function amountText(rec) {
  if (rec.unit && rec.unit !== 'グラム') return `${rec.unit}${rec.qty !== 1 ? ' ×' + rec.qty : ''}（${rec.grams}g）`;
  return `${rec.grams}g`;
}

// ---------- 追加・編集ダイアログ ----------
const dlg = document.getElementById('add-dialog');
const qtyEl = document.getElementById('qty');
let units = [], unitIdx = 0;
function openAdd(rec) {
  editing = rec;
  pickedFood = rec.foodId ? foodById[rec.foodId] : null;
  const meal = MEALS.find(m => m.key === rec.meal);
  document.getElementById('add-title').textContent = `${meal.label}：${rec.id ? '記録を編集' : '食品を追加'}`;
  document.getElementById('food-search').value = '';
  document.getElementById('food-results').innerHTML = '';
  document.getElementById('delete-entry').classList.toggle('hidden', !rec.id);
  setFood(pickedFood, rec);
  dlg.showModal();
  if (!rec.id) document.getElementById('food-search').focus();
}
// 食品を選んだら、その食品の単位ボタンを並べる
function setFood(f, rec = {}) {
  pickedFood = f;
  units = f ? unitsFor(f) : [];
  if (rec.unit) {
    unitIdx = Math.max(0, units.findIndex(u => u.label === rec.unit));
    qtyEl.value = rec.qty ?? rec.grams;
  } else if (rec.grams) {
    unitIdx = units.length - 1; qtyEl.value = rec.grams;       // 単位のない古い記録はグラムで表示
  } else {
    unitIdx = 0; qtyEl.value = units.length > 1 ? 1 : 100;
  }
  document.getElementById('amount-box').classList.toggle('hidden', !f);
  renderUnits();
  updatePicked();
}
function renderUnits() {
  const box = document.getElementById('units');
  box.innerHTML = '';
  units.forEach((u, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (i === unitIdx ? ' on' : '');
    b.textContent = u.g === 1 ? 'グラムで入力' : `${u.label}（${u.g}g）`;
    b.onclick = () => {
      const wasGram = units[unitIdx].g === 1;
      unitIdx = i;
      const isGram = units[i].g === 1;
      if (isGram && !wasGram) qtyEl.value = 100;
      if (!isGram && wasGram) qtyEl.value = 1;
      renderUnits(); updatePicked();
    };
    box.appendChild(b);
  });
}
function currentGrams() {
  const q = Number(qtyEl.value) || 0;
  return units.length ? Math.round(q * units[unitIdx].g) : 0;
}
function updatePicked() {
  document.getElementById('picked-food').textContent = pickedFood ? shortName(pickedFood.name) : '';
  const g = currentGrams();
  document.getElementById('save-entry').disabled = !pickedFood || g <= 0;
  if (pickedFood) {
    const isGram = units[unitIdx].g === 1;
    document.getElementById('qty-label').textContent = isGram ? 'g' : `× ${units[unitIdx].label}`;
    const n = nutrients({ foodId: pickedFood.id, grams: g });
    document.getElementById('preview').textContent =
      `${g}g ／ ${r0(n.kcal)} kcal ／ P ${r1(n.p)}g ・ F ${r1(n.f)}g ・ C ${r1(n.c)}g`;
  } else {
    document.getElementById('preview').textContent = '';
  }
}
document.getElementById('qty-minus').onclick = () => { const step = units[unitIdx]?.g === 1 ? 10 : 0.5; qtyEl.value = Math.max(step, (Number(qtyEl.value) || 0) - step); updatePicked(); };
document.getElementById('qty-plus').onclick = () => { const step = units[unitIdx]?.g === 1 ? 10 : 0.5; qtyEl.value = (Number(qtyEl.value) || 0) + step; updatePicked(); };
document.getElementById('food-search').addEventListener('input', e => {
  const ul = document.getElementById('food-results');
  ul.innerHTML = '';
  for (const f of search(e.target.value)) {
    const li = document.createElement('li');
    li.innerHTML = `<span></span><small>${f.kcal}kcal/100g</small>`;
    li.firstChild.textContent = shortName(f.name);
    li.onclick = () => { ul.innerHTML = ''; setFood(f); };
    ul.appendChild(li);
  }
});
qtyEl.addEventListener('input', updatePicked);
document.getElementById('food-search').addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
dlg.addEventListener('close', () => {
  if (dlg.returnValue !== 'save' || !pickedFood) return;
  const grams = Math.max(1, currentGrams());
  const unit = units[unitIdx].label;
  const qty = Number(qtyEl.value) || 0;
  if (editing.id) {
    const r = records.find(x => x.id === editing.id);
    Object.assign(r, { foodId: pickedFood.id, grams, unit, qty });
  } else {
    records.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: currentDate, meal: editing.meal, foodId: pickedFood.id, grams, unit, qty });
  }
  save(); renderAll();
});
document.getElementById('delete-entry').onclick = () => {
  if (!editing.id) return;
  records = records.filter(x => x.id !== editing.id);
  save(); dlg.close('deleted'); renderAll();
};

// ---------- まとめ画面 ----------
function renderSummary() {
  const t = sum(recordsOn(currentDate));
  document.getElementById('summary-date').textContent = jpDate(currentDate);
  document.getElementById('sum-kcal').textContent = r0(t.kcal);
  const remain = goals.kcal - t.kcal;
  const el = document.getElementById('sum-remain');
  el.textContent = remain >= 0 ? `目標 ${goals.kcal} kcal まで、あと ${r0(remain)} kcal` : `目標 ${goals.kcal} kcal を ${r0(-remain)} kcal 超えています`;
  el.classList.toggle('over', remain < 0);
  const ring = document.getElementById('ring-fg');
  const C = 2 * Math.PI * 52;
  ring.style.strokeDasharray = C;
  ring.style.strokeDashoffset = C * (1 - pct(t.kcal, goals.kcal) / 100);
  ring.classList.toggle('over', remain < 0);
  document.getElementById('pfc-bars').innerHTML = PFC.map(([k, name, sym]) => {
    const kcalPer = k === 'f' ? 9 : 4;
    const share = t.kcal > 0 ? Math.round((t[k] * kcalPer / t.kcal) * 100) : 0;
    return `<div class="bar-row"><div class="bar-label"><b>${sym} ${name}</b><span>${r1(t[k])} / ${goals[k]} g（カロリー比 ${share}%）</span></div>
      <div class="bar"><div class="${t[k] > goals[k] ? 'over' : ''}" style="width:${pct(t[k], goals[k])}%;background:var(--${k})"></div></div></div>`;
  }).join('');
  renderMicro(sumMicro(recordsOn(currentDate)));
}

function renderMicro(t) {
  const p = profile || { sex: 'm', age: '18-29', mens: false };
  document.getElementById('micro-basis').textContent = profile
    ? `${p.sex === 'f' ? '女性' : '男性'}・${AGE_LABELS[p.age]}${p.sex === 'f' && p.mens ? '（月経あり）' : ''}の1日の必要量と比べています。`
    : '年齢と性別が未設定のため、男性18〜29歳で比べています。右上の「目標を設定」から設定してください。';
  const box = document.getElementById('micro-bars');
  box.innerHTML = '';
  for (const n of MICRO) {
    const need = requirement(n, p);
    const v = t[n.key];
    const ratio = need > 0 ? v / need : 0;
    let cls, label;
    if (n.kind === 'max') {
      cls = v >= need ? 'over' : 'ok';
      label = v >= need ? '超過' : `${Math.round(ratio * 100)}%`;
    } else {
      cls = ratio >= 1 ? 'ok' : 'low';
      label = `${Math.round(ratio * 100)}%`;
    }
    const row = document.createElement('div');
    row.className = 'micro-row';
    row.innerHTML = `<span class="nm"></span><div class="bar"><div class="${cls}" style="width:${Math.min(100, ratio * 100)}%"></div></div><span class="v"></span>
      <span class="amt"></span>`;
    row.querySelector('.nm').textContent = n.name;
    row.querySelector('.v').textContent = label;
    row.querySelector('.amt').textContent = `${fmtNum(v)} / ${fmtNum(need)} ${n.unit}（${n.basis}${n.kind === 'max' ? '・この量未満に' : ''}）`;
    box.appendChild(row);
  }
}

// ---------- グラフ画面 ----------
function renderChart() {
  if (typeof Chart === 'undefined') return;
  const days = [];
  for (let i = chartRange - 1; i >= 0; i--) days.push(shiftDate(currentDate, -i));
  const labels = days.map(d => { const x = new Date(d + 'T00:00:00'); return `${x.getMonth() + 1}/${x.getDate()}`; });
  const totals = days.map(d => sum(recordsOn(d)));

  // CSSの色（ライト/ダーク対応）を実際の色に変換して使う
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const col = n => { probe.style.color = `var(--${n})`; return getComputedStyle(probe).color; };
  const C_ = ['main','over','sub','line','p','f','c'].reduce((o, n) => (o[n] = col(n), o), {});
  probe.remove();
  Chart.defaults.font.family = '"Noto Sans JP", system-ui, sans-serif';
  Chart.defaults.color = C_.sub;
  Chart.defaults.borderColor = C_.line;
  const opts = { maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, boxHeight: 12 } } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true } } };
  kcalChart?.destroy();
  kcalChart = new Chart(document.getElementById('kcal-chart'), {
    data: {
      labels,
      datasets: [
        { type: 'bar', label: '摂取カロリー', data: totals.map(t => r0(t.kcal)), backgroundColor: totals.map(t => t.kcal > goals.kcal ? C_.over : C_.main), borderRadius: 4, maxBarThickness: 28 },
        { type: 'line', label: '目標', data: days.map(() => goals.kcal), borderColor: C_.sub, borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 },
      ],
    },
    options: opts,
  });

  pfcChart?.destroy();
  pfcChart = new Chart(document.getElementById('pfc-chart'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        { label: 'P たんぱく質', data: totals.map(t => r1(t.p)), borderColor: C_.p, backgroundColor: C_.p, tension: .3 },
        { label: 'F 脂質', data: totals.map(t => r1(t.f)), borderColor: C_.f, backgroundColor: C_.f, tension: .3 },
        { label: 'C 炭水化物', data: totals.map(t => r1(t.c)), borderColor: C_.c, backgroundColor: C_.c, tension: .3 },
      ],
    },
    options: opts,
  });
}
document.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
  chartRange = Number(b.dataset.range);
  document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
  renderChart();
});

// ---------- 目標設定 ----------
const goalDlg = document.getElementById('goal-dialog');
const ageSel = document.getElementById('pf-age');
ageSel.innerHTML = AGE_GROUPS.map(a => `<option value="${a}">${AGE_LABELS[a]}</option>`).join('');
const sexSel = document.getElementById('pf-sex');
const mensRow = document.getElementById('pf-mens-row');
const syncMens = () => mensRow.classList.toggle('hidden', !(sexSel.value === 'f' && AGE_GROUPS.indexOf(ageSel.value) <= 2));
const actSel = document.getElementById('pf-activity');
actSel.innerHTML = ACTIVITY_LABELS.map((l, i) => `<option value="${i}">${l}</option>`).join('');
const hEl = document.getElementById('pf-height'), wEl = document.getElementById('pf-weight');
function formProfile() {
  return { sex: sexSel.value, age: ageSel.value, height: Number(hEl.value) || null, weight: Number(wEl.value) || null, activity: Number(actSel.value) };
}
// 身長・体重などを変えたら、目標を自動で計算して入れる（あとから手で直せる）
function autoFill() {
  syncMens();
  const p = formProfile();
  const b = bmiInfo(p);
  const el = document.getElementById('bmi-info');
  if (b) {
    const judge = b.bmi < b.lo ? '目標より低め' : b.bmi > b.hi ? '目標より高め' : '目標の範囲内';
    el.textContent = `BMI ${b.bmi}（この年齢の目標 ${b.lo}〜${b.hi}、${judge}）`;
  } else el.textContent = '';
  const g = calcGoals(p);
  document.getElementById('auto-note').textContent = g ? '（自動計算した値。手で直すこともできます）' : '（体重を入れると自動で計算します）';
  if (g) for (const k of ['kcal', 'p', 'f', 'c']) document.getElementById('goal-' + k).value = g[k];
}
for (const el of [sexSel, ageSel, actSel]) el.onchange = autoFill;
for (const el of [hEl, wEl]) el.oninput = autoFill;
document.getElementById('settings-btn').onclick = () => {
  const p = profile || { sex: 'm', age: '18-29', mens: false };
  sexSel.value = p.sex; ageSel.value = p.age; document.getElementById('pf-mens').checked = !!p.mens;
  hEl.value = p.height ?? ''; wEl.value = p.weight ?? ''; actSel.value = p.activity ?? 1;
  syncMens();
  const b = bmiInfo(p);
  document.getElementById('bmi-info').textContent = b ? `BMI ${b.bmi}（この年齢の目標 ${b.lo}〜${b.hi}）` : '';
  document.getElementById('auto-note').textContent = p.weight ? '' : '（体重を入れると自動で計算します）';
  for (const k of ['kcal', 'p', 'f', 'c']) document.getElementById('goal-' + k).value = goals[k];
  goalDlg.showModal();
};
goalDlg.addEventListener('close', () => {
  if (goalDlg.returnValue !== 'save') return;
  for (const k of ['kcal', 'p', 'f', 'c']) goals[k] = Math.max(0, Number(document.getElementById('goal-' + k).value) || 0);
  profile = { ...formProfile(), mens: sexSel.value === 'f' && !mensRow.classList.contains('hidden') && document.getElementById('pf-mens').checked };
  save(); renderAll();
});

// ---------- 画面切り替え ----------
let currentView = 'log';
const TITLES = { log: '記録', summary: 'まとめ', chart: 'グラフ' };
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
  currentView = b.dataset.view;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + currentView));
  document.getElementById('page-title').textContent = TITLES[currentView];
  renderAll();
});
document.getElementById('prev-day').onclick = () => { currentDate = shiftDate(currentDate, -1); renderAll(); };
document.getElementById('next-day').onclick = () => { currentDate = shiftDate(currentDate, 1); renderAll(); };
document.getElementById('date-input').onchange = e => { if (e.target.value) { currentDate = e.target.value; renderAll(); } };

function renderAll() {
  renderLog();
  if (currentView === 'summary') renderSummary();
  if (currentView === 'chart') renderChart();
}

// ---------- 起動 ----------
fetch('data/foods.json')
  .then(r => r.json())
  .then(data => {
    foods = data.foods;
    for (const f of foods) { f._n = norm(f.name); foodById[f.id] = f; }
    renderAll();
  })
  .catch(() => {
    document.getElementById('meals').innerHTML = '<p>食品データを読み込めませんでした。</p>';
  });

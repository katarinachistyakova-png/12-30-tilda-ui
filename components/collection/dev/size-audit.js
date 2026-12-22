#!/usr/bin/env node
/*
 * ТОЛЬКО ДЛЯ ЛОКАЛЬНОЙ РАБОТЫ. В Tilda не вставляется, данные в Tilda не меняет.
 *
 * Берёт ЖИВОЙ каталог, разбирает размеры тем же кодом, что стоит на /collection
 * (блок size-start … size-end в staging/collection.html), и пишет:
 *   reports/size-audit/size-fix-for-lera.csv   — что исправить или заполнить;
 *   reports/size-audit/all-products.csv        — все вещи и как их размер понят;
 *   reports/size-audit/summary.txt             — цифры.
 *
 *     node components/collection/dev/size-audit.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const OUT = path.join(ROOT, 'reports', 'size-audit');
const URL_ = 'https://store.tildaapi.com/api/getproductslist/?storepartuid=909723291111&recid=797040197&getparts=true&size=500&sort%5Bcreated%5D=desc';

const html = fs.readFileSync(path.join(__dirname, '../staging/collection.html'), 'utf8');
const block = html.slice(html.indexOf('// size-start'), html.indexOf('// size-end'));
const lib = new Function(block + '\nreturn { parseSize, readSize, sizeKind, describeSize };')();

const inStock = (q) => q === '' || q === null || q === undefined || parseFloat(q) > 0;
const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

const PROBLEMS = {
  'shoe-no-system': ['Обувь: число без системы', 'Указать систему: «EU 38» или «RU 38»'],
  'number-no-system': ['Одежда: число без системы', 'Указать систему («EU 36», «IT 48», «RU 42») или «W28»; если есть буква на бирке — букву'],
  'conflict': ['Противоречие: два разных размера в одном поле', 'Оставить один размер, по которому искать (S), а посадку описать в тексте'],
  'cm-only': ['Только сантиметры, размера нет', 'Добавить размер с системой, сантиметры можно оставить: «EU 39, 25 см»'],
  'unclear': ['Не размер, а крой или описание', 'Указать размер: XS…3XL, EU, W/L или One size'],
  'not-a-size': ['В поле «Размер» габариты', 'Перенести габариты в отдельную характеристику'],
  'missing': ['Поле «Размер» пустое', 'Заполнить поле «Размер»'],
  'missing-acc': ['Аксессуар с размером, поле пустое', 'Заполнить размер или One size, если это уместно']
};
// аксессуары, у которых размер имеет смысл; сумкам, шарфам и серьгам он не нужен
const SIZED_ACCESSORY = /ремень|кольц|кепка|панама|шапка|перчат/i;
const SIZE_LIKE = /(^|[\s(])(xxs|xs|s|m|l|xl|xxl|2xl|3xl|one ?size|oversize)([\s),/\-]|$)|eur? ?\d{2}|ru ?\d{2}|w\d{2}/i;

async function load() {
  const names = {};
  let all = [], slice = 1;
  for (;;) {
    const res = await fetch(`${URL_}&slice=${slice}&c=${Date.now()}`);
    if (!res.ok) throw new Error('http ' + res.status);
    const data = await res.json();
    (data.parts || []).forEach((p) => { names[p.uid] = p.title; });
    all = all.concat(data.products);
    if (!data.nextslice || slice >= 10) return { products: all, names, total: data.total };
    slice = data.nextslice;
  }
}

function csv(file, header, rows) {
  const cell = (v) => `"${String(v === undefined ? '' : v).replace(/"/g, '""')}"`;
  fs.writeFileSync(path.join(OUT, file), '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n');
}

(async () => {
  const { products, names, total } = await load();
  fs.mkdirSync(OUT, { recursive: true });

  const rows = products.map((raw) => {
    const categories = JSON.parse(raw.partuids || '[]').map((u) => names[u] || '');
    const editions = raw.editions || [];
    const available = editions.length ? editions.some((e) => inStock(e.quantity)) : inStock(raw.quantity);
    const variant = editions.map((e) => e['Размер']).filter(Boolean);
    const chars = (raw.characteristics || []).filter((c) => c.title === 'Размер').map((c) => c.value);
    const values = variant.length ? variant : chars;
    const size = lib.readSize(raw, categories, inStock);
    const kind = lib.sizeKind(categories);
    const parsed = values.map((v) => lib.parseSize(v, categories));

    let group, issue = '';
    if (size.own.length) {
      const g = lib.describeSize(size.own[0]).group;
      group = 'В фильтре: ' + g;
    } else if (!values.length) {
      if (kind !== 'accessory') { group = 'Размер не заполнен (одежда и обувь)'; issue = 'missing'; }
      else if (SIZED_ACCESSORY.test(raw.title)) { group = 'Размер не заполнен (аксессуар с размером)'; issue = 'missing-acc'; }
      else group = 'Аксессуар, размер не нужен';
    } else if (parsed[0].issue === 'accessory-letter') {
      group = 'Только на карточке: головной убор';
    } else if (!parsed[0].issue) {
      group = 'Все варианты с размером распроданы';
    } else {
      issue = parsed[0].issue;
      group = 'Не разобран: ' + PROBLEMS[issue][0];
    }

    const skus = [...new Set([raw.sku, ...editions.map((e) => e.sku)].filter(Boolean))].join(' | ');
    return {
      uid: String(raw.uid),
      title: decode(raw.title),
      url: String(raw.url || '').replace(/^http:/, 'https:'),
      type: categories.filter((c) => !['Новинки', 'Одежда', 'Женское', 'Мужское', 'Casual', 'Evening', 'Sport', 'Sport style', 'Garage sale', 'Кроссовки'].includes(c)).join(', '),
      gender: ['Женское', 'Мужское'].filter((g) => categories.includes(g)).join(', '),
      sale: categories.includes('Garage sale') ? 'да' : '',
      source: variant.length ? 'варианты товара' : chars.length ? 'характеристика «Размер»' : '',
      value: values.join(' | '),
      card: size.label,
      filter: size.match.join(', '),
      sku: skus,
      available,
      kind,
      group,
      issue
    };
  });

  // SKU противоречит полю «Размер» (SKU в фильтр не идёт — это только повод перепроверить)
  rows.forEach((r) => {
    r.skuNote = '';
    const inside = (r.sku.match(/\(([^)]*)\)/) || [])[1];
    if (/(^|[^a-z])ru ?\d{2}/i.test(r.sku) && r.issue === 'shoe-no-system') r.skuNote = 'В SKU система указана как RU';
    else if (inside && r.filter) {
      const p = lib.parseSize(inside, r.type.split(', '));
      if (p.own.length && !p.own.some((t) => r.filter.split(', ').includes(t))) r.skuNote = `SKU говорит «${inside}», поле «Размер» — «${r.value}»`;
    }
  });

  const todo = rows.filter((r) => r.issue || r.skuNote);
  const priority = (r) => !r.available ? '3 — продано' : r.issue === 'missing-acc' || r.issue === 'not-a-size' ? '2' : '1';
  todo.sort((a, b) => priority(a).localeCompare(priority(b)) || (a.issue || 'z').localeCompare(b.issue || 'z') || a.title.localeCompare(b.title, 'ru'));

  csv('size-fix-for-lera.csv',
    ['UID', 'Название', 'Ссылка', 'Категория', 'Текущее значение', 'Проблема', 'Что сделать', 'Подсказка из SKU (не проверено)', 'Пол', 'Garage sale', 'Приоритет'],
    todo.map((r) => [r.uid, r.title, r.url, r.type, r.value,
      r.issue ? PROBLEMS[r.issue][0] : r.skuNote,
      r.issue ? PROBLEMS[r.issue][1] : 'Перепроверить размер на вещи',
      r.issue && SIZE_LIKE.test(r.sku) ? r.sku : r.issue ? r.skuNote : r.sku,
      r.gender, r.sale, priority(r)]));

  csv('all-products.csv',
    ['UID', 'Название', 'Категория', 'Пол', 'В наличии', 'Где размер', 'Исходное значение', 'На карточке', 'Значения фильтра', 'Группа'],
    rows.map((r) => [r.uid, r.title, r.type, r.gender, r.available ? 'да' : 'нет', r.source, r.value, r.card, r.filter, r.group]));

  const pct = (n, d) => `${n} (${(100 * n / d).toFixed(1)}%)`;
  const count = (list, f) => list.reduce((m, r) => (m[f(r)] = (m[f(r)] || 0) + 1, m), {});
  const lines = [];
  const filled = rows.filter((r) => r.value);
  const wear = rows.filter((r) => r.kind !== 'accessory');
  lines.push(`Каталог на ${new Date().toISOString().slice(0, 10)}: ${rows.length} (total от Tilda: ${total}), в наличии ${rows.filter((r) => r.available).length}`);
  lines.push(`Поле «Размер» заполнено: ${pct(filled.length, rows.length)}; из них характеристика ${filled.filter((r) => r.source.startsWith('хар')).length}, варианты ${filled.filter((r) => r.source.startsWith('вар')).length}`);
  lines.push(`Без размера: ${pct(rows.length - filled.length, rows.length)}`);
  lines.push(`Участвуют в фильтре: ${pct(rows.filter((r) => r.filter).length, rows.length)}`);
  lines.push(`Одежда и обувь: ${wear.length}; в фильтре ${pct(wear.filter((r) => r.filter).length, wear.length)}`);
  ['clothing', 'shoes', 'accessory'].forEach((k) => {
    const l = rows.filter((r) => r.kind === k);
    lines.push(`  ${k}: всего ${l.length}, заполнено ${l.filter((r) => r.value).length}, в фильтре ${pct(l.filter((r) => r.filter).length, l.length)}`);
  });
  lines.push('', 'Группы (каждый товар ровно в одной):');
  Object.entries(count(rows, (r) => r.group)).sort((a, b) => a[0].localeCompare(b[0], 'ru'))
    .forEach(([k, n]) => lines.push(`  ${k}: ${pct(n, rows.length)}`));
  lines.push('', `Строк в CSV для Леры: ${todo.length} (в наличии: ${todo.filter((r) => r.available).length})`);
  lines.push('Расхождения SKU и поля «Размер»:');
  rows.filter((r) => r.skuNote).forEach((r) => lines.push(`  ${r.uid} ${r.title}: ${r.skuNote}`));
  fs.writeFileSync(path.join(OUT, 'summary.txt'), lines.join('\n') + '\n');
  console.log(lines.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });

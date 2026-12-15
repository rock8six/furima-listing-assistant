'use strict';
/*
 * フリマ出品文アシスタント - 純粋な生成ロジック
 * ブラウザ（グローバル FurimaLogic）と Node（module.exports）の両方で使える。
 * 外部通信・DOM には一切依存しない。
 */

/** 状態の6段階。label は表示用、titleTag はタイトル用の短縮表記、note は説明文用の補足文。 */
const CONDITION_LEVELS = [
  { id: 'new',      label: '新品・未使用',         titleTag: '新品未使用',   note: '新品・未使用品です。' },
  { id: 'like-new', label: '未使用に近い',         titleTag: '未使用に近い', note: '未使用に近い状態です。目立つ傷や汚れはありません。' },
  { id: 'good',     label: '目立った傷や汚れなし', titleTag: '美品',         note: '目立った傷や汚れはなく、比較的きれいな状態です。' },
  { id: 'fair',     label: 'やや傷や汚れあり',     titleTag: '',             note: 'やや傷や汚れがあります。写真をご確認のうえご購入ください。' },
  { id: 'poor',     label: '傷や汚れあり',         titleTag: '',             note: '傷や汚れがあります。状態を写真でご確認のうえご購入ください。' },
  { id: 'bad',      label: '全体的に状態が悪い',   titleTag: '',             note: '全体的に使用感・傷・汚れがあります。ジャンク品としてお考えください。' },
];

const TITLE_LIMIT = 40; // メルカリのタイトル上限（字）

/** コードポイント単位の文字数（サロゲートペアを1文字として数える） */
function charCount(str) {
  return [...String(str ?? '')].length;
}

/** コードポイント単位で先頭から n 文字まで切り取る */
function truncate(str, n) {
  const s = String(str ?? '');
  const chars = [...s];
  return chars.length <= n ? s : chars.slice(0, n).join('');
}

function clean(str) {
  return String(str ?? '').replace(/\s+/g, ' ').trim();
}

/** カンマ区切り（全角読点・スペース区切りも許容）のキーワードを配列にする */
function parseKeywords(raw) {
  if (Array.isArray(raw)) return raw.map(clean).filter(Boolean);
  return String(raw ?? '')
    .split(/[,、，\s]+/)
    .map(clean)
    .filter(Boolean);
}

function getCondition(id) {
  return CONDITION_LEVELS.find((c) => c.id === id) || CONDITION_LEVELS[2];
}

/**
 * パーツ列を上限内に収まるよう、入らないパーツを飛ばしながら結合する。
 * 先頭パーツ（必須部分）がそれだけで上限を超える場合は切り詰める。
 */
function fitParts(parts, limit = TITLE_LIMIT, sep = ' ') {
  const list = parts.map(clean).filter(Boolean);
  if (list.length === 0) return '';
  let result = list[0];
  if (charCount(result) > limit) return truncate(result, limit);
  for (let i = 1; i < list.length; i++) {
    const candidate = result + sep + list[i];
    if (charCount(candidate) <= limit) {
      result = candidate;
    }
  }
  return result;
}

/**
 * タイトル候補を3案生成する。
 * 案1: ブランド＋商品名＋キーワード（王道の詰め込み）
 * 案2: 商品名＋状態タグ＋ブランド＋キーワード（状態アピール）
 * 案3: キーワード先頭＋商品名＋サイズ・色（検索ワード先頭）
 * 入力が欠けていても候補プールから重複しない3案を返す。
 * 各案は { text, length } で、length はコードポイント単位の字数。
 */
function buildTitleCandidates(input) {
  const brand = clean(input.brand);
  const name = clean(input.name);
  const keywords = parseKeywords(input.keywords);
  const condition = getCondition(input.condition);
  const size = clean(input.size);
  const color = clean(input.color);
  const category = clean(input.category);

  const base = name || category || '商品';
  // 案2・案3では商品名を少し詰めて、状態タグやキーワードが入る余地を作る
  const shortBase = truncate(base, 30);

  const pool = [
    fitParts([brand, base, ...keywords]),
    fitParts([shortBase, condition.titleTag, brand, ...keywords]),
    fitParts([...keywords.slice(0, 2), shortBase, size, color, brand]),
    fitParts([brand, base, category]),
    fitParts([shortBase, size, color]),
    fitParts([shortBase, condition.label]),
    truncate(base, TITLE_LIMIT),
  ];

  const unique = [...new Set(pool.filter(Boolean))];
  return unique.slice(0, 3).map((text) => ({ text, length: charCount(text) }));
}

/** 説明文を組み立てる（挨拶／商品説明／状態／仕様／発送／注意文） */
function buildDescription(input) {
  const brand = clean(input.brand);
  const name = clean(input.name);
  const category = clean(input.category);
  const keywords = parseKeywords(input.keywords);
  const condition = getCondition(input.condition);
  const size = clean(input.size);
  const color = clean(input.color);
  const material = clean(input.material);
  const shipping = clean(input.shipping);
  const discountOk = input.discount === 'ok';

  const lines = [];

  // 挨拶文
  lines.push('ご覧いただきありがとうございます。');
  lines.push('');

  // 商品の説明（入力から自動生成）
  const titleLine = [brand, name || category].filter(Boolean).join(' ');
  if (titleLine) {
    lines.push('【商品名】' + titleLine);
  }
  const descParts = [];
  if (name) descParts.push(name + 'です');
  if (category) descParts.push('カテゴリは' + category + 'です');
  if (keywords.length) descParts.push('特徴は' + keywords.join('、') + 'です');
  if (descParts.length) {
    lines.push(descParts.join('。') + '。');
  }
  lines.push('');

  // 状態
  lines.push('【商品の状態】' + condition.label);
  lines.push(condition.note);
  lines.push('');

  // サイズ・色・素材（入力があるものだけ）
  const specs = [];
  if (size) specs.push('サイズ：' + size);
  if (color) specs.push('カラー：' + color);
  if (material) specs.push('素材：' + material);
  if (specs.length) {
    lines.push('【仕様】');
    lines.push(...specs);
    lines.push('');
  }

  // 発送について
  lines.push('【発送について】');
  if (shipping) {
    lines.push('発送方法は' + shipping + 'です。購入手続き後、2〜3日を目安に発送します。');
  } else {
    lines.push('購入手続き後、2〜3日を目安に発送します。');
  }
  lines.push('');

  // 注意文（値引き可否で文面切替）
  lines.push('【ご注意】');
  if (discountOk) {
    lines.push('値引き交渉はコメントにてご相談ください。内容によってはお受けできる場合があります。');
  } else {
    lines.push('お値引きはご遠慮いただいております。ご了承ください。');
  }
  lines.push('中古品にご理解のある方のみご購入ください。');
  lines.push('よろしくお願いいたします。');

  return lines.join('\n');
}

const FurimaLogic = {
  CONDITION_LEVELS,
  TITLE_LIMIT,
  charCount,
  truncate,
  parseKeywords,
  getCondition,
  fitParts,
  buildTitleCandidates,
  buildDescription,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FurimaLogic;
}
if (typeof window !== 'undefined') {
  window.FurimaLogic = FurimaLogic;
}

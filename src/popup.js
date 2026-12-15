'use strict';
/* フリマ出品文アシスタント - ポップアップUI
 * 生成は logic.js（FurimaLogic）に委譲し、ここは入出力と保存だけを担当する。
 */
(function () {
  const STORAGE_KEY = 'furima-listing-assistant:input';
  const FIELDS = ['name', 'brand', 'category', 'size', 'color', 'material', 'keywords', 'shipping'];

  const els = {};
  for (const f of FIELDS) els[f] = document.getElementById('f-' + f);
  els.condition = document.getElementById('f-condition');
  els.titles = document.getElementById('titles');
  els.description = document.getElementById('description');
  els.copied = document.getElementById('copied');

  // 状態セレクトを logic 側の定義から生成する
  for (const level of FurimaLogic.CONDITION_LEVELS) {
    const opt = document.createElement('option');
    opt.value = level.id;
    opt.textContent = level.label;
    els.condition.appendChild(opt);
  }
  els.condition.value = 'good';

  function readInput() {
    const input = {};
    for (const f of FIELDS) input[f] = els[f].value;
    input.condition = els.condition.value;
    const checked = document.querySelector('input[name="discount"]:checked');
    input.discount = checked ? checked.value : 'ng';
    return input;
  }

  function writeInput(input) {
    for (const f of FIELDS) {
      if (typeof input[f] === 'string') els[f].value = input[f];
    }
    if (input.condition) els.condition.value = input.condition;
    const radio = document.querySelector('input[name="discount"][value="' + (input.discount || 'ng') + '"]');
    if (radio) radio.checked = true;
  }

  function save() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ [STORAGE_KEY]: readInput() });
    }
  }

  function restore(done) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(STORAGE_KEY, (items) => {
        if (items && items[STORAGE_KEY]) writeInput(items[STORAGE_KEY]);
        done();
      });
    } else {
      done();
    }
  }

  function flashCopied() {
    els.copied.textContent = 'コピーしました';
    setTimeout(() => { els.copied.textContent = ''; }, 1500);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(flashCopied, flashCopied);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      flashCopied();
    }
  }

  function render() {
    const input = readInput();
    els.titles.innerHTML = '';
    for (const cand of FurimaLogic.buildTitleCandidates(input)) {
      const item = document.createElement('div');
      item.className = 'title-item';
      const text = document.createElement('span');
      text.className = 'text';
      text.textContent = cand.text;
      const count = document.createElement('span');
      count.className = 'count' + (cand.length > FurimaLogic.TITLE_LIMIT ? ' over' : '');
      count.textContent = cand.length + ' / ' + FurimaLogic.TITLE_LIMIT + '字';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'コピー';
      btn.addEventListener('click', () => copyText(cand.text));
      item.append(text, count, btn);
      els.titles.appendChild(item);
    }
    els.description.value = FurimaLogic.buildDescription(input);
  }

  function onChange() {
    render();
    save();
  }

  document.getElementById('input-form').addEventListener('input', onChange);
  document.getElementById('copy-desc').addEventListener('click', () => copyText(els.description.value));
  document.getElementById('clear-btn').addEventListener('click', () => {
    writeInput({ condition: 'good', discount: 'ng' });
    for (const f of FIELDS) els[f].value = '';
    onChange();
  });

  restore(render);
})();

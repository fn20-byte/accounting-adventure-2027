'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');
const { createHash } = require('node:crypto');
const name = '2027年初级会计探险课堂_个人学习版';
const html = readFileSync(join(__dirname, name + '.html'), 'utf8');
const guide = readFileSync(join(__dirname, name + '使用说明.pdf'));
assert(guide.subarray(0, 5).toString() === '%PDF-' && guide.subarray(-200).includes('%%EOF'), '使用说明文件不完整');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1, '检查内嵌脚本');
const src = scripts[0][1];
new Script(src, { filename: name + '.html' });
function dataset(key) {
  const marker = 'const ' + key + '=';
  const start = src.indexOf(marker);
  assert(start !== -1, '缺少 ' + key);
  const end = src.indexOf(';\n', start);
  assert(end > start, '检查数据边界 ' + key);
  return JSON.parse(src.slice(start + marker.length, end));
}
const levels = dataset('levels');
const examples = dataset('studyExamples');
const count = { gates: [0, 0], cards: 0, graded: [0, 0], practice: 0 };
const chapters = [new Set(), new Set()];
const ids = new Set();
const text = x => typeof x === 'string' && x.trim().length > 0;
function checkQuestion(label, stem, options, answer, explanation) {
  assert(text(stem) && text(explanation), label + ' 缺少题干或解析');
  assert(Array.isArray(options) && options.length >= 2 && options.every(text), label + ' 选项缺失');
  assert(text(answer) && /^[A-Z]+$/.test(answer) && new Set(answer).size === answer.length &&
    [...answer].every(c => c.charCodeAt(0) - 65 < options.length), label + ' 答案不在选项范围内');
}
for (const [i, level] of levels.entries()) {
  const s = level.subject;
  assert(s === 0 || s === 1, '科目编号异常');
  chapters[s].add(level.chapter);
  count.gates[s]++;
  count.cards += level.cards.length;
  count.graded[s] += level.qs.length;
  assert(level.cards.length > 0 && level.qs.length >= 5, '检查第 ' + (i + 1) + ' 关');
  for (const q of level.qs) {
    assert(text(q.id) && !ids.has(q.id), '题号重复或为空 ' + q.id);
    ids.add(q.id);
    checkQuestion(q.id, q.text, q.options, q.answer, q.original);
    const topics = q.topics || [q.card, ...(q.also || [])].map(k => [i, k]);
    assert(topics.length && topics.every(([g,k]) => Number.isInteger(g) && Number.isInteger(k) &&
      levels[g]?.subject === s && levels[g].cards[k]), q.id + ' 知识卡关联失效');
  }
}
// 练习编号为历史标识，按网页中实际映射检查，不用卡片总数推断编号上限。
const links = src.split('const practicePairs=[')[1].split('];')[0];
const cardKeys = new Set(), exerciseKeys = new Set(), subjectPractice = [0, 0];
for (const [,g,k,id] of links.matchAll(/\[levels\[(\d+)\]\.cards\[(\d+)\],(\d+)\]/g)) {
  const key = g + '-' + k;
  assert(levels[g]?.cards[k] && !cardKeys.has(key), '知识卡映射缺失或重复 ' + key);
  assert(examples[id]?.length && !exerciseKeys.has(id), '练习映射缺失或重复 ' + id);
  cardKeys.add(key);
  exerciseKeys.add(id);
  subjectPractice[levels[g].subject] += examples[id].length;
}
assert.deepEqual(subjectPractice, [286, 248]);
assert.equal(count.cards - cardKeys.size, 5);
for (const [id, group] of Object.entries(examples)) {
  assert(exerciseKeys.has(id), '找不到随堂练习归属 ' + id);
  for (const q of group) {
    checkQuestion('随堂练习 ' + id, q.task, q.choices, q.key, q.steps?.[0]);
    count.practice++;
  }
}
assert.deepEqual(chapters.map(c => c.size), [10, 8]);
assert.deepEqual(count, { gates: [45, 56], cards: 524, graded: [894, 401], practice: 534 });
for (const feature of ['橘子老师讲解', '错题复盘', '我的勋章', '智能选题', '每日一练', '薄弱知识点专项', '错题举一反三', '遗忘复习', '考前冲刺', "const STORAGE='orange_2027_explore_smart_v217'"]) {
  assert(html.includes(feature), '请核对功能或存档兼容性 ' + feature);
}
assert(!/积分排行榜|rankStudent|leaderboard|orange_2027_rank_|data-rank=|班级码|积分码|\bfetch\s*\(|XMLHttpRequest/.test(html), '发现排行或联网代码，请核对');
console.log('课堂结构检查通过', count);
console.log('HTML SHA-256', createHash('sha256').update(html).digest('hex'));

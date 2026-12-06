// 통계 탭: 과목·난이도·연도별 분포와 보완이 필요한 문항
import { $, esc, SUBJECTS, DIFFS, missing } from './util.js';
import { ic, icons } from './icons.js';

const bars = rows => { const mx = Math.max(1, ...rows.map(r => r[1])); return `<div class="bars">${rows.map(([k, n]) =>
  `<div class="hb"><span>${esc(k)}</span><i style="width:${Math.max(n ? 4 : 0, n / mx * 100)}%"></i><b>${n}</b></div>`).join('')}</div>`; };
export function drawStats(items) {
  const by = (f, vals) => vals.map(v => [v, items.filter(p => f(p) === v).length]);
  const years = [...new Set(items.map(p => p.year).filter(Boolean))].sort((a, b) => b - a);
  const todo = items.filter(p => missing(p).length), withBox = items.filter(p => p.box).length, withImg = items.filter(p => p.image).length;
  $('#statRoot').innerHTML = items.length ? `<div class="stats4">
      <div class="panel"><h3>${ic('layers')}전체</h3><b class="big">${items.length}</b></div>
      <div class="panel"><h3>${ic('circle-check')}자료실 공개</h3><b class="big">${items.length - todo.length}</b></div>
      <div class="panel"><h3>${ic('square-dashed')}조건 박스</h3><b class="big">${withBox}</b></div>
      <div class="panel"><h3>${ic('image')}그림 포함</h3><b class="big">${withImg}</b></div></div>
    <div class="statgrid">
      <div class="panel"><h3>과목별</h3>${bars(by(p => p.subject, SUBJECTS))}</div>
      <div class="panel"><h3>난이도별</h3>${bars(by(p => p.difficulty, DIFFS))}</div>
      <div class="panel"><h3>유형별</h3>${bars(by(p => p.type || '객관식', ['객관식', '단답형']))}</div>
      <div class="panel"><h3>출제연도별</h3>${bars(years.map(y => [y, items.filter(p => p.year === y).length]))}</div>
    </div>
    <div class="panel"><h3>${ic('triangle-alert')}보완이 필요한 문항 ${todo.length}개</h3>${todo.length ? `<ul class="todo">${todo.slice(0, 12).map(p =>
      `<li><span>${esc(String(p.body).replace(/\$/g, '').slice(0, 40))}</span><em>${missing(p).map(x => x.label).join(', ')}</em></li>`).join('')}</ul>` : '<p class="lbl">모든 문항이 완성됐어요.</p>'}</div>`
    : `<div class="empty">${ic('chart-column')}<b>아직 통계가 없어요</b><span>내 문항 탭에서 문항을 등록하면 분포가 나타나요.</span></div>`;
  icons();
}

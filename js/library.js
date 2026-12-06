// 자료실: 승인된 선생님들이 올린 문항을 검색·열람. 정답과 풀이는 "확인" 버튼을 눌러야 서버에서 받아와 보여줍니다.
import { $, esc, math, fillSel, SUBJECTS, DIFFS, ALL_UNITS, unitsOf, gradeOf, toast, dl, today } from './util.js';
import { probHTML } from './render.js';
import { ALL_TOPICS } from './topic.js';
import { buildHwpx } from './hwpx.js';
import { ic, icons } from './icons.js';
const PAGE = 20, MARK = 'ub_marks';
const readMarks = () => { try { return new Set(JSON.parse(localStorage.getItem(MARK) || '[]')); } catch { return new Set(); } };
const SORT = {
  recent: (a, b) => b.t - a.t, year: (a, b) => b.year - a.year || b.t - a.t,
  diff: (a, b) => DIFFS.indexOf(a.difficulty) - DIFFS.indexOf(b.difficulty), rand: (a, b) => a.r - b.r,
};

export function mountLibrary(root) {
  let items = [], list = [], page = 1, idx = -1, onlyMarks = false, subj = ''; const marks = readMarks(), answers = new Map();
  root.innerHTML = `<div class="lib">
    <div class="lib-top">
      <label class="search">${ic('search')}<input data-l="q" placeholder="본문·출처·단원 검색" aria-label="검색"></label>
      <button type="button" class="ghost" data-l="marks" aria-pressed="false">${ic('bookmark')}저장한 문제</button>
      <button type="button" class="ghost icon-btn" data-l="reload" aria-label="새로고침" title="새로고침">${ic('refresh-cw')}</button>
      <button type="button" data-l="hw" title="저장한 문제(없으면 보이는 문제)를 한글 파일로">${ic('file-down')}HWPX</button>
    </div>
    <div class="chips" data-l="chips"></div>
    <div class="lib-filters">
      <label>단원<select data-l="unit"></select></label><label>소단원<select data-l="topic"></select></label><label>난이도<select data-l="diff"></select></label>
      <label>출제연도<select data-l="year"></select></label>
      <label>정렬<select data-l="sort"><option value="recent">최근 등록순</option><option value="year">출제연도순</option><option value="diff">난이도 낮은순</option><option value="rand">무작위(연습용)</option></select></label>
    </div>
    <div class="count" data-l="count" role="status"></div>
    <div class="cards" data-l="list"></div>
    <div class="more"><button type="button" class="ghost" data-l="more">${ic('chevron-down')}더 보기</button></div>
  </div>`;
  const dlg = document.createElement('dialog'); dlg.className = 'view'; dlg.setAttribute('aria-label', '문항 보기');
  dlg.innerHTML = `<div class="dv-h"><div class="meta" data-d="meta"></div><span class="sp"></span>
      <button type="button" class="icon-btn ghost" data-d="mark" aria-label="저장">${ic('bookmark')}</button>
      <button type="button" class="icon-btn ghost" data-d="close" aria-label="닫기">${ic('x')}</button></div>
    <div class="dv-body" data-d="body"></div>
    <div class="sec"><div class="reveal-row"><button type="button" class="primary" data-d="reveal">${ic('key-round')}정답·풀이 확인</button>
      <span class="lbl">먼저 직접 풀어 본 뒤 눌러 보세요.</span></div><div data-d="ans" hidden></div></div>
    <div class="foot"><button type="button" class="ghost" data-d="prev">${ic('chevron-left')}이전</button><span class="sp"></span><span class="lbl" data-d="pos"></span><span class="sp"></span><button type="button" class="ghost" data-d="next">다음${ic('chevron-right')}</button></div>`;
  document.body.append(dlg);
  const l = k => root.querySelector(`[data-l=${k}]`), d = k => dlg.querySelector(`[data-d=${k}]`);

  const tags = p => `<span class="tag subj">${esc(p.subject)}<small>${gradeOf(p.subject)}</small></span><span class="tag unit">${esc(p.unit)}</span>${p.topic ? `<span class="tag">${esc(p.topic)}</span>` : ''}
    <span class="tag d-${esc(p.difficulty)}">${ic('flame')}${esc(p.difficulty)}</span><span class="tag">${ic('calendar')}${p.year}</span>${p.source ? `<span class="src">${esc(p.source)}</span>` : ''}`;
  const saveMarks = () => { try { localStorage.setItem(MARK, JSON.stringify([...marks])); } catch {} };

  function filtered() {
    const q = l('q').value.trim().toLowerCase(), u = l('unit').value, df = l('diff').value, y = l('year').value, tp = l('topic').value;
    return items.filter(p => (!subj || p.subject === subj) && (!u || p.unit === u) && (!df || p.difficulty === df) && (!y || String(p.year) === y) && (!tp || p.topic === tp) &&
      (!onlyMarks || marks.has(p.id)) && (!q || [p.body, p.source, p.unit, p.topic, p.subject].join(' ').toLowerCase().includes(q))).sort(SORT[l('sort').value] || SORT.recent);
  }
  function draw() {
    const cy = l('year').value, cu = l('unit').value;
    fillSel(l('year'), [...new Set(items.map(p => p.year))].sort((a, b) => b - a), '전체', cy);
    fillSel(l('unit'), subj ? unitsOf(subj) : ALL_UNITS, '전체', cu);
    fillSel(l('topic'), ALL_TOPICS.filter(t => items.some(p => p.topic === t && (!subj || p.subject === subj) && (!cu || p.unit === cu))), '전체', l('topic').value);
    l('chips').innerHTML = `<button type="button" class="chip-b ${subj ? '' : 'on'}" data-s="">전체 <b>${items.length}</b></button>` +
      SUBJECTS.map(s => `<button type="button" class="chip-b ${subj === s ? 'on' : ''}" data-s="${s}">${s}<b>${items.filter(p => p.subject === s).length}</b></button>`).join('');
    list = filtered();
    const shown = list.slice(0, page * PAGE);
    l('count').textContent = `${items.length}문항 중 ${list.length}문항`;
    l('list').innerHTML = shown.length ? shown.map((p, i) => `<article class="card" data-i="${i}" tabindex="0" role="button" aria-label="문항 열기">
        <div><div class="meta">${tags(p)}</div><div class="body">${probHTML(p)}</div></div>
        <button type="button" class="icon-btn ghost bm ${marks.has(p.id) ? 'on' : ''}" data-bm aria-label="저장" aria-pressed="${marks.has(p.id)}">${ic('bookmark')}</button></article>`).join('')
      : `<div class="empty">${ic(items.length ? 'search' : 'library')}<b>${items.length ? '조건에 맞는 문항이 없어요' : '아직 공개된 문항이 없어요'}</b>
         <span>${items.length ? '검색어나 필터를 바꿔 보세요.' : '선생님이 풀이까지 채워 저장한 문항만 이곳에 나타나요.'}</span></div>`;
    l('more').parentElement.hidden = list.length <= shown.length;
    icons();
  }
  async function load() {
    l('list').innerHTML = '<div class="skel"></div>'.repeat(4);
    try {
      const r = await fetch('/api/library'); if (r.status === 401) { location.href = '/'; return; }
      const j = await r.json(); if (!r.ok) throw new Error(j.error || '오류 ' + r.status);
      items = j.items.map(p => ({ ...p, r: Math.random() })); page = 1; draw();
    } catch (e) {
      l('list').innerHTML = `<div class="empty">${ic('cloud-off')}<b>자료실을 불러오지 못했어요</b><span>${esc(e.message)}</span></div>`; icons();
    }
  }
  function toggleMark(p) {
    marks.has(p.id) ? marks.delete(p.id) : marks.add(p.id); saveMarks();
    toast(marks.has(p.id) ? '저장한 문제에 담았어요' : '저장한 문제에서 뺐어요', 'info');
  }
  function openAt(i) {
    idx = i; const p = list[i]; if (!p) return;
    d('meta').innerHTML = tags(p) + `<span class="src">${ic('user-round')}${esc(p.by)} 선생님</span>`;
    d('body').innerHTML = probHTML(p);
    d('ans').hidden = true; d('ans').innerHTML = ''; d('reveal').innerHTML = `${ic('key-round')}정답·풀이 확인`;
    d('mark').classList.toggle('on', marks.has(p.id));
    d('prev').disabled = i <= 0; d('next').disabled = i >= list.length - 1; d('pos').textContent = `${i + 1} / ${list.length}`;
    icons(); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  }
  async function reveal() {
    const p = list[idx], box = d('ans'), btn = d('reveal');
    if (!box.hidden) { box.hidden = true; btn.innerHTML = `${ic('key-round')}정답·풀이 확인`; return icons(); }
    btn.disabled = true;
    try {
      let a = answers.get(p.id);
      if (!a) { const r = await fetch('/api/library/answer?id=' + encodeURIComponent(p.id)), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || '오류 ' + r.status); a = j; answers.set(p.id, a); }
      box.innerHTML = `<div class="ans-box"><div class="ans-line"><b>정답</b><span>${math(a.answer)}</span></div><div class="sol"><b>풀이</b><div>${math(a.solution)}</div></div>
        <p class="lbl note-ai">풀이는 선생님이 입력한 내용이에요. 이상한 부분이 있으면 선생님께 알려 주세요.</p></div>`;
      box.hidden = false; btn.innerHTML = `${ic('eye-off')}정답·풀이 숨기기`;
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false; icons();
  }

  root.addEventListener('input', e => { if (e.target.dataset.l) { page = 1; draw(); } });
  l('chips').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { subj = b.dataset.s; page = 1; draw(); } };
  l('marks').onclick = () => { onlyMarks = !onlyMarks; l('marks').setAttribute('aria-pressed', onlyMarks); l('marks').classList.toggle('on', onlyMarks); page = 1; draw(); };
  l('hw').onclick = async () => {
    const src = marks.size ? items.filter(p => marks.has(p.id)) : list.slice(0, 40);
    if (!src.length) return toast('내보낼 문제가 없어요', 'info');
    try { dl(await buildHwpx(src, '문제지'), `unvul-bank_문제지_${today()}.hwpx`); toast(marks.size ? '저장한 문제를 내려받았어요' : '보이는 문제(최대 40개)를 내려받았어요'); }
    catch (e) { toast(e.message, 'err'); }
  };
  l('reload').onclick = load; l('more').onclick = () => { page++; draw(); };
  l('list').onclick = e => {
    const c = e.target.closest('.card'); if (!c) return; const p = list[+c.dataset.i];
    if (e.target.closest('[data-bm]')) { toggleMark(p); if (onlyMarks) draw(); else { e.target.closest('[data-bm]').classList.toggle('on', marks.has(p.id)); } return; }
    openAt(+c.dataset.i);
  };
  l('list').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.card')) { e.preventDefault(); openAt(+e.target.dataset.i); } };
  d('close').onclick = () => dlg.close(); d('reveal').onclick = reveal;
  d('prev').onclick = () => openAt(idx - 1); d('next').onclick = () => openAt(idx + 1);
  d('mark').onclick = () => { const p = list[idx]; toggleMark(p); d('mark').classList.toggle('on', marks.has(p.id)); l('list').querySelector(`[data-i="${idx}"] .bm`)?.classList.toggle('on', marks.has(p.id)); };
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' && idx > 0) openAt(idx - 1); if (e.key === 'ArrowRight' && idx < list.length - 1) openAt(idx + 1); });
  load();
  return { reload: load };
}

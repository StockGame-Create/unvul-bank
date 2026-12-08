// 자료실: 단원별 카드 → 카드 안에서 문항 열람. 정답·풀이는 "확인" 버튼을 눌러야 서버에서 받아와요.
import { esc, math, fillSel, SUBJECTS, DIFFS, UNIT_LABELS, gradeOf, unitsOf, topicsOf, api, toast, dl, today } from './util.js';
import { qHTML } from './paper.js';
import { openLibExam } from './lib-exam.js';
import { buildHwpx } from './hwpx.js';
import { ic, icons } from './icons.js';
const PAGE = 20, kOfSet = p => p.subject + '|' + p.unit;
const readMarks = key => { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); } };
const SORT = { recent: (a, b) => b.t - a.t, year: (a, b) => b.year - a.year || b.t - a.t, diff: (a, b) => DIFFS.indexOf(a.difficulty) - DIFFS.indexOf(b.difficulty), rand: (a, b) => a.r - b.r, num: (a, b) => (a.number || 0) - (b.number || 0) || b.t - a.t };
const order = k => { const [s, u] = k.split('|'); const si = SUBJECTS.indexOf(s); return (si < 0 ? SUBJECTS.length : si) * 100 + Math.max(0, UNIT_LABELS.indexOf(`${s} · ${u}`)); };

// o: { exam: 평가원·교육청 모드(시험 이름별 카드), api: '/api/exam', title, admin: 관리자 도구 보이기, onUpload }
export function mountLibrary(root, o = {}) {
  const X = !!o.exam, MARK = X ? 'ub_marks_exam' : 'ub_marks', LIST = o.api ? o.api + '/list' : '/api/library', ANS = o.api ? o.api + '/answer' : '/api/library/answer';
  const kOf = X ? (p => p.source || '출처 없음') : kOfSet;
  let items = [], list = [], page = 1, idx = -1, onlyMarks = false, subj = '', set = ''; const marks = readMarks(MARK), answers = new Map();
  root.innerHTML = `<div class="lib">
    <div class="ub-top"><h1 class="lib-h">${esc(o.title || '자료실')}</h1>
      <label class="search">${ic('search')}<input data-l="q" placeholder="문항 검색 (본문·출처·단원)" aria-label="검색"></label>
      <span class="sp"></span>
      ${o.admin ? `<button type="button" class="primary" data-l="up">${ic('upload')}업로드 (관리자)</button>` : ''}
      <button type="button" class="ghost" data-l="marks" aria-pressed="false">${ic('bookmark')}저장한 문제</button>
      <button type="button" class="primary" data-l="exam">${ic('file-pen')}시험지 만들기 <b data-l="mc"></b></button>
      <button type="button" class="ghost icon-btn" data-l="reload" aria-label="새로고침" title="새로고침">${ic('refresh-cw')}</button></div>
    <div class="ub-crumb" data-l="crumb" hidden></div>
    <div class="chips" data-l="chips"></div>
    <div class="lib-filters" data-l="filters" hidden>
      <label>소단원<select data-l="topic"></select></label><label>난이도<select data-l="diff"></select></label><label>출제연도<select data-l="year"></select></label>
      <label>정렬<select data-l="sort">${X ? '<option value="num">문항 번호순</option>' : ''}<option value="recent">최근 등록순</option><option value="year">출제연도순</option><option value="diff">난이도 낮은순</option><option value="rand">무작위(연습용)</option></select></label></div>
    <div class="count" data-l="count" role="status"></div>
    <div class="ub-sets" data-l="sets"></div>
    <div class="lb-grid" data-l="list" hidden></div>
    <div class="more"><button type="button" class="ghost" data-l="more">${ic('chevron-down')}더 보기</button></div></div>`;
  const admHTML = o.admin ? `<div class="sec adm" data-d="adm"><div class="lbl">${ic('shield-check')} 관리자 도구 · 분류를 바로잡거나 삭제해요</div>
      <div class="row3x"><label>과목<select data-a="subj"></select></label><label>단원<select data-a="unit"></select></label><label>소단원<select data-a="topic"></select></label><label>난이도<select data-a="diff"></select></label></div>
      <div class="row2b"><label>출제연도<input data-a="year" type="number" min="1990" max="2100"></label><label>출처 (시험 이름)<input data-a="src"></label></div>
      <div class="reveal-row"><button type="button" class="primary sm" data-a="save">${ic('check')}고친 내용 저장</button><button type="button" class="sm ghost danger" data-a="del">${ic('trash-2')}이 문항 삭제</button></div></div>` : '';
  const dlg = document.createElement('dialog'); dlg.className = 'view'; dlg.setAttribute('aria-label', '문항 보기');
  dlg.innerHTML = `<div class="dv-h"><div class="meta" data-d="meta"></div><span class="sp"></span>
      <button type="button" class="icon-btn ghost" data-d="mark" aria-label="저장">${ic('bookmark')}</button>
      <button type="button" class="icon-btn ghost" data-d="close" aria-label="닫기">${ic('x')}</button></div>
    <div class="dv-body pp-sheet" data-d="body"></div>
    <div class="sec"><div class="reveal-row"><button type="button" class="primary" data-d="reveal">${ic('key-round')}정답·풀이 확인</button>
      <span class="lbl">먼저 직접 풀어 본 뒤 눌러 보세요.</span></div><div data-d="ans" hidden></div></div>
    ${admHTML}
    <div class="foot"><button type="button" class="ghost" data-d="prev">${ic('chevron-left')}이전</button><span class="sp"></span><span class="lbl" data-d="pos"></span><span class="sp"></span>
      <button type="button" data-d="hw" title="이 문항을 한글 파일로">${ic('file-down')}HWPX</button><button type="button" class="ghost" data-d="next">다음${ic('chevron-right')}</button></div>`;
  document.body.append(dlg);
  const l = k => root.querySelector(`[data-l=${k}]`), d = k => dlg.querySelector(`[data-d=${k}]`), a = k => dlg.querySelector(`[data-a=${k}]`);
  const admFill = p => { fillSel(a('subj'), SUBJECTS, '과목', p.subject); fillSel(a('unit'), unitsOf(p.subject), '단원', p.unit); fillSel(a('topic'), topicsOf(p.subject, p.unit), '소단원', p.topic); fillSel(a('diff'), DIFFS, '난이도', p.difficulty); a('year').value = p.year || ''; a('src').value = p.source || ''; };
  const tags = p => `<span class="tag subj">${esc(p.subject)}<small>${gradeOf(p.subject)}</small></span>${p.unit ? `<span class="tag unit">${esc(p.unit)}</span>` : ''}${p.topic ? `<span class="tag">${esc(p.topic)}</span>` : ''}
    <span class="tag d-${esc(p.difficulty)}">${ic('flame')}${esc(p.difficulty)}</span><span class="tag">${ic('calendar')}${p.year}</span>${p.source ? `<span class="src">${esc(p.source)}</span>` : ''}`;
  const saveMarks = () => { try { localStorage.setItem(MARK, JSON.stringify([...marks])); } catch {} };
  const mc = () => { l('mc').textContent = marks.size || ''; };
  const base = () => items.filter(p => (!subj || p.subject === subj) && (!onlyMarks || marks.has(p.id)));
  const listMode = () => !!(set || onlyMarks || l('q').value.trim());
  const resetF = () => ['topic', 'diff', 'year'].forEach(k => { l(k).value = ''; });

  function filtered() {
    const q = l('q').value.trim().toLowerCase(), df = l('diff').value, y = l('year').value, tp = l('topic').value;
    return base().filter(p => (!set || kOf(p) === set) && (!df || p.difficulty === df) && (!y || String(p.year) === y) && (!tp || p.topic === tp) &&
      (!q || [p.body, p.source, p.unit, p.topic, p.subject].join(' ').toLowerCase().includes(q))).sort(SORT[l('sort').value] || SORT.recent);
  }
  function home() {
    const g = new Map(); base().forEach(p => { const k = kOf(p); if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
    l('sets').innerHTML = [...g].sort(X ? ((a, b) => Math.max(...b[1].map(p => p.year)) - Math.max(...a[1].map(p => p.year)) || a[0].localeCompare(b[0])) : ((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]))).map(([k, a]) => {
      const dist = DIFFS.map(x => [x, a.filter(p => p.difficulty === x).length]), tp = new Set(a.map(p => p.topic).filter(Boolean)).size;
      return `<button type="button" class="ub-set" data-k="${esc(k)}"><span class="ub-set-s">${X ? Math.max(...a.map(p => p.year)) + '년' : `${esc(a[0].subject)} <small>${gradeOf(a[0].subject)}</small>`}</span>
        <b class="ub-set-u">${X ? esc(k) : esc(a[0].unit || '단원 구분 없음')}</b><span class="ub-set-n">${a.length}<small>문항</small></span>
        <span class="ub-dist" aria-hidden="true">${dist.map(([x, n]) => n ? `<i class="d-${x}" style="flex:${n}" title="${x} ${n}"></i>` : '').join('')}</span>
        <span class="ub-set-t">${tp ? `소단원 ${tp}개 · ` : ''}${dist.filter(x => x[1]).map(([x, n]) => `${x} ${n}`).join(' · ')}</span></button>`;
    }).join('') || `<div class="empty">${ic('library')}<b>아직 공개된 문항이 없어요</b><span>${X ? '관리자가 올린 평가원·교육청 문항이 이곳에 나타나요.' : '선생님이 필수 항목을 채워 저장한 문항만 이곳에 나타나요.'}</span></div>`;
    l('count').textContent = g.size ? `${g.size}개 단원 · ${base().length}문항` : '';
  }
  function draw() {
    const lm = listMode(); mc();
    l('sets').hidden = lm; l('list').hidden = !lm; l('filters').hidden = !lm; l('crumb').hidden = !(set || onlyMarks); l('chips').hidden = !!set;
    l('chips').innerHTML = `<button type="button" class="chip-b ${subj ? '' : 'on'}" data-s="">전체 <b>${items.length}</b></button>` +
      [...SUBJECTS, ...new Set(items.map(p => p.subject).filter(s => s && !SUBJECTS.includes(s)))].map(s => `<button type="button" class="chip-b ${subj === s ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}<b>${items.filter(p => p.subject === s).length}</b></button>`).join('');
    if (set || onlyMarks) { const f = items.find(p => kOf(p) === set); l('crumb').innerHTML = `<button type="button" class="ghost sm" data-l="back">${ic('arrow-left')}자료실</button><b>${set && f ? (X ? esc(set) : esc(f.unit ? f.subject + ' · ' + f.unit : f.subject)) : '저장한 문제'}</b>${o.admin && X && set ? `<span class="sp"></span><button type="button" class="sm ghost danger" data-l="delset">${ic('trash-2')}이 시험 전체 삭제</button>` : ''}`; }
    l('marks').classList.toggle('on', onlyMarks); l('marks').setAttribute('aria-pressed', onlyMarks);
    if (!lm) { home(); l('more').parentElement.hidden = true; return icons(); }
    const scope = base().filter(p => !set || kOf(p) === set);
    fillSel(l('year'), [...new Set(scope.map(p => p.year))].sort((a, b) => b - a), '전체', l('year').value);
    fillSel(l('topic'), [...new Set(scope.map(p => p.topic).filter(Boolean))], '전체', l('topic').value);
    fillSel(l('diff'), DIFFS, '전체', l('diff').value);
    list = filtered(); const shown = list.slice(0, page * PAGE);
    l('count').textContent = `${list.length}문항`;
    l('list').innerHTML = shown.length ? shown.map((p, i) => `<article class="lb-card" data-i="${i}" tabindex="0" role="button" aria-label="문항 열기">
        <div class="meta">${tags(p)}</div><div class="pp-sheet">${qHTML(p)}</div>
        <button type="button" class="icon-btn ghost bm ${marks.has(p.id) ? 'on' : ''}" data-bm aria-label="저장" aria-pressed="${marks.has(p.id)}">${ic('bookmark')}</button></article>`).join('')
      : `<div class="empty">${ic('search')}<b>조건에 맞는 문항이 없어요</b><span>검색어나 필터를 바꿔 보세요.</span></div>`;
    l('more').parentElement.hidden = list.length <= shown.length; icons();
  }
  async function load() {
    l('sets').innerHTML = '<div class="skel"></div>'.repeat(6);
    try {
      const r = await fetch(LIST); if (r.status === 401) { location.href = '/'; return; }
      const j = await r.json(); if (!r.ok) throw new Error(j.error || '오류 ' + r.status);
      items = j.items.map(p => ({ ...p, r: Math.random() })); page = 1; draw();
    } catch (e) { l('sets').innerHTML = `<div class="empty">${ic('cloud-off')}<b>자료실을 불러오지 못했어요</b><span>${esc(e.message)}</span></div>`; icons(); }
  }
  function toggleMark(p) { marks.has(p.id) ? marks.delete(p.id) : marks.add(p.id); saveMarks(); mc(); toast(marks.has(p.id) ? '저장한 문제에 담았어요' : '저장한 문제에서 뺐어요', 'info'); }
  function openAt(i) {
    idx = i; const p = list[i]; if (!p) return;
    d('meta').innerHTML = tags(p) + (p.by ? `<span class="src">${ic('user-round')}${esc(p.by)} 선생님</span>` : '');
    if (o.admin) admFill(p);
    d('body').innerHTML = qHTML(p);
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
      if (!a) { const r = await fetch(ANS + '?id=' + encodeURIComponent(p.id)), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || '오류 ' + r.status); a = j; answers.set(p.id, a); }
      box.innerHTML = `<div class="ans-box">${a.answer ? `<div class="ans-line"><b>정답</b><span>${math(a.answer)}</span></div>` : ''}${a.solution ? `<div class="sol"><b>풀이</b><div>${math(a.solution)}</div></div>
        <p class="lbl note-ai">풀이는 선생님이 입력한 내용이에요. 이상한 부분이 있으면 선생님께 알려 주세요.</p>` : ''}${a.answer || a.solution ? '' : '<p class="lbl">선생님이 정답·풀이를 등록하지 않았어요.</p>'}</div>`;
      box.hidden = false; btn.innerHTML = `${ic('eye-off')}정답·풀이 숨기기`;
    } catch (e) { toast(e.message, 'err'); }
    btn.disabled = false; icons();
  }

  root.addEventListener('input', e => { if (e.target.dataset.l) { page = 1; draw(); } });
  root.addEventListener('click', e => { const c = e.target.closest('[data-k]'); if (c) { set = c.dataset.k; page = 1; resetF(); draw(); scrollTo(0, 0); } });
  l('chips').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { subj = b.dataset.s; page = 1; draw(); } };
  l('crumb').onclick = e => { if (e.target.closest('[data-l=back]')) { set = ''; onlyMarks = false; l('q').value = ''; resetF(); page = 1; draw(); } };
  l('marks').onclick = () => { onlyMarks = !onlyMarks; if (onlyMarks) set = ''; resetF(); page = 1; draw(); };
  l('exam').onclick = () => { const s = items.filter(p => marks.has(p.id)); s.length ? openLibExam(s) : toast('문제를 먼저 저장(북마크)해 주세요', 'info'); };
  l('reload').onclick = load; l('more').onclick = () => { page++; draw(); };
  l('list').onclick = e => {
    const c = e.target.closest('.lb-card'); if (!c) return; const p = list[+c.dataset.i];
    if (e.target.closest('[data-bm]')) { toggleMark(p); if (onlyMarks) draw(); else e.target.closest('[data-bm]').classList.toggle('on', marks.has(p.id)); return; }
    openAt(+c.dataset.i);
  };
  l('list').onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.lb-card')) { e.preventDefault(); openAt(+e.target.dataset.i); } };
  d('close').onclick = () => dlg.close(); d('reveal').onclick = reveal;
  d('prev').onclick = () => openAt(idx - 1); d('next').onclick = () => openAt(idx + 1);
  d('hw').onclick = async () => {
    const p = list[idx], b = d('hw'); b.disabled = true;
    try { dl(await buildHwpx([p], '문제지', { pics: !!p.image }), `unvul-bank_문항_${today()}.hwpx`); toast('한글 파일을 내려받았어요'); } catch (e) { toast(e.message, 'err'); }
    b.disabled = false;
  };
  d('mark').onclick = () => { const p = list[idx]; toggleMark(p); d('mark').classList.toggle('on', marks.has(p.id)); l('list').querySelector(`[data-i="${idx}"] .bm`)?.classList.toggle('on', marks.has(p.id)); };
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' && idx > 0) openAt(idx - 1); if (e.key === 'ArrowRight' && idx < list.length - 1) openAt(idx + 1); });
  if (o.admin) {
    l('up').onclick = () => o.onUpload?.();
    a('subj').onchange = () => { fillSel(a('unit'), unitsOf(a('subj').value), a('subj').value ? '단원' : '과목 먼저'); fillSel(a('topic'), [], '소단원'); };
    a('unit').onchange = () => fillSel(a('topic'), topicsOf(a('subj').value, a('unit').value), '소단원');
    a('save').onclick = async () => {
      const p = list[idx], body = { id: p.id, subject: a('subj').value, unit: a('unit').value, topic: a('topic').value, difficulty: a('diff').value, year: +a('year').value || null, source: a('src').value.trim() };
      if (!body.subject || !body.difficulty || !body.year) return toast('과목·난이도·출제연도는 비울 수 없어요', 'err');
      a('save').disabled = true;
      try { await api(o.api + '/patch', { method: 'POST', body }); Object.assign(p, body); dlg.close(); draw(); toast('고쳤어요'); } catch (e) { toast(e.message, 'err'); }
      a('save').disabled = false;
    };
    a('del').onclick = async () => {
      const p = list[idx]; if (!confirm('이 문항을 삭제할까요? 되돌릴 수 없어요.')) return;
      try { await api(o.api + '/delete', { method: 'POST', body: { ids: [p.id] } }); dlg.close(); await load(); toast('삭제했어요', 'info'); } catch (e) { toast(e.message, 'err'); }
    };
    root.addEventListener('click', async e => {
      if (!e.target.closest('[data-l=delset]')) return; const n = items.filter(p => kOf(p) === set).length;
      if (!confirm(`'${set}' 시험의 ${n}문항을 모두 삭제할까요? 되돌릴 수 없어요.`)) return;
      try { await api(o.api + '/delete', { method: 'POST', body: { source: set === '출처 없음' ? '' : set } }); set = ''; await load(); toast('시험을 삭제했어요', 'info'); } catch (er) { toast(er.message, 'err'); }
    });
  }
  load();
  return { reload: load };
}

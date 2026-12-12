// 문항 입력 양식 (공용): 문항 편집창과 "직접 문항 가져오기" 작업창이 함께 써요.
//   const f = mountForm(호스트요소, { onChange, cropAI, pages });
//   f.load(문항)  f.get(fix) → 문항  f.validate(show) → 빠진 필수 항목 목록  f.setTried(true)  f.focus()
// 왼쪽은 입력 칸(분류 · 본문 · 그림 · 표 · 선지 · 정답/풀이), 오른쪽은 시험지 모양 실시간 미리보기예요.
//  · cropAI: 그림 자르기 창에 "AI 위치 추천" 버튼을 둘지 (기본은 사람이 드래그)
//  · pages(): 지금 문항의 원본 페이지 이미지 목록(있으면 "원본에서 그림 자르기" 버튼이 나와요)
import { esc, math, fillSel, SUBJECTS, DIFFS, unitsOf, topicsOf, gradeOf, UNIT_LABELS, parseLabel, missing, fixMath, api, toast, latexErrors } from './util.js';
import { ic, icons } from './icons.js';
import { latexToHnc } from './latex2hnc.js';
import { qHTML, CIRC } from './paper.js';
import { guessTopic } from './topic.js';
import { mountTables } from './tbedit.js';
import { cleanTables, copyTables } from './tables.js';
import { openCrop, imgToDataURL } from './crop.js';

const TOOLS = [['분수', '\\frac{}{}'], ['√', '\\sqrt{}'], ['n제곱근', '\\sqrt[n]{}'], ['x²', '^{}'], ['x₁', '_{}'], ['∫', '\\int_{}^{}'], ['Σ', '\\sum_{k=1}^{n}'], ['lim', '\\lim_{x\\to }'],
  ['sin', '\\sin '], ['cos', '\\cos '], ['π', '\\pi '], ['θ', '\\theta '], ['≤', '\\le '], ['≥', '\\ge '], ['±', '\\pm '], ['·', '\\cdot '], ['∞', '\\infty '], ['경우', '\\begin{cases} a & (x>0) \\\\ b & (x\\le 0) \\end{cases}']];

const markup = ai => `<div class="pf">
<div class="pf-edit">
  <section class="pf-sec"><h3>${ic('graduation-cap')}분류 <small>필수</small></h3>
    <div class="pf-grid4">
      <label data-req="subject"><span class="req">비고 · 2028 수능 과목</span><select data-f="subject"></select></label>
      <label data-req="unit"><span class="req">단원</span><select data-f="unit"></select></label>
      <label>소단원 <small>선택</small><select data-f="topic"></select></label>
      <label data-req="difficulty"><span class="req">난이도</span><select data-f="difficulty"></select></label>
    </div>
    <div class="pf-grid2">
      <label data-req="year"><span class="req">출제연도</span><input data-f="year" type="number" min="1990" max="2100" placeholder="예: 2027"></label>
      <label>출처 <small>선택</small><input data-f="source" placeholder="예: 2027학년도 6월 모의평가 / 직접 제작"></label>
    </div>
  </section>
  <section class="pf-sec"><h3>${ic('list-ordered')}문항 정보</h3>
    <div class="pf-grid3">
      <label>유형<select data-f="type"><option>객관식</option><option>단답형</option></select></label>
      <label>번호 <small>선택</small><input data-f="number" type="number" min="1" max="999" placeholder="예: 1"></label>
      <label>배점<select data-f="points"><option value="">없음</option><option>2</option><option>3</option><option>4</option></select></label>
    </div>
  </section>
  <section class="pf-sec"><h3>${ic('file-text')}본문 <small>필수 · 수식은 $…$ 안에 LaTeX로 작성</small></h3>
    <div class="pf-tools" data-f="tools"></div>
    <label data-req="body"><span class="sr">본문</span><textarea data-f="body" rows="10" placeholder="문항 본문을 입력하세요"></textarea></label>
  </section>
  <section class="pf-sec"><h3>${ic('square-dashed')}조건 박스 <small>선택 · (가)(나)·&lt;보 기&gt; 같은 상자 안의 글</small><span class="sp"></span><button type="button" class="sm ghost" data-pa="mkbox" title="본문의 커서 자리에 [박스] 표시를 넣어요. 표시가 없으면 본문 다음에 나와요">${ic('map-pin')}본문에 자리 표시</button></h3>
    <textarea data-f="box" rows="4" placeholder="줄바꿈과 $…$ 수식을 쓸 수 있어요"></textarea>
  </section>
  <section class="pf-sec"><h3>${ic('image')}그림 <small>선택</small></h3>
    <div class="pf-imgbar">
      <button type="button" class="sm" data-pa="src" hidden>${ic('crop')}원본에서 그림 자르기</button>
      <button type="button" class="sm" data-pa="cap">${ic('crop')}캡처에서 그림 자르기</button>
      <button type="button" class="sm ghost" data-pa="file">${ic('image-plus')}그림 파일 그대로 넣기</button>
      <button type="button" class="sm ghost" data-pa="mkimg" title="본문의 커서 자리에 [그림] 표시를 넣어요">${ic('map-pin')}본문에 자리 표시</button>
      <button type="button" class="sm ghost danger" data-pa="imgdel" hidden>${ic('trash-2')}그림 빼기</button>
      <input data-f="capfile" type="file" accept="image/*" hidden><input data-f="imgfile" type="file" accept="image/*" hidden>
    </div>
    <p class="lbl">그림만 직접 드래그해서 자르는 걸 권장해요. 캡처한 이미지를 이 화면에서 Ctrl+V로 붙여넣어도 돼요.${ai ? ' 자르기 창의 “AI 위치 추천”은 참고용이에요.' : ''}</p>
    <img class="pf-img" data-f="imgpv" alt="" hidden>
  </section>
  <section class="pf-sec"><h3>${ic('table')}표 <small>선택 · 확률분포표 등 <b data-f="tbCount"></b></small></h3><div data-f="tables"></div></section>
  <section class="pf-sec" data-f="chSec"><h3>${ic('list-checks')}선지 ① ~ ⑤ <small>수식은 $…$</small></h3>
    <div class="pf-ch">${[0, 1, 2, 3, 4].map(i => `<label class="pf-chi"><b>${CIRC[i]}</b><input data-f="c${i}" aria-label="선지 ${i + 1}"></label>`).join('')}</div>
  </section>
  <section class="pf-sec"><h3>${ic('lightbulb')}정답 · 풀이 <small>선택</small><span class="sp"></span><button type="button" class="sm" data-pa="ai">${ic('sparkles')}AI로 채우기</button></h3>
    <div class="lbl" data-f="aiMsg" role="status"></div>
    <label>정답<input data-f="answer" placeholder="예: ③ / 24 / $\\frac{1}{2}$"></label>
    <label>풀이<textarea data-f="solution" rows="7" placeholder="핵심 풀이 과정을 적어 주세요"></textarea></label>
  </section>
  <details class="pf-det"><summary>한컴 수식 변환 결과 (본문·박스)</summary><pre data-f="hnc"></pre></details>
  <div class="pf-err" data-f="err" role="alert" hidden></div>
</div>
<aside class="pf-view" aria-label="미리보기">
  <div class="pf-vh"><b>${ic('file-text')}시험지 미리보기</b><span data-f="pvTags"></span></div>
  <div class="pp-sheet pf-paper" data-f="paper"></div>
  <div class="pf-vh"><b>${ic('lightbulb')}정답 · 풀이</b></div>
  <div class="pf-sol" data-f="pvsol"></div>
</aside>
</div>`;

export function mountForm(host, { onChange, cropAI = false, pages = () => null } = {}) {
  host.classList.add('pf-host'); host.innerHTML = markup(cropAI);
  const F = k => host.querySelector(`[data-f="${k}"]`), btn = k => host.querySelector(`[data-pa="${k}"]`), val = k => F(k).value.trim();
  let base = {}, image = '', target = 'body', tried = false, busy = false, timer = 0;

  fillSel(F('difficulty'), DIFFS, '난이도 선택'); fillSel(F('unit'), [], '과목을 먼저 고르세요'); fillSel(F('topic'), [], '선택 안 함');
  F('tools').innerHTML = TOOLS.map(([l], i) => `<button type="button" data-i="${i}">${esc(l)}</button>`).join('') + `<button type="button" data-wrap>${ic('braces')}$ $ 감싸기</button>`;

  const subjOpts = (v = '') => { fillSel(F('subject'), [...SUBJECTS], '과목 선택', v); [...F('subject').options].forEach(o => { if (o.value && gradeOf(o.value)) o.textContent = `${o.value} (${gradeOf(o.value)})`; }); };
  const unitSel = (s, v) => { const u = unitsOf(s); fillSel(F('unit'), u, !s ? '과목을 먼저 고르세요' : u.length ? '단원 선택' : '단원 없음 · 건너뛰기', v); F('unit').disabled = !!s && !u.length; };
  const topicSel = (s, u, v) => { const none = !!s && !unitsOf(s).length; fillSel(F('topic'), topicsOf(s, u), none ? '소단원 없음' : '선택 안 함', v); F('topic').disabled = none; };
  const setImg = s => { image = s || ''; const i = F('imgpv'); i.hidden = !image; if (image) i.src = image; btn('imgdel').hidden = !image; };
  const insertMark = text => { // 본문의 커서 자리에 [표1] [그림] [박스] 같은 자리 표시 한 줄을 넣어요
    const ta = F('body'), s = ta.selectionStart, pre = ta.value.slice(0, s);
    ta.setRangeText(`${pre && !pre.endsWith('\n') ? '\n' : ''}${text}\n`, s, ta.selectionEnd, 'end'); ta.focus(); refresh(); toast(`본문에 ${text} 자리를 넣었어요`, 'info');
  };
  const tb = mountTables(F('tables'), { onChange: () => refresh(), onMark: i => insertMark(`[표${i + 1}]`) });

  function get(fix = false) {
    const fx = fix ? fixMath : s => s, obj = val('type') !== '단답형';
    return { ...base, subject: val('subject'), unit: val('unit'), topic: val('topic'), difficulty: val('difficulty'), year: +val('year') || null, number: +val('number') || null, source: val('source'),
      type: val('type') || '객관식', points: +val('points') || null, box: fx(val('box')), choices: obj ? [0, 1, 2, 3, 4].map(i => fx(val('c' + i))) : [], image,
      tables: cleanTables(tb.get()).map(t => ({ rows: t.rows.map(r => r.map(fx)) })), body: fx(val('body')), answer: fx(val('answer')), solution: fx(val('solution')) };
  }
  function preview() {
    const p = get(true), has = p.body || p.box || p.image || p.tables.length, er = latexErrors(p) || [];
    F('paper').innerHTML = has ? qHTML(p, null, {}) : '<span class="lbl">본문을 입력하면 시험지 모양으로 보여요</span>';
    F('pvTags').innerHTML = (p.tables.length ? `<span class="tag">${ic('table')}표 ${p.tables.length}</span>` : '') + (er.length ? `<span class="tag warn">${ic('triangle-alert')}수식 오류 ${er.join(', ')}</span>` : '');
    F('pvsol').innerHTML = (p.answer ? `<div><b>정답</b> ${math(p.answer)}</div>` : '') + (p.solution ? `<div class="pf-sol-b">${math(p.solution)}</div>` : '') || '<span class="lbl">정답·풀이가 없어요</span>';
    F('tbCount').textContent = p.tables.length || '';
    F('hnc').textContent = (fixMath(p.body + ' ' + p.box).match(/\$[^$]+\$/g) || []).map(m => latexToHnc(m.slice(1, -1))).join('\n') || '(수식 없음)';
    icons();
  }
  function validate(show = true) {
    const m = missing(get(true)), keys = new Set(m.map(x => x.key)), box = F('err');
    host.querySelectorAll('[data-req]').forEach(l => l.classList.toggle('bad', show && keys.has(l.dataset.req)));
    box.hidden = !(show && m.length);
    box.innerHTML = show && m.length ? `${ic('triangle-alert')}<span>필수 항목을 채워 주세요: <b>${m.map(x => x.label).join(', ')}</b></span>` : ''; icons(); return m;
  }
  function refresh() { clearTimeout(timer); timer = setTimeout(preview, 120); if (tried) validate(true); onChange?.(); }

  // ── 그림 자르기
  const useCrop = async pgs => { const out = await openCrop({ pages: pgs, ai: cropAI }); if (out) { setImg(out); refresh(); toast('잘라 온 그림을 넣었어요'); } };
  const capture = async f => { try { await useCrop([await imgToDataURL(f)]); } catch { toast('이미지를 읽지 못했어요', 'err'); } };

  // ── AI로 정답·풀이 채우기
  async function fillByAI() {
    if (busy) return; const msg = F('aiMsg'), body = val('body');
    if (!body) { msg.textContent = '본문을 먼저 입력하세요'; return F('body').focus(); }
    const keep = !!(val('answer') || val('solution')) && !confirm('이미 입력한 정답·풀이를 AI 결과로 바꿀까요?\n(취소하면 비어 있는 칸만 채워요)');
    busy = true; btn('ai').disabled = true; msg.textContent = 'AI가 분석 중이에요…';
    try {
      const x = (await api('/api/ai/analyze', { method: 'POST', body: { body, tables: get().tables, units: UNIT_LABELS, diffs: DIFFS } })).problems?.[0];
      if (!x) throw new Error('AI가 결과를 주지 못했어요');
      const l = parseLabel(x.unit);
      if (l && !val('subject')) { subjOpts(l.subject); unitSel(l.subject, l.unit); topicSel(l.subject, l.unit, ''); }
      if (!val('difficulty') && DIFFS.includes(x.difficulty)) F('difficulty').value = x.difficulty;
      if (!val('topic')) F('topic').value = guessTopic(val('subject'), val('unit'), val('body') + ' ' + val('box'));
      if (x.answer && (!keep || !val('answer'))) F('answer').value = x.answer;
      if (x.solution && (!keep || !val('solution'))) F('solution').value = x.solution;
      msg.textContent = '채웠어요. 정답과 풀이는 틀릴 수 있으니 꼭 확인하세요.'; refresh();
    } catch (e) { msg.textContent = e.message; }
    busy = false; btn('ai').disabled = false;
  }

  // ── 이벤트
  host.addEventListener('input', () => refresh());
  host.addEventListener('change', async e => {
    const f = e.target.dataset?.f; if (!f) return;
    if (f === 'capfile' || f === 'imgfile') {
      const file = e.target.files[0]; e.target.value = ''; if (!file) return;
      if (f === 'capfile') return capture(file);
      try { setImg(await imgToDataURL(file, 800)); } catch { return toast('그림을 읽지 못했어요', 'err'); }
      return refresh();
    }
    if (f === 'subject') { unitSel(val('subject')); topicSel(val('subject'), ''); }
    else if (f === 'unit') topicSel(val('subject'), val('unit'), guessTopic(val('subject'), val('unit'), val('body') + ' ' + val('box')));
    else if (f === 'type') F('chSec').hidden = val('type') === '단답형';
    refresh();
  });
  host.addEventListener('focusin', e => { const f = e.target.dataset?.f; if (f === 'body' || f === 'box' || f === 'solution') target = f; });
  host.addEventListener('click', e => {
    const t = e.target.closest('[data-pa]'); if (!t) return; const a = t.dataset.pa;
    if (a === 'ai') fillByAI();
    else if (a === 'cap') F('capfile').click();
    else if (a === 'src') { const pg = pages(); if (pg?.length) useCrop(pg); }
    else if (a === 'file') F('imgfile').click();
    else if (a === 'imgdel') { setImg(''); refresh(); }
    else if (a === 'mkimg') insertMark('[그림]');
    else if (a === 'mkbox') insertMark('[박스]');
  });
  F('tools').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const ta = F(target), s = ta.selectionStart, t = ta.selectionEnd, wrap = b.hasAttribute('data-wrap');
    const ins = wrap ? `$${ta.value.slice(s, t)}$` : TOOLS[+b.dataset.i][1];
    ta.setRangeText(ins, s, t, 'end'); const k = ins.indexOf('{}'); if (k >= 0 && !wrap) ta.setSelectionRange(s + k + 1, s + k + 1);
    ta.focus(); refresh();
  });
  host.addEventListener('paste', e => { // 캡처한 이미지를 붙여넣으면 그림 자르기 창이 열려요
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (!f) return;
    e.preventDefault(); e.stopPropagation(); capture(f);
  });

  function load(p) {
    base = p ? { ...p } : {}; const s = base.subject || '';
    subjOpts(SUBJECTS.includes(s) ? s : ''); unitSel(s, base.unit); topicSel(s, base.unit, base.topic || guessTopic(s, base.unit, (base.body || '') + ' ' + (base.box || '')));
    F('difficulty').value = DIFFS.includes(base.difficulty) ? base.difficulty : '';
    F('year').value = base.year || ''; F('number').value = base.number || ''; F('source').value = base.source || '';
    F('type').value = base.type === '단답형' ? '단답형' : '객관식'; F('chSec').hidden = F('type').value === '단답형';
    const pts = F('points'); if (base.points && ![...pts.options].some(o => o.value === String(base.points))) pts.append(new Option(String(base.points), String(base.points)));
    pts.value = base.points ? String(base.points) : '';
    F('body').value = base.body || ''; F('box').value = base.box || '';
    [0, 1, 2, 3, 4].forEach(i => { F('c' + i).value = base.choices?.[i] || ''; });
    setImg(base.image || ''); tb.load(copyTables(base.tables)); F('answer').value = base.answer || ''; F('solution').value = base.solution || ''; F('aiMsg').textContent = '';
    btn('src').hidden = !pages()?.length; target = 'body'; preview();
  }
  return { load, get, validate, setTried(v) { tried = !!v; validate(tried); }, focus: () => F('body').focus(), preview, el: host };
}

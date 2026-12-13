// 직접 문항 가져오기 (작업창): 사진·PDF·한글(HWPX·HML)을 올리거나 빈 문항에서 시작해,
// 왼쪽 목록에서 문항을 고르고 오른쪽에서 "한 문항씩 크게" 확인·수정한 뒤 저장해요.
//  · 업로드 때 AI가 그림을 자동으로 자르지는 않아요. 그림은 원본에서 직접 드래그해서 자르는 걸 권장해요.
//    (저장한 뒤 문항 편집창에서는 캡처를 붙여넣고 "AI 위치 추천"을 참고용으로 쓸 수 있어요)
import { $, esc, fillSel, SUBJECTS, DIFFS, unitsOf, UNIT_LABELS, parseLabel, missing, api, toast, repairMath, latexErrors } from './util.js';
import { ic, icons } from './icons.js';
import * as store from './store.js';
import { guessTopic } from './topic.js';
import { readHwpx } from './hwpx-read.js';
import { readHml } from './hml-read.js';
import { codeFor, subjectOfTrack } from './examcode.js';
import { cleanTables, tableText } from './tables.js';
import { mountForm } from './pform.js';
import { imgToDataURL } from './crop.js';

let dlg, form, cards = [], cb = {}, busy = false, existing = new Set(), srcs = [], target = 'mine', sel = -1, timer = 0; // target: 'mine' = 내 문항, 'exam' = 평가원·교육청(관리자)
const norm = s => String(s || '').replace(/[\s$]/g, '');
const plain = p => String(p.body || '').replace(/\$/g, '').replace(/\[(?:표|그림|박스)\d*\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || '(본문 없음)';
const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
const log = (m, bad) => { const el = $('#upLog'); el.innerHTML = m ? `${ic(bad ? 'triangle-alert' : 'info')}<span>${esc(m)}</span>` : ''; el.className = 'lbl uplog' + (bad ? ' bad' : ''); icons(); };

const SHELL = `
<div class="wb-h"><h2>${ic('image-up')}직접 문항 가져오기 <span id="upTarget" class="tag" hidden></span></h2><span class="sp"></span><button type="button" class="icon-btn ghost" id="upClose" aria-label="닫기">${ic('x')}</button></div>
<div class="wb-top">
  <div id="drop" class="wb-drop" tabindex="0" role="button" aria-label="파일 올리기">${ic('image-up')}<div><b>이미지·PDF·한글(HWPX·HML)을 끌어다 놓거나, 눌러서 고르거나, 붙여넣기(Ctrl+V)</b>
    <small>JPG·PNG·PDF·HWPX·HML 여러 개 가능 · HWPX·HML은 AI 없이 글·수식·조건 박스·표·그림을 바로 읽고, HML은 정답·해설·배점·선지도 읽어요 · PDF는 14MB까지</small></div></div>
  <input id="upFile" type="file" accept="image/*,application/pdf,.hwpx,.hml" multiple hidden>
  <div class="wb-opts">
    <label>출처 <small>비어 있는 문항에 적용</small><input id="upSrc" placeholder="예: 직접 제작 / 2027 기말"></label>
    <label>출제연도 <small>비어 있는 문항에 적용</small><input id="upYear" type="number" min="1990" max="2100"></label>
    <label class="agree"><input type="checkbox" id="upAgree"> 직접 만들었거나 사용 권한이 있는 문항이에요</label>
  </div>
  <p class="lbl note-ai">${ic('info')}무료 Google Gemini로 분석해요. 올린 내용이 Google의 서비스 개선에 쓰일 수 있으니 학생 정보 등 개인정보가 담긴 자료는 올리지 마세요.</p>
  <div id="upLog" class="lbl uplog" role="status"></div>
</div>
<div class="wb-main">
  <aside class="wb-side">
    <div class="wb-side-h"><b>문항 <span id="wbCount"></span></b><span class="sp"></span><button type="button" class="sm" id="wbNew">${ic('plus')}빈 문항</button></div>
    <div id="upBulk" class="bulk" hidden><b>${ic('wand-sparkles')}한꺼번에 지정</b>
      <select id="bkSubj" aria-label="과목"></select><select id="bkUnit" aria-label="단원"></select><select id="bkDiff" aria-label="난이도"></select>
      <button type="button" class="sm" id="bkApply">비어 있는 칸에 적용</button><button type="button" class="sm" id="bkAi">${ic('sparkles')}AI로 단원·난이도 분류</button><button type="button" class="sm ghost" id="bkPts">배점으로 난이도 추정</button>
      <label class="agree"><input type="checkbox" id="bkAuto" checked> 파일을 읽으면 자동 분류</label></div>
    <div id="wbList" class="wb-list" role="list"></div>
  </aside>
  <section class="wb-detail">
    <div id="wbEmpty" class="wb-empty">${ic('image-up')}<b>문항을 올리거나 직접 시작해 보세요</b><span>파일을 올리면 한 문항씩 크게 보며 고칠 수 있어요.</span>
      <div class="wb-empty-b"><button type="button" id="wbPick">${ic('image-up')}파일 고르기</button><button type="button" id="wbBlank" class="primary">${ic('pencil-line')}빈 문항으로 시작</button></div></div>
    <div id="wbHead" class="wb-dh" hidden>
      <button type="button" class="sm ghost" id="wbPrev">${ic('chevron-left')}이전</button><b id="wbPos"></b><button type="button" class="sm ghost" id="wbNext">다음${ic('chevron-right')}</button>
      <span id="wbTags" class="wb-tags2"></span><span class="sp"></span>
      <label class="agree"><input type="checkbox" id="wbWant"> 저장에 포함</label>
      <button type="button" class="sm ghost danger" id="wbRm">${ic('trash-2')}이 문항 빼기</button></div>
    <div id="wbNote" class="wb-note" hidden></div>
    <div class="wb-scroll" id="wbScroll" hidden><div id="wbForm"></div></div>
  </section>
</div>
<div class="wb-f"><button type="button" id="upAi" class="sm" disabled>${ic('wand-sparkles')}빈 정답·풀이 AI로 채우기</button><span class="sp"></span>
  <span class="lbl">Alt+←/→ 로 문항 이동</span><button type="button" class="ghost" id="upClose2">닫기</button><button type="button" id="upSave" class="primary" disabled>${ic('cloud-upload')}0문항 저장</button></div>`;

// ── 카드 만들기: 모든 문항은 같은 모양({ want, dup, src, flags, fig, p })으로 담아요
const mkCard = (p, o = {}) => {
  const yr = +$('#upYear').value || null, sr = $('#upSrc').value.trim(), ch = (p.choices || []).map(String);
  return { want: true, dup: false, src: null, flags: [], fig: '', ...o,
    p: { subject: '', unit: '', topic: '', difficulty: '', year: yr, source: sr, number: null, type: ch.some(Boolean) ? '객관식' : '단답형', points: null, body: '', box: '', choices: [], image: '', tables: [], answer: '', solution: '', ...p, choices: ch } };
};
// 저장 직전에 ₩·BOX 같은 흔한 수식 오류를 자동으로 고쳐요 (수식 오류 검사는 필요할 때만: withErr)
const eff = (c, withErr = false) => {
  const p = c.p, q = { ...p, body: repairMath(p.body), box: repairMath(p.box), answer: repairMath(p.answer), solution: repairMath(p.solution), choices: (p.choices || []).map(repairMath),
    tables: (p.tables || []).map(t => ({ rows: t.rows.map(r => r.map(repairMath)) })),
    year: p.year || +$('#upYear').value || null, source: p.source || $('#upSrc').value.trim(), type: p.type || (p.choices?.some(Boolean) ? '객관식' : '단답형') };
  if (!q.image) q.body = q.body.replace(/^[ \t]*\[\s*그림\s*\][ \t]*\n?/gm, ''); // 그림을 안 넣었으면 남은 [그림] 자리 표시는 지워요
  return withErr ? { ...q, err: latexErrors(q) || [] } : q;
};
const errTag = c => eff(c, true).err.length ? `<span class="tag warn" title="수식을 LaTeX로 읽지 못했어요. 저장한 뒤 관리자 도구에서 고칠 수 있어요">${ic('triangle-alert')}오류 001</span>` : '';

export function initUpload(handlers) {
  cb = handlers;
  dlg = document.getElementById('upDlg') || document.body.appendChild(Object.assign(document.createElement('dialog'), { id: 'upDlg' }));
  dlg.className = 'wb'; dlg.setAttribute('aria-label', '직접 문항 가져오기'); dlg.innerHTML = SHELL;
  form = mountForm($('#wbForm'), { cropAI: false, pages: () => { const c = cards[sel]; return c && c.src != null ? srcs[c.src]?.pages : null; },
    onChange: () => { if (sel < 0) return; cards[sel].p = form.get(); clearTimeout(timer); timer = setTimeout(paintAll, 150); } });

  const drop = $('#drop'), inp = $('#upFile');
  drop.onclick = () => inp.click();
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
  inp.onchange = () => { handle([...inp.files]); inp.value = ''; };
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('on'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('on'); }));
  drop.addEventListener('drop', e => handle([...e.dataTransfer.files]));
  document.addEventListener('paste', e => { if (dlg.open) { const f = [...(e.clipboardData?.files || [])]; if (f.length) handle(f); } }); // 양식 안에서 붙여넣은 이미지는 그림 자르기로 가요(pform이 먼저 처리)
  const close = () => { if (cards.length && !confirm('읽어 온 문항이 모두 사라져요. 닫을까요?')) return; dlg.close(); };
  $('#upClose').onclick = close; $('#upClose2').onclick = close;
  dlg.addEventListener('cancel', e => { if (cards.length && !confirm('읽어 온 문항이 모두 사라져요. 닫을까요?')) e.preventDefault(); });
  $('#upSave').onclick = save; $('#upAi').onclick = aiFill;
  $('#wbPick').onclick = () => inp.click(); $('#wbBlank').onclick = $('#wbNew').onclick = addBlank;
  ['upSrc', 'upYear'].forEach(id => $('#' + id).addEventListener('input', applyDefaults)); $('#upAgree').addEventListener('input', paintAll);

  $('#wbList').addEventListener('click', e => {
    const row = e.target.closest('.wb-row'); if (!row) return; const i = +row.dataset.i;
    if (e.target.matches('input[type=checkbox]')) { cards[i].want = e.target.checked; return paintAll(); }
    if (i !== sel) select(i);
  });
  $('#wbList').addEventListener('keydown', e => {
    const row = e.target.closest('.wb-row'); if (!row || e.target.matches('input')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(+row.dataset.i); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); select(sel + (e.key === 'ArrowDown' ? 1 : -1)); $('#wbList .wb-row.on')?.focus(); }
  });
  $('#wbPrev').onclick = () => select(sel - 1); $('#wbNext').onclick = () => select(sel + 1);
  $('#wbWant').onchange = e => { if (cards[sel]) { cards[sel].want = e.target.checked; paintAll(); } };
  $('#wbRm').onclick = () => { if (sel < 0) return; cards.splice(sel, 1); select(Math.min(sel, cards.length - 1), true); };
  dlg.addEventListener('keydown', e => { if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); select(sel + (e.key === 'ArrowRight' ? 1 : -1)); } });
  mountBulk();
}
export async function openUpload(opt) {
  target = opt?.exam === true ? 'exam' : 'mine';
  existing = new Set(target === 'exam' ? ((await api('/api/exam/list').catch(() => ({ items: [] }))).items || []).map(p => norm(p.body)) : (await store.list()).map(p => norm(p.body)));
  const tg = $('#upTarget'); tg.hidden = target !== 'exam'; tg.textContent = '→ 평가원·교육청 (관리자)';
  cards = []; srcs = []; sel = -1; bulkFill(); $('#upAgree').checked = false; $('#upSrc').value = ''; $('#upYear').value = ''; log('');
  select(-1, true); dlg.showModal();
}

// ── 목록 · 선택 · 화면 갱신
function select(i, force = false) {
  i = cards.length ? Math.min(Math.max(i, 0), cards.length - 1) : -1;
  if (i === sel && !force) return;
  sel = i; $('#wbEmpty').hidden = i >= 0; $('#wbHead').hidden = i < 0; $('#wbScroll').hidden = i < 0;
  if (i >= 0) { form.load(cards[i].p); form.setTried(true); $('#wbScroll').scrollTop = 0; }
  paintAll(); $('#wbList .wb-row.on')?.scrollIntoView({ block: 'nearest' });
}
const render = () => select(sel < 0 && cards.length ? 0 : sel, true);
function rowHTML(c, i, m) {
  const ok = c.want && !m.length;
  return `<div class="wb-row${i === sel ? ' on' : ''}${ok ? '' : ' off'}" data-i="${i}" tabindex="0" role="listitem" aria-current="${i === sel}">
    <input type="checkbox" ${ok ? 'checked' : ''} ${m.length ? 'disabled' : ''} aria-label="저장에 포함">
    <b class="wb-n">${esc(c.p.number || i + 1)}</b><span class="wb-t">${esc(plain(c.p))}</span>
    <span class="wb-tags">${m.length ? `<i class="wb-w" title="필수: ${esc(m.map(x => x.label).join(', '))}">${ic('triangle-alert')}${m.length}</i>` : `<i class="wb-ok">${ic('circle-check')}</i>`}${c.p.tables?.length ? ic('table') : ''}${c.p.image ? ic('image') : ''}${c.dup ? ic('copy') : ''}</span></div>`;
}
function paintAll() {
  let ok = 0;
  $('#wbList').innerHTML = cards.map((c, i) => { const m = missing(eff(c)); if (c.want && !m.length) ok++; return rowHTML(c, i, m); }).join('') || '<p class="lbl wb-none">아직 문항이 없어요</p>';
  $('#wbCount').textContent = cards.length ? `${cards.length}개` : ''; dlg.classList.toggle('has', cards.length > 0); $('#upBulk').hidden = !cards.length;
  const c = cards[sel];
  if (c) {
    const m = missing(eff(c)), notes = [...(c.flags || []).map(f => `직접 확인: ${f}`)];
    if (c.fig && !c.p.image) notes.push(`AI가 이 문항에 그림이 있다고 봤어요(${c.fig}). 아래 “그림”에서 원본을 직접 드래그해 잘라 넣어 주세요.`);
    $('#wbPos').textContent = `문항 ${sel + 1} / ${cards.length}`; $('#wbPrev').disabled = sel <= 0; $('#wbNext').disabled = sel >= cards.length - 1;
    $('#wbWant').checked = c.want && !m.length; $('#wbWant').disabled = !!m.length;
    $('#wbTags').innerHTML = errTag(c) + (m.length ? `<span class="tag warn">${ic('triangle-alert')}필수 항목: ${m.map(x => x.label).join(', ')}</span>`
      : c.dup ? `<span class="tag warn">${ic('copy')}이미 있는 문항일 수 있어요</span>` : `<span class="tag ok">${ic('circle-check')}저장할 수 있어요</span>`);
    $('#wbNote').hidden = !notes.length; $('#wbNote').innerHTML = notes.map(n => `<div>${ic('info')}<span>${esc(n)}</span></div>`).join('');
  } else $('#wbNote').hidden = true;
  $('#upSave').disabled = !ok || !$('#upAgree').checked; $('#upSave').innerHTML = `${ic('cloud-upload')}${ok}문항 저장`;
  $('#upAi').disabled = busy || !cards.some(x => x.p.body && (!x.p.answer || !x.p.solution));
  icons();
}
function addBlank() { cards.push(mkCard({ type: '객관식' }, { want: true })); select(cards.length - 1, true); form.focus(); }
function applyDefaults() { // 위쪽 출처·출제연도를 비어 있는 문항에 채워요
  const yr = +$('#upYear').value || null, sr = $('#upSrc').value.trim();
  for (const c of cards) { if (!c.p.year && yr) c.p.year = yr; if (!c.p.source && sr) c.p.source = sr; }
  if (cards.length) render(); else paintAll();
}

// ── 파일 읽기
async function handle(files) {
  if (busy || !files.length) return; busy = true; $('#drop').classList.add('busy'); const first = cards.length;
  let n = 0;
  for (const f of files) {
    n++; const tag = `(${n}/${files.length}) ${f.name || '붙여넣은 이미지'}`;
    try {
      const pdf = f.type === 'application/pdf';
      if (/\.hwpx$/i.test(f.name)) { await fromHwpx(f, tag); continue; }
      if (/\.hml$/i.test(f.name)) { await fromHml(f, tag); continue; }
      if (!pdf && !f.type.startsWith('image/')) throw new Error('사진(JPG·PNG), PDF, 한글(HWPX·HML)만 올릴 수 있어요');
      if (pdf && f.size > 14e6) throw new Error('PDF는 14MB 이하만 올릴 수 있어요');
      log(`${tag} AI가 문항을 읽는 중이에요… 잠시 걸려요`);
      let pages = []; // "원본에서 그림 자르기"용 원본 페이지 이미지
      try { pages = pdf ? await pdfPages(f) : [await imgToDataURL(f)]; } catch { log(`${tag} 원본 미리보기를 만들지 못해 "원본에서 그림 자르기"는 쓸 수 없어요`, true); }
      const si = srcs.push({ name: f.name || '붙여넣은 이미지', pages }) - 1;
      const d = await api('/api/ai/extract', { method: 'POST', body: { kind: pdf ? 'pdf' : 'image', data: pdf ? await b64(f) : pages[0].split(',')[1], units: UNIT_LABELS, diffs: DIFFS } });
      for (const x of d.problems) {
        const s = splitBody(x.body), l = parseLabel(x.unit); let fig = '';
        // AI가 적은 "[그림: 설명]" 줄은 자리 표시 [그림]으로 바꾸고, 설명은 안내 문구로만 써요 (그림은 사람이 직접 잘라 넣어요)
        const body = s.body.replace(/^[ \t]*\[그림\s*[:：]\s*([^\]\n]*)\][ \t]*$/gm, (m, t) => { fig = fig || t.trim() || '그림'; return '[그림]'; });
        const dup = existing.has(norm(s.body)) || cards.some(c => norm(c.p.body) === norm(body)), subject = l?.subject || '', unit = l?.unit || '';
        cards.push(mkCard({ subject, unit, topic: guessTopic(subject, unit, body + ' ' + (x.box || s.box)), difficulty: x.difficulty, body, box: x.box || s.box,
          choices: x.choices?.length ? x.choices : s.choices, points: s.points, tables: cleanTables(x.tables), answer: x.answer || '', solution: x.solution || '' }, { dup, want: !dup, src: si, fig }));
      }
      log(d.truncated ? `${tag} 문항이 많아 일부만 읽었을 수 있어요. 나눠서 올려 보세요.` : `${tag} ${d.problems.length}문항을 읽었어요. 그림이 있는 문항은 직접 잘라 넣어 주세요`, d.truncated);
    } catch (e) { log(`${tag}: ${e.message}`, true); if (e.status === 401) location.href = '/'; }
  }
  busy = false; $('#drop').classList.remove('busy');
  if (cards.length > first) select(first, true); else paintAll();
}
// HWPX 업로드: AI 없이 문서를 바로 읽어요. 과목·난이도·정답은 비워 두니 "AI로 채우기"나 직접 입력하세요.
async function fromHwpx(f, tag) {
  log(`${tag} 한글 문서를 읽는 중이에요…`);
  const list = await readHwpx(f);
  for (const r of list) {
    const s = splitBody(r.body), body = s.body, dup = existing.has(norm(body)) || cards.some(c => norm(c.p.body) === norm(body));
    cards.push(mkCard({ body, box: r.box || s.box, choices: s.choices, points: s.points, image: r.image || '', tables: r.tables || [] }, { dup, want: !dup }));
  }
  log(list.length ? `${tag} ${list.length}문항을 읽었어요. 과목·난이도·정답은 "AI로 채우기"나 직접 골라 주세요` : `${tag} 문항을 찾지 못했어요. "1." "2."처럼 번호로 시작하는 문단이 있는지 확인해 주세요`, !list.length);
}
// HML 업로드: AI 없이 본문·선지·배점·보기 표·그림과 정답·해설(미주)까지 읽고, 시험 제목에서 출제연도·출처를 채워요.
async function fromHml(f, tag) {
  log(`${tag} 한글(HML) 문서를 읽는 중이에요…`);
  const { title, items } = await readHml(f), year = +/(\d{4})\s*년/.exec(title)?.[1] || null, fresh = [];
  for (const [i, r] of items.entries()) {
    const dup = existing.has(norm(r.body)) || cards.some(c => norm(c.p.body) === norm(r.body)), k = codeFor(title, i, items.length); // 문항 코드(271107, 271124-확 …)는 제목과 순서로 정해요
    const obj = r.choices?.some(Boolean) || (r.flags || []).includes('선지가 그림');
    const c = mkCard({ subject: subjectOfTrack(k.track), year: year ?? (+$('#upYear').value || null), source: title, number: k.number, seq: k.seq, track: k.track, code: k.code, type: obj ? '객관식' : '단답형',
      body: r.body, box: r.box, choices: r.choices, points: r.points, image: r.image, tables: r.tables || [], answer: r.answer, solution: r.solution }, { dup, want: !dup, flags: r.flags || [] });
    cards.push(c); fresh.push(c);
  }
  const chk = items.filter(r => r.flags.length).map(r => `${r.number}번(${r.flags.join(', ')})`);
  log(items.length ? `${tag} ${items.length}문항을 읽었어요 (${title})${chk.length ? ' · 직접 확인할 문항: ' + chk.join(' ') : ''}` : `${tag} 문항을 찾지 못했어요. 정답·해설이 미주로 달린 한글 문서인지 확인해 주세요`, !items.length);
  if (items.length && $('#bkAuto')?.checked) await classify(fresh, tag);
}

// ── 단원·난이도 AI 분류: 문항 30개씩 묶어 한 번에 물어요 (문항마다 부르면 무료 한도가 금방 차요)
async function classify(list, tag = '') {
  const todo = list.filter(c => c.p.body && (!c.p.subject || !c.p.difficulty)); if (!todo.length) return;
  let done = 0, err = '';
  for (let i = 0; i < todo.length; i += 30) {
    const chunk = todo.slice(i, i + 30);
    log(`${tag} 단원·난이도를 AI가 분류하는 중이에요… (${Math.min(i + 30, todo.length)}/${todo.length})`);
    try {
      const d = await api('/api/ai/classify', { method: 'POST', body: { items: chunk.map(c => [c.p.body, c.p.box, ...(c.p.tables || []).map(tableText)].filter(Boolean).join('\n').slice(0, 1200)), units: UNIT_LABELS, diffs: DIFFS } });
      chunk.forEach((c, k) => {
        const x = d.results?.[k], l = x && parseLabel(x.unit); if (!x) return;
        if (l && !c.p.subject) { c.p.subject = l.subject; c.p.unit = l.unit; c.p.topic = guessTopic(l.subject, l.unit, c.p.body + ' ' + (c.p.box || '')); }
        if (!c.p.difficulty && DIFFS.includes(x.difficulty)) c.p.difficulty = x.difficulty; done++;
      });
    } catch (e) { err = e.message; break; }
    await new Promise(r => setTimeout(r, 800));
  }
  log(err ? `${tag} 분류를 끝내지 못했어요: ${err} (읽은 문항은 그대로 있어요. 나중에 "AI로 단원·난이도 분류"를 다시 눌러 보세요)` : `${tag} ${done}문항의 단원·난이도를 분류했어요. 틀릴 수 있으니 훑어봐 주세요`, !!err);
}
// ── 한꺼번에 지정 (과목·단원·난이도 일괄 적용, 점수로 난이도 추정, AI 분류)
function mountBulk() {
  $('#bkSubj').onchange = () => fillSel($('#bkUnit'), unitsOf($('#bkSubj').value), $('#bkSubj').value ? '단원 (선택)' : '단원');
  $('#bkApply').onclick = () => {
    const s = $('#bkSubj').value, un = $('#bkUnit').value, d = $('#bkDiff').value; let n = 0;
    for (const c of cards) { const p = c.p; let ch = false;
      if (s && (!p.subject || p.subject === s)) { if (!p.subject) { p.subject = s; ch = true; } if (un && !p.unit && unitsOf(s).includes(un)) { p.unit = un; p.topic = guessTopic(s, un, p.body + ' ' + (p.box || '')); ch = true; } }
      if (d && !p.difficulty) { p.difficulty = d; ch = true; } if (ch) n++; }
    render(); log(`${n}문항에 적용했어요`);
  };
  $('#bkPts').onclick = () => { let n = 0; for (const c of cards) if (!c.p.difficulty && c.p.points) { c.p.difficulty = c.p.points <= 2 ? '하' : c.p.points === 3 ? '중' : '상'; n++; } render(); log(`${n}문항의 난이도를 배점(2점 하 · 3점 중 · 4점 이상 상)으로 채웠어요. 대략적인 값이니 바꿔도 돼요`); };
  $('#bkAi').onclick = async () => { if (busy) return; busy = true; try { await classify(cards); } finally { busy = false; render(); } };
}
function bulkFill() { fillSel($('#bkSubj'), SUBJECTS, '과목'); fillSel($('#bkUnit'), [], '단원'); fillSel($('#bkDiff'), DIFFS, '난이도'); }

// ── 정답·풀이가 빈 문항을 AI가 한꺼번에 채움 (한 문항씩, 무료 한도를 아끼려 간격을 둠)
async function aiFill() {
  busy = true; $('#upAi').disabled = true; let n = 0, fail = 0;
  const todo = cards.filter(c => c.p.body && (!c.p.answer || !c.p.solution));
  for (const c of todo) {
    log(`정답·풀이를 채우는 중… (${++n}/${todo.length})`);
    try {
      const x = (await api('/api/ai/analyze', { method: 'POST', body: { body: c.p.body, tables: c.p.tables || [], units: UNIT_LABELS, diffs: DIFFS } })).problems?.[0]; if (!x) throw new Error('빈 응답');
      const l = parseLabel(x.unit);
      if (!c.p.answer) c.p.answer = x.answer || ''; if (!c.p.solution) c.p.solution = x.solution || '';
      if (!c.p.difficulty && DIFFS.includes(x.difficulty)) c.p.difficulty = x.difficulty;
      if (l && !c.p.subject) { c.p.subject = l.subject; c.p.unit = l.unit; }
      if (!c.p.topic) c.p.topic = guessTopic(c.p.subject, c.p.unit, c.p.body + ' ' + (c.p.box || ''));
    } catch (e) { fail++; if (/키|바빠요/.test(e.message)) { log(e.message, true); break; } }
    await new Promise(r => setTimeout(r, 800));
  }
  busy = false; render(); if (!$('#upLog').classList.contains('bad')) log(fail ? `${fail}문항은 채우지 못했어요. 직접 입력하거나 다시 시도하세요.` : '채웠어요. 정답과 풀이는 틀릴 수 있으니 꼭 확인하세요.', !!fail);
}
async function save() {
  const ok = cards.filter(c => c.want && !missing(eff(c)).length); if (!ok.length) return;
  $('#upSave').disabled = true;
  try {
    let skipped = 0;
    if (target === 'exam') { // 평가원·교육청: 40문항씩 나눠 보내요 (그림이 있어 한 번에 보내면 커요)
      const all = ok.map(c => eff(c, true));
      for (let i = 0; i < all.length; i += 40) skipped += (await api('/api/exam/add', { method: 'POST', body: { problems: all.slice(i, i + 40) } })).skipped || 0;
      cb.onExamSaved?.();
    } else { await store.putMany(ok.map(c => eff(c, true))); cb.onSaved?.(); }
    cards = cards.filter(c => !ok.includes(c));
    toast(`${ok.length - skipped}문항을 저장했어요${skipped ? ` (이미 있는 ${skipped}문항은 건너뛰었어요)` : ''}`);
    if (!cards.length) { select(-1, true); dlg.close(); } else { select(Math.min(sel, cards.length - 1), true); log(`${ok.length}문항을 저장했어요. 남은 문항을 확인하세요.`); }
  } catch (e) { log(e.message, true); paintAll(); }
}

// ── 본문에서 배점·선지·조건 박스를 갈라내요: "… [4점]" → 배점, 끝의 ①~⑤ → 선지, "(가)…" 줄 → 조건 박스
function splitBody(raw) {
  let t = String(raw || '').replace(/\r/g, ''), points = null;
  t = t.replace(/\s*\[(\d)\s*점\]/, (m, n) => { points = +n; return ''; });
  let lines = t.split('\n'), choices = [], box = '';
  const ci = lines.findIndex(l => /^\s*①/.test(l));
  if (ci >= 0) { const parts = lines.slice(ci).join(' ').split(/[①②③④⑤]/).slice(1).map(x => x.trim()); if (parts.length >= 2) { choices = [0, 1, 2, 3, 4].map(n => parts[n] || ''); lines = lines.slice(0, ci); } }
  const bi = lines.findIndex(l => /^\s*\(가\)/.test(l));
  if (bi >= 0) { box = lines.slice(bi).join('\n').trim(); lines = lines.slice(0, bi); }
  return { body: lines.join('\n').trim(), box, choices, points };
}
// ── PDF → 페이지 이미지 (pdf.js를 필요할 때만 불러와요)
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
async function pdfPages(f) {
  if (!globalThis.pdfjsLib) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: PDFJS + 'pdf.min.js', onload: ok, onerror: no })));
  pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([await (await fetch(PDFJS + 'pdf.worker.min.js')).text()], { type: 'text/javascript' }));
  const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise, out = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 20); n++) {
    const pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 2 }), c = Object.assign(document.createElement('canvas'), { width: vp.width, height: vp.height });
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; out.push(c.toDataURL('image/jpeg', .85));
  }
  return out;
}

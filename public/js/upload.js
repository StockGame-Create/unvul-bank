// 문제 업로드: 사진·PDF → AI가 문항 추출(OCR) → 필수 항목 확인 → 저장(곧바로 서버에 반영)
import { $, esc, math, fillSel, SUBJECTS, DIFFS, unitsOf, topicsOf, UNIT_LABELS, parseLabel, missing, api, toast, repairMath, latexErrors } from './util.js';
import { ic, icons } from './icons.js';
import * as store from './store.js';
import { guessTopic } from './topic.js';
import { readHwpx } from './hwpx-read.js';
import { readHml } from './hml-read.js';
import { codeFor, subjectOfTrack } from './examcode.js';
import { probHTML } from './render.js';
import { cleanTables, tableText } from './tables.js';
let cards = [], cb = {}, busy = false, existing = new Set(), srcs = [], crop = null, cdlg = null, target = 'mine'; // target: 'mine' = 내 문항, 'exam' = 평가원·교육청(관리자)
const pv = p => probHTML({ body: p.body, tables: p.tables }); // 카드 미리보기: 본문 + 표
const norm = s => String(s || '').replace(/[\s$]/g, '');
const b64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
async function shrink(file) { // 사진은 긴 변 2200px로 줄여 올려요 (전송 시간·한도 절약)
  const bmp = await createImageBitmap(file), k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .88);
}
const log = (m, bad) => { $('#upLog').innerHTML = m ? `${ic(bad ? 'triangle-alert' : 'info')}<span>${esc(m)}</span>` : ''; $('#upLog').className = 'lbl uplog' + (bad ? ' bad' : ''); icons(); };

export function initUpload(handlers) {
  cb = handlers;
  const drop = $('#drop'), inp = $('#upFile');
  drop.onclick = () => inp.click();
  drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } };
  inp.onchange = () => { handle([...inp.files]); inp.value = ''; };
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('on'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('on'); }));
  drop.addEventListener('drop', e => handle([...e.dataTransfer.files]));
  document.addEventListener('paste', e => { if ($('#upDlg').open) { const f = [...(e.clipboardData?.files || [])]; if (f.length) handle(f); } });
  $('#upClose').onclick = () => $('#upDlg').close();
  ['upSrc', 'upYear', 'upAgree'].forEach(id => $('#' + id).addEventListener('input', paintAll));
  $('#upSave').onclick = save; $('#upAi').onclick = aiFill;
  mountBulk();
  const list = $('#upList');
  list.addEventListener('input', onEdit); list.addEventListener('change', onEdit);
  list.addEventListener('click', e => {
    const i = +(e.target.closest('.uc')?.dataset.i ?? -1), b = e.target.closest('[data-rm]');
    if (b) { cards.splice(i, 1); render(); }
    else if (e.target.closest('[data-tbrm]')) { cards[i].p.tables = []; render(); }
    else if (e.target.closest('[data-crop]')) openCrop(i);
    else if (e.target.closest('[data-imgrm]')) { cards[i].p.image = ''; render(); }
  });
}
export async function openUpload(opt) {
  target = opt?.exam === true ? 'exam' : 'mine';
  existing = new Set(target === 'exam' ? ((await api('/api/exam/list').catch(() => ({ items: [] }))).items || []).map(p => norm(p.body)) : (await store.list()).map(p => norm(p.body)));
  const tg = $('#upTarget'); if (tg) { tg.hidden = target !== 'exam'; tg.textContent = '→ 평가원·교육청 (관리자)'; }
  cards = []; srcs = []; bulkFill(); render(); log(''); $('#upAgree').checked = false; $('#upDlg').showModal();
}

async function handle(files) {
  if (busy || !files.length) return; busy = true; $('#drop').classList.add('busy');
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
      let pages = []; // 잘라 오기용 원본 페이지 이미지
      try { pages = pdf ? await pdfPages(f) : [await shrink(f)]; } catch { log(`${tag} 원본 미리보기를 만들지 못해 "자르기"는 쓸 수 없어요`, true); }
      const si = srcs.push({ name: f.name || '붙여넣은 이미지', pages }) - 1;
      const d = await api('/api/ai/extract', { method: 'POST', body: { kind: pdf ? 'pdf' : 'image', data: pdf ? await b64(f) : pages[0].split(',')[1], units: UNIT_LABELS, diffs: DIFFS } });
      const yr = +$('#upYear').value || null;
      for (const x of d.problems) {
        const s = splitBody(x.body), l = parseLabel(x.unit), dup = existing.has(norm(s.body)) || cards.some(c => norm(c.p.body) === norm(s.body));
        const p = { subject: l?.subject || '', unit: l?.unit || '', topic: '', difficulty: x.difficulty, year: yr, source: '', body: s.body, box: x.box || s.box, choices: x.choices?.length ? x.choices.map(String) : s.choices,
          points: s.points, image: '', tables: cleanTables(x.tables), answer: x.answer || '', solution: x.solution || '' };
        p.topic = guessTopic(p.subject, p.unit, p.body + ' ' + p.box);
        if (x.figure?.box && pages.length) { try { const [a, b, c2, d2] = x.figure.box.map(v => v / 1000); p.image = await cropRect(pages[Math.min(pages.length, x.figure.page || 1) - 1], [b, a, d2, c2]); } catch {} }
        cards.push({ want: !dup, dup, src: si, p });
      }
      log(d.truncated ? `${tag} 문항이 많아 일부만 읽었을 수 있어요. 나눠서 올려 보세요.` : `${tag} ${d.problems.length}문항을 읽었어요`, d.truncated);
    } catch (e) { log(`${tag}: ${e.message}`, true); if (e.status === 401) location.href = '/'; }
  }
  busy = false; $('#drop').classList.remove('busy'); render();
}

// 저장 직전에 ₩·BOX 같은 흔한 수식 오류를 자동으로 고치고, 그래도 남은 수식 오류에는 오류 코드 001을 붙여요
const eff = c => {
  const p = c.p, q = { ...p, body: repairMath(p.body), box: repairMath(p.box), answer: repairMath(p.answer), solution: repairMath(p.solution), choices: (p.choices || []).map(repairMath), tables: (p.tables || []).map(t => ({ rows: t.rows.map(r => r.map(repairMath)) })),
    year: p.year || +$('#upYear').value || null, source: p.source || $('#upSrc').value.trim(), type: p.choices?.some(Boolean) ? '객관식' : '단답형' };
  return { ...q, err: latexErrors(q) || [] };
};
const errTag = c => eff(c).err.length ? `<span class="tag warn" title="수식을 LaTeX로 읽지 못했어요. 저장한 뒤 관리자 도구에서 고칠 수 있어요">${ic('triangle-alert')}오류 001</span>` : '';
const cardHTML = (c, i) => `<div class="uc" data-i="${i}">
  <div class="uc-h"><label class="agree"><input type="checkbox" data-k="want"> 문항 ${i + 1}</label><span class="uc-w"></span><span class="sp"></span>
    <button type="button" class="sm ghost danger" data-tbrm hidden>${ic('table')}표 빼기</button><button type="button" class="sm ghost danger" data-rm>${ic('trash-2')}빼기</button></div>
  <div class="row3x">
    <label data-req="subject"><span class="req">비고 · 과목</span><select data-k="subject"></select></label>
    <label data-req="unit"><span class="req">단원</span><select data-k="unit"></select></label>
    <label data-req="difficulty"><span class="req">난이도</span><select data-k="difficulty"></select></label>
    <label data-req="year"><span class="req">출제연도</span><input data-k="year" type="number" min="1990" max="2100"></label>
  </div>
  <div class="split"><label data-req="body"><span class="req">본문</span><textarea data-k="body" rows="5"></textarea></label>
    <div><span class="lbl">미리보기</span><div class="preview pv" style="min-height:110px"></div></div></div>
  <label>소단원 <small>자동 추천 · 바꿀 수 있어요</small><select data-k="topic"></select></label>
  <label>조건 박스 <small>(가)(나) 등 — 한글 파일에서 실제 상자(표)로 나가요</small><textarea data-k="box" rows="3"></textarea></label>
  <div class="chgrid"><span class="lbl">선지 ①~⑤</span><input data-k="c0" placeholder="①"><input data-k="c1" placeholder="②"><input data-k="c2" placeholder="③"><input data-k="c3" placeholder="④"><input data-k="c4" placeholder="⑤"></div>
  <div class="imgrow"><button type="button" class="sm" data-crop>${ic('crop')}원본에서 그림 자르기</button><button type="button" class="sm ghost danger" data-imgrm hidden>${ic('trash-2')}그림 빼기</button><img class="pimg" data-img alt="" hidden></div>
  <div class="row2b"><label><span>정답 <small>선택</small></span><input data-k="answer"></label>
    <label><span>풀이 <small>선택</small></span><textarea data-k="solution" rows="3"></textarea></label></div>
</div>`;
function render() {
  $('#upList').innerHTML = cards.map(cardHTML).join('');
  cards.forEach((c, i) => { fill(i); });
  $('#upList').hidden = !cards.length; $('#upBulk').hidden = !cards.length; icons(); paintAll();
}
function fill(i) {
  const el = $(`#upList .uc[data-i="${i}"]`), p = cards[i].p, q = k => el.querySelector(`[data-k="${k}"]`);
  fillSel(q('subject'), SUBJECTS, '선택', p.subject); fillSel(q('unit'), unitsOf(p.subject), p.subject ? '선택' : '과목 먼저', p.unit); fillSel(q('difficulty'), DIFFS, '선택', p.difficulty);
  q('year').value = p.year || ''; q('body').value = p.body; q('answer').value = p.answer; q('solution').value = p.solution;
  el.querySelector('.pv').innerHTML = pv(p); el.querySelector('[data-tbrm]').hidden = !p.tables?.length;
  fillSel(q('topic'), topicsOf(p.subject, p.unit), '선택 안 함', p.topic); q('box').value = p.box || ''; [0, 1, 2, 3, 4].forEach(n => { q('c' + n).value = p.choices?.[n] || ''; });
  const im = el.querySelector('[data-img]'); im.hidden = !p.image; if (p.image) im.src = p.image; el.querySelector('[data-imgrm]').hidden = !p.image;
  el.querySelector('[data-crop]').disabled = !srcs[cards[i].src]?.pages?.length;
}
function onEdit(e) {
  const t = e.target, k = t.dataset.k, el = t.closest('.uc'); if (!k) return;
  const c = cards[+el.dataset.i];
  if (k === 'want') c.want = t.checked; else if (/^c\d$/.test(k)) { c.p.choices = [0, 1, 2, 3, 4].map(n => c.p.choices?.[n] || ''); c.p.choices[+k[1]] = t.value; } else c.p[k] = k === 'year' ? (+t.value || null) : t.value;
  if (k === 'subject') { c.p.unit = ''; c.p.topic = ''; fillSel(el.querySelector('[data-k=unit]'), unitsOf(t.value), t.value ? '선택' : '과목 먼저'); fillSel(el.querySelector('[data-k=topic]'), [], '선택 안 함'); }
  if (k === 'unit') { c.p.topic = guessTopic(c.p.subject, t.value, c.p.body + ' ' + (c.p.box || '')); fillSel(el.querySelector('[data-k=topic]'), topicsOf(c.p.subject, t.value), '선택 안 함', c.p.topic); }
  if (k === 'body') el.querySelector('.pv').innerHTML = pv(c.p);
  paintAll();
}
function paintAll() {
  let ok = 0;
  cards.forEach((c, i) => {
    const el = $(`#upList .uc[data-i="${i}"]`); if (!el) return;
    const m = missing(eff(c)), keys = new Set(m.map(x => x.key)), on = c.want && !m.length; if (on) ok++;
    el.classList.toggle('off', !on);
    el.querySelectorAll('[data-req]').forEach(l => l.classList.toggle('bad', keys.has(l.dataset.req)));
    const cb_ = el.querySelector('[data-k=want]'); cb_.disabled = !!m.length; cb_.checked = on;
    el.querySelector('.uc-w').innerHTML = (c.p.tables?.length ? `<span class="tag">${ic('table')}표 ${c.p.tables.length}개</span>` : '') + errTag(c) + (m.length ? `<span class="tag warn">${ic('triangle-alert')}필수 항목: ${m.map(x => x.label).join(', ')}</span>`
      : c.dup ? `<span class="tag warn">${ic('copy')}이미 있는 문항일 수 있어요</span>` : `<span class="tag ok">${ic('circle-check')}저장할 수 있어요</span>`);
  });
  icons();
  $('#upSave').disabled = !ok || !$('#upAgree').checked; $('#upSave').innerHTML = `${ic('cloud-upload')}${ok}문항 저장`;
  $('#upAi').disabled = busy || !cards.some(c => c.p.body && (!c.p.answer || !c.p.solution));
  icons();
}
async function aiFill() { // 정답·풀이가 빈 문항을 AI가 채움 (한 문항씩, 무료 한도를 아끼려 간격을 둠)
  busy = true; $('#upAi').disabled = true; let n = 0, fail = 0;
  const todo = cards.map((c, i) => [c, i]).filter(([c]) => c.p.body && (!c.p.answer || !c.p.solution));
  for (const [c, i] of todo) {
    log(`정답·풀이를 채우는 중… (${++n}/${todo.length})`);
    try {
      const x = (await api('/api/ai/analyze', { method: 'POST', body: { body: c.p.body, tables: c.p.tables || [], units: UNIT_LABELS, diffs: DIFFS } })).problems?.[0]; if (!x) throw new Error('빈 응답');
      const l = parseLabel(x.unit);
      if (!c.p.answer) c.p.answer = x.answer || ''; if (!c.p.solution) c.p.solution = x.solution || '';
      if (!c.p.difficulty && DIFFS.includes(x.difficulty)) c.p.difficulty = x.difficulty;
      if (l && !c.p.subject) { c.p.subject = l.subject; c.p.unit = l.unit; }
      if (!c.p.topic) c.p.topic = guessTopic(c.p.subject, c.p.unit, c.p.body + ' ' + (c.p.box || ''));
      fill(i);
    } catch (e) { fail++; if (/키|바빠요/.test(e.message)) { log(e.message, true); break; } }
    await new Promise(r => setTimeout(r, 800));
  }
  busy = false; paintAll(); if (!$('#upLog').classList.contains('bad')) log(fail ? `${fail}문항은 채우지 못했어요. 직접 입력하거나 다시 시도하세요.` : '채웠어요. 정답과 풀이는 틀릴 수 있으니 꼭 확인하세요.', !!fail);
}
async function save() {
  const ok = cards.filter(c => c.want && !missing(eff(c)).length); if (!ok.length) return;
  $('#upSave').disabled = true;
  try {
    let skipped = 0;
    if (target === 'exam') { // 평가원·교육청: 40문항씩 나눠 보내요 (그림이 있어 한 번에 보내면 커요)
      const all = ok.map(eff);
      for (let i = 0; i < all.length; i += 40) skipped += (await api('/api/exam/add', { method: 'POST', body: { problems: all.slice(i, i + 40) } })).skipped || 0;
      cb.onExamSaved?.();
    } else { await store.putMany(ok.map(eff)); cb.onSaved?.(); }
    cards = cards.filter(c => !ok.includes(c)); render();
    toast(`${ok.length - skipped}문항을 저장했어요${skipped ? ` (이미 있는 ${skipped}문항은 건너뛰었어요)` : ''}`);
    if (!cards.length) { $('#upDlg').close(); } else log(`${ok.length}문항을 저장했어요. 남은 문항을 확인하세요.`);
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
// ── 원본 이미지에서 [x0,y0,x1,y1](0~1 비율) 영역만 오려 내요
async function cropRect(url, [x0, y0, x1, y1]) {
  const bm = await createImageBitmap(await (await fetch(url)).blob()), sw = (x1 - x0) * bm.width, sh = (y1 - y0) * bm.height, k = Math.min(1, 900 / sw);
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(sw * k)), height: Math.max(1, Math.round(sh * k)) });
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, x0 * bm.width, y0 * bm.height, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .9);
}
function buildCrop() {
  cdlg = document.createElement('dialog'); cdlg.className = 'view crop'; cdlg.setAttribute('aria-label', '원본에서 잘라 오기');
  cdlg.innerHTML = `<h2>${ic('crop')}원본에서 잘라 오기 <small>그림·상자 부분을 드래그해서 고르세요</small></h2>
    <div class="cr-nav"><button type="button" class="sm ghost" data-c="prev" aria-label="이전 페이지">${ic('chevron-left')}</button><span class="lbl" data-c="pos"></span><button type="button" class="sm ghost" data-c="next" aria-label="다음 페이지">${ic('chevron-right')}</button></div>
    <div class="stage" data-c="stage"><img data-c="img" alt="업로드한 원본" draggable="false"><div class="rect" data-c="rect" hidden></div></div>
    <div class="foot"><span class="lbl">선택한 영역만 문항 그림으로 저장돼요</span><span class="sp"></span><button type="button" class="ghost" data-c="no">취소</button><button type="button" class="primary" data-c="ok" disabled>${ic('check')}이 영역 쓰기</button></div>`;
  document.body.append(cdlg);
  const g = k => cdlg.querySelector(`[data-c=${k}]`), img = g('img'), rect = g('rect'), stage = g('stage'); let a = null;
  const pt = e => { const b = img.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))]; };
  const draw = () => { const [x0, y0, x1, y1] = crop.r; Object.assign(rect.style, { left: x0 * 100 + '%', top: y0 * 100 + '%', width: (x1 - x0) * 100 + '%', height: (y1 - y0) * 100 + '%' }); rect.hidden = false; };
  const page = () => { const p = srcs[cards[crop.ci].src].pages; img.src = p[crop.pg]; g('pos').textContent = `${crop.pg + 1} / ${p.length} 페이지`; crop.r = null; rect.hidden = true; g('ok').disabled = true; g('prev').disabled = !crop.pg; g('next').disabled = crop.pg >= p.length - 1; };
  cdlg.page = page;
  stage.onpointerdown = e => { e.preventDefault(); a = pt(e); crop.r = [...a, ...a]; stage.setPointerCapture(e.pointerId); draw(); };
  stage.onpointermove = e => { if (!a) return; const p = pt(e); crop.r = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[0], p[0]), Math.max(a[1], p[1])]; draw(); };
  stage.onpointerup = () => { a = null; g('ok').disabled = !(crop.r && crop.r[2] - crop.r[0] > .01 && crop.r[3] - crop.r[1] > .01); };
  g('prev').onclick = () => { crop.pg--; page(); }; g('next').onclick = () => { crop.pg++; page(); }; g('no').onclick = () => cdlg.close();
  g('ok').onclick = async () => {
    try { cards[crop.ci].p.image = await cropRect(srcs[cards[crop.ci].src].pages[crop.pg], crop.r); cdlg.close(); render(); toast('잘라 온 그림을 넣었어요'); }
    catch { toast('자르지 못했어요', 'err'); }
  };
}
function openCrop(i) {
  const s = srcs[cards[i]?.src]; if (!s?.pages?.length) return toast('원본 페이지가 없어요. 업로드한 직후에만 자를 수 있어요', 'err');
  if (!cdlg) buildCrop(); crop = { ci: i, pg: 0, r: null }; cdlg.page(); icons(); cdlg.showModal();
}

// ── HWPX 업로드: AI 없이 문서를 바로 읽어요. 과목·난이도·정답은 비워 두니 "AI로 채우기"나 직접 입력하세요.
async function fromHwpx(f, tag) {
  log(`${tag} 한글 문서를 읽는 중이에요…`);
  const list = await readHwpx(f), yr = +$('#upYear').value || null;
  for (const r of list) {
    const s = splitBody(r.body), body = s.body, dup = existing.has(norm(body)) || cards.some(c => norm(c.p.body) === norm(body));
    cards.push({ want: !dup, dup, p: { subject: '', unit: '', topic: '', difficulty: '', year: yr, source: '', body, box: r.box || s.box, choices: s.choices, points: s.points, image: r.image || '', tables: r.tables || [], answer: '', solution: '' } });
  }
  log(list.length ? `${tag} ${list.length}문항을 읽었어요. 과목·난이도·정답은 "AI로 채우기"나 직접 골라 주세요` : `${tag} 문항을 찾지 못했어요. "1." "2."처럼 번호로 시작하는 문단이 있는지 확인해 주세요`, !list.length);
}

// ── HML 업로드: AI 없이 본문·선지·배점·보기 표·그림과 정답·해설(미주)까지 읽고, 시험 제목에서 출제연도·출처를 채워요.
async function fromHml(f, tag) {
  log(`${tag} 한글(HML) 문서를 읽는 중이에요…`);
  const { title, items } = await readHml(f), year = +/(\d{4})\s*년/.exec(title)?.[1] || null, fresh = [];
  for (const [i, r] of items.entries()) {
    const dup = existing.has(norm(r.body)) || cards.some(c => norm(c.p.body) === norm(r.body)), k = codeFor(title, i, items.length); // 문항 코드(271107, 271124-확 …)는 제목과 순서로 정해요
    const c = { want: !dup, dup, p: { subject: subjectOfTrack(k.track), unit: '', topic: '', difficulty: '', year, source: title, number: k.number, seq: k.seq, track: k.track, code: k.code, body: r.body, box: r.box, choices: r.choices, points: r.points, image: r.image, tables: r.tables || [], answer: r.answer, solution: r.solution } };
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

// ── 한꺼번에 지정 줄 (과목·단원·난이도 일괄 적용, 점수로 난이도 추정, AI 분류)
function mountBulk() {
  document.head.append(Object.assign(document.createElement('style'), { textContent: '.bulk{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--sel)}.bulk select{width:auto;min-width:120px}.bulk b{display:inline-flex;gap:6px;align-items:center}.bulk .agree{margin:0 0 0 auto}' }));
  const bar = Object.assign(document.createElement('div'), { id: 'upBulk', className: 'bulk', hidden: true });
  bar.innerHTML = `<b>${ic('wand-sparkles')}한꺼번에 지정</b><select id="bkSubj" aria-label="과목"></select><select id="bkUnit" aria-label="단원"></select><select id="bkDiff" aria-label="난이도"></select>
    <button type="button" class="sm" id="bkApply">비어 있는 칸에 적용</button><button type="button" class="sm" id="bkAi">${ic('sparkles')}AI로 단원·난이도 분류</button><button type="button" class="sm ghost" id="bkPts">배점으로 난이도 추정</button>
    <label class="agree"><input type="checkbox" id="bkAuto" checked> 파일을 읽으면 자동 분류</label>`;
  $('#upList').before(bar);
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

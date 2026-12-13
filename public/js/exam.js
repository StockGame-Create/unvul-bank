// 시험지 만들기: 문항 순서·배점·제목을 정하고 → 인쇄용 미리보기(PDF) 또는 HWPX로 내보내요.
import { esc, toast, dl, today } from './util.js';
import { ic, icons } from './icons.js';
import { probHTML, PCSS } from './render.js';
import { buildHwpx } from './hwpx.js';

let dlg, list = [];
const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css';
const plain = p => String(p.body || '').replace(/\$/g, '').replace(/\s+/g, ' ').slice(0, 46);
const q = k => dlg.querySelector(`[data-x=${k}]`);
const opt = () => ({ title: q('title').value.trim() || '문제지', sub: q('sub').value.trim(), pts: q('pts').checked, per: +q('per').value || 0, two: q('two').checked, src: q('src').checked, key: q('key').checked, pics: q('pics').checked });

export function openExam(sel) {
  list = [...sel]; if (!dlg) build(); paint(); dlg.showModal();
}
function build() {
  dlg = document.createElement('dialog'); dlg.className = 'up'; dlg.setAttribute('aria-label', '시험지 만들기');
  dlg.innerHTML = `<h2>${ic('file-pen')}시험지 만들기 <small>순서를 바꾸고 인쇄하거나 한글(HWPX)로 내려받아요</small></h2>
  <div class="exgrid">
    <div class="exopt">
      <label>시험지 제목<input data-x="title" value="수학 영역 문제지"></label>
      <label>부제 <small>학교·학년·날짜 등</small><input data-x="sub" placeholder="예: 2학년 · ${today()}"></label>
      <label class="agree"><input type="checkbox" data-x="pts" checked> 배점 표시</label>
      <label class="agree"><input type="checkbox" data-x="two" checked> 2단 배치 (인쇄 미리보기 · 한글 파일)</label>
      <label class="agree"><input type="checkbox" data-x="src"> 문항 출처 표시 (각 문항 위)</label>
      <label>쪽당 문항 수 <small>한글 파일 · 문항 아래 여백</small><select data-x="per"><option value="0">자동 (여백 없음)</option><option value="2">한 쪽에 2문항</option><option value="4">한 쪽에 4문항</option></select></label>
      <label class="agree"><input type="checkbox" data-x="key"> 해설지도 함께 받기 (HWPX)</label>
      <label class="agree"><input type="checkbox" data-x="pics"> 그림도 한글에 넣기 <small>(실험 · 안 열리면 끄세요)</small></label>
      <div class="exsum" data-x="sum" role="status"></div>
    </div>
    <ol class="exlist" data-x="list"></ol>
  </div>
  <div class="foot"><button type="button" class="ghost" data-x="close">닫기</button><span class="sp"></span>
    <button type="button" data-x="print">${ic('printer')}인쇄 미리보기 · PDF</button>
    <button type="button" class="primary" data-x="hwpx">${ic('file-down')}HWPX로 내보내기</button></div>`;
  document.body.append(dlg);
  q('close').onclick = () => dlg.close();
  q('list').onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const i = +b.closest('li').dataset.i, a = b.dataset.a;
    if (a === 'x') list.splice(i, 1);
    else { const j = a === 'u' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; }
    paint();
  };
  q('print').onclick = preview; q('hwpx').onclick = exportIt;
}
function paint() {
  q('list').innerHTML = list.map((p, i) => `<li data-i="${i}"><b>${i + 1}</b><span class="t">${esc(plain(p))}</span>
    ${p.box ? `<span class="tag">${ic('square-dashed')}박스</span>` : ''}${p.image ? `<span class="tag">${ic('image')}그림</span>` : ''}${p.points ? `<span class="tag">${p.points}점</span>` : ''}
    <button type="button" class="icon-btn ghost sm" data-a="u" aria-label="위로">${ic('arrow-up')}</button><button type="button" class="icon-btn ghost sm" data-a="d" aria-label="아래로">${ic('arrow-down')}</button>
    <button type="button" class="icon-btn ghost sm danger" data-a="x" aria-label="빼기">${ic('x')}</button></li>`).join('') || '<li class="lbl">문항이 없어요. 목록에서 문항을 선택하고 다시 열어 주세요.</li>';
  const sum = list.reduce((s, p) => s + (p.points || 0), 0);
  q('sum').textContent = `${list.length}문항 · 총 ${sum}점` + (list.some(p => !p.points) ? ' (배점 없는 문항 포함)' : '');
  q('print').disabled = q('hwpx').disabled = !list.length; icons();
}
function preview() {
  const o = opt(), body = list.map((p, i) => `<section class="q">${o.src && p.source ? `<div style="font-size:11px;color:#555;margin-bottom:2px">${esc(p.source)}</div>` : ''}<b class="n">${i + 1}.</b> ${probHTML(p, { pts: o.pts })}</section>`).join('');
  const key = o.key ? `<h2 class="k">정답 및 풀이</h2>` + list.map((p, i) => `<p><b>${i + 1}.</b> ${esc(p.answer)}</p>`).join('') : '';
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(o.title)}</title><link rel="stylesheet" href="${KATEX}"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700&display=swap">
<style>@page{size:A4;margin:14mm}body{font:13.5px/1.85 "Noto Serif KR","Batang",serif;text-rendering:geometricPrecision;color:#000}${PCSS}
h1{text-align:center;margin:0;font-size:22px}.s{text-align:center;margin:4px 0 12px}hr{border:0;border-top:2px solid #000;margin:8px 0 14px}
.cols{${o.two ? 'column-count:2;column-gap:12mm;column-rule:1px solid #000' : ''}}.q{break-inside:avoid;margin-bottom:${o.two ? '58mm' : '24mm'}}.n{font-size:15px}
.k{break-before:page}</style><body onload="setTimeout(print,700)"><h1>${esc(o.title)}</h1><div class="s">${esc(o.sub)}</div><hr><div class="cols">${body}</div>${key}`;
  const w = open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
  if (!w) toast('팝업이 막혀 있어요. 이 사이트의 팝업을 허용해 주세요', 'err');
}
async function exportIt() {
  const o = opt(), b = q('hwpx'); b.disabled = true;
  try {
    dl(await buildHwpx(list.map(p => ({ ...p, points: o.pts ? p.points : null })), o.title, { pics: o.pics, cols: o.two ? 2 : 1, src: o.src, pts: o.pts, per: o.per }), `${o.title}_${today()}.hwpx`);
    if (o.key) { await new Promise(r => setTimeout(r, 500)); dl(await buildHwpx(list.map(p => ({ body: `정답 ${p.answer}${p.solution ? '\n' + p.solution : ''}` })), o.title + ' 해설', { cols: o.two ? 2 : 1 }), `${o.title}_해설지_${today()}.hwpx`); }
    toast('한글 파일을 내려받았어요');
  } catch (e) { toast(e.message, 'err'); }
  b.disabled = false;
}
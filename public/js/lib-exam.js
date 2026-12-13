// 자료실 시험지 만들기: 실제 시험지(A4 · 2단) 미리보기를 보면서 순서·배점·여백을 정하고 인쇄(PDF)해요.
import { esc, toast } from './util.js';
import { ic, icons } from './icons.js';
import { paginate, MM } from './paper.js';
let dlg, list = [], html = '', timer = 0, seq = 0;
const q = k => dlg.querySelector(`[data-x=${k}]`);
const opt = () => ({ title: q('title').value.trim() || '수학 문제지', period: q('period').value.trim(), area: q('area').value.trim() || '수학 영역', sub: q('sub').value.trim(), pts: q('pts').checked, gap: +q('gap').value });
const plain = p => String(p.body || '').replace(/\$/g, '').replace(/\s+/g, ' ').slice(0, 40);

export function openLibExam(items) {
  list = [...items]; if (!dlg) build(); side(); draw(); dlg.showModal();
}
function build() {
  dlg = document.createElement('dialog'); dlg.className = 'exam'; dlg.setAttribute('aria-label', '시험지 만들기');
  dlg.innerHTML = `<aside class="ex-side"><h2>${ic('file-pen')}시험지 만들기</h2>
    <label>제목<input data-x="title" value="2028학년도 수학 문제지"></label>
    <div class="row2"><label>교시<input data-x="period" value="제 2 교시"></label><label>영역<input data-x="area" value="수학 영역"></label></div>
    <label>하단 문구<input data-x="sub" placeholder="학교 · 학년 · 날짜"></label>
    <div class="row2"><label>풀이 여백<select data-x="gap"><option value="6">좁게</option><option value="22" selected>보통</option><option value="48">넓게</option></select></label>
    <label class="agree"><input type="checkbox" data-x="pts" checked> 배점 표시</label></div>
    <div class="exsum" data-x="sum" role="status"></div><ol class="exlist" data-x="list"></ol>
    <div class="foot"><button type="button" class="ghost" data-x="close">닫기</button><span class="sp"></span><button type="button" class="primary" data-x="print">${ic('printer')}인쇄 · PDF</button></div></aside>
    <div class="ex-view" data-x="view"><div class="ex-pages" data-x="pages"></div></div>`;
  document.body.append(dlg);
  q('close').onclick = () => dlg.close(); q('print').onclick = print;
  dlg.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 150); });
  q('list').onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const i = +b.closest('li').dataset.i, a = b.dataset.a;
    if (a === 'x') list.splice(i, 1); else { const j = a === 'u' ? i - 1 : i + 1; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; }
    side(); draw();
  };
  addEventListener('resize', () => dlg.open && fit());
}
function side() {
  q('list').innerHTML = list.map((p, i) => `<li data-i="${i}"><b>${i + 1}</b><span class="t">${esc(plain(p))}</span>
    <button type="button" class="icon-btn ghost sm" data-a="u" aria-label="위로">${ic('arrow-up')}</button><button type="button" class="icon-btn ghost sm" data-a="d" aria-label="아래로">${ic('arrow-down')}</button>
    <button type="button" class="icon-btn ghost sm danger" data-a="x" aria-label="빼기">${ic('x')}</button></li>`).join('') || '<li class="lbl">문항이 없어요</li>';
  const s = list.reduce((a, p) => a + (p.points || 0), 0); q('sum').textContent = `${list.length}문항 · 총 ${s}점`; q('print').disabled = !list.length; icons();
}
function fit() { // zoom 대신 transform: scale — 줄바꿈이 100%일 때와 똑같이 유지되고 글자가 매끈하게 줄어요
  const v = q('view'), p = q('pages'), z = Math.min(1, (v.clientWidth - 32) / (210 * MM));
  Object.assign(p.style, { zoom: '', width: 210 * MM + 'px', margin: '0 auto', transformOrigin: 'top center', transform: z < 1 ? `scale(${z})` : '' });
  p.style.marginBottom = z < 1 ? -(p.offsetHeight * (1 - z)) + 'px' : '';
}
async function draw() {
  const my = ++seq; q('pages').classList.add('busy');
  const h = list.length ? await paginate(list, opt()) : '<p class="lbl">문항이 없어요</p>';
  if (my !== seq) return; html = h; q('pages').innerHTML = h; q('pages').classList.remove('busy'); fit();
}
function print() {
  const o = opt(), css = new URL('css/library.css', location.href).href;
  const w = open('', '_blank'); if (!w) return toast('팝업이 막혀 있어요. 이 사이트의 팝업을 허용해 주세요', 'err');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(o.title)}</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700&display=swap"><link rel="stylesheet" href="${css}">
<style>@page{size:A4;margin:0}body{margin:0;background:#fff}.pp-page{margin:0!important;box-shadow:none!important;break-after:page}</style><body class="pp-print">${html}<script>onload=()=>setTimeout(print,800)<\/script>`);
  w.document.close();
}
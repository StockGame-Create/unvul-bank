// 그림 자르기 창 (공용). 원본 사진·PDF 쪽·캡처에서 그림 부분만 오려 와요.
//  · 기본은 사람이 직접 드래그해요. (가장 정확해요)
//  · ai 옵션을 켜면 "AI 위치 추천" 버튼이 생겨요. AI는 네모 칸의 위치만 추천하고, 어긋나면 다시 드래그하면 돼요.
//   const url = await openCrop({ pages: [dataURL, …], ai: false });  // 취소하면 null
import { api, toast } from './util.js';
import { ic, icons } from './icons.js';

// 이미지 파일 → JPEG dataURL (긴 변 max px로 줄여요. 투명 배경은 흰색으로 채워요)
export async function imgToDataURL(file, max = 2200) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) });
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .88);
}
// 원본 이미지에서 [x0,y0,x1,y1](0~1 비율) 영역만 오려 내요
export async function cropRect(url, [x0, y0, x1, y1]) {
  const bm = await createImageBitmap(await (await fetch(url)).blob()), sw = (x1 - x0) * bm.width, sh = (y1 - y0) * bm.height, k = Math.min(1, 900 / sw);
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(sw * k)), height: Math.max(1, Math.round(sh * k)) });
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, x0 * bm.width, y0 * bm.height, sw, sh, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .9);
}

let dlg = null, S = null;
const clamp = v => Math.min(1, Math.max(0, v));
const g = k => dlg.querySelector(`[data-c="${k}"]`);

function finish(v) { if (!S || S.done) return; const r = S.res; S.done = true; S = null; r(v); }
function draw() {
  const rect = g('rect'); if (!S?.r) { rect.hidden = true; return; }
  const [x0, y0, x1, y1] = S.r;
  Object.assign(rect.style, { left: x0 * 100 + '%', top: y0 * 100 + '%', width: (x1 - x0) * 100 + '%', height: (y1 - y0) * 100 + '%' }); rect.hidden = false;
}
const valid = () => !!(S?.r && S.r[2] - S.r[0] > .01 && S.r[3] - S.r[1] > .01);
function page() {
  g('img').src = S.pages[S.pg]; g('pos').textContent = `${S.pg + 1} / ${S.pages.length} 쪽`; S.r = null; draw();
  g('ok').disabled = true; g('prev').disabled = S.pg <= 0; g('next').disabled = S.pg >= S.pages.length - 1;
  g('nav').classList.toggle('one', S.pages.length < 2);
}
function build() {
  dlg = document.createElement('dialog'); dlg.className = 'cr'; dlg.setAttribute('aria-label', '그림 자르기');
  dlg.innerHTML = `<h2>${ic('crop')}그림 자르기 <small>그림 부분만 드래그해서 고르세요</small></h2>
    <div class="cr-nav" data-c="nav"><button type="button" class="sm ghost" data-c="prev" aria-label="이전 쪽">${ic('chevron-left')}</button><span class="lbl" data-c="pos"></span><button type="button" class="sm ghost" data-c="next" aria-label="다음 쪽">${ic('chevron-right')}</button>
      <span class="sp"></span><button type="button" class="sm ghost" data-c="ai" hidden title="그림이 있을 만한 위치를 AI가 추천해요. 틀릴 수 있어요">${ic('sparkles')}AI 위치 추천 <small>(참고용)</small></button></div>
    <div class="cr-box"><div class="cr-stage" data-c="stage"><img data-c="img" alt="원본" draggable="false"><div class="cr-rect" data-c="rect" hidden></div></div></div>
    <div class="cr-f"><span class="lbl" data-c="hint">그림·그래프만 감싸 주세요. 표나 글은 빼는 게 좋아요.</span><span class="sp"></span><button type="button" class="ghost" data-c="no">취소</button><button type="button" class="primary" data-c="ok" disabled>${ic('check')}이 영역 쓰기</button></div>`;
  document.body.append(dlg);
  const img = g('img'), stage = g('stage'); let a = null;
  const pt = e => { const b = img.getBoundingClientRect(); return [clamp((e.clientX - b.left) / b.width), clamp((e.clientY - b.top) / b.height)]; };
  stage.onpointerdown = e => { if (!S) return; e.preventDefault(); a = pt(e); S.r = [...a, ...a]; stage.setPointerCapture(e.pointerId); draw(); };
  stage.onpointermove = e => { if (!a || !S) return; const p = pt(e); S.r = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[0], p[0]), Math.max(a[1], p[1])]; draw(); };
  stage.onpointerup = () => { a = null; g('ok').disabled = !valid(); };
  g('prev').onclick = () => { S.pg--; page(); }; g('next').onclick = () => { S.pg++; page(); };
  g('no').onclick = () => dlg.close();
  dlg.addEventListener('close', () => finish(null));
  g('ok').onclick = async () => {
    if (!valid()) return; const s = S;
    try { const url = await cropRect(s.pages[s.pg], s.r); finish(url); dlg.close(); } catch { toast('자르지 못했어요', 'err'); }
  };
  g('ai').onclick = async () => {
    if (!S) return; const s = S, b = g('ai'); b.disabled = true;
    try {
      const d = await api('/api/ai/figure', { method: 'POST', body: { data: s.pages[s.pg].split(',')[1] } });
      if (S !== s) return;
      if (!d.box) return toast('AI가 그림을 찾지 못했어요. 직접 드래그해 주세요', 'info');
      const [y0, x0, y1, x1] = d.box.map(v => v / 1000), m = .015; // 모델이 빡빡하게 잡는 경우가 많아 살짝 여유를 줘요
      s.r = [clamp(x0 - m), clamp(y0 - m), clamp(x1 + m), clamp(y1 + m)]; draw(); g('ok').disabled = !valid();
      toast('AI가 위치를 추천했어요. 어긋나면 직접 다시 드래그하세요', 'info');
    } catch (e) { toast(e.message || 'AI 추천을 받지 못했어요. 직접 드래그해 주세요', 'err'); }
    finally { b.disabled = false; }
  };
}
export function openCrop({ pages, ai = false } = {}) {
  if (!pages?.length) { toast('자를 원본이 없어요', 'err'); return Promise.resolve(null); }
  if (!dlg) build();
  return new Promise(res => { S = { pages, pg: 0, r: null, res, done: false }; g('ai').hidden = !ai; page(); icons(); dlg.showModal(); });
}

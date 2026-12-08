// 화면 모드(라이트/다크) 전환 · 로고 옆 해/달 스위치 · 로그아웃 옆 구글 프로필 사진.
// 모든 html의 <head> 맨 위에서 불러와요 (깜빡임 없이 저장된 모드를 먼저 적용).
(() => {
  const KEY = 'ub_theme', root = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch { return null; } };
  const apply = t => {
    root.dataset.theme = t; root.style.colorScheme = t;
    document.querySelectorAll('.th-tg').forEach(b => { b.dataset.mode = t; b.setAttribute('aria-checked', String(t === 'dark')); b.title = t === 'dark' ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'; });
  };
  apply(saved() || (mq.matches ? 'dark' : 'light')); // 저장한 선택이 없으면 기기 설정을 따라요
  mq.addEventListener?.('change', () => { if (!saved()) apply(mq.matches ? 'dark' : 'light'); });

  const CSS = `.brandrow{display:flex;align-items:center;gap:12px;min-width:0}
header.bar .brandrow{padding:4px 6px 18px;gap:8px}header.bar .brandrow .brand{padding:0;white-space:nowrap}.brandrow .brand,.brandrow .logo{white-space:nowrap}
.th-tg{position:relative;display:inline-flex;align-items:center;justify-content:flex-start;width:62px;height:30px;padding:2px;gap:0;border-radius:99px;border:1px solid var(--edge,var(--line,rgba(128,128,160,.4)));background:var(--sel,rgba(128,128,255,.12));cursor:pointer;flex:none}
.th-thumb{position:absolute;top:2px;left:4px;width:24px;height:24px;border-radius:50%;background:linear-gradient(135deg,#ffd166,#ff9f43);transition:transform .22s,background .22s}
.th-tg[data-mode=dark] .th-thumb{transform:translateX(28px);background:linear-gradient(135deg,#8b6bff,#3de8ff)}
.th-i{position:relative;z-index:1;display:grid;place-items:center;width:28px;height:24px;color:var(--mute,#8890c0);transition:color .2s}
.th-i svg{width:15px;height:15px;display:block}
.th-tg[data-mode=light] .th-i.s,.th-tg[data-mode=dark] .th-i.m{color:#0c1033}
.me-row{display:flex;align-items:center;gap:8px}
header.bar .bar-r .me-row button{width:auto;flex:1}
.me-av{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;overflow:hidden;flex:none;background:var(--sel,rgba(139,107,255,.2));color:var(--accent,#8b6bff);font-weight:800;font-size:15px;border:1px solid var(--edge,var(--line,rgba(128,128,160,.4)))}
.me-av img{width:100%;height:100%;object-fit:cover;display:block}
.me-card{display:none;align-items:center;gap:12px;padding:12px;border-radius:16px;background:var(--sel,rgba(128,128,255,.12));border:1px solid var(--edge,var(--line,rgba(128,128,160,.3)))}
.me-av.big{width:56px;height:56px;font-size:22px}
.me-info{min-width:0;display:grid;gap:1px;text-align:left}
.me-info b{font-size:15px;line-height:1.3;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;color:var(--ink,inherit)}
.me-info span{font-size:12px;color:var(--mute,#8890c0);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.me-info em{font-style:normal;font-size:11px;font-weight:700;color:var(--accent,#8b6bff)}
@media(min-width:861px){header.bar .me-card{display:flex}header.bar .me-row .me-av{display:none}header.bar .bar-r #who{display:none}}
@media(max-width:860px){header.bar .brandrow{padding:0}}`;
  const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const SUN = `<svg ${S}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-14.93 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
  const MOON = `<svg ${S}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;

  function mountToggle() {
    const brand = document.querySelector('header.bar .brand, .nav > .logo');
    if (!brand || document.querySelector('.th-tg')) return;
    const row = document.createElement('div'); row.className = 'brandrow'; brand.before(row); row.append(brand);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'th-tg'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', '화면 모드 (라이트 / 다크)');
    b.innerHTML = `<span class="th-thumb"></span><span class="th-i s">${SUN}</span><span class="th-i m">${MOON}</span>`;
    b.onclick = () => { const t = root.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem(KEY, t); } catch {} apply(t); };
    row.append(b); apply(root.dataset.theme);
  }
  const ROLE = { admin: '관리자', teacher: '선생님', student: '학생' };
  async function mountMe() { // 로그인한 구글 계정: 사이드바에는 큰 프로필 카드, 좁은 화면·첫 화면에는 작은 동그라미
    let me; try { const r = await fetch('/api/me'); if (!r.ok) return; me = await r.json(); } catch { return; }
    const host = document.querySelector('.bar-r, .nav .r'); if (!host || host.querySelector('.me-av')) return;
    const avatar = () => {
      const av = document.createElement('span'); av.className = 'me-av'; av.title = [me.name, me.email].filter(Boolean).join(' · ');
      const letter = () => { av.textContent = (me.name || me.email || '?').trim()[0]?.toUpperCase() || '?'; };
      if (/^https:\/\//.test(me.picture || '')) {
        const im = document.createElement('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = me.picture; im.onerror = () => { im.remove(); letter(); }; av.append(im);
      } else letter();
      return av;
    };
    const av = avatar(), out = host.querySelector('#btnOut');
    if (out) { const row = document.createElement('div'); row.className = 'me-row'; out.before(row); row.append(out, av); } else host.append(av);
    if (host.matches('.bar-r')) { // 사이드바용 큰 프로필 카드
      const big = avatar(); big.classList.add('big');
      const info = document.createElement('div'); info.className = 'me-info';
      const n = document.createElement('b'), e = document.createElement('span'), r = document.createElement('em');
      n.textContent = me.name || me.email || ''; e.textContent = me.email || ''; r.textContent = me.super ? '최고 관리자' : ROLE[me.role] || '';
      info.append(n, e, r);
      const card = document.createElement('div'); card.className = 'me-card'; card.append(big, info);
      const who = host.querySelector('#who'); who ? who.before(card) : host.prepend(card);
    }
  }
  const init = () => { document.head.append(Object.assign(document.createElement('style'), { textContent: CSS })); mountToggle(); mountMe(); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();

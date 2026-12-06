// 아이콘은 모두 Lucide 라이브러리를 써요. (이모지·유니코드 기호 대신)
// HTML에 <i data-lucide="이름"></i> 을 쓰고, 화면을 새로 그린 뒤에는 icons()를 불러 주세요.
// 이름 찾기: https://lucide.dev/icons  (이 앱은 lucide@1.71.0 기준)
export const ic = (name, cls = '') => `<i data-lucide="${name}"${cls ? ` class="${cls}"` : ''}></i>`;
export const icons = () => globalThis.lucide?.createIcons({ attrs: { 'stroke-width': 1.8 } });

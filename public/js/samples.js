// 2028학년도 수능 예시문항(한국교육과정평가원) 중 직접 풀어 정답을 확인한 문항 + 조건 박스 예시.
// 18번은 정답·풀이를 비워 둔 "보완 필요" 예시예요 (조건 박스 표시용).
const R = String.raw, SRC = '2028학년도 수능 예시문항', mk = (n, o) => ({ id: 'sample-q' + n, year: 2028, source: SRC, topic: '', type: '객관식', ...o });
const n5 = a => a.map(String);
export const SAMPLES = [
  mk(1, { subject: '대수', unit: '지수함수와 로그함수', topic: '지수와 로그', difficulty: '하', points: 2, body: R`$\left(3^{\frac{3}{2}}\times\sqrt{3}\right)^{\frac{1}{2}}$ 의 값은?`, box: '', choices: n5([1, 2, 3, 4, 5]), answer: '③', solution: R`$3^{\frac{3}{2}}\times 3^{\frac{1}{2}}=3^{2}$ 이므로 $(3^{2})^{\frac{1}{2}}=3$` }),
  mk(2, { subject: '미적분Ⅰ', unit: '함수의 극한과 연속', topic: '함수의 연속', difficulty: '하', points: 2, body: R`실수 전체의 집합에서 연속인 함수 $f(x)$가
$\lim_{x\to 1}\left(f(x)+5\right)=2f(1)$
을 만족시킬 때, $f(1)$의 값은?`, box: '', choices: n5([1, 2, 3, 4, 5]), answer: '⑤', solution: R`연속이므로 $f(1)+5=2f(1)$ 에서 $f(1)=5$` }),
  mk(3, { subject: '확률과 통계', unit: '경우의 수', topic: '순열과 조합', difficulty: '하', points: 2, body: '숫자 $1, 2, 3, 4, 5$ 중에서 중복을 허락하여 $4$개를 택해 일렬로 나열하여 만들 수 있는 네 자리의 자연수 중 짝수의 개수는?', box: '', choices: n5([150, 200, 250, 300, 350]), answer: '③', solution: R`일의 자리는 $2, 4$ 의 $2$가지, 나머지 세 자리는 $5^{3}$가지이므로 $2\times 125=250$` }),
  mk(4, { subject: '대수', unit: '수열', topic: '등차수열과 등비수열', difficulty: '중', points: 3, body: R`모든 항이 양수인 등비수열 $\{a_n\}$에 대하여
$a_4=4a_2,\quad a_1+a_2=12$
일 때, $a_5$의 값은?`, box: '', choices: n5([48, 52, 56, 60, 64]), answer: '⑤', solution: R`공비 $r$ 에서 $r^{2}=4$, $r=2$. $a_1(1+2)=12$ 이므로 $a_1=4$ 이고 $a_5=4\cdot 2^{4}=64$` }),
  mk(5, { subject: '미적분Ⅰ', unit: '미분', topic: '도함수', difficulty: '하', points: 3, body: R`함수 $f(x)=(x^{2}-1)(2x+5)$에 대하여 $f'(-1)$의 값은?`, box: '', choices: n5([-6, -7, -8, -9, -10]).map(s => `$${s}$`), answer: '①', solution: R`$f'(x)=2x(2x+5)+2(x^{2}-1)$ 이므로 $f'(-1)=-6$` }),
  mk(7, { subject: '대수', unit: '삼각함수', topic: '삼각함수', difficulty: '하', points: 3, body: R`반지름의 길이가 $8$이고 중심각의 크기가 $\frac{3}{4}\pi$인 부채꼴의 넓이는?`, box: '', choices: [15, 18, 21, 24, 27].map(v => `$${v}\\pi$`), answer: '④', solution: R`$\frac{1}{2}\cdot 8^{2}\cdot\frac{3}{4}\pi=24\pi$` }),
  mk(8, { subject: '미적분Ⅰ', unit: '적분', topic: '정적분', difficulty: '중', points: 3, body: R`다항함수 $f(x)$가 모든 실수 $x$에 대하여
$xf(x)+6=(x^{3}+2)(x+3)$
을 만족시킬 때, $\int_{0}^{2} f(x)dx$의 값은?`, box: '', choices: n5([12, 16, 20, 24, 28]), answer: '②', solution: R`우변은 $x^{4}+3x^{3}+2x+6$ 이므로 $f(x)=x^{3}+3x^{2}+2$. $\left[\frac{x^{4}}{4}+x^{3}+2x\right]_{0}^{2}=4+8+4=16$` }),
  mk(18, { subject: '미적분Ⅰ', unit: '함수의 극한과 연속', topic: '함수의 극한', difficulty: '상', points: 4, body: R`최고차항의 계수가 $1$인 삼차함수 $f(x)$와 최고차항의 계수가 $1$인 이차함수 $g(x)$가 다음 조건을 만족시킬 때, $f(3)+g(8)$의 값은?`,
    box: R`(가) 두 곡선 $y=f(x)$와 $y=g(x)$는 모두
직선 $y=x$ 위의 서로 다른 두 점 A, B를 지난다.
(나) $\lim_{x\to 0}\frac{(f(x)-x)(g(x)-x)}{x^{3}}$ 의 값과
$\lim_{x\to 0}\frac{(f(x)+x)(g(x)+x)}{x^{3}}$ 의 값이 존재한다.`, choices: n5([64, 68, 72, 76, 80]), answer: '', solution: '' }),
  mk(22, { subject: '대수', unit: '지수함수와 로그함수', topic: '지수와 로그', difficulty: '하', points: 3, type: '단답형', body: R`$\log_{(7-a)}(2a-3)$이 정의되도록 하는 모든 자연수 $a$의 값의 합을 구하시오.`, box: '', choices: [], answer: '14', solution: R`$7-a>0,\ 7-a\ne 1,\ 2a-3>0$ 에서 $\frac{3}{2}<a<7,\ a\ne 6$. 자연수 $a=2,3,4,5$ 의 합은 $14$` }),
  mk(23, { subject: '미적분Ⅰ', unit: '미분', topic: '도함수', difficulty: '하', points: 3, type: '단답형', body: R`다항함수 $f(x)$에 대하여 $f'(x)=3x^{2}-4$이고 $f(2)=5$일 때, $f(4)$의 값을 구하시오.`, box: '', choices: [], answer: '53', solution: R`$f(x)=x^{3}-4x+C$, $f(2)=C=5$ 이므로 $f(4)=64-16+5=53$` }),
];

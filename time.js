// 이야기 속 시간 계산. 모델 호출 없이 원문만 읽는다.
const NATIVE = { 한: 1, 두: 2, 세: 3, 석: 3, 네: 4, 넉: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 몇: 3 };
const SINO = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const WORDS = { 반나절: 0.5, 한나절: 0.5, 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 이레: 7, 일주일: 7, 여드레: 8, 아흐레: 9, 열흘: 10, 보름: 15, 며칠: 3 };
const UNITS = { 시간: 1 / 24, 일: 1, 주: 7, 주일: 7, 달: 30, 개월: 30, 해: 365, 년: 365 };
const ENGLISH = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, few: 3, several: 3, hour: 1 / 24, day: 1, week: 7, month: 30, year: 365 };
const AFTER = '\\s*(?:뒤|후(?![가-힣]*[추회보배원식드])|(?:이|가)?\\s*(?:더|넘게)?\\s*(?:지나|지난|지났|흘러|흘렀|흐른|흐르))';
const COUNT = new RegExp('(?:(\\d+(?:\\.\\d+)?)|(?<![가-힣])(다섯|여섯|일곱|여덟|아홉|[한두세석네넉열몇]|[일이삼사오육칠팔구십]+))\\s*(시간|주일|주|개월|달|년|일|해)' + AFTER, 'g');
const SPAN = new RegExp('(?<![가-힣])(' + Object.keys(WORDS).join('|') + ')' + AFTER, 'g');
const NEXT = /(?<![가-힣])(다음\s*날|이튿날|이듬해|다음\s*해)/g;
const NEXT_HEAD = /(?<![가-힣])(다음\s*(?:주|달))(?=\s*[,\])*\n]|\s*$)/g;
const VAGUE = /타임\s*스킵|time\s*skip|(?:시간|세월|계절)이\s*(?:많이|한참|꽤)?\s*(?:지나|지났|흘러|흘렀)|한참\s*(?:뒤|후)/gi;
const EN = /\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|(?:a )?few|several)\s+(hour|day|week|month|year)s?\s+(?:later|passed|went by)\b|\b(?:the )?next (day|morning)\b/gi;
const DEFINITE = /^\s*(?:[,，\])}】」*~…—\-:]|\n|$)/;
const PLANNED = /^(?:로|가|까지|면)|예정|계획|할\s*(?:거|것|게|래|까)|[하보나]자(?![가-힣])|겠|까지|안에|이내|다고|라고|기로|면(?:\s|,|$)|있(?:다|어|지|을|잖)/;

function amount(digits, word) {
  if (digits) return Number(digits);
  if (NATIVE[word]) return NATIVE[word];
  let total = 0, ones = 0;
  for (const c of word) {
    if (c === '십') { total += (ones || 1) * 10; ones = 0; } else ones = SINO[c];
  }
  return total + ones;
}

// 대사 안의 "세 달 뒤에 보자"는 장면 전환이 아니므로 따옴표 안은 읽지 않는다.
const narration = text => String(text || '')
  .replace(/```[\s\S]*?```|<[^>\n]+>/g, ' ')
  .replace(/"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』/g, ' ');

/** 문장에서 가장 큰 시간 점프를 찾는다. 없으면 null. */
const future = /(?:예정|계획|약속|기로\s*(?:했|한|하|해)|[가-힣]자(?:고|며|는|던)|[가-힣](?:겠다|겠다고|겠지|거라고|거야|거예요|생각이다)|(?:될|할|갈|올|볼|줄|날|릴|날아갈)\s*(?:것|거|게|래|까)|[가-힣](?:다고|라고)\s*(?:했|하|해|말|전|들|알))/;
function plannedTail(m, text) {
  if (/흘|지나|지난|지났/.test(m[0])) return false;
  const part = text.slice(m.index + m[0].length).split(/[.!?。！？\n]/)[0].slice(0, 64);
  const clause = part.replace(/^[,\s，*…:]+/,'').split(/[,，]|(?:했다|왔다|갔다|도착했다|돌아왔다)(?:\s|$)/)[0];
  return future.test(clause);
}
export function skipBlocked(raw) {
  if (/"[^"\n]*(?:뒤|후|다음 날|내일)|“[^”\n]*(?:뒤|후|다음 날|내일)|「[^」\n]*(?:뒤|후|다음 날|내일)/.test(raw)) return true;
  const text = narration(raw);
  for (const pattern of [COUNT, SPAN, NEXT, NEXT_HEAD]) {
    for (const m of text.matchAll(pattern)) if (plannedTail(m,text)) return true;
  }
  return !findSkip(raw) && (!!findSkip(String(raw).replace(/["“”「」『』]/g,'')) ||
    /(?:뒤|후|다음\s*날|내일|다음\s*주)/.test(text) && future.test(text));
}
export function findSkip(raw) {
  const text = narration(raw);
  let best = null;
  const consider = (m, days, checked = true) => {
    const tail = text.slice(m.index + m[0].length).split(/[.!?\n]/)[0].slice(0, 40);
    const head = text.slice(Math.max(0, m.index - 6), m.index);
    if (plannedTail(m, text)) return;
    if (checked && !DEFINITE.test(text.slice(m.index + m[0].length)) && PLANNED.test(tail)) return;
    if (/지\s*(?:약|벌써|어느덧)?\s*$/.test(head)) return; // "결혼한 지 3년이 지났다"
    if (!best || days > best.days) best = { days, text: m[0].trim() };
  };
  for (const m of text.matchAll(COUNT)) consider(m, amount(m[1], m[2]) * UNITS[m[3]]);
  for (const m of text.matchAll(SPAN)) consider(m, WORDS[m[1]]);
  for (const m of text.matchAll(NEXT)) consider(m, /해/.test(m[1]) ? 365 : 1);
  for (const m of text.matchAll(NEXT_HEAD)) consider(m, /주/.test(m[1]) ? 7 : 30, false);
  for (const m of text.matchAll(VAGUE)) consider(m, 1);
  for (const m of text.matchAll(EN)) consider(m, m[3] ? 1 : (Number(m[1]) || ENGLISH[m[1].toLowerCase().replace('a few', 'few')]) * ENGLISH[m[2].toLowerCase()], false);
  return best;
}

/** 상태창처럼 줄 머리에 적힌 날짜만 읽는다. 본문 속 생년월일 등은 무시한다. */
export function findDate(raw) {
  for (const line of String(raw || '').replace(/<[^>\n]+>/g, ' ').split('\n').slice(0, 60)) {
    if (line.length > 120) continue;
    const m = line.match(/^[^가-힣A-Za-z0-9"“]*(?:(?:현재\s*)?(?:날짜|일시|시간|date|time)[^가-힣A-Za-z0-9]*)?(?:(\d{4})\s*[년.\/-]\s*)?(\d{1,2})\s*[월.\/-]\s*(\d{1,2})(?:\s*일|(?![\d]))/i);
    if (!m || (!m[1] && !/월/.test(m[0]))) continue;
    const [y, mo, d] = [m[1] ? +m[1] : null, +m[2], +m[3]];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return { y, mo, d };
  }
  return null;
}

const cache = new WeakMap();
function read(m) {
  const hit = cache.get(m);
  if (hit && hit.mes === m.mes) return hit;
  const value = { mes: m.mes, skip: findSkip(m.mes), date: findDate(m.mes) };
  cache.set(m, value);
  return value;
}

/**
 * 메시지별 누적 경과일. skips는 원문 감지값 → 일수로, 사용자가 고친 값이 감지 결과보다 우선한다.
 */
export function timeline(chat, skips = {}, stampOf = () => '') {
  const at = new Float64Array(chat.length), events = [];
  let now = 0, boundary = -1, last = null, year = 2001;
  chat.forEach((m, i) => {
    if (m.mes && !(m.is_system && m.extra?.type && !m.extra?.asIsHidden)) {
      const { skip, date } = read(m);
      let days = skip?.days || 0, text = skip?.text || '';
      if (date) {
        let value = Date.UTC(date.y ?? year, date.mo - 1, date.d) / 864e5;
        if (last !== null && !date.y && value < last - 180) value = Date.UTC(year + 1, date.mo - 1, date.d) / 864e5;
        const diff = last === null ? 0 : value - last;
        if (diff > 0 && diff <= 36500) { days = diff; text = '날짜 표기 변경'; }
        if (last === null || diff > 0) { last = value; year = new Date(value * 864e5).getUTCFullYear(); }
      }
      const fixed = skips[stampOf(m)];
      if (fixed !== undefined || days) {
        const auto = days;
        if (fixed !== undefined) days = fixed;
        events.push({ i, days, auto, text: text || (fixed !== undefined ? '직접 지정' : ''), fixed: fixed !== undefined });
        if (days > 0) boundary = i;
      }
      now += days;
    }
    at[i] = now;
  });
  return { at, now, boundary, events };
}

export function describeDays(days) {
  if (days < 1) return Math.max(1, Math.round(days * 24)) + '시간';
  if (days < 60) return Math.round(days) + '일';
  if (days < 730) return '약 ' + Math.round(days / 30) + '달';
  return '약 ' + Math.round(days / 365) + '년';
}

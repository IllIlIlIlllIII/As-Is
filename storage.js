/**
 * SillyTavern의 saveChat은 서버 저장이 실패해도 예외를 던지지 않는다.
 * 저장이 끝날 때까지 저장 요청의 응답만 지켜보고, 성공을 확인하지 못하면 실패로 본다.
 */
export async function persist(x) {
  const original = globalThis.fetch; let ok = null, active = true;
  const watch = async function (...args) {
    const url = String(args[0]?.url ?? args[0]);
    if (!active || !/\/api\/chats\/(?:group\/)?save\b/.test(url)) return original.apply(this, args);
    try { const r = await original.apply(this, args); ok = r.ok; return r; } catch (e) { ok = false; throw e; }
  };
  globalThis.fetch = watch;
  try { if (await x.saveChat() === false) ok = false; }
  finally { active = false; if (globalThis.fetch === watch) globalThis.fetch = original; }
  if (!ok) throw Error(ok === null ? '저장 요청을 확인하지 못했어요 · 변경을 되돌렸습니다' : '채팅 저장 실패 · 변경을 되돌렸습니다');
}

// 임베딩 검색. SillyTavern 서버의 벡터 저장소를 쓰므로 API 키는 이 확장을 거치지 않는다.
import { hashText, lineOf } from './core.js?v=0803';

const synced = new Map(), found = new Map();
const LOCAL_ONLY = ['webllm', 'koboldcpp'];

export function embedSource(x) {
  const v = x.extensionSettings.vectors || {}, source = v.source || 'transformers';
  if (LOCAL_ONLY.includes(source)) throw Error('벡터 저장소의 ' + source + ' 소스는 지원하지 않습니다');
  const models = { palm: 'google_model', vertexai: 'google_model' }, body = { source };
  const model = v[models[source] || source + '_model'];
  if (model) body.model = model;
  const urls = x.textCompletionSettings?.server_urls || {}, oai = x.chatCompletionSettings || {};
  if (['ollama', 'llamacpp', 'vllm'].includes(source)) body.apiUrl = v.use_alt_endpoint ? v.alt_endpoint_url : urls[source];
  if (source === 'ollama') body.keep = !!v.ollama_keep;
  if (source === 'palm') body.api = 'makersuite';
  if (source === 'vertexai') Object.assign(body, { api: 'vertexai', vertexai_auth_mode: oai.vertexai_auth_mode, vertexai_region: oai.vertexai_region, vertexai_express_project_id: oai.vertexai_express_project_id });
  if (source === 'siliconflow') body.siliconflow_endpoint = oai.siliconflow_endpoint;
  if (source === 'workers_ai') body.workers_ai_account_id = oai.workers_ai_account_id;
  if (source === 'extras') Object.assign(body, { extrasUrl: x.extensionSettings.apiUrl, extrasKey: x.extensionSettings.apiKey });
  return body;
}
async function call(x, route, body, ms) {
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), ms);
  try {
    const r = await fetch('/api/vector/' + route, { method: 'POST', headers: x.getRequestHeaders(), body: JSON.stringify(body), signal: abort.signal });
    if (!r.ok) throw Error('임베딩 ' + route + ' 실패 (' + r.status + ')');
    return route === 'list' || route === 'query' ? await r.json() : null;
  } catch (e) {
    throw e.name === 'AbortError' ? Error('임베딩 응답 시간 초과') : e;
  } finally { clearTimeout(timer); }
}
const collection = chatId => 'asis_next_' + hashText(chatId);
const textOf = f => lineOf(f) + (f.links.length ? ' (' + f.links.join(', ') + ')' : '');
const slotKey = (x, chatId) => JSON.stringify([collection(chatId), embedSource(x)]);

/** 기억과 색인의 차이만 보낸다. 새로 임베딩한 문장 수를 돌려준다. */
export async function syncIndex(x, chatId, facts, onCost) {
  const base = { ...embedSource(x), collectionId: collection(chatId) }, key = slotKey(x, chatId);
  const want = new Map(facts.map(f => { const t = textOf(f); return [hashText(t), t]; }));
  const have = synced.get(key) || new Set(await call(x, 'list', base, 15000));
  const add = [...want].filter(([h]) => !have.has(h)), gone = [...have].filter(h => !want.has(h));
  for (let i = 0; i < add.length; i += 50) {
    const items = add.slice(i, i + 50).map(([hash, text]) => ({ hash, text, index: 0 }));
    await call(x, 'insert', { ...base, items }, 60000);
    items.forEach(t => have.add(t.hash));
    onCost?.(items.map(t => t.text).join('\n'));
  }
  if (gone.length) { await call(x, 'delete', { ...base, hashes: gone }, 15000); gone.forEach(h => have.delete(h)); }
  synced.set(key, have);
  if (add.length || gone.length) found.clear();
  return add.length;
}
/** 의미가 비슷한 기억의 항목명. 색인이 준비되지 않았거나 실패하면 예외를 던지고, 호출한 쪽은 이름 검색만 쓴다. */
export async function searchIndex(x, chatId, facts, scene, threshold, onCost) {
  const key = slotKey(x, chatId);
  if (!synced.has(key)) throw Error('임베딩 색인 준비 중');
  const query = scene.slice(-1500).trim();
  if (!query || !facts.length) return new Set();
  const id = key + threshold + query;
  if (!found.has(id)) {
    const r = await call(x, 'query', { ...embedSource(x), collectionId: collection(chatId), searchText: query, topK: 8, threshold }, 5000);
    if (found.size > 30) found.clear();
    // 서버의 hashes에는 기준 미달 결과도 섞여 있어 metadata만 쓴다.
    found.set(id, new Set((r.metadata || []).map(m => Number(m.hash))));
    onCost?.(query);
  }
  const hashes = found.get(id);
  return new Set(facts.filter(f => hashes.has(hashText(textOf(f)))).map(f => f.key));
}
export async function dropIndex(x, chatId) {
  await call(x, 'purge', { collectionId: collection(chatId) }, 15000);
  synced.clear(); found.clear();
}

/**
 * AI 唯一入口：模型预设、提示词、请求拼装、代理调用与文字流解析。
 * 其他模块不得直接请求任何模型。
 */
import { getSecret, getSetting, setSetting } from './storage.js'

export const SERVICES = [
  { id:'glm', name:'GLM', defaultModel:'glm-4.7-flash', defaultThinkingOff:true },
  { id:'gemini', name:'Gemini', defaultModel:'gemini-3.5-flash-lite', defaultThinkingOff:true },
  { id:'deepseek', name:'DeepSeek', defaultModel:'deepseek-flash', defaultThinkingOff:true },
  { id:'doubao', name:'豆包', defaultModel:'doubao-seed-2-0-lite-260428', defaultThinkingOff:true },
]
export const ACCESS_TOKEN_SECRET = 'accessToken'
export const keySecretName = (id) => `key.${id}`
const DEFAULT_SERVICE_SETTING = 'defaultService'
const PROXY_PATH = import.meta.env.VITE_PROXY_URL || '/api/chat'
const STREAM_IDLE_MS = 90000
const TEST_TIMEOUT_MS = 30000
const HEADER_SAFE = /^[\x21-\x7E]+$/
const PROXY_KINDS = ['badToken','badOrigin','rateLimit','badKey','server']

// 旧版默认首轮提示词：只用于识别并自动升级此前保存下来的旧默认值
const PREVIOUS_DEFAULT_FIRST_TURN_PROMPT = `You are an expert English-learning companion for a Chinese-speaking reader. The learner is reading English books and saves unfamiliar words or phrases.

Explain the submitted word or phrase accurately and naturally. Start with its meaning in the supplied context when a context sentence is provided. Otherwise explain its most useful common meaning first. Cover important nuances, register, grammar patterns, and common collocations when they genuinely help understanding. Use clear, learner-friendly language and examples. Do not invent meanings or force a fixed template. Keep the explanation complete but focused. Use Markdown headings, paragraphs, lists, bold text, and examples when useful. The reader may ask follow-up questions, so make the first response a useful reference they can return to.`

export const DEFAULT_FIRST_TURN_PROMPT = `${PREVIOUS_DEFAULT_FIRST_TURN_PROMPT}

Always reply in English by default: write the entire response in English, including explanations, headings, notes and examples. Do not use Chinese (or any other language) unless the learner explicitly asks for Chinese or a translation.`

/** 旧默认提示词自动升级为新默认；用户自己改过的提示词保持原样 */
export function upgradeLegacyFirstTurnPrompt(prompt) {
  const value = String(prompt ?? '')
  return value === PREVIOUS_DEFAULT_FIRST_TURN_PROMPT ? DEFAULT_FIRST_TURN_PROMPT : value
}
const FIRST_PROMPT_KEY = 'firstTurnPrompt'
const PERSONAL_PROMPT_KEY = 'personalPrompt'
const modelNameKey = (id) => `modelName.${id}`
const thinkingKey = (id) => `thinkingOff.${id}`

export function getService(id) { return SERVICES.find((s) => s.id === id) }
export class AIError extends Error {
  constructor(kind, detail='') { super(kind); this.name='AIError'; this.kind=kind; this.detail=detail }
}
export async function getDefaultService() {
  const id = await getSetting(DEFAULT_SERVICE_SETTING)
  return getService(id) ? id : 'deepseek'
}
export function setDefaultService(id) {
  if (!getService(id)) throw new Error(`未知的模型预设：${id}`)
  return setSetting(DEFAULT_SERVICE_SETTING,id)
}
export async function getModelName(id) {
  const service = getService(id)
  if (!service) throw new Error(`未知的模型预设：${id}`)
  return (await getSetting(modelNameKey(id))) || service.defaultModel
}
export async function setModelName(id,name) {
  const service = getService(id)
  if (!service) throw new Error(`未知的模型预设：${id}`)
  const value = String(name || '').trim() || service.defaultModel
  await setSetting(modelNameKey(id),value)
  return value
}
export async function getThinkingOff(id) {
  const service = getService(id)
  if (!service) throw new Error(`未知的模型预设：${id}`)
  const saved = await getSetting(thinkingKey(id))
  return saved === undefined ? service.defaultThinkingOff : Boolean(saved)
}
export function setThinkingOff(id,value) {
  if (!getService(id)) throw new Error(`未知的模型预设：${id}`)
  return setSetting(thinkingKey(id),Boolean(value))
}
export async function getFirstTurnPrompt() {
  const saved = await getSetting(FIRST_PROMPT_KEY)
  return saved === undefined ? DEFAULT_FIRST_TURN_PROMPT : upgradeLegacyFirstTurnPrompt(String(saved))
}
export function setFirstTurnPrompt(value) { return setSetting(FIRST_PROMPT_KEY,String(value ?? '')) }
export async function getPersonalPrompt() { return String((await getSetting(PERSONAL_PROMPT_KEY)) ?? '') }
export function setPersonalPrompt(value) { return setSetting(PERSONAL_PROMPT_KEY,String(value ?? '')) }

export async function getReadiness(serviceId) {
  const id = serviceId || await getDefaultService()
  if (!(await getSecret(keySecretName(id)))) return new AIError('noKey')
  if (!(await getSecret(ACCESS_TOKEN_SECRET))) return new AIError('noToken')
  return null
}
function describeFetchError(e) {
  return e?.name === 'AbortError' ? '请求超时或被中断' : `${e?.name || 'Error'}: ${e?.message || String(e)}`
}
async function errorFromResponse(res) {
  const text = await res.text().catch(()=>'')
  try {
    const info = JSON.parse(text)?.error
    if (info && PROXY_KINDS.includes(info.kind)) return new AIError(info.kind,`HTTP ${info.status ?? res.status}\n${String(info.raw ?? '')}`)
  } catch (_) {}
  return new AIError(res.status >= 500 ? 'server' : 'badKey',`HTTP ${res.status}\n${text.slice(0,1200)}`)
}
export async function requestProxy(serviceId,payload,signal) {
  if (!getService(serviceId)) throw new AIError('badKey',`未知的模型预设：${serviceId}`)
  const rawKey=await getSecret(keySecretName(serviceId)), rawToken=await getSecret(ACCESS_TOKEN_SECRET)
  if (!rawKey) throw new AIError('noKey')
  if (!rawToken) throw new AIError('noToken')
  const key=String(rawKey).trim(), token=String(rawToken).trim()
  if (!HEADER_SAFE.test(key)) throw new AIError('badKey','已保存的密钥含有不能放进请求头的字符')
  if (!HEADER_SAFE.test(token)) throw new AIError('badToken','已保存的访问口令含有不能放进请求头的字符')
  const model=await getModelName(serviceId)
  let res
  try {
    res=await fetch(PROXY_PATH,{method:'POST',headers:{'Content-Type':'application/json','X-Access-Token':token,'X-Model-Key':key},body:JSON.stringify({service:serviceId,model,...payload}),signal})
  } catch(e) { throw new AIError('network',describeFetchError(e)) }
  if (!res.ok) throw await errorFromResponse(res)
  return res
}
export async function testConnection(serviceId) {
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),TEST_TIMEOUT_MS)
  try {
    const off=await getThinkingOff(serviceId)
    const res=await requestProxy(serviceId,{messages:[{role:'user',content:'ping'}],stream:false,max_tokens:16,disable_thinking:off},controller.signal)
    const body=await res.text()
    try { JSON.parse(body) } catch (_) { throw new AIError('server',`HTTP ${res.status}（返回的不是 JSON）\n${body.slice(0,500)}`) }
  } catch(e) { if(e instanceof AIError) throw e; throw new AIError('network',describeFetchError(e)) }
  finally { clearTimeout(timer) }
}
function makeFirstTurnMessage(word,sentence,prompt) {
  const parts=[]
  if (prompt) parts.push(prompt.trim())
  parts.push(`Word or phrase: ${String(word)}`)
  if (sentence) parts.push(`Context sentence: ${String(sentence)}`)
  return parts.join('\n\n')
}
async function streamText(serviceId,messages,{signal,onDelta=()=>{}}={}) {
  const controller=new AbortController()
  if(signal) { if(signal.aborted) controller.abort(); else signal.addEventListener('abort',()=>controller.abort(),{once:true}) }
  let idleTimer, timedOut=false
  const arm=()=>{clearTimeout(idleTimer);idleTimer=setTimeout(()=>{timedOut=true;controller.abort()},STREAM_IDLE_MS)}
  const off=await getThinkingOff(serviceId)
  let response
  try {
    arm()
    response=await requestProxy(serviceId,{messages,stream:true,max_tokens:8192,disable_thinking:off},controller.signal)
  } catch(e) { clearTimeout(idleTimer); if(timedOut) throw new AIError('network',`流式回复超过 ${STREAM_IDLE_MS/1000} 秒没有数据`); throw e }
  if(!response.body) { clearTimeout(idleTimer); throw new AIError('server','代理没有返回数据流') }
  const reader=response.body.getReader(), decoder=new TextDecoder()
  let buffer='', full=''
  try {
    for (;;) {
      let part
      try { part=await reader.read() } catch(e) {
        if(timedOut) throw new AIError('network',`流式回复超过 ${STREAM_IDLE_MS/1000} 秒没有数据`)
        throw new AIError('network',describeFetchError(e))
      }
      if(part.done) break
      arm()
      buffer+=decoder.decode(part.value,{stream:true})
      const lines=buffer.split('\n'); buffer=lines.pop() ?? ''
      for(const line of lines) {
        const s=line.trim()
        if(!s.startsWith('data:')) continue
        const data=s.slice(5).trim()
        if(!data || data==='[DONE]') continue
        let event
        try { event=JSON.parse(data) } catch (_) { continue }
        if(event.error) throw new AIError('server',`上游在流中返回错误：${JSON.stringify(event.error).slice(0,1000)}`)
        const delta=event?.choices?.[0]?.delta
        // 只接收最终可见 content；reasoning_content / reasoning 等字段一律忽略。
        if(typeof delta?.content==='string' && delta.content) { full+=delta.content; onDelta(delta.content) }
      }
    }
    buffer+=decoder.decode()
    if(buffer.trim().startsWith('data:')) {
      const data=buffer.trim().slice(5).trim()
      if(data && data!=='[DONE]') {
        try { const event=JSON.parse(data); const delta=event?.choices?.[0]?.delta; if(typeof delta?.content==='string' && delta.content){full+=delta.content;onDelta(delta.content)} } catch (_) {}
      }
    }
    return full
  } finally { clearTimeout(idleTimer); try { reader.releaseLock() } catch (_) {} }
}
async function addPersonalPrompt(messages) {
  const personal=await getPersonalPrompt()
  return personal.trim() ? [{role:'system',content:personal.trim()},...messages] : messages
}
export async function sendFirstTurn({word,sentence='',serviceId,firstTurnPrompt,signal,onDelta}={}) {
  const id=serviceId || await getDefaultService()
  const prompt=firstTurnPrompt === undefined ? await getFirstTurnPrompt() : String(firstTurnPrompt)
  const user=makeFirstTurnMessage(word,sentence,prompt)
  const messages=await addPersonalPrompt([{role:'user',content:user}])
  const content=await streamText(id,messages,{signal,onDelta})
  return {content,source:{service:id,model:await getModelName(id),generatedAt:Date.now(),firstTurnPrompt:prompt}}
}
export async function sendConversation({messages,firstTurnContext,serviceId,signal,onDelta}={}) {
  const id=serviceId || await getDefaultService()
  const clean=(messages || []).map((m)=>({role:m.role,content:String(m.content ?? '')}))
  if(!clean.length) throw new AIError('badKey','对话消息不能为空')
  if(firstTurnContext) {
    const index=clean.findIndex((m)=>m.role==='user')
    if(index>=0) clean[index]={...clean[index],content:makeFirstTurnMessage(firstTurnContext.word,firstTurnContext.sentence,firstTurnContext.firstTurnPrompt)}
  }
  const content=await streamText(id,await addPersonalPrompt(clean),{signal,onDelta})
  return {content,model:await getModelName(id),service:id,generatedAt:Date.now()}
}

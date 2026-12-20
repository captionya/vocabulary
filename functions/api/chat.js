/**
 * 同域模型代理。只允许白名单服务；不记录密钥、请求内容或响应内容。
 * 前端使用 X-Access-Token 与 X-Model-Key，请求体仅接受约定字段。
 * 白名单来源（如 Capacitor 壳的 https://localhost）走跨域时，返回对应的 CORS 头并响应预检。
 */
const UPSTREAMS = {
  glm:'https://open.bigmodel.cn/api/paas/v4/chat/completions',
  gemini:'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  deepseek:'https://api.deepseek.com/chat/completions',
  doubao:'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
}
const ROLES=['system','user','assistant']
const MAX_BODY_BYTES=100*1024, MAX_MESSAGES=50, MAX_TOKENS_LIMIT=8192, MAX_RAW_CHARS=2000
const MODEL_PATTERN=/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/
const KEY_PATTERN=/^[\x21-\x7E]{1,500}$/
const JSON_HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}
function fail(httpStatus,kind,raw,upstreamStatus,extraHeaders) {
  return new Response(JSON.stringify({error:{kind,status:upstreamStatus ?? httpStatus,raw:String(raw).slice(0,MAX_RAW_CHARS)}}),{status:httpStatus,headers:{...JSON_HEADERS,...extraHeaders}})
}
function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin':origin,
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type, X-Access-Token, X-Model-Key',
    'Access-Control-Max-Age':'600',
    'Vary':'Origin',
  }
}
function originAllowed(origin,allowedList) {
  let o; try{o=new URL(origin)}catch{return false}
  if(o.origin==='null') return false
  for(const entry of allowedList) {
    const star=entry.indexOf('*.')
    if(star===-1) { try{if(new URL(entry).origin===o.origin)return true}catch(_){}; continue }
    const scheme=entry.slice(0,star), suffix=entry.slice(star+1)
    if(scheme!==`${o.protocol}//` || !o.host.endsWith(suffix)) continue
    const label=o.host.slice(0,o.host.length-suffix.length)
    if(/^[a-z0-9-]+$/.test(label)) return true
  }
  return false
}
async function sha256(text) { return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))) }
async function tokenMatches(given,expected) {
  const [a,b]=await Promise.all([sha256(given),sha256(expected)])
  let diff=0; for(let i=0;i<a.length;i++) diff|=a[i]^b[i]
  return diff===0
}
function checkBody(body) {
  if(!body || typeof body!=='object' || Array.isArray(body)) return {problem:'请求体必须是 JSON 对象'}
  if(typeof body.service!=='string' || !Object.prototype.hasOwnProperty.call(UPSTREAMS,body.service)) return {problem:'service 不在白名单里（只接受 gemini、glm、deepseek、doubao）'}
  if(typeof body.model!=='string' || !MODEL_PATTERN.test(body.model)) return {problem:'model 格式不合格'}
  if(!Array.isArray(body.messages) || body.messages.length<1 || body.messages.length>MAX_MESSAGES) return {problem:`messages 长度必须为 1 到 ${MAX_MESSAGES}`}
  const messages=[]
  for(let i=0;i<body.messages.length;i++) {
    const m=body.messages[i]
    if(!m || typeof m!=='object' || !ROLES.includes(m.role) || typeof m.content!=='string') return {problem:`messages[${i}] 不合格`}
    messages.push({role:m.role,content:m.content})
  }
  let stream=false
  if(body.stream!==undefined) { if(typeof body.stream!=='boolean') return {problem:'stream 必须是布尔值'}; stream=body.stream }
  const value={model:body.model,messages,stream}
  if(body.max_tokens!==undefined) {
    if(!Number.isInteger(body.max_tokens)||body.max_tokens<1||body.max_tokens>MAX_TOKENS_LIMIT) return {problem:`max_tokens 必须是 1 到 ${MAX_TOKENS_LIMIT} 的整数`}
    value.max_tokens=body.max_tokens
  }
  if(body.temperature!==undefined) {
    if(typeof body.temperature!=='number'||!(body.temperature>=0&&body.temperature<=2)) return {problem:'temperature 必须是 0 到 2 的数字'}
    value.temperature=body.temperature
  }
  if(body.disable_thinking!==undefined && typeof body.disable_thinking!=='boolean') return {problem:'disable_thinking 必须是布尔值'}
  return {value,service:body.service,disableThinking:body.disable_thinking===true}
}
export async function onRequest({request,env}) {
  const missing=['ACCESS_TOKEN','ALLOWED_ORIGINS'].filter((name)=>!env[name])
  if(missing.length) return fail(500,'server',`代理缺少环境变量：${missing.join('、')}`)
  const origin=request.headers.get('Origin')||''
  const allowed=String(env.ALLOWED_ORIGINS).split(',').map((s)=>s.trim()).filter(Boolean)
  const originOk=!!origin&&originAllowed(origin,allowed)
  if(request.method==='OPTIONS') {
    if(!originOk) return fail(403,'badOrigin',`来源 ${origin?origin.slice(0,200):'（没有 Origin 头）'} 不在白名单里`)
    return new Response(null,{status:204,headers:{...corsHeaders(origin),'Cache-Control':'no-store'}})
  }
  if(request.method!=='POST') return fail(405,'server','只接受 POST 请求',405,{Allow:'POST'})
  if(!originOk) return fail(403,'badOrigin',`来源 ${origin?origin.slice(0,200):'（没有 Origin 头）'} 不在白名单里`)
  const cors=corsHeaders(origin)
  const token=request.headers.get('X-Access-Token')||''
  if(!token||!(await tokenMatches(token,String(env.ACCESS_TOKEN)))) return fail(401,'badToken','访问口令不对，或没有提供',undefined,cors)
  const key=(request.headers.get('X-Model-Key')||'').trim()
  if(!KEY_PATTERN.test(key)) return fail(400,'badKey','缺少模型密钥，或其中含有不能放进请求头的字符',undefined,cors)
  const declared=Number(request.headers.get('Content-Length'))
  if(declared>MAX_BODY_BYTES) return fail(400,'badKey',`请求体超过 ${MAX_BODY_BYTES/1024}KB 上限`,undefined,cors)
  const raw=await request.text()
  if(new TextEncoder().encode(raw).length>MAX_BODY_BYTES) return fail(400,'badKey',`请求体超过 ${MAX_BODY_BYTES/1024}KB 上限`,undefined,cors)
  let parsed; try{parsed=JSON.parse(raw)}catch{return fail(400,'badKey','请求体不是有效的 JSON',undefined,cors)}
  const checked=checkBody(parsed)
  if(checked.problem) return fail(400,'badKey',checked.problem,undefined,cors)
  const payload={...checked.value}
  if(checked.disableThinking) {
    if(checked.service==='gemini') payload.reasoning_effort='minimal'
    else payload.thinking={type:'disabled'}
  }
  let upstream
  try {
    upstream=await fetch(UPSTREAMS[checked.service],{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${key}`},body:JSON.stringify(payload)})
  } catch(e) { return fail(502,'server',`代理连不上上游服务：${e?.message||String(e)}`,undefined,cors) }
  if(!upstream.ok) {
    const text=(await upstream.text().catch(()=>'')).split(key).join('***')
    if(upstream.status===429) return fail(429,'rateLimit',text,upstream.status,cors)
    if(upstream.status>=500) return fail(502,'server',text,upstream.status,cors)
    return fail(400,'badKey',text,upstream.status,cors)
  }
  return new Response(upstream.body,{status:200,headers:{'Content-Type':upstream.headers.get('Content-Type')||'application/json','Cache-Control':'no-store',...cors}})
}
/**
 * 条目业务层：创建首轮对话、追问、重新生成、中断恢复与删除。
 * AI 请求只能经 ai.js；本模块不实现任何模型协议。
 */
import { deleteEntry as deleteStoredEntry, findWordEntry, getEntriesByStatus, getEntry, getMessages, addMessage, deleteMessagesFrom, newId, putEntry, todayLocal } from './storage.js'
import { AIError, getDefaultService, getFirstTurnPrompt, getReadiness, sendConversation, sendFirstTurn, upgradeLegacyFirstTurnPrompt } from './ai.js'
import { ensurePhonetic } from './phonetic.js'

const inFlight=new Map(), lastErrors=new Map(), listeners=new Map()
function notify(id) { for(const key of [id,'*']) for(const fn of [...(listeners.get(key)||[])]) fn() }
export function subscribe(id,fn) { if(!listeners.has(id)) listeners.set(id,new Set()); listeners.get(id).add(fn); return ()=>listeners.get(id)?.delete(fn) }
export function isRunning(id) { return inFlight.has(id) }
export function getLive(id) { return inFlight.get(id)?.live || null }
export function getFailure(id) { return lastErrors.get(id) || null }
const tomorrow=()=>{const d=new Date();d.setDate(d.getDate()+1);return todayLocal(d)}
function occurrence({sentence='',pageNumber='',bookId=null}={}) {
  const out={bookId:bookId??null,createdAt:Date.now()}
  if(String(sentence).trim()) out.sentence=String(sentence).trim()
  if(String(pageNumber).trim()) out.pageNumber=String(pageNumber).trim()
  return out
}
async function precheck(serviceId) {
  if(typeof navigator!=='undefined' && navigator.onLine===false) return {kind:'offline'}
  const error=await getReadiness(serviceId)
  return error ? {kind:'notReady',error} : null
}
async function appendOccurrence(id,occ) {
  const entry=await getEntry(id); if(!entry) return null
  return putEntry({...entry,occurrences:[...(entry.occurrences||[]),occ]})
}
async function runFirstTurn(entryId,{serviceId,firstTurnPrompt,overwriteBack=false}={}) {
  const entry=await getEntry(entryId); if(!entry) return
  const controller=new AbortController(), live={content:'',phase:'running',error:null}
  inFlight.set(entryId,{controller,live}); lastErrors.delete(entryId); notify(entryId)
  try {
    const firstTurnSentence=entry.source?.firstTurnSentence || [...(entry.occurrences||[])].sort((a,b)=>b.createdAt-a.createdAt).find((o)=>o.sentence)?.sentence||''
    const result=await sendFirstTurn({
      word:entry.word,
      sentence:firstTurnSentence,
      serviceId:serviceId||await getDefaultService(),
      firstTurnPrompt,
      signal:controller.signal,
      onDelta:(piece)=>{live.content+=piece;notify(entryId)},
    })
    const source={...result.source,firstTurnSentence}
    await addMessage({entryId,role:'assistant',content:result.content,model:source.model,service:source.service})
    const fresh=await getEntry(entryId)
    if(fresh) {
      const patch={...fresh,status:'explained',source,review:fresh.review||{level:0,nextDue:tomorrow(),graduated:false}}
      if(overwriteBack || !fresh.backEdited) patch.back=result.content
      await putEntry(patch)
    }
    ensurePhonetic(entryId).then((value)=>{ if (value) notify(entryId) }).catch(()=>{})
    live.phase='done'
  } catch(e) {
    live.phase='failed'; live.error=e; lastErrors.set(entryId,e)
    const fresh=await getEntry(entryId).catch(()=>null)
    if(fresh) await putEntry({...fresh,status:'failed'}).catch(()=>{})
    const rows=await getMessages(entryId).catch(()=>[])
    if(!rows.some((m)=>m.role==='assistant')) await addMessage({entryId,role:'assistant',content:'生成没有完成',failed:true,service:serviceId||''}).catch(()=>{})
  } finally { inFlight.delete(entryId); notify(entryId) }
}
export async function submitFirstTurn({word,sentence='',pageNumber='',bookId=null,serviceId}={}) {
  const value=String(word||'').trim()
  if(!value) return {kind:'empty'}
  let existing=await findWordEntry(value)
  if(existing) {
    if(existing.status==='pending'&&!isRunning(existing.id)) existing=await markInterrupted(existing.id)||existing
    if(existing.status==='pending') return {kind:'running',entry:existing}
    const occ=occurrence({sentence,pageNumber,bookId})
    const updated=await appendOccurrence(existing.id,occ)||existing
    if(existing.status==='explained') return {kind:'exists',entry:updated,addedDetails:Boolean(occ.sentence||occ.pageNumber)}
    const blocked=await precheck(serviceId); if(blocked) return {...blocked,entry:updated}
    const oldMessages=await getMessages(updated.id)
    const oldAssistant=oldMessages.find((m)=>m.role==='assistant')
    if(oldAssistant) await deleteMessagesFrom(updated.id,oldAssistant.id)
    const prompt=await getFirstTurnPrompt()
    await runFirstTurn(updated.id,{serviceId,firstTurnPrompt:prompt})
    return {kind:'regenerating',entry:updated}
  }
  const blocked=await precheck(serviceId); if(blocked) return blocked
  const id=newId(), prompt=await getFirstTurnPrompt()
  const created=await putEntry({id,status:'pending',bookId:bookId??null,word:value,occurrences:[occurrence({sentence,pageNumber,bookId})],note:'',back:'',backEdited:false,createdAt:Date.now(),updatedAt:Date.now()})
  await addMessage({entryId:id,role:'user',content:value})
  runFirstTurn(id,{serviceId,firstTurnPrompt:prompt})
  return {kind:'created',entry:created}
}
export async function sendFollowUp(entryId,content,{serviceId}={}) {
  const text=String(content||'').trim()
  if(!text) return {kind:'empty'}
  if(isRunning(entryId)) return {kind:'running'}
  const blocked=await precheck(serviceId); if(blocked) return blocked
  const entry=await getEntry(entryId); if(!entry) return {kind:'missing'}
  await addMessage({entryId,role:'user',content:text})
  const controller=new AbortController(), live={content:'',phase:'running',error:null}
  inFlight.set(entryId,{controller,live}); notify(entryId)
  try {
    const history=await getMessages(entryId)
    const latest=await getEntry(entryId)
    const context=latest.source?.firstTurnSentence || [...(latest?.occurrences||[])].sort((a,b)=>b.createdAt-a.createdAt).find((o)=>o.sentence)?.sentence||''
    const result=await sendConversation({messages:history.map(({role,content})=>({role,content})),firstTurnContext:{word:latest.word,sentence:context,firstTurnPrompt:upgradeLegacyFirstTurnPrompt(latest.source?.firstTurnPrompt||'')},serviceId,signal:controller.signal,onDelta:(piece)=>{live.content+=piece;notify(entryId)}})
    await addMessage({entryId,role:'assistant',content:result.content,model:result.model,service:result.service})
    live.phase='done'
    return {kind:'sent'}
  } catch(e) {
    live.phase='failed'; live.error=e; lastErrors.set(entryId,e)
    await addMessage({entryId,role:'assistant',content:'生成没有完成',failed:true,service:serviceId||''}).catch(()=>{})
    return {kind:'failed',error:e}
  } finally { inFlight.delete(entryId); notify(entryId) }
}

/** 重新生成指定 AI 回复；删除该回复及其后续消息，不影响更早的对话。 */
export async function regenerateMessage(entryId,messageId,{serviceId,overwriteBack=false}={}) {
  const entry=await getEntry(entryId)
  if(!entry) return {kind:'missing'}
  if(isRunning(entryId)) return {kind:'running',entry}
  const blocked=await precheck(serviceId); if(blocked) return {...blocked,entry}
  const messages=await getMessages(entryId)
  const index=messages.findIndex((m)=>m.id===messageId && m.role==='assistant')
  if(index<0) return {kind:'missing',entry}
  const firstAssistantIndex=messages.findIndex((m)=>m.role==='assistant')
  if(index===firstAssistantIndex) {
    await deleteMessagesFrom(entryId,messageId)
    await putEntry({...entry,status:'pending'})
    const prompt=await getFirstTurnPrompt()
    runFirstTurn(entryId,{serviceId,firstTurnPrompt:prompt,overwriteBack})
    return {kind:'started',entry,firstTurn:true}
  }

  const history=messages.slice(0,index).map(({role,content})=>({role,content}))
  const userBefore=messages.slice(0,index).filter((m)=>m.role==='user')
  if(!userBefore.length) return {kind:'missing',entry}
  await deleteMessagesFrom(entryId,messageId)
  const controller=new AbortController(), live={content:'',phase:'running',error:null}
  inFlight.set(entryId,{controller,live}); lastErrors.delete(entryId); notify(entryId)
  try {
    const latest=await getEntry(entryId)
    const context=latest.source?.firstTurnSentence || [...(latest?.occurrences||[])].sort((a,b)=>b.createdAt-a.createdAt).find((o)=>o.sentence)?.sentence||''
    const result=await sendConversation({
      messages:history,
      firstTurnContext:{word:latest.word,sentence:context,firstTurnPrompt:upgradeLegacyFirstTurnPrompt(latest.source?.firstTurnPrompt||'')},
      serviceId,signal:controller.signal,
      onDelta:(piece)=>{live.content+=piece;notify(entryId)},
    })
    await addMessage({entryId,role:'assistant',content:result.content,model:result.model,service:result.service})
    live.phase='done'
    return {kind:'started',entry,firstTurn:false}
  } catch(e) {
    live.phase='failed'; live.error=e; lastErrors.set(entryId,e)
    await addMessage({entryId,role:'assistant',content:'生成没有完成',failed:true,service:serviceId||''}).catch(()=>{})
    return {kind:'failed',error:e}
  } finally { inFlight.delete(entryId); notify(entryId) }
}
export async function saveBack(entryId,value) {
  const entry=await getEntry(entryId)
  if(!entry) return {kind:'missing'}
  await putEntry({...entry,back:String(value??''),backEdited:true})
  notify(entryId)
  return {kind:'saved'}
}
async function markInterrupted(id) {
  const entry=await getEntry(id)
  if(!entry||entry.status!=='pending'||isRunning(id)) return entry
  const updated=await putEntry({...entry,status:'failed'})
  lastErrors.set(id,new AIError('interrupted'))
  const msgs=await getMessages(id)
  if(!msgs.some((m)=>m.role==='assistant')) await addMessage({entryId:id,role:'assistant',content:'生成被中断'})
  notify(id); return updated
}
export async function recoverInterrupted() {
  const pending=await getEntriesByStatus('pending'); let count=0
  for(const entry of pending) if(!isRunning(entry.id)){await markInterrupted(entry.id);count++}
  return count
}
export async function removeEntry(id) {
  const task=inFlight.get(id); if(task) task.controller.abort()
  const ok=await deleteStoredEntry(id); lastErrors.delete(id); notify(id); return ok
}

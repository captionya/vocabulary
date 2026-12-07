import { useEffect, useMemo, useState } from 'preact/hooks'
import { S } from './strings.js'
import { SERVICES, getDefaultService, getReadiness, keySecretName } from './ai.js'
import { getEntry, getMessages, getSecret } from './storage.js'
import { getFailure, getLive, isRunning, regenerateMessage, saveBack, sendFollowUp, submitFirstTurn, subscribe } from './entries.js'
import { Composer } from './Composer.jsx'
import { Markdown } from './Markdown.jsx'
import { ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'
import './chat.css'

function Message({message,onRegenerate,onEditBack,firstAssistant,disabled}) {
  if(message.role==='user') {
    return <div class="message message--user"><div class="bubble">{message.content}</div></div>
  }
  return (
    <div class="message message--assistant">
      <Markdown value={message.content} />
      <div class="message__actions">
        {message.model && <span class="message__model">{message.model}</span>}
        <button type="button" disabled={disabled} onClick={()=>onRegenerate(message)}>{S.regenerate}</button>
        {firstAssistant && !message.failed && <button type="button" disabled={disabled} onClick={onEditBack}>{S.editBack}</button>}
      </div>
    </div>
  )
}

/** 完整自由对话页。 */
export function Chat({entryId,prefs,onOpenEntry,onOpenSettings}) {
  const [entry,setEntry]=useState(null)
  const [messages,setMessages]=useState([])
  const [serviceId,setServiceId]=useState('gemini')
  const [keyStatus,setKeyStatus]=useState({})
  const [sentence,setSentence]=useState('')
  const [page,setPage]=useState('')
  const [live,setLive]=useState(null)
  const [error,setError]=useState(null)
  const [notice,setNotice]=useState('')
  const [editingBack,setEditingBack]=useState(false)
  const [backDraft,setBackDraft]=useState('')
  const [overwritePrompt,setOverwritePrompt]=useState(null)
  const running=entryId ? isRunning(entryId) : false
  const firstAssistant=messages.find((m)=>m.role==='assistant')
  const defaultServices=useMemo(()=>SERVICES.map((s)=>({...s,keyFilled:Boolean(keyStatus[s.id])})),[keyStatus])

  async function load() {
    const statuses={}
    for(const service of SERVICES) statuses[service.id]=Boolean(await getSecret(keySecretName(service.id)).catch(()=>false))
    setKeyStatus(statuses)
    if(!entryId) {
      setEntry(null); setMessages([]); setLive(null); setError(null)
      setSentence(''); setPage(''); setEditingBack(false); setOverwritePrompt(null)
      setServiceId(await getDefaultService().catch(()=>'gemini'))
      return
    }
    try {
      const [current,rows]=await Promise.all([getEntry(entryId),getMessages(entryId)])
      setEntry(current)
      setMessages(rows)
      const latestAssistant=[...rows].reverse().find((m)=>m.role==='assistant')
      setServiceId(latestAssistant?.service || current?.source?.service || await getDefaultService())
      setSentence(current?.source?.firstTurnSentence || '')
      setPage('')
      setLive(getLive(entryId))
      setError(getFailure(entryId) ? toUiError(getFailure(entryId),S.generateFailed) : null)
    } catch(e) {
      setError(toUiError(e,S.loadChatFailed))
    }
  }

  useEffect(()=>{ load() },[entryId])
  useEffect(()=>{
    if(!entryId) return
    const refresh=async()=>{
      setLive(getLive(entryId))
      setError(getFailure(entryId) ? toUiError(getFailure(entryId),S.generateFailed) : null)
      try { setEntry(await getEntry(entryId)); setMessages(await getMessages(entryId)) } catch(_) {}
    }
    return subscribe(entryId,refresh)
  },[entryId])

  async function selectService(id) {
    const blocked=await getReadiness(id)
    if(blocked) {
      setError(toUiError(blocked,S.testFailed))
      onOpenSettings()
      return
    }
    setServiceId(id)
    setError(null)
  }

  async function submit(text) {
    setError(null); setNotice('')
    if(!entryId) {
      const result=await submitFirstTurn({word:text,sentence,pageNumber:page,serviceId})
      if(result.kind==='created'||result.kind==='regenerating') {
        onOpenEntry(result.entry.id)
        return true
      }
      if(result.kind==='exists'||result.kind==='running') {
        onOpenEntry(result.entry.id)
        setNotice(result.kind==='exists'?S.existsHere:S.entryAlreadyRunning)
        return true
      }
      if(result.kind==='notReady') {
        setError(toUiError(result.error,S.submitFailed)); onOpenSettings(); return false
      }
      if(result.kind==='offline') { setError({text:S.needNetwork,detail:''}); return false }
      setError({text:S.submitFailed,detail:result.error?.detail||''})
      return false
    }
    const result=await sendFollowUp(entryId,text,{serviceId})
    if(result.kind==='sent') return true
    if(result.kind==='notReady') { setError(toUiError(result.error,S.submitFailed)); onOpenSettings(); return false }
    if(result.kind==='offline') { setError({text:S.needNetwork,detail:''}); return false }
    if(result.kind==='failed') { setError(toUiError(result.error,S.generateFailed)); return false }
    if(result.kind==='running') { setError({text:S.entryAlreadyRunning,detail:''}); return false }
    setError({text:S.submitFailed,detail:''})
    return false
  }

  async function doRegenerate(message,overwriteBack=false) {
    setOverwritePrompt(null); setError(null)
    const result=await regenerateMessage(entryId,message.id,{serviceId,overwriteBack})
    if(result.kind==='notReady') { setError(toUiError(result.error,S.generateFailed)); onOpenSettings() }
    else if(result.kind==='offline') setError({text:S.needNetwork,detail:''})
    else if(result.kind==='failed') setError(toUiError(result.error,S.generateFailed))
    else if(result.kind==='missing') setError({text:S.regenerateFailed,detail:''})
  }
  function askRegenerate(message) {
    if(message.id===firstAssistant?.id && entry?.backEdited) {
      setOverwritePrompt(message)
      return
    }
    doRegenerate(message,false)
  }
  async function saveEditedBack() {
    const result=await saveBack(entryId,backDraft)
    if(result.kind==='saved') { setEditingBack(false); setEntry(await getEntry(entryId)) }
    else setError({text:S.saveBackFailed,detail:''})
  }
  function startEditBack() {
    setBackDraft(entry?.back || firstAssistant?.content || '')
    setEditingBack(true)
  }

  const visibleMessages=messages
  return (
    <div class="chat">
      <div class="chat__body">
        <div class="chat__scroll">
          {!entryId && (
            <div class="chat__empty">
              <div class="chat__empty-title">{S.chatEmpty}</div>
              <div class="chat__empty-note">{S.chatEmptyNote}</div>
            </div>
          )}
          {entryId && visibleMessages.map((message)=>(
            <Message key={message.id} message={message}
              firstAssistant={message.id===firstAssistant?.id}
              disabled={running}
              onRegenerate={askRegenerate} onEditBack={startEditBack} />
          ))}
          {running && (
            <div class="message message--assistant">
              {live?.content ? <Markdown value={live.content} /> : <div class="skeleton"><span /><span /><span /></div>}
              <div class="message__model">{S.replying}</div>
            </div>
          )}
          {notice && <div class="chat__notice">{notice}</div>}
          {error && <ErrorLine error={error} />}
          {editingBack && (
            <div class="back-editor">
              <div class="back-editor__title">{S.editBackTitle}</div>
              <textarea class="back-editor__input" rows={10} value={backDraft}
                onInput={(e)=>setBackDraft(e.currentTarget.value)} />
              <div class="back-editor__actions">
                <button type="button" onClick={()=>setEditingBack(false)}>{S.cancel}</button>
                <button type="button" onClick={saveEditedBack}>{S.save}</button>
              </div>
            </div>
          )}
        </div>
      </div>
      <Composer key={entryId || 'new'} serviceId={serviceId} services={defaultServices}
        onServiceChange={selectService} sentence={sentence} page={page}
        onSentenceChange={setSentence} onPageChange={setPage}
        onSubmit={submit} disabled={running} />
      {overwritePrompt && (
        <div class="dialog-mask">
          <div class="dialog">
            <h2 class="dialog__title">{S.backOverwriteTitle}</h2>
            <div class="dialog__line">{S.backOverwriteLine}</div>
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--text" onClick={()=>doRegenerate(overwritePrompt,false)}>{S.backOverwriteNo}</button>
              <button class="icon-btn icon-btn--primary" onClick={()=>doRegenerate(overwritePrompt,true)}>{S.backOverwriteYes}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

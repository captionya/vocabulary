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

function CopyIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
  </svg>
}

function BookIcon() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 7v14" />
    <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H12v18H5.5A2.5 2.5 0 0 0 3 23z" />
    <path d="M21 5.5A2.5 2.5 0 0 0 18.5 3H12v18h6.5a2.5 2.5 0 0 1 2.5 2z" />
  </svg>
}

function MoreIcon() {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="12" cy="19" r="1.7" />
  </svg>
}

function Message({message,onRegenerate,onEditBack,firstAssistant,disabled}) {
  const [menuOpen,setMenuOpen]=useState(false)
  const [copied,setCopied]=useState(false)\n  const [copyFailed,setCopyFailed]=useState(false)

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      window.setTimeout(()=>setCopied(false),1400)
    } catch(_) {}
  }

  if(message.role==='user') {
    return <div class="message message--user"><div class="bubble">{message.content}</div></div>
  }
  return (
    <div class="message message--assistant">
      <Markdown value={message.content} />
      <div class="message__actions">
        <button type="button" class="message__icon-btn" aria-label={copied?S.copied:S.copy} title={copied?S.copied:S.copy}
          disabled={disabled} onClick={copyMessage}><CopyIcon />{(copied||copyFailed)&&<span class="message__copy-feedback">{copied?S.copied:S.copyFailed}</span>}</button>
        {firstAssistant && !message.failed && (
          <button type="button" class="message__icon-btn" aria-label={S.editBack} title={S.editBack}
            disabled={disabled} onClick={onEditBack}><BookIcon /></button>
        )}
        <div class="message__menu-wrap">
          <button type="button" class="message__icon-btn" aria-label={S.morePlus} title={S.morePlus}
            aria-expanded={menuOpen} disabled={disabled} onClick={()=>setMenuOpen((v)=>!v)}><MoreIcon /></button>
          {menuOpen && (
            <>
              <button type="button" class="message__menu-dismiss" aria-label={S.close} onClick={()=>setMenuOpen(false)} />
              <div class="message__menu">
                {message.model && <div class="message__menu-model">{S.modelForChat}：{message.model}</div>}
                <button type="button" disabled={disabled} onClick={()=>{setMenuOpen(false);onRegenerate(message)}}>{S.regenerate}</button>
              </div>
            </>
          )}
        </div>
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
  const [editingBack,setEditingBack]=useState(false)\n  const [closeEditConfirm,setCloseEditConfirm]=useState(false)\n  const [backOriginal,setBackOriginal]=useState('')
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
    if(result.kind==='saved') { setEditingBack(false); setCloseEditConfirm(false); setEntry(await getEntry(entryId)) }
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
      {editingBack && (\n        <div class="dialog-mask back-editor-mask" onClick={(e)=>{if(e.target===e.currentTarget)setCloseEditConfirm(backDraft!==backOriginal)}}>\n          <section class="dialog back-editor" role="dialog" aria-modal="true" aria-labelledby="back-editor-title">\n            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={()=>setCloseEditConfirm(backDraft!==backOriginal)}>×</button>\n            <div class="back-editor__eyebrow">{S.backEditorEyebrow}</div>\n            <h2 class="dialog__title" id="back-editor-title">{S.editBackTitle}</h2>\n            <textarea class="back-editor__input" rows={14} value={backDraft} onInput={(e)=>setBackDraft(e.currentTarget.value)} />\n            <div class="back-editor__footer">\n              <button type="button" class="icon-btn icon-btn--text" onClick={()=>setCloseEditConfirm(backDraft!==backOriginal)}>{S.cancel}</button>\n              <button type="button" class="icon-btn icon-btn--primary" disabled={running} onClick={saveEditedBack}>{S.save}</button>\n            </div>\n          </section>\n        </div>\n      )}\n      {closeEditConfirm && (\n        <div class="dialog-mask" onClick={(e)=>{if(e.target===e.currentTarget)setCloseEditConfirm(false)}}>\n          <div class="dialog">\n            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={()=>setCloseEditConfirm(false)}>×</button>\n            <h2 class="dialog__title">{S.unsavedTitle}</h2><div class="dialog__line">{S.unsavedLine}</div>\n            <div class="dialog__actions"><button class="icon-btn icon-btn--text" onClick={()=>setCloseEditConfirm(false)}>{S.cancel}</button><button class="icon-btn icon-btn--primary" onClick={()=>{setCloseEditConfirm(false);setEditingBack(false)}}>{S.discard}</button></div>\n          </div>\n        </div>\n      )}\n      <Composer key={entryId || 'new'} serviceId={serviceId} services={defaultServices}
        onServiceChange={selectService} sentence={sentence} page={page}
        onSentenceChange={setSentence} onPageChange={setPage}
        onSubmit={submit} disabled={running} />
      {overwritePrompt && (
        <div class="dialog-mask">
          <div class="dialog">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close}
              onClick={()=>setOverwritePrompt(null)}>×</button>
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

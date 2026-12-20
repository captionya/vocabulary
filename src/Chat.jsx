import { useEffect, useRef, useState } from 'preact/hooks'
import { S } from './strings.js'
import { getDefaultService, getReadiness } from './ai.js'
import { getEntry, getMessages } from './storage.js'
import { getFailure, getLive, isRunning, regenerateMessage, saveBack, sendFollowUp, submitFirstTurn, subscribe } from './entries.js'
import { Composer } from './Composer.jsx'
import { Markdown } from './Markdown.jsx'
import { ErrorLine } from './Dialog.jsx'
import { toUiError } from './uiError.js'
import { Modal } from './Modal.jsx'
import { CloseIcon } from './Icons.jsx'
import './chat.css'

function CopyIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 4.5h8.5a2 2 0 0 1 2 2V15" />
    <rect x="4.5" y="8" width="12" height="12" rx="2" />
  </svg>
}

function IdeaIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 18h6M10 21h4" />
    <path d="M8.2 14.8a7 7 0 1 1 7.6 0c-.9.7-1.3 1.5-1.3 2.2h-5c0-.7-.4-1.5-1.3-2.2z" />
    <path d="M12 1.8v1.5M4.7 4.7l1.1 1.1M19.3 4.7l-1.1 1.1" />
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
  const [copied,setCopied]=useState(false)
  const [copyFailed,setCopyFailed]=useState(false)

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      setCopyFailed(false)
      window.setTimeout(()=>setCopied(false),1400)
    } catch(_) {
      setCopied(false)
      setCopyFailed(true)
      window.setTimeout(()=>setCopyFailed(false),1800)
    }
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
            disabled={disabled} onClick={onEditBack}><IdeaIcon /></button>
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
export function Chat({entryId,dueCount=0,onOpenEntry,onOpenSettings,defaultBookId=null,books=[],readinessKey=0}) {
  const [entry,setEntry]=useState(null)
  const [messages,setMessages]=useState([])
  const scrollRef=useRef(null)
  const [away,setAway]=useState(false)
  const [serviceId,setServiceId]=useState('gemini')
  const [sentence,setSentence]=useState('')
  const [page,setPage]=useState('')
  const [selectedBookId,setSelectedBookId]=useState(defaultBookId)
  const [live,setLive]=useState(null)
  const [error,setError]=useState(null)
  const [settingsRequired,setSettingsRequired]=useState(false)
  const [readinessError,setReadinessError]=useState(null)
  const readinessRequest=useRef(0)
  const [notice,setNotice]=useState('')
  const noticeOnLoad=useRef('')
  const [editingBack,setEditingBack]=useState(false)
  const [closeEditConfirm,setCloseEditConfirm]=useState(false)
  const [backOriginal,setBackOriginal]=useState('')
  const [backDraft,setBackDraft]=useState('')
  const [overwritePrompt,setOverwritePrompt]=useState(null)
  const running=entryId ? isRunning(entryId) : false
  const firstAssistant=messages.find((m)=>m.role==='assistant')

  const loadReq=useRef(0)
  async function load() {
    const req=++loadReq.current
    setSettingsRequired(false)
    setNotice(noticeOnLoad.current)
    noticeOnLoad.current=''
    if(!entryId) {
      setEntry(null); setMessages([]); setLive(null); setError(null)
      setSentence(''); setPage(''); setSelectedBookId(defaultBookId); setEditingBack(false); setOverwritePrompt(null)
      const defaultId=await getDefaultService().catch(()=>'gemini')
      if(req!==loadReq.current) return
      setServiceId(defaultId)
      return
    }
    try {
      const [current,rows]=await Promise.all([getEntry(entryId),getMessages(entryId)])
      if(req!==loadReq.current) return
      const latestAssistant=[...rows].reverse().find((m)=>m.role==='assistant')
      const service=latestAssistant?.service || current?.source?.service || await getDefaultService()
      if(req!==loadReq.current) return
      setEntry(current)
      setSelectedBookId(current?.bookId || null)
      setMessages(rows)
      setServiceId(service)
      setSentence(current?.source?.firstTurnSentence || '')
      setPage('')
      setLive(getLive(entryId))
      setError(getFailure(entryId) ? toUiError(getFailure(entryId),S.generateFailed) : null)
    } catch(e) {
      if(req!==loadReq.current) return
      setError(toUiError(e,S.loadChatFailed))
    }
  }

  useEffect(()=>{ load() },[entryId])
  function checkBottom() {
    const el=scrollRef.current
    if(el) setAway(el.scrollTop + el.clientHeight < el.scrollHeight - 24)
  }
  useEffect(()=>{ checkBottom() },[messages.length,live?.content])
  useEffect(()=>{
    const request=++readinessRequest.current
    if(entryId) { setReadinessError(null); return }
    getReadiness(serviceId).then((problem)=>{
      if(request!==readinessRequest.current) return
      setReadinessError(problem ? {text:problem.kind==='noKey'?S.errNoKey:S.errNoToken} : null)
    }).catch((e)=>{
      if(request!==readinessRequest.current) return
      setReadinessError(null)
      setError(toUiError(e,S.submitFailed))
    })
    return ()=>{ if(readinessRequest.current===request) readinessRequest.current++ }
  },[entryId,serviceId,readinessKey])
  useEffect(()=>{ if(!entryId) setSelectedBookId(defaultBookId) },[defaultBookId,entryId])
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
    // 允许先选模型；缺少密钥时在发送阶段提示，不打断当前对话。
    setServiceId(id)
    setError(null)
    setSettingsRequired(false)
    return true
  }

  async function submit(text) {
    setError(null); setSettingsRequired(false); setNotice('')
    if(!entryId) {
      const result=await submitFirstTurn({word:text,sentence,pageNumber:page,serviceId,bookId:selectedBookId})
      if(result.kind==='created'||result.kind==='regenerating') {
        onOpenEntry(result.entry.id)
        return true
      }
      if(result.kind==='exists'||result.kind==='running') {
        noticeOnLoad.current=result.kind==='exists' ? (result.addedDetails ? `${S.existsHere}。${S.existsDetailsAdded}` : S.existsHere) : S.entryAlreadyRunning
        onOpenEntry(result.entry.id)
        return true
      }
      if(result.kind==='notReady') {
        setReadinessError({text:result.error?.kind==='noKey'?S.errNoKey:S.errNoToken})
        setError(null); setSettingsRequired(false); return false
      }
      if(result.kind==='offline') { setReadinessError(null); setError({text:S.needNetwork,detail:''}); return false }
      setReadinessError(null); setError({text:S.submitFailed,detail:result.error?.detail||''})
      return false
    }
    const result=await sendFollowUp(entryId,text,{serviceId})
    if(result.kind==='sent') return true
    if(result.kind==='notReady') { setError(toUiError(result.error,S.submitFailed)); setSettingsRequired(true); return false }
    if(result.kind==='offline') { setError({text:S.needNetwork,detail:''}); return false }
    if(result.kind==='failed') { setError(toUiError(result.error,S.generateFailed)); return false }
    if(result.kind==='running') { setError({text:S.entryAlreadyRunning,detail:''}); return false }
    setError({text:S.submitFailed,detail:''})
    return false
  }

  async function doRegenerate(message,overwriteBack=false) {
    setOverwritePrompt(null); setError(null); setSettingsRequired(false)
    const result=await regenerateMessage(entryId,message.id,{serviceId,overwriteBack})
    if(result.kind==='notReady') { setError(toUiError(result.error,S.generateFailed)); setSettingsRequired(true) }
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
    if(result.kind==='saved') { setBackOriginal(backDraft); setEditingBack(false); setCloseEditConfirm(false); setEntry(await getEntry(entryId)) }
    else setError({text:S.saveBackFailed,detail:''})
  }
  function startEditBack() {
    const value=entry?.back || firstAssistant?.content || ''
    setBackDraft(value)
    setBackOriginal(value)
    setCloseEditConfirm(false)
    setEditingBack(true)
  }
  function requestCloseBack() {
    if(backDraft!==backOriginal) setCloseEditConfirm(true)
    else setEditingBack(false)
  }

  const visibleMessages=messages
  return (
    <div class="chat">
      <div class="chat__body">
        <div class="chat__scroll" ref={scrollRef} onScroll={checkBottom}>
          {!entryId && readinessError && (
            <div class="chat__guide">
              <ErrorLine error={readinessError}/>
              <button type="button" class="icon-btn icon-btn--text chat__settings-link" onClick={onOpenSettings}>{S.openSettings}</button>
            </div>
          )}
          {!entryId && !readinessError && (
            <div class="chat__empty">
              <div class="chat__empty-line">{S.chatEmpty}</div>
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
            </div>
          )}
        </div>
        {away && (
          <button
            type="button"
            class={running ? 'down-btn down-btn--live' : 'down-btn'}
            aria-label={running ? S.replying : S.scrollDown}
            title={running ? S.replying : S.scrollDown}
            onClick={() => {
              const el = scrollRef.current
              if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
            }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M6 10l6 6 6-6" />
            </svg>
          </button>
        )}
      </div>
      {(notice || error) && (
        <div class="chat__feedback">
          {notice && <div class="chat__notice">{notice}</div>}
          {error && <div class="chat__error"><ErrorLine error={error} />{settingsRequired && <button type="button" class="icon-btn icon-btn--text chat__settings-link" onClick={onOpenSettings}>{S.openSettings}</button>}</div>}
        </div>
      )}
      {editingBack && (
        <Modal onClose={requestCloseBack}>
          <section class="dialog back-editor" role="dialog" aria-modal="true" aria-labelledby="back-editor-title">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={requestCloseBack}><CloseIcon /></button>
            <div class="back-editor__eyebrow">{S.backEditorEyebrow}</div>
            <h2 class="dialog__title" id="back-editor-title">{S.editBackTitle}</h2>
            <textarea class="back-editor__input" rows={14} value={backDraft} onInput={(e)=>setBackDraft(e.currentTarget.value)} />
            <div class="back-editor__footer">
              <button type="button" class="icon-btn icon-btn--text" onClick={requestCloseBack}>{S.cancel}</button>
              <button type="button" class="icon-btn icon-btn--primary" disabled={running} onClick={saveEditedBack}>{S.save}</button>
            </div>
          </section>
        </Modal>
      )}
      {closeEditConfirm && (
        <Modal onClose={()=>setCloseEditConfirm(false)}>
          <div class="dialog">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close} onClick={()=>setCloseEditConfirm(false)}><CloseIcon /></button>
            <h2 class="dialog__title">{S.unsavedTitle}</h2><div class="dialog__line">{S.unsavedLine}</div>
            <div class="dialog__actions"><button class="icon-btn icon-btn--text" onClick={()=>setCloseEditConfirm(false)}>{S.cancel}</button><button class="icon-btn icon-btn--primary" onClick={()=>{setCloseEditConfirm(false);setEditingBack(false)}}>{S.discard}</button></div>
          </div>
        </Modal>
      )}
      <Composer key={entryId || 'new'} serviceId={serviceId}
        onServiceChange={selectService} sentence={sentence} page={page}
        onSentenceChange={setSentence} onPageChange={setPage}
        onSubmit={submit} disabled={running} books={books} bookId={selectedBookId}
        onBookChange={setSelectedBookId} showBookSelect={!entryId} />
      {overwritePrompt && (
        <Modal>
          <div class="dialog" role="dialog" aria-modal="true">
            <button type="button" class="dialog__close" aria-label={S.close} title={S.close}
              onClick={()=>setOverwritePrompt(null)}><CloseIcon /></button>
            <h2 class="dialog__title">{S.backOverwriteTitle}</h2>
            <div class="dialog__line">{S.backOverwriteLine}</div>
            <div class="dialog__actions">
              <button class="icon-btn icon-btn--text" onClick={()=>doRegenerate(overwritePrompt,false)}>{S.backOverwriteNo}</button>
              <button class="icon-btn icon-btn--primary" onClick={()=>doRegenerate(overwritePrompt,true)}>{S.backOverwriteYes}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

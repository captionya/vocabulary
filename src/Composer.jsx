import { useRef, useState } from 'preact/hooks'
import { S } from './strings.js'
import { ModelPicker } from './ModelPicker.jsx'

function PlusIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
}
function SendIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
}

/** @param {{serviceId:string, onServiceChange:(id:string)=>Promise<boolean>, sentence:string, page:string, onSentenceChange:(v:string)=>void, onPageChange:(v:string)=>void, onSubmit:(v:string)=>Promise<boolean>, disabled?:boolean}} p */
export function Composer({serviceId,onServiceChange,sentence,page,onSentenceChange,onPageChange,onSubmit,disabled=false,books=[],bookId=null,onBookChange,showBookSelect=false}) {
  const [text,setText]=useState('')
  const [open,setOpen]=useState(false)
  const [pickerOpen,setPickerOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const area=useRef(null)
  function grow() {
    const el=area.current
    if(!el) return
    el.style.height='auto'
    el.style.height=Math.min(el.scrollHeight,120)+'px'
  }
  function canSend() { return !busy && !disabled && !!text.trim() }
  async function send() {
    if(busy||disabled||!text.trim()) return
    setBusy(true)
    let ok=false
    try { ok=await onSubmit(text) } finally { setBusy(false) }
    if(ok) { setText(''); grow() }
  }
  function onKeyDown(e) {
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&canSend()) { e.preventDefault(); send() }
  }
  return <div class="composer">
    {open && <div class="composer__options">
      <button type="button" class="composer__model-change" onClick={()=>setPickerOpen(true)}>
        <span>{S.modelChange}</span><span>›</span>
      </button>
      <input class="composer__field" value={sentence} placeholder={S.fieldContext} onInput={e=>onSentenceChange(e.currentTarget.value)} />
      <input class="composer__field" value={page} placeholder={S.fieldPage} onInput={e=>onPageChange(e.currentTarget.value)} />
      {showBookSelect && <select class="composer__field" value={bookId || ''} aria-label={S.bookSelect} onChange={e=>onBookChange(e.currentTarget.value || null)}>
        <option value="">{S.bookUncategorized}</option>
        {books.map(book=><option key={book.id} value={book.id}>{book.name}</option>)}
      </select>}
    </div>}
    <div class="composer__bar">
      <button class="bar-btn" type="button" aria-label={S.morePlus} aria-expanded={open} onClick={()=>setOpen(!open)}><PlusIcon /></button>
      <textarea ref={area} class="composer__input" rows={1} value={text} placeholder={disabled?S.composerBusy:S.inputPlaceholder}
        autocapitalize="none" autocorrect="off" spellcheck={false} onInput={e=>{setText(e.currentTarget.value);grow()}} onKeyDown={onKeyDown} />
      <button class="bar-btn bar-btn--send" type="button" aria-label={S.send} disabled={busy||disabled||!text.trim()} onClick={send}><SendIcon /></button>
    </div>
    <div class="composer__hint">{S.enterToSend}</div>
    {pickerOpen && <ModelPicker selectedId={serviceId} onSelect={onServiceChange} onClose={()=>setPickerOpen(false)} applyDefault={false} actionLabel={S.modelUse} />}
  </div>
}

import { useRef, useState } from 'preact/hooks'
import { S } from './strings.js'

function PlusIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
}
function SendIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
}

/** @param {{serviceId:string,services:Array, onServiceChange:(id:string)=>void, sentence:string, page:string, onSentenceChange:(v:string)=>void, onPageChange:(v:string)=>void, onSubmit:(v:string)=>Promise<boolean>, disabled?:boolean}} p */
export function Composer({serviceId,services,onServiceChange,sentence,page,onSentenceChange,onPageChange,onSubmit,disabled=false}) {
  const [text,setText]=useState('')
  const [open,setOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const area=useRef(null)

  function grow() {
    const el=area.current
    if(!el) return
    el.style.height='auto'
    el.style.height=Math.min(el.scrollHeight,120)+'px'
  }
  async function send() {
    if(busy||disabled||!text.trim()) return
    setBusy(true)
    let ok=false
    try { ok=await onSubmit(text) } finally { setBusy(false) }
    if(ok) {
      setText('')
      grow()
    }
  }
  function onKeyDown(e) {
    if(e.key==='Enter'&&!e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  return (
    <div class="composer">
      {open && (
        <div class="composer__options">
          <div class="composer__option-title">{S.modelForChat}</div>
          <div class="composer__models">
            {services.map((service)=>(
              <button key={service.id} type="button"
                class={serviceId===service.id?'model-chip model-chip--active':'model-chip'}
                aria-pressed={serviceId===service.id}
                onClick={()=>onServiceChange(service.id)}>
                {service.name}{service.keyFilled?'':' · '+S.keyMissing}{service.keyFilled?'':' · '+S.keyMissing}
              </button>
            ))}
          </div>
          <input class="composer__field" value={sentence} placeholder={S.fieldContext}
            onInput={(e)=>onSentenceChange(e.currentTarget.value)} />
          <input class="composer__field" value={page} placeholder={S.fieldPage}
            onInput={(e)=>onPageChange(e.currentTarget.value)} />
        </div>
      )}
      <div class="composer__bar">
        <button class="bar-btn" type="button" aria-label={S.morePlus}
          aria-expanded={open} onClick={()=>setOpen(!open)}>
          <PlusIcon />
        </button>
        <textarea ref={area} class="composer__input" rows={1} value={text}
          placeholder={disabled?S.composerBusy:S.inputPlaceholder}
          autocapitalize="none" autocorrect="off" spellcheck={false}
          onInput={(e)=>{setText(e.currentTarget.value);grow()}}
          onKeyDown={onKeyDown} />
        <button class="bar-btn bar-btn--send" type="button" aria-label={S.send}
          disabled={busy||disabled||!text.trim()} onClick={send}>
          <SendIcon />
        </button>
      </div>
      <div class="composer__hint">{S.enterToSend}</div>
    </div>
  )
}

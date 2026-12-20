import { useEffect, useRef, useState } from 'preact/hooks'
import { S } from './strings.js'
import { SoundIcon } from './Icons.jsx'
import { canSpeak, speakText } from './speech.js'
import './pronounce.css'

const FAIL_TEXT = {
  unsupported: S.errSpeechUnsupported,
  noVoice: S.errSpeechNoVoice,
  failed: S.errSpeechFailed,
}

/** 音标 + 朗读按钮；没有音标也没有朗读能力时什么都不渲染。 */
export function Pronounce({ word, phonetic = '', align = 'left' }) {
  const [note, setNote] = useState('')
  const timerRef = useRef(0)
  const supported = canSpeak()
  const ipa = String(phonetic || '').trim()

  useEffect(() => () => clearTimeout(timerRef.current), [])

  if (!ipa && !supported) return null

  async function handleSpeak() {
    const result = await speakText(word)
    if (result.ok) { setNote(''); return }
    setNote(FAIL_TEXT[result.reason] || S.errSpeechFailed)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setNote(''), 2500)
  }

  return (
    <div class={'pronounce pronounce--' + align} role="group" aria-label={S.speak}>
      {ipa && <span class="pronounce__ipa">{ipa}</span>}
      {supported && (
        <button type="button" class="pronounce__btn" aria-label={S.speak} title={S.speak} onClick={handleSpeak}>
          <SoundIcon size={16} />
        </button>
      )}
      {note && <span class="pronounce__note" role="status">{note}</span>}
    </div>
  )
}
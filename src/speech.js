/**
 * 发音模块（硬规则 7）：只有一个入口 speak(text, { accent, rate })，
 * 用手机浏览器自带的语音朗读。其他代码不直接碰 speechSynthesis。
 */
import { S } from './strings.js'

const LANGS = { us: 'en-US', uk: 'en-GB' }

/**
 * kind：
 *  unsupported  浏览器没有朗读功能
 *  noVoice      设备没有英文语音
 *  failed       朗读过程中出错
 */
export class SpeechError extends Error {
  /**
   * @param {'unsupported'|'noVoice'|'failed'} kind
   * @param {string} [detail]
   */
  constructor(kind, detail = '') {
    super(kind)
    this.name = 'SpeechError'
    this.kind = kind
    this.detail = detail
  }
}

const norm = (lang) => String(lang || '').toLowerCase().replace('_', '-')

/**
 * 朗读一段英文。读完（或被下一次朗读打断）时 resolve；出错时 reject SpeechError。
 * 必须在点击等用户操作里直接调用（iPhone 要求）。
 * @param {string} text
 * @param {{accent?: 'us'|'uk', rate?: number}} [options]
 * @returns {Promise<void>}
 */
export function speak(text, { accent = 'us', rate = 1 } = {}) {
  return new Promise((resolve, reject) => {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      reject(new SpeechError('unsupported', '这个浏览器里没有 speechSynthesis'))
      return
    }
    const content = String(text || '').trim()
    if (!content) {
      resolve()
      return
    }
    const lang = LANGS[accent] || LANGS.us

    const start = (voices) => {
      const english = voices.filter((v) => norm(v.lang).startsWith('en'))
      if (voices.length > 0 && english.length === 0) {
        reject(new SpeechError('noVoice', `语音列表里共 ${voices.length} 个，没有英文语音`))
        return
      }
      const voice =
        english.find((v) => norm(v.lang) === norm(lang)) ||
        english.find((v) => norm(v.lang).startsWith('en')) ||
        null
      const u = new SpeechSynthesisUtterance(content)
      u.lang = lang
      u.rate = Math.min(1.5, Math.max(0.5, Number(rate) || 1))
      if (voice) u.voice = voice
      u.onend = () => resolve()
      u.onerror = (ev) => {
        const code = ev && ev.error
        if (code === 'interrupted' || code === 'canceled') resolve()
        else reject(new SpeechError('failed', `SpeechSynthesisErrorEvent: ${code || '未知'}`))
      }
      synth.cancel()
      synth.speak(u)
    }

    const voices = synth.getVoices()
    if (voices.length > 0) {
      start(voices) // 同步走，保证还在用户点击的那一下里
      return
    }
    // 有些浏览器第一次还没加载好语音列表：等一下再开始，等不到也照样尝试
    let done = false
    const go = () => {
      if (done) return
      done = true
      synth.removeEventListener('voiceschanged', go)
      start(synth.getVoices())
    }
    synth.addEventListener('voiceschanged', go)
    setTimeout(go, 800)
  })
}

/**
 * 把朗读错误转成界面上统一的样子：一句话原因加可展开详情。
 * @param {unknown} e
 * @returns {{text: string, detail: string}}
 */
export function speechUiError(e) {
  if (e instanceof SpeechError) {
    const text =
      { unsupported: S.errSpeechUnsupported, noVoice: S.errSpeechNoVoice, failed: S.errSpeechFailed }[
        e.kind
      ] || S.errSpeechFailed
    return { text, detail: e.detail }
  }
  const err = /** @type {any} */ (e)
  return {
    text: S.errSpeechFailed,
    detail: `${(err && err.name) || 'Error'}: ${(err && err.message) || String(e)}`,
  }
}

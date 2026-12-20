/**
 * 朗读唯一入口：安卓走本地 Capacitor 插件 Speak（系统 TextToSpeech），
 * 网页 / PWA 预演走浏览器自带 speechSynthesis。其他模块不要直接调用 TTS。
 */
import { Capacitor, registerPlugin } from '@capacitor/core'

const Speak = registerPlugin('Speak')
const LANG = 'en-US'

export function canSpeak() {
  if (Capacitor.isNativePlatform()) return true
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function'
}

async function speakNative(text) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await Speak.speak({ text, lang: LANG, rate: 1 })
      return { ok: true }
    } catch (e) {
      const code = String(e?.message || e || '')
      if (code.includes('notReady')) {
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 350))
          continue
        }
        return { ok: false, reason: 'failed' }
      }
      if (code.includes('unavailable')) return { ok: false, reason: 'unsupported' }
      if (code.includes('noEnglishVoice')) return { ok: false, reason: 'noVoice' }
      return { ok: false, reason: 'failed' }
    }
  }
  return { ok: false, reason: 'failed' }
}

export async function speakText(text) {
  const value = String(text || '').trim()
  if (!value) return { ok: false, reason: 'failed' }
  if (Capacitor.isNativePlatform()) return speakNative(value)
  if (!canSpeak()) return { ok: false, reason: 'unsupported' }
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(value)
    utterance.lang = LANG
    utterance.rate = 1
    synth.speak(utterance)
    return { ok: true }
  } catch (_) {
    return { ok: false, reason: 'failed' }
  }
}
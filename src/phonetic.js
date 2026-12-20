/**
 * 音标查询：只读 dictionaryapi.dev，查到就写入 entry.phonetic（不阻塞生成与复习）。
 * 所有读写都经过 storage.js；不升数据库版本，phonetic 是可选字段。
 */
import { getEntry, putEntry } from './storage.js'

const API_BASE = 'https://api.dictionaryapi.dev/api/v2/entries/en/'
const ATTEMPT_TIMEOUT_MS = 8000
const attempted = new Set()

function cleanIpa(value) {
  const inner = String(value || '').trim().replace(/^[/\[]+/, '').replace(/[/\]]+$/, '').trim()
  return inner ? `/${inner}/` : ''
}

export function pickPhonetic(payload) {
  if (!Array.isArray(payload)) return ''
  for (const item of payload) {
    const direct = cleanIpa(item?.phonetic)
    if (direct) return direct
    for (const p of item?.phonetics || []) {
      const text = cleanIpa(p?.text)
      if (text) return text
    }
  }
  return ''
}

export async function lookupPhonetic(word) {
  const value = String(word || '').trim()
  if (!value || value.length > 64 || !/[A-Za-z]/.test(value)) return ''
  const key = value.toLowerCase()
  if (attempted.has(key)) return ''
  attempted.add(key)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
  try {
    const res = await fetch(`${API_BASE}${encodeURIComponent(value)}`, { signal: controller.signal })
    if (!res.ok) return ''
    return pickPhonetic(await res.json())
  } catch (_) {
    return ''
  } finally {
    clearTimeout(timer)
  }
}

export async function ensurePhonetic(entryId) {
  try {
    const entry = await getEntry(entryId)
    if (!entry || entry.status !== 'explained') return ''
    if (entry.phonetic) return entry.phonetic
    const phonetic = await lookupPhonetic(entry.word)
    if (!phonetic) return ''
    const fresh = await getEntry(entryId)
    if (!fresh) return ''
    if (!fresh.phonetic) await putEntry({ ...fresh, phonetic }, { touch: false })
    return phonetic
  } catch (_) {
    return ''
  }
}
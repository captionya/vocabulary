/**
 * 备份导出、导入与提醒。密钥和访问口令永不进入备份。
 */
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { DB_VERSION, getSetting, idbRequest, normalizeWord, runTransaction, setSetting, todayLocal } from './storage.js'
export const BACKUP_FORMAT = 'english-vocab-backup'
const DAY_MS = 86400000
const DATA_STORES = ['entries','messages','reviewLog','books','deletions']
export class BackupError extends Error {
  constructor(kind, detail = '') { super(kind); this.name = 'BackupError'; this.kind = kind; this.detail = detail }
}
const describe = (e) => e ? `${e.name || 'Error'}: ${e.message || String(e)}` : ''
const BACKUP_MIGRATIONS = {
  2(data) { data.entries = []; data.messages = []; data.reviewLog = [] },
}
export async function buildBackup() {
  const data = await runTransaction(DATA_STORES, 'readonly', async (tx) => {
    const out = {}
    for (const name of DATA_STORES) out[name] = await idbRequest(tx.objectStore(name).getAll())
    return out
  })
  return { format: BACKUP_FORMAT, dbVersion: DB_VERSION, exportedAt: Date.now(), deviceId: await getSetting('deviceId'), data }
}
export async function saveTextFile(filename, text) {
  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({
      path: filename,
      data: text,
      directory: Directory.Cache,
      encoding: 'utf8',
    })
    try {
      await Share.share({
        title: '英语学习备份',
        files: [saved.uri],
        dialogTitle: '保存英语学习备份',
      })
      return true
    } catch (e) {
      const message = String(e?.message || e || '').toLowerCase()
      if (e?.name === 'AbortError' || message.includes('cancel')) return false
      throw e
    }
  }
  const file = new File([text], filename, { type: 'application/json' })
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true }
    catch (e) { if (e?.name === 'AbortError') return false }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a')
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return true
}
export async function exportBackup() {
  const backup = await buildBackup()
  const done = await saveTextFile(`english-vocab-backup-${todayLocal()}.json`, JSON.stringify(backup))
  if (done) await setSetting('lastExportAt', Date.now())
  return { done, entryCount: backup.data.entries.length }
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
export function parseBackup(text) {
  let obj
  try { obj = JSON.parse(text) } catch (e) { throw new BackupError('invalid', `不是 JSON：${describe(e)}`) }
  if (!isObject(obj) || obj.format !== BACKUP_FORMAT) throw new BackupError('invalid', '缺少或不匹配 format 字段')
  if (!Number.isInteger(obj.dbVersion) || obj.dbVersion < 1) throw new BackupError('noVersion', `dbVersion = ${JSON.stringify(obj.dbVersion)}`)
  if (obj.dbVersion > DB_VERSION) throw new BackupError('tooNew', `备份版本 ${obj.dbVersion}，应用版本 ${DB_VERSION}`)
  if (!isObject(obj.data)) throw new BackupError('invalid', '缺少 data')
  for (const name of DATA_STORES) if (!Array.isArray(obj.data[name])) throw new BackupError('invalid', `data.${name} 不是列表`)
  const data = obj.data
  try {
    for (let v = obj.dbVersion + 1; v <= DB_VERSION; v++) {
      if (!BACKUP_MIGRATIONS[v]) throw new Error(`缺少备份升级函数：版本 ${v}`)
      BACKUP_MIGRATIONS[v](data)
    }
  } catch (e) { throw new BackupError('migration', describe(e)) }
  data.entries.forEach((e, i) => {
    if (!isObject(e) || typeof e.id !== 'string' || typeof e.word !== 'string') throw new BackupError('invalid', `entries[${i}] 缺少 id 或 word`)
  })
  for (const name of ['messages','reviewLog']) data[name].forEach((r,i) => {
    if (!isObject(r) || typeof r.id !== 'string' || typeof r.entryId !== 'string') throw new BackupError('invalid', `${name}[${i}] 缺少 id 或 entryId`)
  })
  data.books.forEach((b,i) => { if (!isObject(b) || typeof b.id !== 'string') throw new BackupError('invalid', `books[${i}] 缺少 id`) })
  return { version: DB_VERSION, data }
}
export async function planImport(data) {
  const local = await runTransaction(['entries','books'], 'readonly', async (tx) => ({
    entries: await idbRequest(tx.objectStore('entries').getAll()),
    bookIds: await idbRequest(tx.objectStore('books').getAllKeys()),
  }))
  const localById = new Map(local.entries.map((e) => [e.id,e]))
  const takenWords = new Set(local.entries.map((e) => normalizeWord(e.word)))
  const sorted = [...data.entries].sort((a,b) => (a.createdAt || 0)-(b.createdAt || 0))
  const accepted = new Map()
  let added=0, updated=0, skipped=0
  for (const e of sorted) {
    const old = localById.get(e.id)
    if (old) { if ((e.updatedAt || 0) > (old.updatedAt || 0)) { accepted.set(e.id,e); updated++ } continue }
    const key = normalizeWord(e.word)
    if (takenWords.has(key)) { skipped++; continue }
    takenWords.add(key); accepted.set(e.id,e); added++
  }
  const present = new Set([...localById.keys(),...accepted.keys()])
  const messages = data.messages.filter((m) => present.has(m.entryId))
  const reviewLog = data.reviewLog.filter((r) => present.has(r.entryId))
  const localBooks = new Set(local.bookIds)
  const books = data.books.filter((b) => !localBooks.has(b.id))
  return { added, updated, skipped, newBooks: books.length, entries:[...accepted.values()], messages, reviewLog, books }
}
export async function applyImport(plan) {
  await runTransaction(['entries','messages','reviewLog','books'], 'readwrite', async (tx) => {
    for (const [name,rows] of Object.entries({entries:plan.entries.map((e)=>({...e,schemaVersion:DB_VERSION})),messages:plan.messages,reviewLog:plan.reviewLog,books:plan.books})) {
      await Promise.all(rows.map((r)=>idbRequest(tx.objectStore(name).put(r))))
    }
  })
}
export async function getCounts() {
  return runTransaction(DATA_STORES, 'readonly', async (tx) => {
    const out = {}; for (const name of DATA_STORES) out[name] = await idbRequest(tx.objectStore(name).count()); return out
  })
}
export function daysSince(timestamp) { return Math.floor((Date.now()-timestamp)/DAY_MS) }
export async function getBackupReminder() {
  const counts = await getCounts()
  if (!counts.entries) return null
  const last = await getSetting('lastExportAt')
  if (!last) return { never:true, days:0 }
  return Date.now()-last > 7*DAY_MS ? { never:false, days:daysSince(last) } : null
}

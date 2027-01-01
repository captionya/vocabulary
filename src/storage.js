/**
 * IndexedDB 统一存储层。所有数据读写只能经过本模块。
 * V2：条目统一为单词/词组；AI 对话与背面分开保存。
 */
import { effectiveDueOf } from './schedule.js'

const DB_NAME = 'english-vocab'
export const DB_VERSION = 2

/**
 * @typedef {{id:string,status:'pending'|'explained'|'failed',bookId:string|null,word:string,phonetic?:string,fsrs?:{due:string,card:{due:string,stability:number,difficulty:number,elapsed_days:number,scheduled_days:number,learning_steps:number,reps:number,lapses:number,state:number,last_review:string|null},lastRating?:string,updatedAt?:number},occurrences:Array<{sentence?:string,bookId:string|null,pageNumber?:string,createdAt:number}>,note:string,back:string,backEdited:boolean,source?:{service:string,model:string,generatedAt:number,firstTurnPrompt:string},review?:{level:number,nextDue:string|null,graduated:boolean},createdAt:number,updatedAt:number,schemaVersion:number}} Entry
 */
const MIGRATIONS = {
  1(db) {
    const entries = db.createObjectStore('entries', { keyPath: 'id' })
    entries.createIndex('nextDue', 'review.nextDue')
    entries.createIndex('status', 'status')
    entries.createIndex('bookId', 'bookId')
    db.createObjectStore('messages', { keyPath: 'id' }).createIndex('entryId', 'entryId')
    db.createObjectStore('reviewLog', { keyPath: 'id' }).createIndex('entryId', 'entryId')
    db.createObjectStore('books', { keyPath: 'id' })
    db.createObjectStore('deletions', { keyPath: 'id' })
    db.createObjectStore('settings', { keyPath: 'key' })
    db.createObjectStore('secrets', { keyPath: 'key' })
  },
  2(db, tx) {
    for (const name of ['entries', 'messages', 'reviewLog']) tx.objectStore(name).clear()
    const settings = tx.objectStore('settings')
    for (const key of ['autoType', 'alwaysZh', 'lastTab', 'pref.autoType', 'pref.alwaysZh', 'pref.lastTab']) {
      settings.delete(key)
    }
  },
}

export class StorageError extends Error {
  constructor(kind, message, detail = '') {
    super(message)
    this.name = 'StorageError'
    this.kind = kind
    this.detail = detail
  }
}
const describeError = (e) => e ? `${e.name || 'Error'}: ${e.message || String(e)}` : ''

export const storageInfo = { dbVersion: null, persisted: 'unknown' }
const listeners = new Set()
function emit(event) { for (const fn of listeners) fn(event) }
export function onStorageEvent(fn) { listeners.add(fn); return () => listeners.delete(fn) }

let db = null
let initPromise = null
function readExistingVersion() {
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME)
    request.onsuccess = () => { const v = request.result.version; request.result.close(); resolve(v) }
    request.onerror = () => resolve(null)
  })
}
function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new StorageError('unavailable', 'IndexedDB is not available'))
    let migrationError = null
    let request
    try { request = indexedDB.open(DB_NAME, DB_VERSION) }
    catch (e) { return reject(new StorageError('unavailable', 'indexedDB.open threw', describeError(e))) }
    request.onupgradeneeded = (event) => {
      if (event.oldVersion > 0) emit('upgrading')
      const tx = request.transaction
      try {
        for (let v = event.oldVersion + 1; v <= DB_VERSION; v++) {
          if (!MIGRATIONS[v]) throw new Error(`缺少迁移函数：版本 ${v}`)
          MIGRATIONS[v](request.result, tx)
        }
      } catch (e) {
        migrationError = e
        try { tx.abort() } catch (_) {}
      }
    }
    request.onblocked = () => emit('blocked')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      const err = request.error
      if (migrationError) return reject(new StorageError('migration', 'Migration failed', describeError(migrationError)))
      if (err?.name === 'VersionError') {
        readExistingVersion().then((v) => reject(new StorageError('tooNew', 'Database is newer than the app', `库版本 ${v ?? '未知'}，代码版本 ${DB_VERSION}`)))
      } else reject(new StorageError('open', 'Open failed', describeError(err)))
    }
  })
}
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) { storageInfo.persisted = 'unsupported'; return }
    if (await navigator.storage.persisted()) { storageInfo.persisted = 'granted'; return }
    storageInfo.persisted = (await navigator.storage.persist()) ? 'granted' : 'denied'
  } catch (_) { storageInfo.persisted = 'unsupported' }
}
export function initStorage() {
  if (!initPromise) {
    initPromise = openDatabase().then(async (opened) => {
      db = opened
      storageInfo.dbVersion = opened.version
      opened.onversionchange = () => { opened.close(); db = null; emit('stale') }
      await ensureDefaults()
      requestPersistence()
    })
  }
  return initPromise
}
async function ensureDefaults() {
  if (!(await getSetting('deviceId'))) await setSetting('deviceId', newId())
}
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`
}
export function todayLocal(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}
export function normalizeWord(word) { return String(word || '').trim().toLowerCase() }
export function idbRequest(request) {
  return new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
}
export async function runTransaction(storeNames, mode, work) {
  if (!db) throw new StorageError('closed', 'Database connection is closed')
  const tx = db.transaction(storeNames, mode)
  const done = new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error || new Error('transaction aborted')) })
  let result
  try { result = await work(tx) } catch (e) { try { tx.abort() } catch (_) {}; await done.catch(() => {}); throw e }
  await done
  return result
}
export function putEntry(entry, { touch = true } = {}) {
  const now = Date.now()
  const record = { ...entry, schemaVersion: DB_VERSION }
  if (!record.id) record.id = newId()
  if (!record.createdAt) record.createdAt = now
  if (touch || !record.updatedAt) record.updatedAt = now
  return runTransaction(['entries'], 'readwrite', async (tx) => { await idbRequest(tx.objectStore('entries').put(record)); return record })
}
export function getEntry(id) {
  return runTransaction(['entries'], 'readonly', async (tx) => (await idbRequest(tx.objectStore('entries').get(id))) || null)
}
export function getAllEntries() { return runTransaction(['entries'], 'readonly', (tx) => idbRequest(tx.objectStore('entries').getAll())) }
export function getEntriesByStatus(status) { return runTransaction(['entries'], 'readonly', (tx) => idbRequest(tx.objectStore('entries').index('status').getAll(status))) }
export async function getEntriesDue(today, { bookId } = {}) {
  const scheduler = await getSetting('reviewScheduler', 'classic')
  if (scheduler === 'fsrs') {
    const rows = await getAllEntries()
    return rows.filter((e) => {
      if (e.status !== 'explained') return false
      if (bookId !== undefined && e.bookId !== bookId) return false
      const due = effectiveDueOf(e, 'fsrs')
      return Boolean(due && due <= today)
    })
  }
  return runTransaction(['entries'], 'readonly', async (tx) => {
    const rows = await idbRequest(tx.objectStore('entries').index('nextDue').getAll(IDBKeyRange.upperBound(today)))
    return rows.filter((e) => e.status === 'explained' && e.review && !e.review.graduated && (bookId === undefined || e.bookId === bookId))
  })
}
export function findWordEntry(word) {
  const key = normalizeWord(word)
  return runTransaction(['entries'], 'readonly', async (tx) => {
    const rows = await idbRequest(tx.objectStore('entries').getAll())
    return rows.find((e) => normalizeWord(e.word) === key) || null
  })
}
async function removeEntryInTx(tx, id) {
  await idbRequest(tx.objectStore('entries').delete(id))
  for (const name of ['messages', 'reviewLog']) {
    const store = tx.objectStore(name)
    const keys = await idbRequest(store.index('entryId').getAllKeys(id))
    await Promise.all(keys.map((k) => idbRequest(store.delete(k))))
  }
  await idbRequest(tx.objectStore('deletions').put({ id, kind: 'entry', deletedAt: Date.now() }))
}
export function deleteEntry(id) {
  return runTransaction(['entries','messages','reviewLog','deletions'], 'readwrite', async (tx) => {
    if (!(await idbRequest(tx.objectStore('entries').get(id)))) return false
    await removeEntryInTx(tx, id); return true
  })
}
export function addMessage(message) {
  return runTransaction(['messages'], 'readwrite', async (tx) => {
    const store=tx.objectStore('messages')
    const rows=message.entryId ? await idbRequest(store.index('entryId').getAll(message.entryId)) : []
    const latest=rows.reduce((max,m)=>Math.max(max,m.createdAt||0),0)
    const record={...message,id:message.id||newId(),createdAt:Math.max(Date.now(),latest+1)}
    await idbRequest(store.put(record)); return record
  })
}
export function getMessages(entryId) {
  return runTransaction(['messages'], 'readonly', async (tx) => {
    const rows = await idbRequest(tx.objectStore('messages').index('entryId').getAll(entryId))
    return rows.sort((a,b) => a.createdAt-b.createdAt)
  })
}
export function deleteMessagesFrom(entryId, messageId) {
  return runTransaction(['messages'], 'readwrite', async (tx) => {
    const store = tx.objectStore('messages')
    const rows = await idbRequest(store.index('entryId').getAll(entryId))
    const target = rows.find((m) => m.id === messageId)
    if (!target) return 0
    const ordered = rows.sort((a,b) => a.createdAt-b.createdAt || a.id.localeCompare(b.id))
    const index = ordered.findIndex((m) => m.id === messageId)
    const remove = index < 0 ? [] : ordered.slice(index)
    await Promise.all(remove.map((m) => idbRequest(store.delete(m.id))))
    return remove.length
  })
}
export function addReviewLog(log) {
  const record = { ...log, id: log.id || newId(), time: log.time || Date.now() }
  return runTransaction(['reviewLog'], 'readwrite', async (tx) => { await idbRequest(tx.objectStore('reviewLog').put(record)); return record })
}
export function getReviewLogs(entryId) {
  return runTransaction(['reviewLog'], 'readonly', async (tx) => {
    const rows = await idbRequest(tx.objectStore('reviewLog').index('entryId').getAll(entryId))
    return rows.sort((a,b) => a.time-b.time)
  })
}
export function getAllReviewLogs() {
  return runTransaction(['reviewLog'], 'readonly', (tx) => idbRequest(tx.objectStore('reviewLog').getAll()))
}
export function putBook(book) {
  const record = { ...book, id: book.id || newId(), createdAt: book.createdAt || Date.now() }
  return runTransaction(['books'], 'readwrite', async (tx) => { await idbRequest(tx.objectStore('books').put(record)); return record })
}
export function getBooks() { return runTransaction(['books'], 'readonly', (tx) => idbRequest(tx.objectStore('books').getAll())) }
export function deleteBook(id) {
  return runTransaction(['entries','messages','reviewLog','books','deletions'], 'readwrite', async (tx) => {
    const ids = await idbRequest(tx.objectStore('entries').index('bookId').getAllKeys(id))
    for (const entryId of ids) await removeEntryInTx(tx, entryId)
    await idbRequest(tx.objectStore('books').delete(id))
    await idbRequest(tx.objectStore('deletions').put({ id, kind: 'book', deletedAt: Date.now() }))
    return ids.length
  })
}
/** 将一本书中的条目释放回未分类，书籍本身保留。 */
export function releaseBookEntries(id) {
  return runTransaction(['entries'], 'readwrite', async (tx) => {
    const store = tx.objectStore('entries')
    const rows = await idbRequest(store.index('bookId').getAll(id))
    const now = Date.now()
    for (const entry of rows) await idbRequest(store.put({ ...entry, bookId: null, updatedAt: now, schemaVersion: DB_VERSION }))
    return rows.length
  })
}
/**
 * 将一本书中指定的若干词条释放回未分类，书籍本身保留。
 * 单个只读-改写事务：事务内读到的 bookId 仍等于传入 bookId 的词条才处理；返回实际释放数量。
 */
export function releaseEntries(bookId, entryIds) {
  const ids = [...new Set(entryIds || [])]
  return runTransaction(['entries'], 'readwrite', async (tx) => {
    const store = tx.objectStore('entries')
    const now = Date.now()
    let count = 0
    for (const id of ids) {
      const entry = await idbRequest(store.get(id))
      if (!entry || entry.bookId !== bookId) continue
      await idbRequest(store.put({ ...entry, bookId: null, updatedAt: now, schemaVersion: DB_VERSION }))
      count += 1
    }
    return count
  })
}

export async function getSetting(key, fallback = undefined) {
  const row = await runTransaction(['settings'], 'readonly', (tx) => idbRequest(tx.objectStore('settings').get(key)))
  return row ? row.value : fallback
}
export function setSetting(key, value) { return runTransaction(['settings'], 'readwrite', (tx) => idbRequest(tx.objectStore('settings').put({ key, value }))) }
export async function getSecret(name) {
  const row = await runTransaction(['secrets'], 'readonly', (tx) => idbRequest(tx.objectStore('secrets').get(name)))
  return row ? row.value : undefined
}
export function setSecret(name, value) { return runTransaction(['secrets'], 'readwrite', (tx) => idbRequest(tx.objectStore('secrets').put({ key: name, value }))) }
export function deleteSecret(name) { return runTransaction(['secrets'], 'readwrite', (tx) => idbRequest(tx.objectStore('secrets').delete(name))) }

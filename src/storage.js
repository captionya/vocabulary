/**
 * 统一存储模块。
 * 所有读写本地数据都经过这里（硬规则 2）。
 * 导出导入、清空数据等后续功能会放在新文件里，通过 runTransaction 访问，
 * 不再覆盖这个文件。
 */

// ───────────────────────── 数据结构（JSDoc） ─────────────────────────
/**
 * 时间一律使用毫秒时间戳（number）；review.nextDue 使用本地日期字符串，如 2026-11-28。
 *
 * @typedef {Object} Occurrence 出处
 * @property {string} [sentence] 原句
 * @property {string|null} bookId 所属书籍；未分类为 null
 * @property {string} [pageNumber] 页码
 * @property {number} createdAt 记录时间
 *
 * @typedef {Object} ReviewState 复习状态
 * @property {number} level 阶梯位置，0 起，对应 1、2、4、7、15、30、60、120 天
 * @property {string|null} nextDue 本地日期字符串；毕业后为 null
 * @property {boolean} graduated 是否毕业
 *
 * @typedef {Object} Entry 单词条目
 * @property {string} id
 * @property {'pending'|'explained'|'failed'} status 待解释 / 已解释 / 失败
 * @property {string|null} bookId
 * @property {number} createdAt
 * @property {number} updatedAt
 * @property {number} schemaVersion
 * @property {string} word 首轮录入的原文（词或词组）
 * @property {Occurrence[]} occurrences 出处
 * @property {string} [note] 用户备注
 * @property {string} [back] 复习时显示的背面 Markdown 内容
 * @property {boolean} [backEdited] 背面是否被用户手动编辑
 * @property {{service: string, model: string, generatedAt: number, promptSnapshot: string}} [source] 首轮解释来源及提示词快照
 * @property {ReviewState} [review] 复习状态
 *
 * @typedef {Object} Message 对话消息
 * @property {string} id
 * @property {string} entryId
 * @property {'user'|'assistant'} role
 * @property {string} content 纯文字内容
 * @property {string} [model] AI 回复使用的型号
 * @property {number} createdAt
 *
 * @typedef {Object} ReviewLog 复习记录
 * @property {string} id
 * @property {string} entryId
 * @property {'due'|'free'} mode
 * @property {'known'|'unknown'|'reset'} result
 * @property {string} sessionId
 * @property {number} time
 *
 * @typedef {Object} Setting 设置记录
 * @property {string} key
 * @property {*} value
 *
 * @typedef {Object} Secret 密钥记录（不参与导出）
 * @property {string} key
 * @property {string} value
 *
 * @typedef {Object} Deletion 删除墓碑
 * @property {string} id
 * @property {'entry'|'book'} kind
 * @property {number} deletedAt
 */

// ───────────────────────── 常量与迁移 ─────────────────────────

/** 数据库名称：上线后不可更改，换名等于换了一个新的数据空间 */
const DB_NAME = 'english-vocab'

/** 数据库版本号：每次改数据结构必须加 1，并在 MIGRATIONS 里补对应的迁移函数 */
export const DB_VERSION = 2

/**
 * 迁移函数表：键是目标版本号。
 * 打开库时从当前库版本的下一版开始，逐个执行到 DB_VERSION。
 * 函数里抛错会让整个升级回滚，库保持原样。
 * 注意：迁移在 IndexedDB 的升级事务里同步执行，只能用这个事务里的请求。
 * @type {Record<number, (db: IDBDatabase, tx: IDBTransaction) => void>}
 */
const MIGRATIONS = {
  1(db) {
    const entries = db.createObjectStore('entries', { keyPath: 'id' })
    entries.createIndex('nextDue', 'review.nextDue')
    entries.createIndex('status', 'status')
    entries.createIndex('bookId', 'bookId') // bookId 为 null 的（未分类）不进这个索引

    db.createObjectStore('messages', { keyPath: 'id' }).createIndex('entryId', 'entryId')
    db.createObjectStore('reviewLog', { keyPath: 'id' }).createIndex('entryId', 'entryId')
    db.createObjectStore('books', { keyPath: 'id' })
    db.createObjectStore('deletions', { keyPath: 'id' })
    db.createObjectStore('settings', { keyPath: 'key' })
    db.createObjectStore('secrets', { keyPath: 'key' })
  },

  2(_db, tx) {
    // V1 条目、对话和复习日志均为测试数据；整个升级事务会保证清空操作原子完成。
    tx.objectStore('entries').clear()
    tx.objectStore('messages').clear()
    tx.objectStore('reviewLog').clear()

    // 保留其余设置，只移除 V1 中已废弃的选项。
    const settings = tx.objectStore('settings')
    settings.delete('autoType')
    settings.delete('alwaysZh')
    settings.delete('lastTab')
  },
}

// ───────────────────────── 错误类型 ─────────────────────────

/**
 * kind：
 *  tooNew      库版本高于代码版本
 *  migration   迁移失败（已回滚）
 *  unavailable 浏览器没有 IndexedDB
 *  open        其他打开失败
 *  closed      连接已关闭（被其他标签页的升级关掉了）
 */
export class StorageError extends Error {
  /**
   * @param {string} kind
   * @param {string} message
   * @param {string} [detail]
   */
  constructor(kind, message, detail = '') {
    super(message)
    this.name = 'StorageError'
    this.kind = kind
    this.detail = detail
  }
}

function describeError(e) {
  if (!e) return ''
  return `${e.name || 'Error'}: ${e.message || String(e)}`
}

// ───────────────────────── 打开数据库 ─────────────────────────

/** 给界面用的状态信息 */
export const storageInfo = {
  /** @type {number|null} */
  dbVersion: null,
  /** @type {'unknown'|'granted'|'denied'|'unsupported'} */
  persisted: 'unknown',
}

/** @type {Set<(event: 'upgrading'|'blocked'|'stale') => void>} */
const listeners = new Set()
function emit(event) {
  for (const fn of listeners) fn(event)
}

/**
 * 订阅存储事件：
 *  upgrading  正在升级已有数据
 *  blocked    升级被其他标签页挡住
 *  stale      其他标签页升级了数据库，当前连接已关闭
 * @param {(event: 'upgrading'|'blocked'|'stale') => void} fn
 * @returns {() => void} 取消订阅
 */
export function onStorageEvent(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** @type {IDBDatabase|null} */
let db = null
/** @type {Promise<void>|null} */
let initPromise = null

/** 库版本高于代码版本时，读出库里实际的版本号（只读，不改库） */
function readExistingVersion() {
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME)
    request.onsuccess = () => {
      const version = request.result.version
      request.result.close()
      resolve(version)
    }
    request.onerror = () => resolve(null)
  })
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new StorageError('unavailable', 'IndexedDB is not available'))
      return
    }
    let migrationError = null
    let request
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch (e) {
      reject(new StorageError('unavailable', 'indexedDB.open threw', describeError(e)))
      return
    }

    request.onupgradeneeded = (event) => {
      if (event.oldVersion > 0) emit('upgrading')
      const tx = request.transaction
      try {
        for (let v = event.oldVersion + 1; v <= DB_VERSION; v++) {
          const migrate = MIGRATIONS[v]
          if (!migrate) throw new Error(`缺少迁移函数：版本 ${v}`)
          migrate(request.result, tx)
        }
      } catch (e) {
        migrationError = e
        try {
          tx.abort() // 整体回滚
        } catch (_) {
          /* 已经中止 */
        }
      }
    }
    request.onblocked = () => emit('blocked')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      const err = request.error
      if (migrationError) {
        reject(new StorageError('migration', 'Migration failed', describeError(migrationError)))
      } else if (err && err.name === 'VersionError') {
        readExistingVersion().then((v) =>
          reject(
            new StorageError(
              'tooNew',
              'Database is newer than the app',
              `库版本 ${v === null ? '未知' : v}，代码版本 ${DB_VERSION}`
            )
          )
        )
      } else {
        reject(new StorageError('open', 'Open failed', describeError(err)))
      }
    }
  })
}

/** 申请浏览器的"持久存储"，结果记在 storageInfo.persisted */
export async function requestPersistence() {
  try {
    if (!navigator.storage || !navigator.storage.persist) {
      storageInfo.persisted = 'unsupported'
      return
    }
    if (await navigator.storage.persisted()) {
      storageInfo.persisted = 'granted'
      return
    }
    storageInfo.persisted = (await navigator.storage.persist()) ? 'granted' : 'denied'
  } catch (_) {
    storageInfo.persisted = 'unsupported'
  }
}

/**
 * 打开数据库（整个应用只调用一次）。
 * 失败时抛 StorageError。
 * @returns {Promise<void>}
 */
export function initStorage() {
  if (!initPromise) {
    initPromise = openDatabase().then(async (opened) => {
      db = opened
      storageInfo.dbVersion = opened.version
      opened.onversionchange = () => {
        // 其他标签页要升级数据库：立刻关闭自己的连接，让升级通过
        opened.close()
        db = null
        emit('stale')
      }
      await ensureDefaults()
      requestPersistence() // 不等待，结果出来后写进 storageInfo
    })
  }
  return initPromise
}

async function ensureDefaults() {
  const deviceId = await getSetting('deviceId')
  if (!deviceId) await setSetting('deviceId', newId())
}

// ───────────────────────── 工具函数 ─────────────────────────

/** 生成不会重复的唯一编号（UUID v4） */
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** 本地日期字符串，如 2026-11-28（到期判断用，字符串可直接比较大小） */
export function todayLocal(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 单词去重用的标准写法：去首尾空格并转小写 */
export function normalizeWord(word) {
  return String(word || '').trim().toLowerCase()
}

/** 把 IDBRequest 变成 Promise */
export function idbRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/**
 * 在一个事务里做一件事，事务提交完成后才返回。
 * work 里只能 await IndexedDB 的请求（不要 await 网络等别的东西）。
 * work 抛错则整个事务回滚。
 * @template T
 * @param {string[]} storeNames
 * @param {'readonly'|'readwrite'} mode
 * @param {(tx: IDBTransaction) => Promise<T>|T} work
 * @returns {Promise<T>}
 */
export async function runTransaction(storeNames, mode, work) {
  if (!db) throw new StorageError('closed', 'Database connection is closed')
  const tx = db.transaction(storeNames, mode)
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error || new Error('transaction aborted'))
  })
  let result
  try {
    result = await work(tx)
  } catch (e) {
    try {
      tx.abort()
    } catch (_) {
      /* 已经中止 */
    }
    await done.catch(() => {})
    throw e
  }
  await done
  return result
}

// ───────────────────────── 条目 entries ─────────────────────────

/**
 * 写入（新增或覆盖）一个条目。
 * 默认会刷新 updatedAt；导入合并时传 { touch: false } 保留原时间。
 * @param {Entry} entry
 * @param {{touch?: boolean}} [options]
 * @returns {Promise<Entry>} 实际写入的记录
 */
export function putEntry(entry, { touch = true } = {}) {
  const now = Date.now()
  const record = { ...entry, schemaVersion: DB_VERSION }
  if (!record.id) record.id = newId()
  if (!record.createdAt) record.createdAt = now
  if (touch || !record.updatedAt) record.updatedAt = now
  return runTransaction(['entries'], 'readwrite', async (tx) => {
    await idbRequest(tx.objectStore('entries').put(record))
    return record
  })
}

/** @returns {Promise<Entry|null>} */
export function getEntry(id) {
  return runTransaction(['entries'], 'readonly', async (tx) => {
    const row = await idbRequest(tx.objectStore('entries').get(id))
    return row || null
  })
}

/** @returns {Promise<Entry[]>} */
export function getAllEntries() {
  return runTransaction(['entries'], 'readonly', (tx) =>
    idbRequest(tx.objectStore('entries').getAll())
  )
}

/** @returns {Promise<Entry[]>} */
export function getEntriesByStatus(status) {
  return runTransaction(['entries'], 'readonly', (tx) =>
    idbRequest(tx.objectStore('entries').index('status').getAll(status))
  )
}

/**
 * 到期的单词：下次到期日 <= today，已解释，未毕业。
 * bookId 不传 = 所有；传了就只要这本书里的。
 * @param {string} today 本地日期字符串
 * @param {{bookId?: string|null}} [options]
 * @returns {Promise<Entry[]>}
 */
export function getEntriesDue(today, { bookId } = {}) {
  return runTransaction(['entries'], 'readonly', async (tx) => {
    const rows = await idbRequest(
      tx.objectStore('entries').index('nextDue').getAll(IDBKeyRange.upperBound(today))
    )
    return rows.filter(
      (e) =>
        e.type === 'word' &&
        e.status === 'explained' &&
        e.review &&
        !e.review.graduated &&
        (bookId === undefined || e.bookId === bookId)
    )
  })
}

/**
 * 按标准写法（小写、去首尾空格）精确查找已有的单词卡。
 * @returns {Promise<Entry|null>}
 */
export function findWordEntry(word) {
  const key = normalizeWord(word)
  return runTransaction(['entries'], 'readonly', async (tx) => {
    const rows = await idbRequest(tx.objectStore('entries').getAll())
    return rows.find((e) => e.type === 'word' && normalizeWord(e.word) === key) || null
  })
}

/** 在已打开的事务里删除一个条目及其消息、复习日志，并写墓碑 */
async function removeEntryInTx(tx, id) {
  await idbRequest(tx.objectStore('entries').delete(id))
  for (const name of ['messages', 'reviewLog']) {
    const store = tx.objectStore(name)
    const keys = await idbRequest(store.index('entryId').getAllKeys(id))
    await Promise.all(keys.map((k) => idbRequest(store.delete(k))))
  }
  await idbRequest(
    tx.objectStore('deletions').put({ id, kind: 'entry', deletedAt: Date.now() })
  )
}

/**
 * 真删一个条目（含消息、复习日志），并写一条墓碑。
 * @returns {Promise<boolean>} 条目存在并已删除返回 true
 */
export function deleteEntry(id) {
  return runTransaction(
    ['entries', 'messages', 'reviewLog', 'deletions'],
    'readwrite',
    async (tx) => {
      const existing = await idbRequest(tx.objectStore('entries').get(id))
      if (!existing) return false
      await removeEntryInTx(tx, id)
      return true
    }
  )
}

// ───────────────────────── 消息 messages ─────────────────────────

/**
 * 追加一条消息（只存追问轮次）。
 * @param {{entryId: string, role: 'user'|'assistant', content: string, model?: string}} message
 */
export function addMessage(message) {
  const record = { ...message, id: message.id || newId(), createdAt: message.createdAt || Date.now() }
  return runTransaction(['messages'], 'readwrite', async (tx) => {
    await idbRequest(tx.objectStore('messages').put(record))
    return record
  })
}

/** 某个条目的全部消息，按时间排序 */
export function getMessages(entryId) {
  return runTransaction(['messages'], 'readonly', async (tx) => {
    const rows = await idbRequest(tx.objectStore('messages').index('entryId').getAll(entryId))
    return rows.sort((a, b) => a.createdAt - b.createdAt)
  })
}

// ───────────────────────── 复习日志 reviewLog ─────────────────────────

/**
 * 追加一条复习日志。
 * @param {{entryId: string, mode: 'due'|'free', result: 'known'|'unknown'|'reset', sessionId: string, time?: number}} log
 */
export function addReviewLog(log) {
  const record = { ...log, id: log.id || newId(), time: log.time || Date.now() }
  return runTransaction(['reviewLog'], 'readwrite', async (tx) => {
    await idbRequest(tx.objectStore('reviewLog').put(record))
    return record
  })
}

/** 某个条目的全部复习日志，按时间排序 */
export function getReviewLogs(entryId) {
  return runTransaction(['reviewLog'], 'readonly', async (tx) => {
    const rows = await idbRequest(tx.objectStore('reviewLog').index('entryId').getAll(entryId))
    return rows.sort((a, b) => a.time - b.time)
  })
}

// ───────────────────────── 书籍 books ─────────────────────────

/** 新增或覆盖一本书 */
export function putBook(book) {
  const record = { ...book, id: book.id || newId(), createdAt: book.createdAt || Date.now() }
  return runTransaction(['books'], 'readwrite', async (tx) => {
    await idbRequest(tx.objectStore('books').put(record))
    return record
  })
}

export function getBooks() {
  return runTransaction(['books'], 'readonly', (tx) =>
    idbRequest(tx.objectStore('books').getAll())
  )
}

/**
 * 删除一本书：所属这本书的条目连同消息、复习日志一起真删；
 * 每个被删条目各写一条墓碑，书本身也写一条。
 * @returns {Promise<number>} 被一并删除的条目数
 */
export function deleteBook(id) {
  return runTransaction(
    ['entries', 'messages', 'reviewLog', 'books', 'deletions'],
    'readwrite',
    async (tx) => {
      const entryIds = await idbRequest(tx.objectStore('entries').index('bookId').getAllKeys(id))
      for (const entryId of entryIds) await removeEntryInTx(tx, entryId)
      await idbRequest(tx.objectStore('books').delete(id))
      await idbRequest(
        tx.objectStore('deletions').put({ id, kind: 'book', deletedAt: Date.now() })
      )
      return entryIds.length
    }
  )
}

// ───────────────────────── 设置 settings ─────────────────────────

export async function getSetting(key, fallback = undefined) {
  const row = await runTransaction(['settings'], 'readonly', (tx) =>
    idbRequest(tx.objectStore('settings').get(key))
  )
  return row ? row.value : fallback
}

export function setSetting(key, value) {
  return runTransaction(['settings'], 'readwrite', async (tx) => {
    await idbRequest(tx.objectStore('settings').put({ key, value }))
  })
}

// ───────────────────────── 密钥 secrets ─────────────────────────
// 模型 key 和代理访问口令。只存在这个浏览器里，导出时排除。

export async function getSecret(name) {
  const row = await runTransaction(['secrets'], 'readonly', (tx) =>
    idbRequest(tx.objectStore('secrets').get(name))
  )
  return row ? row.value : undefined
}

export function setSecret(name, value) {
  return runTransaction(['secrets'], 'readwrite', async (tx) => {
    await idbRequest(tx.objectStore('secrets').put({ key: name, value }))
  })
}

export function deleteSecret(name) {
  return runTransaction(['secrets'], 'readwrite', async (tx) => {
    await idbRequest(tx.objectStore('secrets').delete(name))
  })
}

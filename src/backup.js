/**
 * 导出导入与备份提醒。
 * 只通过 storage.js 导出的接口读写数据，不改 storage.js。
 *
 * 备份文件结构：
 * { format, dbVersion, exportedAt, deviceId,
 *   data: { entries, messages, reviewLog, books, deletions } }
 * 不含 settings（deviceId 除外）和 secrets（模型 key、访问口令）。
 */
import {
  DB_VERSION,
  getSetting,
  idbRequest,
  normalizeWord,
  runTransaction,
  setSetting,
  todayLocal,
} from './storage.js'

export const BACKUP_FORMAT = 'english-vocab-backup'
const DAY_MS = 24 * 60 * 60 * 1000
const REMINDER_AFTER_DAYS = 7
const DATA_STORES = ['entries', 'messages', 'reviewLog', 'books', 'deletions']

/**
 * kind：
 *  invalid    不是有效的备份文件
 *  noVersion  缺少版本号
 *  tooNew     备份版本高于当前应用
 *  migration  备份升级失败
 */
export class BackupError extends Error {
  /**
   * @param {'invalid'|'noVersion'|'tooNew'|'migration'} kind
   * @param {string} [detail]
   */
  constructor(kind, detail = '') {
    super(kind)
    this.name = 'BackupError'
    this.kind = kind
    this.detail = detail
  }
}

function describe(e) {
  if (!e) return ''
  return `${e.name || 'Error'}: ${e.message || String(e)}`
}

/**
 * 备份升级函数表：键是目标版本号，函数把 data 就地改成该版本的结构。
 * 每次升 DB_VERSION，必须在这里补对应的函数（目前只有版本 1，所以是空的）。
 * @type {Record<number, (data: any) => void>}
 */
const BACKUP_MIGRATIONS = {
  2(data) {
    // V1 备份中的条目、对话和复习日志均为测试数据；保留书籍与删除墓碑。
    data.entries = []
    data.messages = []
    data.reviewLog = []
  },
}

// ───────────────────────── 导出 ─────────────────────────

/** 读出全部数据，组装成备份对象（不含密钥） */
export async function buildBackup() {
  const data = await runTransaction(DATA_STORES, 'readonly', async (tx) => {
    const out = {}
    for (const name of DATA_STORES) out[name] = await idbRequest(tx.objectStore(name).getAll())
    return out
  })
  const deviceId = await getSetting('deviceId')
  return { format: BACKUP_FORMAT, dbVersion: DB_VERSION, exportedAt: Date.now(), deviceId, data }
}

/**
 * 把文本存成文件交给用户。
 * iPhone 走系统分享面板（选"存储到文件"），其他设备普通下载。
 * @returns {Promise<boolean>} 用户取消分享时返回 false
 */
export async function saveTextFile(filename, text) {
  const file = new File([text], filename, { type: 'application/json' })
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (e) {
      if (e && e.name === 'AbortError') return false
      // 其他情况（例如分享被系统拒绝）改用普通下载
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return true
}

/**
 * 导出全部数据。成功后记下"上次导出时间"。
 * @returns {Promise<{done: boolean, entryCount: number}>}
 */
export async function exportBackup() {
  const backup = await buildBackup()
  const filename = `english-vocab-backup-${todayLocal()}.json`
  const done = await saveTextFile(filename, JSON.stringify(backup))
  if (done) await setSetting('lastExportAt', Date.now())
  return { done, entryCount: backup.data.entries.length }
}

// ───────────────────────── 导入 ─────────────────────────

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/**
 * 解析并检查备份文件：格式、版本、结构；版本较低时先升级。
 * @param {string} text
 * @returns {{version: number, data: any}}
 */
export function parseBackup(text) {
  let obj
  try {
    obj = JSON.parse(text)
  } catch (e) {
    throw new BackupError('invalid', `不是 JSON：${describe(e)}`)
  }
  if (!isObject(obj) || obj.format !== BACKUP_FORMAT) {
    throw new BackupError('invalid', '缺少或不匹配 format 字段')
  }
  if (typeof obj.dbVersion !== 'number' || !Number.isInteger(obj.dbVersion) || obj.dbVersion < 1) {
    throw new BackupError('noVersion', `dbVersion = ${JSON.stringify(obj.dbVersion)}`)
  }
  if (obj.dbVersion > DB_VERSION) {
    throw new BackupError('tooNew', `备份版本 ${obj.dbVersion}，应用版本 ${DB_VERSION}`)
  }
  if (!isObject(obj.data)) throw new BackupError('invalid', '缺少 data')
  for (const name of DATA_STORES) {
    if (!Array.isArray(obj.data[name])) throw new BackupError('invalid', `data.${name} 不是列表`)
  }

  const data = obj.data
  try {
    for (let v = obj.dbVersion + 1; v <= DB_VERSION; v++) {
      const migrate = BACKUP_MIGRATIONS[v]
      if (!migrate) throw new Error(`缺少备份升级函数：版本 ${v}`)
      migrate(data)
    }
  } catch (e) {
    throw new BackupError('migration', describe(e))
  }

  data.entries.forEach((e, i) => {
    if (!isObject(e) || typeof e.id !== 'string' || (e.type !== 'word' && e.type !== 'sentence')) {
      throw new BackupError('invalid', `entries[${i}] 缺少 id 或 type 不对`)
    }
    if (e.type === 'word' && typeof e.word !== 'string') {
      throw new BackupError('invalid', `entries[${i}] 是单词但没有 word`)
    }
  })
  for (const name of ['messages', 'reviewLog']) {
    data[name].forEach((r, i) => {
      if (!isObject(r) || typeof r.id !== 'string' || typeof r.entryId !== 'string') {
        throw new BackupError('invalid', `${name}[${i}] 缺少 id 或 entryId`)
      }
    })
  }
  data.books.forEach((b, i) => {
    if (!isObject(b) || typeof b.id !== 'string') {
      throw new BackupError('invalid', `books[${i}] 缺少 id`)
    }
  })

  return { version: obj.dbVersion, data }
}

/**
 * 对照本地数据，算出合并计划（不写入）。
 * 规则：同编号取更新时间较新的；重复词（小写去空格后相同、编号不同）整张跳过，
 * 连同它的消息和复习日志；句子不去重；书籍按编号合并（本地有就保留本地）；
 * 备份里的墓碑一律忽略。
 */
export async function planImport(data) {
  const local = await runTransaction(['entries', 'books'], 'readonly', async (tx) => ({
    entries: await idbRequest(tx.objectStore('entries').getAll()),
    bookIds: await idbRequest(tx.objectStore('books').getAllKeys()),
  }))

  const localById = new Map(local.entries.map((e) => [e.id, e]))
  const takenWords = new Set(
    local.entries.filter((e) => e.type === 'word').map((e) => normalizeWord(e.word))
  )

  const sorted = [...data.entries].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  /** @type {Map<string, any>} */
  const accepted = new Map()
  let added = 0
  let updated = 0
  let skipped = 0

  for (const e of sorted) {
    const existing = localById.get(e.id)
    if (existing) {
      if ((e.updatedAt || 0) > (existing.updatedAt || 0)) {
        accepted.set(e.id, e)
        updated++
      }
      continue
    }
    if (e.type === 'word') {
      const key = normalizeWord(e.word)
      if (takenWords.has(key)) {
        skipped++
        continue
      }
      takenWords.add(key)
    }
    accepted.set(e.id, e)
    added++
  }

  // 导入之后会存在的条目：本地原有的加上这次接受的。它们的消息和日志才合并
  const present = new Set([...localById.keys(), ...accepted.keys()])
  const messages = data.messages.filter((m) => present.has(m.entryId))
  const reviewLog = data.reviewLog.filter((r) => present.has(r.entryId))
  const localBooks = new Set(local.bookIds)
  const books = data.books.filter((b) => !localBooks.has(b.id))

  return {
    added,
    updated,
    skipped,
    newBooks: books.length,
    entries: [...accepted.values()],
    messages,
    reviewLog,
    books,
  }
}

/**
 * 执行合并，一个事务，失败整体回滚。只增改，不删除任何本地记录，也不碰墓碑。
 */
export async function applyImport(plan) {
  await runTransaction(['entries', 'messages', 'reviewLog', 'books'], 'readwrite', async (tx) => {
    const put = (name, rows) =>
      Promise.all(rows.map((r) => idbRequest(tx.objectStore(name).put(r))))
    await put(
      'entries',
      plan.entries.map((e) => ({ ...e, schemaVersion: DB_VERSION }))
    )
    await put('messages', plan.messages)
    await put('reviewLog', plan.reviewLog)
    await put('books', plan.books)
  })
}

// ───────────────────────── 统计与备份提醒 ─────────────────────────

/** 各表的记录数 */
export async function getCounts() {
  return runTransaction(DATA_STORES, 'readonly', async (tx) => {
    const out = {}
    for (const name of DATA_STORES) out[name] = await idbRequest(tx.objectStore(name).count())
    return out
  })
}

/** 距离某个时间过了几整天 */
export function daysSince(timestamp) {
  return Math.floor((Date.now() - timestamp) / DAY_MS)
}

/**
 * 是否需要显示备份提醒：有数据，且从未导出或距上次导出超过 7 天。
 * @returns {Promise<null|{never: boolean, days: number}>}
 */
export async function getBackupReminder() {
  const counts = await getCounts()
  if (counts.entries === 0) return null
  const last = await getSetting('lastExportAt')
  if (!last) return { never: true, days: 0 }
  if (Date.now() - last > REMINDER_AFTER_DAYS * DAY_MS) {
    return { never: false, days: daysSince(last) }
  }
  return null
}

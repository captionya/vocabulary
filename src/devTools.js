/**
 * 开发用工具（M0 验收后连同设置页里的隐藏入口一起删掉）。
 * 测试数据都以 zztest 开头，并把编号记在 settings 的 devTestIds 里
 * （settings 不进导出文件），方便清理。
 */
import {
  addMessage,
  addReviewLog,
  deleteEntry,
  DB_VERSION,
  getAllEntries,
  getEntry,
  getSetting,
  idbRequest,
  newId,
  putBook,
  putEntry,
  runTransaction,
  setSetting,
  todayLocal,
} from './storage.js'
import { buildBackup, saveTextFile } from './backup.js'
import { S, fmt } from './strings.js'

const DAY = 86400000

/** 预览链接（xxx.项目名.pages.dev）或本机；固定正式链接（项目名.pages.dev）返回 false */
export function isPreviewHost() {
  const h = location.hostname
  if (h === 'localhost' || h === '127.0.0.1') return true
  return h.endsWith('.pages.dev') && h.split('.').length >= 4
}

async function getTracked() {
  return (await getSetting('devTestIds')) || { entries: [], books: [] }
}

function sampleWord(word, extra = {}) {
  const now = Date.now()
  return {
    id: newId(),
    type: 'word',
    status: 'explained',
    bookId: null,
    createdAt: now,
    updatedAt: now,
    source: { service: 'devtools', model: 'none', generatedAt: now, promptVersion: '0' },
    word,
    lemma: word,
    occurrences: [{ sentence: '', bookId: null, pageNumber: '', createdAt: now }],
    note: '',
    senses: [
      { definition: { en: 'test', zh: '测试' }, examples: [{ en: 'A test.', zh: '一个测试。' }] },
    ],
    phonetic: '',
    review: { level: 0, nextDue: todayLocal(), graduated: false },
    ...extra,
  }
}

/** 生成 3 个词（其中 apple 带一条消息和一条日志，cherry 在一本书里）和 1 个句子 */
export async function generateTestData() {
  const now = Date.now()
  const book = await putBook({ name: 'zztest-book' })
  const apple = sampleWord('zztest-apple')
  const banana = sampleWord('zztest-banana')
  const cherry = sampleWord('zztest-cherry', { bookId: book.id })
  const text = 'zztest sentence. It has one segment.'
  const sentence = {
    id: newId(),
    type: 'sentence',
    status: 'explained',
    bookId: null,
    createdAt: now,
    updatedAt: now,
    source: { service: 'devtools', model: 'none', generatedAt: now, promptVersion: '0' },
    original: text,
    sourceName: '',
    pageNumber: '',
    segments: [{ original: text, simplified: 'A test sentence.' }],
    linkedWordIds: [],
  }
  const list = [apple, banana, cherry, sentence]
  for (const e of list) await putEntry(e)
  await addMessage({ entryId: apple.id, role: 'user', content: 'zztest message' })
  await addReviewLog({ entryId: apple.id, mode: 'due', result: 'known', sessionId: 'zztest' })

  const tracked = await getTracked()
  tracked.entries.push(...list.map((e) => e.id))
  tracked.books.push(book.id)
  await setSetting('devTestIds', tracked)
  return fmt(S.devGenDone, { n: list.length })
}

/** 用正式的 deleteEntry 删掉第一个还存在的测试条目（连带消息、日志，写墓碑） */
export async function deleteOneTestEntry() {
  const tracked = await getTracked()
  for (const id of tracked.entries) {
    const e = await getEntry(id)
    if (e) {
      await deleteEntry(id)
      return fmt(S.devDelDone, { word: e.word || 'sentence' })
    }
  }
  return S.devDelNone
}

/**
 * 导出一份"改过编号"的测试备份，一次测三种情况：
 *  apple：换了新编号 → 应算"重复词"被跳过，它的消息和日志也跟着跳过
 *  banana：编号不变、更新时间更晚 → 应算"更新"
 *  date：全新的词 → 应算"新增"
 * 预期摘要：新增 1 条、跳过重复词 1 条，更新 1 条
 */
export async function exportDoctoredBackup() {
  const backup = await buildBackup()
  const { entries, messages, reviewLog } = backup.data
  const apple = entries.find((e) => e.word === 'zztest-apple')
  const banana = entries.find((e) => e.word === 'zztest-banana')
  if (!apple || !banana) throw new Error(S.devDoctoredNeed)

  const newAppleId = newId()
  backup.data.entries = entries.map((e) => {
    if (e.id === apple.id) return { ...e, id: newAppleId }
    if (e.id === banana.id) return { ...e, note: 'zztest-updated', updatedAt: Date.now() + DAY }
    return e
  })
  backup.data.entries.push({
    ...apple,
    id: newId(),
    word: 'zztest-date',
    lemma: 'zztest-date',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  })
  backup.data.messages = messages.map((m) =>
    m.entryId === apple.id ? { ...m, id: newId(), entryId: newAppleId } : m
  )
  backup.data.reviewLog = reviewLog.map((r) =>
    r.entryId === apple.id ? { ...r, id: newId(), entryId: newAppleId } : r
  )

  await saveTextFile(`english-vocab-doctored-${todayLocal()}.json`, JSON.stringify(backup))
  return S.devDoctoredDone
}

/** 彻底清理所有测试数据（含墓碑），不留痕迹 */
export async function cleanupTestData() {
  const tracked = await getTracked()
  const all = await getAllEntries()
  const ids = new Set(tracked.entries)
  for (const e of all) {
    if (e.type === 'word' && String(e.word).startsWith('zztest-')) ids.add(e.id)
    if (e.type === 'sentence' && String(e.original).startsWith('zztest ')) ids.add(e.id)
  }
  await runTransaction(
    ['entries', 'messages', 'reviewLog', 'books', 'deletions', 'settings'],
    'readwrite',
    async (tx) => {
      for (const id of ids) {
        await idbRequest(tx.objectStore('entries').delete(id))
        for (const name of ['messages', 'reviewLog']) {
          const store = tx.objectStore(name)
          const keys = await idbRequest(store.index('entryId').getAllKeys(id))
          for (const k of keys) await idbRequest(store.delete(k))
        }
        await idbRequest(tx.objectStore('deletions').delete(id))
      }
      for (const id of tracked.books) {
        await idbRequest(tx.objectStore('books').delete(id))
        await idbRequest(tx.objectStore('deletions').delete(id))
      }
      await idbRequest(tx.objectStore('settings').delete('devTestIds'))
    }
  )
  return S.devCleanDone
}

/**
 * 模拟"另一个标签页把库升级了"：用更高的版本号打开一次同名数据库。
 * 本页的连接会收到 versionchange，应弹出"应用已更新，请刷新"；
 * 刷新后代码版本低于库版本，应出现"数据来自更新的版本"整页提示。
 * 只能在预览链接上用。
 */
export function simulateUpgrade() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('english-vocab', DB_VERSION + 1)
    request.onupgradeneeded = () => {}
    request.onsuccess = () => {
      request.result.close()
      resolve(fmt(S.devSimDone, { v: DB_VERSION + 1 }))
    }
    request.onerror = () => reject(request.error)
  })
}

/**
 * 存储自检（开发用，M0 验收后删除）。
 * 写入测试数据，逐项检查，最后清理，不留痕迹。
 */
import {
  DB_VERSION,
  addMessage,
  addReviewLog,
  deleteBook,
  deleteEntry,
  deleteSecret,
  findWordEntry,
  getBooks,
  getEntriesByStatus,
  getEntriesDue,
  getEntry,
  getMessages,
  getReviewLogs,
  getSecret,
  getSetting,
  idbRequest,
  newId,
  putBook,
  putEntry,
  runTransaction,
  setSecret,
  setSetting,
  todayLocal,
} from './storage.js'

function check(condition, message) {
  if (!condition) throw new Error(message)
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
    source: { service: 'selfcheck', model: 'none', generatedAt: now, promptVersion: '0' },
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

async function tombstone(id) {
  return runTransaction(['deletions'], 'readonly', (tx) =>
    idbRequest(tx.objectStore('deletions').get(id))
  )
}

async function cleanup(ids) {
  try {
    await runTransaction(
      ['entries', 'messages', 'reviewLog', 'books', 'deletions', 'settings', 'secrets'],
      'readwrite',
      async (tx) => {
        for (const id of ids.entries) {
          await idbRequest(tx.objectStore('entries').delete(id))
          for (const name of ['messages', 'reviewLog']) {
            const store = tx.objectStore(name)
            const keys = await idbRequest(store.index('entryId').getAllKeys(id))
            for (const k of keys) await idbRequest(store.delete(k))
          }
          await idbRequest(tx.objectStore('deletions').delete(id))
        }
        for (const id of ids.books) {
          await idbRequest(tx.objectStore('books').delete(id))
          await idbRequest(tx.objectStore('deletions').delete(id))
        }
        await idbRequest(tx.objectStore('settings').delete('selfcheckKey'))
        await idbRequest(tx.objectStore('secrets').delete('selfcheckKey'))
      }
    )
  } catch (_) {
    /* 清理失败不影响结果显示 */
  }
}

/** @returns {Promise<{name: string, ok: boolean, detail: string}[]>} */
export async function runSelfCheck() {
  const results = []
  const ids = { entries: [], books: [] }

  async function step(name, fn) {
    try {
      await fn()
      results.push({ name, ok: true, detail: '' })
    } catch (e) {
      results.push({ name, ok: false, detail: String((e && e.message) || e) })
    }
  }

  try {
    const a = sampleWord('  SelfCheck-Alpha ')
    const future = sampleWord('selfcheck-future', {
      review: { level: 1, nextDue: '2999-01-01', graduated: false },
    })
    ids.entries.push(a.id, future.id)

    await step('写入并读回条目', async () => {
      await putEntry(a)
      const back = await getEntry(a.id)
      check(back, '读不回刚写入的条目')
      check(back.word === a.word, '单词内容不一致')
      check(back.schemaVersion === DB_VERSION, 'schemaVersion 不对')
      check(typeof back.updatedAt === 'number', 'updatedAt 缺失')
    })

    await step('到期索引（今天到期的在，未来的不在）', async () => {
      await putEntry(future)
      const due = await getEntriesDue(todayLocal())
      check(due.some((e) => e.id === a.id), '今天到期的词没查到')
      check(!due.some((e) => e.id === future.id), '未来到期的词被查出来了')
    })

    await step('状态索引', async () => {
      const rows = await getEntriesByStatus('explained')
      check(rows.some((e) => e.id === a.id), '按状态查不到')
    })

    await step('去重查找（小写、去空格）', async () => {
      const hit = await findWordEntry('  SELFCHECK-ALPHA  ')
      check(hit && hit.id === a.id, '没找到已有的词')
      const miss = await findWordEntry('selfcheck-none')
      check(miss === null, '不存在的词却查到了')
    })

    await step('消息与复习日志', async () => {
      await addMessage({ entryId: a.id, role: 'user', content: 'hi' })
      await addReviewLog({ entryId: a.id, mode: 'due', result: 'known', sessionId: 'selfcheck' })
      check((await getMessages(a.id)).length === 1, '消息数量不对')
      check((await getReviewLogs(a.id)).length === 1, '日志数量不对')
    })

    await step('设置与密钥读写', async () => {
      await setSetting('selfcheckKey', 42)
      check((await getSetting('selfcheckKey')) === 42, '设置读不回')
      await setSecret('selfcheckKey', 'abc')
      check((await getSecret('selfcheckKey')) === 'abc', '密钥读不回')
      await deleteSecret('selfcheckKey')
      check((await getSecret('selfcheckKey')) === undefined, '密钥没删掉')
    })

    await step('删除条目（连带消息、日志，写墓碑）', async () => {
      const removed = await deleteEntry(a.id)
      check(removed === true, 'deleteEntry 没有返回 true')
      check((await getEntry(a.id)) === null, '条目还在')
      check((await getMessages(a.id)).length === 0, '消息还在')
      check((await getReviewLogs(a.id)).length === 0, '日志还在')
      const t = await tombstone(a.id)
      check(t && t.kind === 'entry', '没有墓碑')
    })

    await step('删除书籍（连带条目，各写墓碑）', async () => {
      const book = await putBook({ name: 'selfcheck-book' })
      ids.books.push(book.id)
      const c = sampleWord('selfcheck-c', { bookId: book.id })
      const d = sampleWord('selfcheck-d', { bookId: book.id })
      ids.entries.push(c.id, d.id)
      await putEntry(c)
      await putEntry(d)
      await addMessage({ entryId: c.id, role: 'user', content: 'hi' })
      const count = await deleteBook(book.id)
      check(count === 2, `应删除 2 个条目，实际 ${count}`)
      check((await getEntry(c.id)) === null, '条目 c 还在')
      check((await getEntry(d.id)) === null, '条目 d 还在')
      check((await getMessages(c.id)).length === 0, '条目 c 的消息还在')
      check(!(await getBooks()).some((b) => b.id === book.id), '书还在')
      check((await tombstone(c.id)) && (await tombstone(d.id)), '条目墓碑缺失')
      const bt = await tombstone(book.id)
      check(bt && bt.kind === 'book', '书籍墓碑缺失')
    })
  } finally {
    await cleanup(ids)
  }

  return results
}

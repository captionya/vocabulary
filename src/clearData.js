/**
 * 清空数据：清除条目、消息、复习日志、书籍和墓碑，恢复成空白。
 * 设置、模型 key 和访问口令保留。清空本身不写墓碑。
 * 一个事务，失败整体回滚。
 */
import { idbRequest, runTransaction } from './storage.js'

const STORES = ['entries', 'messages', 'reviewLog', 'books', 'deletions']

export function clearAllData() {
  return runTransaction(STORES, 'readwrite', async (tx) => {
    for (const name of STORES) await idbRequest(tx.objectStore(name).clear())
  })
}

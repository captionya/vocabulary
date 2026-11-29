/**
 * 把各种错误转成界面上统一的样子：
 * 一句话点明原因，加一个可展开的详情（硬规则 8）。
 */
import { S } from './strings.js'
import { BackupError } from './backup.js'
import { AIError } from './ai.js'

const KIND_TEXT = {
  invalid: S.importInvalid,
  noVersion: S.importNoVersion,
  tooNew: S.importTooNew,
  migration: S.importMigrationFailed,
  noKey: S.errNoKey,
  noToken: S.errNoToken,
  network: S.errNetwork,
  badToken: S.errBadToken,
  badOrigin: S.errBadOrigin,
  rateLimit: S.errRateLimit,
  badKey: S.errBadKey,
  server: S.errServer,
  format: S.errFormat,
  interrupted: S.errInterrupted,
}

/**
 * @param {unknown} e
 * @param {string} fallback 不认识的错误显示这句
 * @returns {{text: string, detail: string}}
 */
export function toUiError(e, fallback) {
  if (e instanceof BackupError || e instanceof AIError) {
    return { text: KIND_TEXT[e.kind] || fallback, detail: e.detail }
  }
  const err = /** @type {any} */ (e)
  return { text: fallback, detail: `${(err && err.name) || 'Error'}: ${(err && err.message) || String(e)}` }
}

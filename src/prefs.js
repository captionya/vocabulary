/**
 * 用户偏好：自动判断类型、始终显示中文、口音、语速、记录页最后所在的标签。
 * 读写都经过统一的存储模块（设置表），键名统一加 pref. 前缀。
 * 数据结构没有变化（设置表本来就是键值对），所以不升数据库版本。
 */
import { getSetting, setSetting } from './storage.js'

/**
 * @typedef {Object} Prefs
 * @property {boolean} autoType 自动判断类型
 * @property {boolean} alwaysZh 始终显示中文
 * @property {'us'|'uk'} accent 口音
 * @property {number} rate 语速（朗读倍速）
 * @property {'word'|'sentence'} lastTab 记录页最后所在的标签；新建条目的类型跟随它，首次默认句子
 */

/** @type {Prefs} */
export const PREF_DEFAULTS = {
  autoType: true,
  alwaysZh: false,
  accent: 'us',
  rate: 1,
  lastTab: 'sentence',
}

const keyOf = (name) => `pref.${name}`

/** @returns {Promise<Prefs>} */
export async function loadPrefs() {
  const out = { ...PREF_DEFAULTS }
  for (const name of Object.keys(PREF_DEFAULTS)) {
    const value = await getSetting(keyOf(name))
    if (value !== undefined && typeof value === typeof PREF_DEFAULTS[name]) out[name] = value
  }
  return out
}

/**
 * @param {keyof Prefs} name
 * @param {any} value
 */
export function savePref(name, value) {
  return setSetting(keyOf(name), value)
}

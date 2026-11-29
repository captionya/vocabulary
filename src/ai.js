/**
 * AI 模块（硬规则 1）：所有和 AI 模型有关的东西都放在这里。
 * 目前只有服务清单、型号名、默认服务和"测试连接"。
 * 提示词、结果解析在 M1 加入，代理调用在步骤 6 接上。
 */
import { getSecret, getSetting, setSetting } from './storage.js'

/**
 * 服务清单。defaultModel 只是预填的型号名，用户可以在设置页改。
 * @type {{id: string, name: string, defaultModel: string}[]}
 */
export const SERVICES = [
  { id: 'glm', name: 'GLM', defaultModel: 'glm-4.5-flash' },
  { id: 'gemini', name: 'Gemini', defaultModel: 'gemini-2.5-flash' },
]

/** 代理访问口令在 secrets 表里的名字 */
export const ACCESS_TOKEN_SECRET = 'accessToken'

/** 某个服务的 key 在 secrets 表里的名字 */
export function keySecretName(serviceId) {
  return `key.${serviceId}`
}

const DEFAULT_SERVICE_SETTING = 'defaultService'

function modelNameSetting(serviceId) {
  return `modelName.${serviceId}`
}

/** @returns {{id: string, name: string, defaultModel: string}|undefined} */
export function getService(serviceId) {
  return SERVICES.find((s) => s.id === serviceId)
}

/**
 * kind：
 *  noKey          这个服务还没有填密钥
 *  noToken        还没有填访问口令
 *  proxyNotReady  代理还没有实现（步骤 6 之前）
 */
export class AIError extends Error {
  /**
   * @param {'noKey'|'noToken'|'proxyNotReady'} kind
   * @param {string} [detail]
   */
  constructor(kind, detail = '') {
    super(kind)
    this.name = 'AIError'
    this.kind = kind
    this.detail = detail
  }
}

/** 当前默认服务的编号；没设置过就是清单里的第一个（GLM） */
export async function getDefaultService() {
  const id = await getSetting(DEFAULT_SERVICE_SETTING)
  return getService(id) ? id : SERVICES[0].id
}

export function setDefaultService(serviceId) {
  if (!getService(serviceId)) throw new Error(`未知的服务：${serviceId}`)
  return setSetting(DEFAULT_SERVICE_SETTING, serviceId)
}

/** 某个服务当前使用的型号名；没改过就是预填的默认值 */
export async function getModelName(serviceId) {
  const saved = await getSetting(modelNameSetting(serviceId))
  return saved || getService(serviceId).defaultModel
}

/**
 * 保存型号名。去掉首尾空格；留空就恢复成默认值。
 * @returns {Promise<string>} 实际保存的型号名
 */
export async function setModelName(serviceId, name) {
  const value = String(name || '').trim() || getService(serviceId).defaultModel
  await setSetting(modelNameSetting(serviceId), value)
  return value
}

/**
 * 测试连接。成功就正常返回，失败抛 AIError。
 * 步骤 6 实现代理后，这里改成真的发一个极小的请求。
 */
export async function testConnection(serviceId) {
  if (!(await getSecret(keySecretName(serviceId)))) throw new AIError('noKey')
  if (!(await getSecret(ACCESS_TOKEN_SECRET))) throw new AIError('noToken')
  throw new AIError('proxyNotReady', '代理（functions/api/chat.js）在 M0 步骤 6 实现')
}

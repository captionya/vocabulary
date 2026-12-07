/**
 * 界面文案：名称 → 中文。
 * 组件里不直接写文字，一律从这里取。
 * 带 {名字} 的文案用 fmt() 填值。
 */
export const S = {
  chatEmpty: '从一个词开始，也可以直接提出问题。',
  chatEmptyNote: '解释、追问和补充语境，都在同一段对话里。',
  recordsTitle: '记录',
  recordsEmpty: '还没有记录。',
  switchPanel: '切换页面',
  newEntry: '新建条目',
  openSettings: '设置',
  settingsTitle: '设置',
  close: '关闭',
  version: '版本',
  updateReady: '有新版本可用',
  updateAction: '刷新',

  // 通用
  cancel: '取消',
  next: '继续',
  confirmAgain: '再确认一次',

  // 设置页分区
  sectionModel: '模型',
  sectionProxy: '代理',
  sectionPrompts: '提示词',
  firstTurnPromptLabel: '首轮提示词',
  firstTurnPromptNote: '只用于新条目的第一次请求；留空时直接发送输入内容。',
  personalPromptLabel: '个人提示词',
  personalPromptNote: '每轮对话都会附带；留空时不额外添加。',
  promptSaved: '提示词已保存',
  promptSaveFailed: '保存提示词失败',
  promptLoadFailed: '读取提示词失败',
  save: '保存',
  saving: '保存中…',
  sectionData: '数据',
  sectionNotes: '说明',

  dbVersion: '数据库版本',
  persistence: '持久存储',
  persistGranted: '已开启',
  persistDenied: '未获批准',
  persistUnsupported: '浏览器不支持',
  persistUnknown: '尚未检查',

  storageUpgrading: '正在升级数据',
  storageBlocked: '请关闭其他标签页后重试',
  storageStale: '应用已更新，请刷新',
  storageTooNew: '数据来自更新的版本，请更新应用',
  storageMigrationFailed: '数据升级失败，已回滚，原有数据没有改动',
  storageUnavailable: '此浏览器无法使用本地数据库',
  storageOpenFailed: '本地数据库打开失败',
  showDetail: '详情',
  retry: '重试',
  refresh: '刷新',
  checkUpdate: '检查更新',

  // 模型与密钥
  modelName: '型号',\n  modelPickerTitle: '选择模型',\n  modelSettingsEyebrow: '模型设置',\n  modelSelect: '设为当前模型',\n  modelChange: '更换模型',\n  backEditorEyebrow: '复习卡片',\n  unsavedTitle: '放弃未保存的修改？',\n  unsavedLine: '关闭后，本次修改不会保存。',\n  discard: '放弃修改',\n  copyFailed: '复制失败',
  modelDefault: '默认',
  modelSetDefault: '设为默认',
  keyRow: '密钥',
  keyFilled: '已填写',
  keyEmpty: '未填写',
  keyLabel: '{name} 密钥',
  testConnection: '测试连接',
  testing: '测试中…',
  testOk: '连接成功',
  testFailed: '连接失败',
  tokenRow: '访问口令',
  tokenLabel: '访问口令',

  // 密钥窗口
  secretCurrent: '当前：{tail}',
  secretPlaceholder: '粘贴到这里',
  secretSave: '保存',
  secretReplace: '更换',
  secretDelete: '删除',
  secretFailed: '读写本地数据失败',
  secretReplaceTitle: '更换{label}',
  secretReplaceLine: '已保存的{label}（{tail}）将被新的替换。',
  secretReplaceSoft: '输入新的并保存之后才生效，不保存就保持不变。',
  secretReplaceAgain: '下一步输入新的{label}，保存后旧的无法找回。',
  secretDeleteTitle: '删除{label}',
  secretDeleteLine: '将删除已保存的{label}（{tail}）。',
  secretDeleteAgain: '删除后无法找回，需要重新填写。',

  // 错误原因
  errNoKey: '还没有填写密钥',
  errNoToken: '还没有填写访问口令',
  errNetwork: '网络不通',
  errBadToken: '访问口令错误',
  errBadOrigin: '访问来源不在允许范围内',
  errRateLimit: '请求太频繁或额度用完，请稍后再试',
  errBadKey: '密钥或型号设置有误',
  errServer: '代理或服务出问题',
  errFormat: '模型返回的格式不合格',
  errInterrupted: '生成被中断',
  errSpeechUnsupported: '此设备不支持朗读',
  errSpeechNoVoice: '设备没有英文语音',
  errSpeechFailed: '朗读失败',

  // 录入
  tooLong: '超过 5000 字，请分开录入',
  needNetwork: '需要联网才能生成解释',
  submitFailed: '保存失败',
  goSettings: '去设置',

  // 对话页：输入栏
  typeWord: '单词',
  typeSentence: '句子',
  typeSwitch: '切换类型',
  inputPlaceholder: '输入单词、词组，或直接开始聊天',
  modelForChat: '本次对话使用的模型',
  keyMissing: '未填 key',
  composerBusy: '正在回复…',
  enterToSend: '按 Enter 发送，Shift + Enter 换行',
  entryAlreadyRunning: '这段对话正在生成中',
  send: '发送',
  morePlus: '更多选项',
  copy: '复制',
  copied: '已复制',
  fieldContext: '原句（选填）',
  fieldSource: '来源（选填）',
  fieldPage: '页码（选填）',
  composerLater: '追问功能稍后开放。想录新词，点右上角的新建。',

  // 对话页：消息与卡片
  speak: '朗读',
  showZh: '显示中文',
  senseInContext: '原句中的用法',
  occurrences: '出处',
  pageLabel: '第 {n} 页',
  sourcePrefix: '来源：{name}',
  expand: '展开',
  collapse: '收起',
  generateFailed: '生成没有完成',
  regenerate: '重新生成',
  regenerateFailed: '无法重新生成这条回复',
  editBack: '编辑背面',
  editBackTitle: '编辑复习时显示的内容',
  saveBackFailed: '保存背面失败',
  backOverwriteTitle: '背面内容已编辑',
  backOverwriteLine: '重新生成首轮回复时，是否同时用新回复覆盖你编辑过的背面？',
  backOverwriteYes: '覆盖背面',
  backOverwriteNo: '保留背面',
  loadChatFailed: '读取对话失败',
  scrollDown: '滚到底部',
  replying: '回复中…',
  existsHere: '已有这个词',
  existsDetailsAdded: '这次的原句和页码已记入那张卡片',

  // 偏好设置
  sectionPrefs: '偏好',
  prefAutoType: '自动判断类型',
  prefAlwaysZh: '始终显示中文',
  prefAccent: '口音',
  prefRate: '语速',
  on: '开',
  off: '关',
  accentUs: '美式',
  accentUk: '英式',
  rateSlow: '慢',
  rateNormal: '正常',
  rateFast: '快',

  // 导出导入
  lastExport: '上次导出',
  lastExportNever: '从未导出',
  lastExportToday: '今天',
  lastExportDays: '{n} 天前',
  exportRow: '导出备份',
  exportAction: '导出',
  exportDone: '已导出 {n} 条记录',
  exportFailed: '导出失败',
  importRow: '导入备份',
  importAction: '选择文件',
  importInvalid: '这不是有效的备份文件',
  importNoVersion: '备份文件缺少版本号，视为无效',
  importTooNew: '备份来自更新的版本，请先更新应用',
  importMigrationFailed: '备份升级失败，没有导入任何内容',
  importFailed: '导入失败，没有改动本地数据',
  importConfirmTitle: '导入备份',
  importSummary: '新增 {added} 条、跳过重复词 {skipped} 条',
  importUpdated: '更新 {n} 条（备份里的版本较新）',
  importBooks: '新增书籍 {n} 本',
  importKeep: '不会删除任何本地记录',
  importCancel: '取消',
  importConfirm: '导入',
  importDone: '已导入：新增 {added} 条、跳过重复词 {skipped} 条',

  // 清空数据
  clearRow: '清空数据',
  clearAction: '清空',
  clearTitle: '清空数据',
  clearLine: '将清除 {entries} 条条目、{books} 本书籍，以及相关的消息、复习记录和删除记录。',
  clearKeep: '设置、模型密钥和访问口令会保留。',
  clearAgain: '清空后无法恢复：{entries} 条条目、{books} 本书籍。',
  clearDone: '已清空数据',
  clearFailed: '清空失败，没有改动本地数据',

  // 备份提醒
  backupReminderNever: '还没有导出过备份',
  backupReminderDays: '已经 {n} 天没有导出备份了',

  // 说明
  iphoneNote1:
    'iPhone 请只用"添加到主屏幕"的图标来记录。Safari 网页里的数据可能被系统清理，而且和主屏幕图标里的数据互不相通。',
  iphoneNote2: '换域名等于换了新的数据空间，换之前必须先导出。',
  iphoneNote3: 'iPhone 与 Redmi Pad 之间靠导出、导入搬数据。',
}

/**
 * 把文案里的 {名字} 换成值。
 * @param {string} template
 * @param {Record<string, string|number>} values
 */
export function fmt(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in values ? String(values[k]) : ''))
}

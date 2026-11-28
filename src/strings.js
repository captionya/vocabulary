/**
 * 界面文案：名称 → 中文。
 * 组件里不直接写文字，一律从这里取。
 * 带 {名字} 的文案用 fmt() 填值。
 */
export const S = {
  chatEmpty: '录一个词，或一句话。',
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

  // 备份提醒
  backupReminderNever: '还没有导出过备份',
  backupReminderDays: '已经 {n} 天没有导出备份了',

  // 开发用（M0 验收后删除）
  devSelfCheck: '存储自检',
  devRunning: '检查中…',
  devPass: '通过',
  devFail: '失败',
  devCounts: '本地数据',
  devCountsValue: '条目 {entries}，消息 {messages}，日志 {reviewLog}，书籍 {books}，墓碑 {deletions}',
  devGen: '生成测试数据',
  devGenDone: '已生成 {n} 条测试条目',
  devDelOne: '删除一条测试条目',
  devDelDone: '已删除：{word}',
  devDelNone: '没有可删除的测试条目',
  devDoctored: '导出改编号的测试备份',
  devDoctoredDone: '已导出改编号的测试备份',
  devDoctoredNeed: '请先生成测试数据',
  devClean: '清理测试数据',
  devCleanDone: '已清理',
  devSim: '模拟库升级',
  devSimNote: '仅限预览链接。点击后这个预览的数据库版本会变高，之后这个预览链接不能再用',
  devSimOnlyPreview: '仅预览链接可用',
  devSimDone: '已把数据库升到版本 {v}',
}

/**
 * 把文案里的 {名字} 换成值。
 * @param {string} template
 * @param {Record<string, string|number>} values
 */
export function fmt(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in values ? String(values[k]) : ''))
}

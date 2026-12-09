import { useEffect, useState } from 'preact/hooks'
import { S } from './strings.js'
import { StorageError, getSetting, initStorage, onStorageEvent } from './storage.js'
import { applyTheme } from './theme.js'
import './gate.css'

/** 单页提示：一句话原因 + 可选按钮 + 可展开的详情 */
function GatePage({ message, detail, action }) {
  return (
    <div class="overlay">
      <div class="content">
        <div class="gate">
          <p class="gate__message">{message}</p>
          {action && (
            <button class="icon-btn icon-btn--text" onClick={action.run}>
              {action.label}
            </button>
          )}
          {detail && (
            <details class="gate__detail">
              <summary>{S.showDetail}</summary>
              <pre>{detail}</pre>
            </details>
          )}
        </div>
      </div>
    </div>
  )
}

function reload() {
  location.reload()
}

/** 先让浏览器检查新版本，再刷新（联网优先的缓存策略下，刷新会拿到最新文件） */
async function checkForUpdate() {
  try {
    const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration())
    if (reg) await reg.update()
  } catch (_) {
    /* 检查失败也照样刷新 */
  }
  location.reload()
}

/**
 * 数据库闸门：库打开成功才渲染应用本体。
 * 其余情况显示对应的整页提示。
 */
export function StorageGate({ children }) {
  const [phase, setPhase] = useState('opening')
  const [failure, setFailure] = useState(null)

  useEffect(() => {
    const off = onStorageEvent((event) => {
      if (event === 'upgrading') setPhase('upgrading')
      else if (event === 'blocked') setPhase('blocked')
      else if (event === 'stale') setPhase('stale')
    })
    initStorage()
      .then(() => getSetting('theme'))
      .then((value) => {
        applyTheme(value || 'system')
        setPhase('ready')
      })
      .catch((e) => {
        setFailure(e)
        setPhase(e instanceof StorageError ? e.kind : 'open')
      })
    return off
  }, [])

  const detail = failure && (failure.detail || failure.message)

  switch (phase) {
    case 'ready':
      return <>{children}</>
    case 'opening':
      return null
    case 'upgrading':
      return <GatePage message={S.storageUpgrading} />
    case 'blocked':
      // 其他标签页关闭后，原来的打开请求会自动继续；按钮是兜底
      return <GatePage message={S.storageBlocked} action={{ label: S.retry, run: reload }} />
    case 'stale':
      return <GatePage message={S.storageStale} action={{ label: S.refresh, run: reload }} />
    case 'tooNew':
      return (
        <GatePage
          message={S.storageTooNew}
          detail={detail}
          action={{ label: S.checkUpdate, run: checkForUpdate }}
        />
      )
    case 'migration':
      return (
        <GatePage
          message={S.storageMigrationFailed}
          detail={detail}
          action={{ label: S.retry, run: reload }}
        />
      )
    case 'unavailable':
      return <GatePage message={S.storageUnavailable} detail={detail} />
    default:
      return (
        <GatePage
          message={S.storageOpenFailed}
          detail={detail}
          action={{ label: S.retry, run: reload }}
        />
      )
  }
}

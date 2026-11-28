import { useEffect, useState } from 'preact/hooks'
import { S } from './strings.js'
import { registerSW, applyUpdate } from './registerSW.js'

/** 注册 service worker，并在有新版本时显示一条安静的提示 */
export function UpdateBanner() {
  const [reg, setReg] = useState(null)

  useEffect(() => {
    registerSW((r) => setReg(r))
  }, [])

  if (!reg) return null
  return (
    <div class="update">
      <span>{S.updateReady}</span>
      <button class="update__btn" onClick={() => applyUpdate(reg)}>
        {S.updateAction}
      </button>
    </div>
  )
}

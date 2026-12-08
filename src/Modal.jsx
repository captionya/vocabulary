import { useEffect } from 'preact/hooks'
import { createPortal } from 'preact/compat'

/**
 * 将弹窗挂载到 document.body，避免被抽屉的 transform 改变 fixed 定位基准。
 * 只有显式传入 onClose 时，点击遮罩本身才会关闭。
 */
export function Modal({ children, onClose }) {
  useEffect(() => {
    if (!onClose) return
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <div
      class="dialog-mask"
      onClick={onClose ? (event) => {
        if (event.target === event.currentTarget) onClose()
      } : undefined}
    >
      {children}
    </div>,
    document.body
  )
}

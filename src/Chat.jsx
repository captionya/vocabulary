/**
 * M1 第一批的过渡页。
 * 旧的类型/结构化卡片界面已退出；完整对话界面在 M1 第二批接入。
 * 本阶段保留页面外壳与设置入口，避免旧 UI 继续读写已废弃的数据结构。
 */
import { S } from './strings.js'
export function Chat() {
  return (
    <div class="chat">
      <div class="chat__body">
        <div class="chat__scroll">
          <div class="chat__inner chat__inner--empty">
            <div class="empty">{S.chatTransition}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

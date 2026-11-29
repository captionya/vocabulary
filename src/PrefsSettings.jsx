/** 设置页的"偏好"分区：自动判断类型、始终显示中文、口音、语速 */
import { S } from './strings.js'
import './chat.css'

function Options({ value, options, onChange }) {
  return (
    <div class="opt-group">
      {options.map(([v, label]) => (
        <button key={String(v)} aria-pressed={value === v} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

const ON_OFF = [
  [true, S.on],
  [false, S.off],
]

/**
 * @param {object} p
 * @param {import('./prefs.js').Prefs} p.prefs
 * @param {(name: string, value: any) => void} p.onPref
 */
export function PrefsSettings({ prefs, onPref }) {
  return (
    <div>
      <div class="section-title">{S.sectionPrefs}</div>
      <div class="row">
        <span>{S.prefAutoType}</span>
        <Options value={prefs.autoType} options={ON_OFF} onChange={(v) => onPref('autoType', v)} />
      </div>
      <div class="row">
        <span>{S.prefAlwaysZh}</span>
        <Options value={prefs.alwaysZh} options={ON_OFF} onChange={(v) => onPref('alwaysZh', v)} />
      </div>
      <div class="row">
        <span>{S.prefAccent}</span>
        <Options
          value={prefs.accent}
          options={[
            ['us', S.accentUs],
            ['uk', S.accentUk],
          ]}
          onChange={(v) => onPref('accent', v)}
        />
      </div>
      <div class="row">
        <span>{S.prefRate}</span>
        <Options
          value={prefs.rate}
          options={[
            [0.8, S.rateSlow],
            [1, S.rateNormal],
            [1.2, S.rateFast],
          ]}
          onChange={(v) => onPref('rate', v)}
        />
      </div>
    </div>
  )
}

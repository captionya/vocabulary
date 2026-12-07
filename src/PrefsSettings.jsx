/** 设置页的朗读偏好。 */
import { S } from './strings.js'
import './chat.css'
function Options({value,options,onChange}) {
  return <div class="opt-group">{options.map(([v,label])=><button key={String(v)} aria-pressed={value===v} onClick={()=>onChange(v)}>{label}</button>)}</div>
}
/** @param {{prefs:import('./prefs.js').Prefs,onPref:(name:string,value:any)=>void}} p */
export function PrefsSettings({prefs,onPref}) {
  return <div>
    <div class="section-title">{S.sectionPrefs}</div>
    <div class="row"><span>{S.prefAccent}</span><Options value={prefs.accent} options={ [['us',S.accentUs],['uk',S.accentUk]] } onChange={(v)=>onPref('accent',v)} /></div>
    <div class="row"><span>{S.prefRate}</span><Options value={prefs.rate} options={ [[0.8,S.rateSlow],[1,S.rateNormal],[1.2,S.rateFast]] } onChange={(v)=>onPref('rate',v)} /></div>
  </div>
}

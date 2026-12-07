/** 仅保留仍属于 V1 的朗读偏好。旧的类型与中文开关已在 DB V2 迁移中移除。 */
import { getSetting, setSetting } from './storage.js'
/** @typedef {{accent:'us'|'uk',rate:number}} Prefs */
export const PREF_DEFAULTS = { accent:'us', rate:1 }
const keyOf=(name)=>`pref.${name}`
export async function loadPrefs() {
  const out={...PREF_DEFAULTS}
  for(const name of Object.keys(PREF_DEFAULTS)) {
    const value=await getSetting(keyOf(name))
    if(value!==undefined && typeof value===typeof PREF_DEFAULTS[name]) out[name]=value
  }
  return out
}
export function savePref(name,value) {
  if(!Object.prototype.hasOwnProperty.call(PREF_DEFAULTS,name)) return Promise.resolve()
  return setSetting(keyOf(name),value)
}

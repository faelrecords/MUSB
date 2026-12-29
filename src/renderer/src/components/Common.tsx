import { Lock, LockOpen, Minus, Settings } from 'lucide-react'
import type { AppSnapshot } from '../../../shared/types'
import { useTexts } from '../lib/texts'

export function BrandMark({ size = 20 }: { size?: number }) {
  return <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" /><path d="M17.6 11.3C16.6 9.3 14.6 8.3 12.3 8.3 9.1 8.3 7 10 7 12.3 7 18 18.2 14 18.2 19.7 18.2 22 16 23.7 12.6 23.7 9.9 23.7 7.7 22.6 6.7 20.6M25 6.9v18.2" /></svg>
}

/** The buttons that every bar has: lock it in place, open the settings and hide it. */
export function BarActions({ state, onState, onToast }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  const { bar, common } = useTexts()
  const { barLocked } = state.settings
  const lock = () => void window.sidehum.updateSettings({ barLocked: !barLocked }).then(onState, () => onToast(common.notSaved))
  return <>
    <button className="ibtn lock-button" onClick={lock} aria-pressed={barLocked} aria-label={bar.lock} title={barLocked ? bar.unlockHint : bar.lockHint}>{barLocked ? <Lock size={16} /> : <LockOpen size={16} />}</button>
    <SettingsButton newVersion={state.newVersion} />
    <HideButton />
  </>
}

export function SettingsButton({ newVersion = null }: { newVersion?: string | null }) {
  const { common } = useTexts()
  const news = newVersion && common.newVersion(newVersion)
  return <button className="ibtn settings-button" onClick={() => void window.sidehum.openSettings()} aria-label={news ? `${common.openSettings}. ${news}` : common.openSettings} title={news || common.settings}><Settings size={18} />{news && <i className="news-dot" />}</button>
}

export function HideButton() {
  const { common } = useTexts()
  return <button className="ibtn" onClick={() => void window.sidehum.hideSidebar()} aria-label={common.hide} title={common.hideHint}><Minus size={18} /></button>
}

/** The name goes on the input, so that the note is not read as part of it. */
export function Toggle({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange(value: boolean): void }) {
  return <label className="row toggle-row"><span className="row-text"><strong>{label}</strong>{note && <small>{note}</small>}</span><input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(event) => onChange(event.target.checked)} /><i /></label>
}

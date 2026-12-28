import type { RefObject } from 'react'
import type {
  AppSnapshot,
  AudioSnapshot,
  MediaPlaylist,
  MediaSession,
  MediaSnapshot,
  MarketSnapshot,
  PeripheralBatterySnapshot,
  ShortcutItem
} from '../../../shared/types'

export interface ExpandedProps {
  state: AppSnapshot
  media: MediaSnapshot
  audio: AudioSnapshot
  market: MarketSnapshot
  peripherals: PeripheralBatterySnapshot
  session: MediaSession | null
  selectedSessionId: string | null
  now: number
  onSelectSession(id: string): void
  onState(state: AppSnapshot): void
  onMarket(market: MarketSnapshot): void
  onToast(message: string): void
  onAddShortcut(): void
  onEditShortcut(item: ShortcutItem): void
  onAddFocusLink(): void
  playingVideoId: string | null
  onPlayVideo(id: string): void
  onCloseVideo(): void
  onAddPlaylist(): void
  onEditPlaylist(playlist: MediaPlaylist): void
  onHide(): void
  onOpenSettings(): void
  settingsButtonRef: RefObject<HTMLButtonElement | null>
}

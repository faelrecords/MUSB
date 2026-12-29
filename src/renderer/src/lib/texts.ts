import { createContext, useContext } from 'react'
import { texts, type Texts } from '../../../shared/i18n'

/** Texts in the language of the interface. App sets it from the settings. */
export const TextsContext = createContext<Texts>(texts.pt)
export const useTexts = () => useContext(TextsContext)

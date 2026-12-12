import { createContext, useContext } from 'react'

/** The page behind any open preview modal; navigation highlights follow this one. */
export const PageLocationContext = createContext({ pathname: '/', search: '' })
export const usePageLocation = () => useContext(PageLocationContext)

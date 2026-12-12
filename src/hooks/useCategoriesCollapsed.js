import { useCallback, useSyncExternalStore } from 'react'
import { CATEGORIES_KEY, readStorage, writeStorage } from '../lib/storage.js'

// One shared value: the desktop sidebar, the tablet rail and the phone drawer all follow it.
const listeners = new Set()
const read = () => readStorage(CATEGORIES_KEY) === '1'
let memory = read()

const subscribe = (listener) => {
  listeners.add(listener)
  const onStorage = (event) => {
    if (event.key !== CATEGORIES_KEY) return
    memory = read()
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** Whether the category list in the navigation is folded away. Remembered between visits. */
export function useCategoriesCollapsed() {
  const collapsed = useSyncExternalStore(subscribe, () => memory)
  const toggle = useCallback(() => {
    memory = !memory
    writeStorage(CATEGORIES_KEY, memory ? '1' : '0')
    listeners.forEach((listener) => listener())
  }, [])
  return [collapsed, toggle]
}

import { useEffect, useRef } from 'react'

/** Focuses a menu's main button and lets the arrow keys move between its buttons. */
export function useMenuKeys<T extends HTMLElement>() {
  const menuRef = useRef<T>(null)

  useEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    menu.querySelector<HTMLElement>('[data-primary]')?.focus({ preventScroll: true })

    const onKeyDown = (event: KeyboardEvent) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.code]
      if (!step) return
      event.preventDefault()
      const buttons = [...menu.querySelectorAll<HTMLElement>('button, summary')].filter((item) =>
        // Leaves out what a closed section hides.
        item.checkVisibility({ contentVisibilityAuto: true }),
      )
      const current = buttons.indexOf(document.activeElement as HTMLElement)
      buttons[(current + step + buttons.length) % buttons.length]?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return menuRef
}

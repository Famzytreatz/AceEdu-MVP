import { useEffect, useRef } from "react"

// Elements that can receive keyboard focus inside a dialog or navigation drawer.
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",")

function getFocusableElements(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hasAttribute("hidden") &&
      element.getAttribute("aria-hidden") !== "true" &&
      (element.offsetWidth > 0 ||
        element.offsetHeight > 0 ||
        element.getClientRects().length > 0),
  )
}

// Keeps keyboard focus inside an open dialog/drawer, closes on Escape, and
// returns focus to the control that opened it once the container closes.
export default function useFocusTrap(
  containerRef,
  active,
  {
    onEscape,
    initialFocusRef,
    initialFocusSelector,
    restoreFocus = true,
  } = {},
) {
  const onEscapeRef = useRef(onEscape)
  onEscapeRef.current = onEscape

  const initialFocusRefHolder = useRef({ initialFocusRef, initialFocusSelector })
  initialFocusRefHolder.current = { initialFocusRef, initialFocusSelector }

  useEffect(() => {
    if (!active) return undefined
    const container = containerRef.current
    if (!container) return undefined

    const previouslyFocused = document.activeElement
    const { initialFocusRef: preferredRef, initialFocusSelector } =
      initialFocusRefHolder.current
    const preferredElement =
      preferredRef?.current ||
      (initialFocusSelector
        ? container.querySelector(initialFocusSelector)
        : null)
    const initialElement =
      preferredElement || getFocusableElements(container)[0] || container

    initialElement.focus?.({ preventScroll: true })

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (onEscapeRef.current) {
          event.preventDefault()
          onEscapeRef.current(event)
        }
        return
      }

      if (event.key !== "Tab") return

      const focusable = getFocusableElements(container)
      if (!focusable.length) {
        event.preventDefault()
        container.focus({ preventScroll: true })
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const activeElement = document.activeElement

      if (event.shiftKey) {
        if (activeElement === first || !container.contains(activeElement)) {
          event.preventDefault()
          last.focus({ preventScroll: true })
        }
      } else if (
        activeElement === last ||
        !container.contains(activeElement)
      ) {
        event.preventDefault()
        first.focus({ preventScroll: true })
      }
    }

    document.addEventListener("keydown", handleKeyDown)

    return () => {
      document.removeEventListener("keydown", handleKeyDown)
      if (
        restoreFocus &&
        previouslyFocused instanceof HTMLElement &&
        document.contains(previouslyFocused)
      ) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [active, containerRef, restoreFocus])
}

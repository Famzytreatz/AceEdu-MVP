
import { useEffect, useRef, useState } from "react"
import { X } from "lucide-react"
import Brand from "../common/Brand"
import Button from "../ui/Button"
import useFocusTrap from "../../hooks/useFocusTrap"
import "./Header.css"

// Navigation destinations are kept in one array and rendered below with map().
const links = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
]

// Header receives onOpenModal from HomePage so its Login and Get Started buttons can open the shared modal.
export default function Header({ onOpenModal }) {
  // Tracks whether the mobile navigation drawer is open.
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const closeButtonRef = useRef(null)
  const navRef = useRef(null)

  // Trap keyboard focus inside the mobile drawer and support Escape to close it.
  useFocusTrap(navRef, menuOpen, {
    onEscape: () => {
      setMenuOpen(false)
      menuButtonRef.current?.focus({ preventScroll: true })
    },
    initialFocusRef: closeButtonRef,
    restoreFocus: false,
  })

  // If the viewport grows to desktop size, close the mobile drawer; remove the listener on cleanup.
  useEffect(() => {
    const closeOnDesktop = () => window.innerWidth > 768 && setMenuOpen(false)
    window.addEventListener("resize", closeOnDesktop)
    return () => window.removeEventListener("resize", closeOnDesktop)
  }, [])

  // Lock background scroll while the mobile drawer is open.
  useEffect(() => {
    if (!menuOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])

  // Close the mobile drawer and return keyboard focus to the menu button.
  const closeMenuAndReturnFocus = () => {
    setMenuOpen(false)
    menuButtonRef.current?.focus({ preventScroll: true })
  }

  return (
    <header className="site-header" id="top">
      <Brand />
      <nav
        ref={navRef}
        className={`site-nav ${menuOpen ? "site-nav--open" : ""}`}
        id="mobile-navigation"
        aria-label="Main navigation"
      >
        <div className="site-nav__mobile-head">
          <Brand />
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeMenuAndReturnFocus}
            aria-label="Close menu"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        {/* Render each navigation link from the links array. Selecting one closes the mobile menu. */}
        {links.map((link) => (
          <a key={link.href} href={link.href} onClick={closeMenuAndReturnFocus}>
            {link.label}
          </a>
        ))}
        <button
          type="button"
          className="site-nav__link"
          onClick={() => {
            closeMenuAndReturnFocus()
            onOpenModal("demo")
          }}
        >
          Contact
        </button>
        <Button
          variant="secondary"
          className="button--compact site-nav__login"
          onClick={() => {
            closeMenuAndReturnFocus()
            onOpenModal("login")
          }}
        >
          Login
        </Button>
        <Button
          className="button--compact"
          onClick={() => {
            closeMenuAndReturnFocus()
            onOpenModal("started")
          }}
        >
          Get Started
        </Button>
      </nav>
      {/* The scrim stays mounted so it can fade in and out with the drawer. */}
      <button
        className={`nav-scrim ${menuOpen ? "nav-scrim--open" : ""}`}
        type="button"
        onClick={closeMenuAndReturnFocus}
        aria-label="Close menu"
        aria-hidden={!menuOpen}
        tabIndex={menuOpen ? 0 : -1}
      />
      <div className="mobile-access">
        <button type="button" onClick={() => onOpenModal("login")}>
          Login
        </button>
        <button
          ref={menuButtonRef}
          className="mobile-menu-button"
          type="button"
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          onClick={() => setMenuOpen(true)}
        >
          <img src="/assets/b3376.svg" alt="" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}


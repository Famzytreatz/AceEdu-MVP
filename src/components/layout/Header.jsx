
import { useEffect, useRef, useState } from "react"
import { X } from "lucide-react"
import Brand from "../common/Brand"
import Button from "../ui/Button"
import "./Header.css"

// Navigation destinations are kept in one array and rendered below with map().
const links = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#contact", label: "Contact" },
]

// Header receives onOpenModal from HomePage so its Login and Get Started buttons can open the shared modal.
export default function Header({ onOpenModal }) {
  // Tracks whether the mobile navigation drawer is open.
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const closeButtonRef = useRef(null)

  // If the viewport grows to desktop size, close the mobile drawer; remove the listener on cleanup.
  useEffect(() => {
    const closeOnDesktop = () => window.innerWidth > 768 && setMenuOpen(false)
    window.addEventListener("resize", closeOnDesktop)
    return () => window.removeEventListener("resize", closeOnDesktop)
  }, [])

  // Lock background scroll while the mobile drawer is open and support Escape to close it.
  useEffect(() => {
    if (!menuOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false)
        menuButtonRef.current?.focus({ preventScroll: true })
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    closeButtonRef.current?.focus({ preventScroll: true })
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [menuOpen])

  // Reuse this handler wherever a navigation action should close the drawer.
  const closeMenu = () => setMenuOpen(false)
  const closeMenuAndReturnFocus = () => {
    setMenuOpen(false)
    menuButtonRef.current?.focus({ preventScroll: true })
  }

  return (
    <header className="site-header" id="top">
      <Brand />
      <nav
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
          <a key={link.href} href={link.href} onClick={closeMenu}>
            {link.label}
          </a>
        ))}
        <Button
          variant="secondary"
          className="button--compact site-nav__login"
          onClick={() => {
            closeMenu()
            onOpenModal("login")
          }}
        >
          Login
        </Button>
        <Button
          className="button--compact"
          onClick={() => {
            closeMenu()
            onOpenModal("started")
          }}
        >
          Get Started
        </Button>
      </nav>
      {/* Render the backdrop only while the mobile menu is open. */}
      {menuOpen && (
        <button
          className="nav-scrim"
          type="button"
          onClick={closeMenuAndReturnFocus}
          aria-label="Close menu"
        />
      )}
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
          aria-label="Open menu"
          onClick={() => setMenuOpen(true)}
        >
          <img src="/assets/b3376.svg" alt="" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}


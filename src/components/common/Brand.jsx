
import "./Brand.css"

// Shared AceEdu logo. The footer prop selects footer-specific styling and image assets.
export default function Brand({ footer = false }) {
  return (
    <a
      // The conditional class lets CSS style the footer logo differently from the header logo.
      className={`brand ${footer ? "brand--footer" : ""}`}
      href="#top"
      aria-label="AceEdu home"
    >
      <span className="brand__mark">
        <picture>
          <img
            src={footer ? "/assets/23c0b.svg" : "/assets/76f42.svg"}
            alt=""
            aria-hidden="true"
          />
        </picture>
      </span>
      <span className="brand__name">
        Ace<span>Edu</span>
      </span>
    </a>
  )
}


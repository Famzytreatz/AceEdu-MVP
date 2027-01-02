import Brand from "../common/Brand"
import "./Footer.css"

// Footer contains the brand, in-page navigation links, contact action, and legal links.
export default function Footer({ onContact }) {
  return (
    <footer className="site-footer reveal-stagger" id="contact">
      <div className="site-footer__top reveal">
        <div className="site-footer__brand">
          <Brand footer />
          <p>The all-in-one school management platform for Nigerian schools.</p>
        </div>
        <div className="site-footer__links">
          <div>
            <h3>Product</h3>
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
          </div>
          <div>
            <h3>Company</h3>
            <a href="#top">About Us</a>
            <button type="button" className="site-footer__link-button" onClick={onContact}>
              Contact
            </button>
          </div>
        </div>
      </div>
      <div className="site-footer__wordmark reveal" aria-hidden="true">
        Ace<span>Edu</span>
      </div>
      <div className="site-footer__legal reveal">
        <p>© 2026 AceEdu. All rights reserved.</p>
      </div>
    </footer>
  )
}

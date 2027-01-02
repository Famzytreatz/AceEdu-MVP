import { useCallback, useState } from "react"
import { ArrowRight, BookOpen, Check, Users } from "lucide-react"
import DashboardPreview from "../components/common/DashboardPreview"
import FeatureScene from "../components/common/FeatureScene"
import Footer from "../components/layout/Footer"
import Header from "../components/layout/Header"
import Button from "../components/ui/Button"
import Modal from "../components/ui/Modal"
import { features, roles, steps } from "../data/siteContent"
import useScrollReveal from "../hooks/useScrollReveal"
import "./HomePage.css"

// Small reusable section heading: props supply the title, description, and optional centered layout.
// Add reveal class so section intros animate on scroll.
function SectionIntro({ id, title, description, centered = false }) {
  return (
    <div
      className={`section-intro reveal ${centered ? "section-intro--centered" : ""}`}
    >
      <h2 id={id}>{title}</h2>
      <p>{description}</p>
    </div>
  )
}

// The hero combines the main headline, calls to action, and dashboard preview.
// onOpenModal is a callback from HomePage, so these buttons can request a specific modal.
// Hero content remains immediately visible (no reveal animation) per requirements.
function Hero({ onOpenModal }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__content">
        <h1 id="hero-title">
          <span className="hero__highlight">Smarter School Management</span>
        </h1>
        <p className="hero__lede">
          Keep student records, attendance, teacher management, classes, and
          results in one clean workspace for school administrators and
          teachers.
        </p>
        <div className="hero__actions">
          <Button onClick={() => onOpenModal("started")}>
            Get Started
            <ArrowRight className="button__icon" size={18} aria-hidden="true" />
          </Button>
          <Button variant="secondary" onClick={() => onOpenModal("demo")}>
            Book a Demo
          </Button>
        </div>
      </div>
      <div className="hero__preview">
        <DashboardPreview />
      </div>
    </section>
  )
}

// Two flagship capabilities get full-width product stages; the remaining
// capabilities reuse the same preview component in a compact three-up grid.
function FeatureShowcase({ feature }) {
  return (
    <article className="feature-showcase reveal">
      <div className="feature-showcase__head">
        <h3>{feature.title}</h3>
        <p>{feature.description}</p>
      </div>
      <FeatureScene type={feature.id} />
    </article>
  )
}

function FeatureCard({ feature }) {
  const Icon = feature.Icon
  return (
    <article className="feature-card reveal">
      <FeatureScene type={feature.id} compact />
      <div className="feature-card__body">
        <span className="feature-card__icon" aria-hidden="true">
          <Icon size={18} />
        </span>
        <h3>{feature.title}</h3>
        <p>{feature.description}</p>
      </div>
    </article>
  )
}

function Features() {
  const showcaseFeatures = features.slice(0, 2)
  const moreFeatures = features.slice(2)

  return (
    <section
      className="content-section features"
      id="features"
      aria-labelledby="features-title"
    >
      <SectionIntro
        id="features-title"
        title="Core Features"
        description="Five core areas to help administrators and teachers manage school tasks."
      />
      <div className="features__showcase">
        {showcaseFeatures.map((feature) => (
          <FeatureShowcase feature={feature} key={feature.title} />
        ))}
      </div>
      <div className="features__grid reveal-stagger">
        {moreFeatures.map((feature) => (
          <FeatureCard feature={feature} key={feature.title} />
        ))}
      </div>
    </section>
  )
}

// Show the role-specific benefits stored in the roles data array inside one
// split panel, echoing a clear two-column comparison without pricing language.
function RoleSupport() {
  const roleIcons = [Users, BookOpen]
  return (
    <section
      className="content-section role-support"
      aria-labelledby="roles-title"
    >
      <SectionIntro
        id="roles-title"
        centered
        title="Built for administrators and teachers"
        description="AceEdu supports the people who keep Nigerian schools running every day."
      />
      <div className="role-panel reveal">
        {roles.map((role, index) => {
          const RoleIcon = roleIcons[index] || Users
          return (
            <article className="role-card" key={role.title}>
              <div className="role-card__head">
                <div className="role-card__title">
                  <span className="role-card__icon" aria-hidden="true">
                    <RoleIcon size={20} />
                  </span>
                  <h3>{role.title}</h3>
                </div>
                <p>
                  <span className="desktop-description">{role.description}</span>
                  <span className="mobile-description">
                    {role.mobileDescription || role.description}
                  </span>
                </p>
              </div>
              <ul className="role-card__benefits">
                {role.benefits.map((benefit) => (
                  <li key={benefit}>
                    <span className="role-card__check" aria-hidden="true">
                      <Check size={13} />
                    </span>
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
    </section>
  )
}

// Render the numbered setup steps; index + 1 displays user-facing numbering starting at 1.
function HowItWorks() {
  return (
    <section
      className="workflow"
      id="how-it-works"
      aria-labelledby="workflow-title"
    >
      <div className="workflow__layout">
        <SectionIntro
          id="workflow-title"
          title="How It Works"
          description="Simple steps to set up your school and start managing daily tasks."
        />
        <ol className="workflow__steps reveal-stagger">
          {steps.map((step, index) => (
            <li key={step.title} className="workflow__step reveal">
              <span className="workflow__number">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

// HomePage assembles all landing-page sections and owns the modal state used by its children.
export default function HomePage({ onRegister, onLogin, backendError }) {
  // Initialize scroll-triggered reveals once on mount (and respect reduced motion).
  useScrollReveal(".reveal")

  // null means no modal is open; strings such as "login", "demo", or "started" select a modal.
  const [modalMode, setModalMode] = useState(null)
  // Keep a stable close callback for the Modal component.
  const closeModal = useCallback(() => setModalMode(null), [])

  // Pass the state setter to components that need to open a modal, then render the selected modal.
  return (
    <div className="landing-page">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {backendError && (
        <div className="home-backend-error" role="alert">
          {backendError}
        </div>
      )}
      <Header onOpenModal={setModalMode} />
      <main id="main-content" tabIndex={-1}>
        <Hero onOpenModal={setModalMode} />
        <Features />
        <RoleSupport />
        <HowItWorks />
        <section className="final-cta reveal-stagger">
          <div className="final-cta__inner reveal">
            <h2>Ready to transform your school?</h2>
            <p>Bring your school records, classes and daily tasks together.</p>
            <Button
              className="final-cta__button"
              onClick={() => setModalMode("started")}
            >
              Get Started
              <ArrowRight className="button__icon" size={18} aria-hidden="true" />
            </Button>
          </div>
        </section>
      </main>
      <Footer onContact={() => setModalMode("demo")} />
      <Modal
        mode={modalMode}
        onClose={closeModal}
        onOpenModal={setModalMode}
        onRegister={onRegister}
        onLogin={onLogin}
      />
    </div>
  )
}

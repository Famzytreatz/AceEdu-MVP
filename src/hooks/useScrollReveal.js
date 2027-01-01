import { useEffect } from "react";

/*
 * useScrollReveal
 * Reveals elements with the given selector as they scroll into view.
 *
 * How it works:
 * 1. Adds the `reveal-enabled` class to <html>, which lets CSS hide elements
 *    that carry `.reveal` until they are ready to animate. Without JavaScript
 *    this class is never added, so all content stays visible.
 * 2. Elements already inside the viewport on mount are marked visible right
 *    away, avoiding a flash of hidden content on page load.
 * 3. An IntersectionObserver watches the remaining elements and adds
 *    `is-visible` once when each one enters the viewport.
 * 4. Cleanup disconnects the observer and removes `reveal-enabled` so nothing
 *    is left hidden if this component unmounts.
 */
export default function useScrollReveal(selector = ".reveal", options = null) {
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    // Respect reduced motion: leave content visible with no reveal animation.
    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const elements = Array.from(document.querySelectorAll(selector));
    if (elements.length === 0) return undefined;

    const root = document.documentElement;

    // Mark elements that are already on screen so they animate in immediately
    // instead of flashing from visible to hidden.
    const viewportHeight = window.innerHeight || 0;
    const remaining = [];
    elements.forEach((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.top < viewportHeight && rect.bottom > 0) {
        element.classList.add("is-visible");
      } else {
        remaining.push(element);
      }
    });

    root.classList.add("reveal-enabled");

    if (remaining.length === 0) {
      return () => root.classList.remove("reveal-enabled");
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            // Animate each element only once.
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -40px 0px",
        ...(options || {}),
      },
    );

    remaining.forEach((element) => observer.observe(element));

    return () => {
      observer.disconnect();
      root.classList.remove("reveal-enabled");
    };
  }, [selector, options]);
}

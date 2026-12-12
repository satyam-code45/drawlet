"use client";

import { useEffect } from "react";

// one observer for the page, adds .in to each target the first time it's seen
const TARGETS = ".sb-words, [data-reveal], [data-reveal-children], [data-draw]";

export default function ScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    const watch = (scope: ParentNode) => scope.querySelectorAll(TARGETS).forEach((el) => io.observe(el));
    watch(document);
    // watch elements react adds later too, or they stay hidden
    const mo = new MutationObserver((records) => {
      for (const r of records)
        r.addedNodes.forEach((n) => {
          if (!(n instanceof Element)) return;
          if (n.matches(TARGETS)) io.observe(n);
          watch(n);
        });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    root.classList.add("reveal-ready");
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);
  return null;
}

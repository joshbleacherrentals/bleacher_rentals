"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { currentSection } from "../util/currentSection";

type Item = { slug: string; title: string; big?: boolean };

/** "In this release", beside the text: follows the scrolling and marks the section being read. */
export function ReleaseContents({ items }: { items: Item[] }) {
  const nav = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(items[0]?.slug ?? "");
  const [bar, setBar] = useState({ top: 0, height: 0 });

  useEffect(() => {
    const scroller = nav.current?.closest("main");
    if (!scroller) return;
    // A section that was clicked stays marked until the reader scrolls by hand: a short one near the
    // end of the page stops under the reading line of the next.
    let clicked = false;
    const update = () => {
      if (clicked) return;
      const origin = scroller.getBoundingClientRect().top - scroller.scrollTop;
      const starts = items.map(({ slug }) => {
        const section = document.getElementById(slug);
        return section ? section.getBoundingClientRect().top - origin : Infinity;
      });
      const index = currentSection(starts, {
        scrollTop: scroller.scrollTop,
        height: scroller.clientHeight,
        contentHeight: scroller.scrollHeight,
      });
      setActive(items[index]?.slug ?? "");
    };
    const release = () => {
      clicked = false;
    };
    const click = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[data-slug]");
      if (!link) return;
      clicked = true;
      setActive(link.getAttribute("data-slug") ?? "");
    };
    const element = nav.current;
    element?.addEventListener("click", click);
    scroller.addEventListener("scroll", update, { passive: true });
    const byHand = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const type of byHand) scroller.addEventListener(type, release, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      element?.removeEventListener("click", click);
      scroller.removeEventListener("scroll", update);
      for (const type of byHand) scroller.removeEventListener(type, release);
      window.removeEventListener("resize", update);
    };
  }, [items]);

  useLayoutEffect(() => {
    const link = list.current?.querySelector<HTMLElement>(`a[data-slug="${active}"]`);
    if (link) setBar({ top: link.offsetTop, height: link.offsetHeight });
  }, [active]);

  return (
    <nav
      ref={nav}
      aria-label="In this release"
      className="sticky top-0 hidden max-h-[calc(100vh-8rem)] self-start overflow-y-auto lg:block"
    >
      <p className="mb-2 text-xs font-medium text-gray-500">In this release</p>
      <ul ref={list} className="relative border-l-2 border-gray-200">
        <span
          aria-hidden
          className="absolute -left-0.5 w-0.5 rounded-full bg-lightBlue transition-all duration-300 motion-reduce:transition-none"
          style={bar}
        />
        {items.map(({ slug, title, big }, index) => (
          <li key={slug} className={cn(!big && items[index - 1]?.big && "mt-3")}>
            <a
              href={`#${slug}`}
              data-slug={slug}
              aria-current={active === slug ? "location" : undefined}
              className={cn(
                "block py-1 pl-3 transition-colors hover:text-lightBlue focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none focus-visible:ring-inset",
                big ? "text-sm" : "text-xs",
                active === slug ? "font-medium text-lightBlue" : "text-gray-700",
              )}
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

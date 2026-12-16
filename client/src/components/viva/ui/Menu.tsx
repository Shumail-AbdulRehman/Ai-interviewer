import { useCallback, useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

/**
 * A details element that closes on Escape, on a click elsewhere and after navigation.
 * `floating` is for a menu inside a scrolling box: it opens over the page, so the box gets no scroll bar of its own.
 */
export function Menu({ summary, children, className = "", floating = false, ...props }: ComponentPropsWithoutRef<"details"> & {
  summary: ReactNode;
  floating?: boolean;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const { pathname } = useLocation();
  // Called before it opens, so it never shows in the wrong place, and while the page moves under it.
  const place = useCallback(() => {
    const button = menu.current?.querySelector("summary")?.getBoundingClientRect();
    if (!button) return;
    const up = button.bottom + 80 > window.innerHeight;
    const { style } = menu.current!;
    style.setProperty("--menu-right", `${document.documentElement.clientWidth - button.right}px`);
    style.setProperty("--menu-top", up ? "auto" : `${button.bottom + 6}px`);
    style.setProperty("--menu-bottom", up ? `${window.innerHeight - button.top + 6}px` : "auto");
  }, []);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [pathname]);
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) menu.current.open = false;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.current?.open) return;
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    };
    const onMove = () => { if (menu.current?.open) place(); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    if (floating) {
      window.addEventListener("scroll", onMove, true);
      window.addEventListener("resize", onMove);
    }
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [floating, place]);

  return (
    <details {...props} ref={menu} className={`menu ${floating ? "float" : ""} ${className}`}>
      <summary onClick={floating ? place : undefined}>{summary}</summary>{children}
    </details>
  );
}

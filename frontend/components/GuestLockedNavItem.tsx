"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

type GuestLockedNavItemProps = {
  children: ReactNode;
  className: string;
  label: string;
};

type TooltipPosition = {
  left: number;
  top: number;
  transform: string;
};

export function GuestLockedNavItem({ children, className, label }: GuestLockedNavItemProps) {
  const tooltipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hideTimer = useRef<number | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  const showTooltip = () => {
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const isMobile = window.matchMedia("(max-width: 1023px)").matches;
    setPosition(isMobile
      ? {
          left: Math.min(Math.max(rect.left + rect.width / 2, 150), window.innerWidth - 150),
          top: Math.max(rect.top - 12, 8),
          transform: "translate(-50%, -100%)",
        }
      : {
          left: rect.right + 8,
          top: rect.top + rect.height / 2,
          transform: "translateY(-50%)",
        });
    setIsOpen(true);
  };

  const hideTooltip = () => {
    setIsOpen(false);
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  useEffect(() => () => {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
  }, []);

  const tooltipStyle: CSSProperties = position
    ? { left: position.left, top: position.top, transform: position.transform }
    : { left: 0, top: 0, visibility: "hidden" };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${label}, disabled`}
        aria-disabled="true"
        aria-describedby={tooltipId}
        tabIndex={0}
        onClick={(event) => {
          event.preventDefault();
          showTooltip();
          if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
          hideTimer.current = window.setTimeout(hideTooltip, 2400);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") showTooltip();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch" && document.activeElement !== buttonRef.current) hideTooltip();
        }}
        onFocus={showTooltip}
        onBlur={hideTooltip}
        onKeyDown={(event) => {
          if (event.key === "Escape") hideTooltip();
        }}
        className={`${className} cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900`}
      >
        {children}
      </button>
      {typeof document !== "undefined" && createPortal(
        <span
          id={tooltipId}
          role="tooltip"
          hidden={!isOpen}
          style={tooltipStyle}
          className="pointer-events-none fixed z-[100] rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 shadow-xl"
        >
          Log in to access
        </span>,
        document.body
      )}
    </>
  );
}

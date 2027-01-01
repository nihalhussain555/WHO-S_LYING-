import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Download,
  Gamepad2,
  HelpCircle,
  Home,
  Menu,
  Play,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useSettingsStore } from "../../store/useSettingsStore";
import { soundEngine } from "../../utils/sound";
import { HowToPlayModal } from "../common/HowToPlayModal";

const mobileMenuVariants = {
  hidden: {},
  visible: {
    transition: { delayChildren: 0.08, staggerChildren: 0.055 },
  },
  exit: {
    transition: { staggerChildren: 0.025, staggerDirection: -1 },
  },
};

const mobileMenuItemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.2 } },
  exit: { opacity: 0, y: 6, transition: { duration: 0.12 } },
};

const mobileNavLinkClass = ({ isActive }) =>
  `pointer-events-auto group flex min-h-16 items-center gap-4 rounded-2xl border px-4 py-3 text-left transition-colors ${
    isActive
      ? "border-[#A78BFA]/25 bg-[#7C3AED]/15 text-[#F8F7FF]"
      : "border-white/5 bg-white/[0.025] text-[#D8D4E5] hover:border-white/10 hover:bg-white/[0.06]"
  }`;

function BrandLink({ onClick }) {
  return (
    <Link
      to="/"
      onClick={onClick}
      className="pointer-events-auto flex items-center gap-2.5 group"
    >
      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#A78BFA] flex items-center justify-center shadow-lg shadow-purple-900/40 group-hover:scale-105 transition">
        <Sparkles className="w-4 h-4 text-white" />
      </div>
      <div className="leading-tight">
        <span className="font-display font-bold text-base sm:text-lg tracking-tight text-[#F8F7FF]">
          WHO&apos;S LYING?
        </span>
        <span className="hidden md:block text-[10px] uppercase tracking-[0.22em] text-[#9993AA]">
          Trust No One
        </span>
      </div>
    </Link>
  );
}

export function Navbar({ installPromptEvent, onInstallPwa }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const menuCloseButtonRef = useRef(null);
  const menuDialogRef = useRef(null);
  const menuScrollPositionRef = useRef({ x: 0, y: 0 });
  const menuLocationRef = useRef("");
  const menuScrollCapturedRef = useRef(false);
  const { soundEnabled, setSetting } = useSettingsStore();
  const location = useLocation();
  const navigate = useNavigate();

  const closeMobileMenu = () => {
    menuScrollCapturedRef.current = false;
    setMenuOpen(false);
  };
  const rememberMenuScrollPosition = () => {
    if (menuOpen || menuScrollCapturedRef.current) return;
    menuScrollPositionRef.current = { x: window.scrollX, y: window.scrollY };
    menuLocationRef.current = `${location.pathname}${location.search}${location.hash}`;
    menuScrollCapturedRef.current = true;
  };
  const toggleMobileMenu = () => {
    if (menuOpen) {
      closeMobileMenu();
    } else {
      rememberMenuScrollPosition();
      setMenuOpen(true);
    }
  };

  useEffect(() => {
    closeMobileMenu();
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const root = document.documentElement;
    const body = document.body;
    const appRoot = document.getElementById("root");
    const appWasInert = appRoot?.hasAttribute("inert") ?? false;
    const { x: scrollX, y: scrollY } = menuScrollPositionRef.current;
    const previousRootOverflow = root.style.overflow;
    const previousBodyStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      overscrollBehavior: body.style.overscrollBehavior,
    };
    root.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = `-${scrollX}px`;
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    appRoot?.setAttribute("inert", "");
    menuCloseButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeMobileMenu();
        return;
      }

      if (event.key === "Tab") {
        const focusableElements = menuDialogRef.current?.querySelectorAll(
          'a[href], button:not([disabled])'
        );
        if (!focusableElements?.length) return;

        const firstElement = focusableElements[0];
        const lastElement = focusableElements[focusableElements.length - 1];
        if (event.shiftKey && document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    };

    const handleResize = () => {
      if (window.innerWidth >= 768) closeMobileMenu();
    };

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      root.style.overflow = previousRootOverflow;
      Object.assign(body.style, previousBodyStyles);
      if (appRoot && !appWasInert) appRoot.removeAttribute("inert");
      window.scrollTo(scrollX, scrollY);
    };
  }, [menuOpen]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSetting("soundEnabled", next);
    if (next) soundEngine.play("click");
  };

  const handleModesClick = () => {
    setMenuOpen(false);
    if (location.pathname === "/") {
      document.getElementById("game-modes")?.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate("/#game-modes");
    }
  };

  const handleMobileMenuExit = () => {
    menuButtonRef.current?.focus({ preventScroll: true });
    const currentLocation = `${location.pathname}${location.search}${location.hash}`;
    if (menuLocationRef.current === currentLocation) {
      const { x, y } = menuScrollPositionRef.current;
      window.scrollTo(x, y);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/5 bg-[#0B0A12]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandLink
            onClick={() => {
              closeMobileMenu();
              soundEngine.play("click");
            }}
          />

          <nav className="hidden md:flex items-center gap-1 text-sm font-medium text-[#9993AA]">
            <button
              type="button"
              onClick={() => {
                soundEngine.play("click");
                setHowToOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl hover:text-[#F8F7FF] hover:bg-white/5 transition flex items-center gap-1.5 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              How to Play
            </button>
            <button
              type="button"
              onClick={handleModesClick}
              className="px-3.5 py-2 rounded-xl hover:text-[#F8F7FF] hover:bg-white/5 transition cursor-pointer"
            >
              Game Modes
            </button>
            <Link
              to="/categories"
              className="px-3.5 py-2 rounded-xl hover:text-[#F8F7FF] hover:bg-white/5 transition flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4" />
              Categories
            </Link>
            <Link
              to="/settings"
              className="px-3.5 py-2 rounded-xl hover:text-[#F8F7FF] hover:bg-white/5 transition flex items-center gap-1.5"
            >
              <Settings className="w-4 h-4" />
              Settings
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            {installPromptEvent && onInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1C192A] border border-[#A78BFA]/25 text-xs font-semibold text-[#A78BFA] hover:bg-[#262238] transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Install App
              </button>
            )}

            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? "Mute audio" : "Unmute audio"}
              className="w-9 h-9 rounded-xl bg-[#14121F] border border-white/10 flex items-center justify-center text-[#9993AA] hover:text-[#F8F7FF] transition cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#A78BFA]" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <Link
              to="/create"
              onClick={() => soundEngine.play("click")}
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] text-sm font-semibold text-white shadow-lg shadow-purple-900/35 hover:brightness-110 transition"
            >
              Play Now
            </Link>

            <button
              type="button"
              ref={menuButtonRef}
              onPointerDown={rememberMenuScrollPosition}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  rememberMenuScrollPosition();
                }
              }}
              onClick={toggleMobileMenu}
              className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#14121F] text-[#F8F7FF] transition-colors hover:border-[#A78BFA]/40 hover:bg-[#1C192A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
            >
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

      </header>

      {createPortal(
        <AnimatePresence onExitComplete={handleMobileMenuExit}>
          {menuOpen && (
            <motion.div
              key="mobile-navigation-overlay"
              className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-[#0B0A12] md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={closeMobileMenu}
                className="absolute inset-0 h-full w-full cursor-default bg-[#0B0A12]"
              />
              <div
                ref={menuDialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="mobile-navigation-title"
                className="pointer-events-none relative mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col overflow-hidden px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))] sm:px-8"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-32 -top-32 h-80 w-80 rounded-full bg-[#7C3AED]/15 blur-3xl"
                />
                <div className="pointer-events-none flex items-center justify-between gap-4">
                  <BrandLink
                    onClick={() => {
                      closeMobileMenu();
                      soundEngine.play("click");
                    }}
                  />
                  <button
                    ref={menuCloseButtonRef}
                    type="button"
                    onClick={closeMobileMenu}
                    aria-label="Close navigation menu"
                    className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-[#D8D4E5] transition-colors hover:border-[#A78BFA]/40 hover:bg-[#1C192A] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="pointer-events-none mb-6 mt-10">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#A78BFA]">
                    WHO&apos;S LYING?
                  </p>
                  <h2
                    id="mobile-navigation-title"
                    className="mt-2 font-display text-3xl font-bold tracking-tight text-[#F8F7FF]"
                  >
                    Navigate
                  </h2>
                </div>

                <motion.nav
                  id="mobile-navigation"
                  aria-label="Mobile navigation"
                  variants={mobileMenuVariants}
                  initial="hidden"
                  animate="visible"
                  exit="hidden"
                  className="pointer-events-none grid gap-2"
                >
                  <motion.div variants={mobileMenuItemVariants}>
                    <NavLink
                      to="/"
                      end
                      onClick={closeMobileMenu}
                      className={mobileNavLinkClass}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#A78BFA]">
                        <Home className="h-5 w-5" />
                      </span>
                      <span className="flex-1 text-base font-semibold">Home</span>
                      {location.pathname === "/" && (
                        <span className="h-2 w-2 rounded-full bg-[#A78BFA]" aria-label="Current page" />
                      )}
                    </NavLink>
                  </motion.div>

                  <motion.div variants={mobileMenuItemVariants}>
                    <button
                      type="button"
                      onClick={() => {
                        closeMobileMenu();
                        setHowToOpen(true);
                      }}
                      className="pointer-events-auto flex min-h-16 w-full items-center gap-4 rounded-2xl border border-white/5 bg-white/[0.025] px-4 py-3 text-left text-[#D8D4E5] transition-colors hover:border-white/10 hover:bg-white/[0.06]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#A78BFA]">
                        <HelpCircle className="h-5 w-5" />
                      </span>
                      <span className="text-base font-semibold">How to Play</span>
                    </button>
                  </motion.div>

                  <motion.div variants={mobileMenuItemVariants}>
                    <button
                      type="button"
                      onClick={handleModesClick}
                      className="pointer-events-auto flex min-h-16 w-full items-center gap-4 rounded-2xl border border-white/5 bg-white/[0.025] px-4 py-3 text-left text-[#D8D4E5] transition-colors hover:border-white/10 hover:bg-white/[0.06]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#A78BFA]">
                        <Gamepad2 className="h-5 w-5" />
                      </span>
                      <span className="text-base font-semibold">Game Modes</span>
                    </button>
                  </motion.div>

                  <motion.div variants={mobileMenuItemVariants}>
                    <NavLink
                      to="/categories"
                      onClick={closeMobileMenu}
                      className={mobileNavLinkClass}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#A78BFA]">
                        <BookOpen className="h-5 w-5" />
                      </span>
                      <span className="flex-1 text-base font-semibold">Categories</span>
                      {location.pathname === "/categories" && (
                        <span className="h-2 w-2 rounded-full bg-[#A78BFA]" aria-label="Current page" />
                      )}
                    </NavLink>
                  </motion.div>

                  <motion.div variants={mobileMenuItemVariants}>
                    <NavLink
                      to="/settings"
                      onClick={closeMobileMenu}
                      className={mobileNavLinkClass}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#A78BFA]">
                        <Settings className="h-5 w-5" />
                      </span>
                      <span className="flex-1 text-base font-semibold">Settings</span>
                      {location.pathname === "/settings" && (
                        <span className="h-2 w-2 rounded-full bg-[#A78BFA]" aria-label="Current page" />
                      )}
                    </NavLink>
                  </motion.div>

                  <motion.div variants={mobileMenuItemVariants} className="mt-2">
                    <NavLink
                      to="/create"
                      onClick={closeMobileMenu}
                      className={({ isActive }) =>
                        `pointer-events-auto flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#7C3AED] to-[#8B5CF6] px-4 py-3 text-base font-bold text-white shadow-lg shadow-purple-950/30 transition hover:brightness-110 ${
                          isActive ? "ring-2 ring-[#C4B5FD] ring-offset-2 ring-offset-[#0B0A12]" : ""
                        }`
                      }
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Play Now
                    </NavLink>
                  </motion.div>
                </motion.nav>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <HowToPlayModal open={howToOpen} onClose={() => setHowToOpen(false)} />
    </>
  );
}

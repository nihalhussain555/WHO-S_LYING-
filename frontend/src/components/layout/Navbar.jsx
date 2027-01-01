import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  Download,
  HelpCircle,
  Menu,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useSettingsStore } from "../../store/useSettingsStore";
import { soundEngine } from "../../utils/sound";
import { HowToPlayModal } from "../common/HowToPlayModal";

export function Navbar({ installPromptEvent, onInstallPwa }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const { soundEnabled, setSetting } = useSettingsStore();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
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

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/5 bg-[#0B0A12]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            onClick={() => {
              setMenuOpen(false);
              soundEngine.play("click");
            }}
            className="flex items-center gap-2.5 group"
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
              onClick={() => setMenuOpen((o) => !o)}
              className="md:hidden w-9 h-9 rounded-xl bg-[#14121F] border border-white/10 flex items-center justify-center text-[#F8F7FF] cursor-pointer"
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
            >
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          hidden={!menuOpen}
          className="md:hidden border-t border-white/5 bg-[#14121F] px-4 py-4 space-y-1.5"
        >
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setHowToOpen(true);
            }}
            className="w-full text-left px-3 py-2.5 rounded-xl text-sm text-[#F8F7FF] hover:bg-white/5"
          >
            How to Play
          </button>
          <button
            type="button"
            onClick={handleModesClick}
            className="w-full text-left px-3 py-2.5 rounded-xl text-sm text-[#F8F7FF] hover:bg-white/5"
          >
            Game Modes
          </button>
          <NavLink
            to="/categories"
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) =>
              `block px-3 py-2.5 rounded-xl text-sm ${
                isActive
                  ? "bg-white/10 text-[#A78BFA]"
                  : "text-[#F8F7FF] hover:bg-white/5"
              }`
            }
          >
            Categories
          </NavLink>
          <NavLink
            to="/settings"
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) =>
              `block px-3 py-2.5 rounded-xl text-sm ${
                isActive
                  ? "bg-white/10 text-[#A78BFA]"
                  : "text-[#F8F7FF] hover:bg-white/5"
              }`
            }
          >
            Settings
          </NavLink>
          <Link
            to="/create"
            onClick={() => setMenuOpen(false)}
            className="block text-center mt-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] text-sm font-semibold text-white"
          >
            Play Now
          </Link>
        </nav>
      </header>

      <HowToPlayModal open={howToOpen} onClose={() => setHowToOpen(false)} />
    </>
  );
}

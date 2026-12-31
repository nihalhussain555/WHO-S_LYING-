import React from "react";
import { AVATAR_OPTIONS } from "../../utils/avatars";
import { soundEngine } from "../../utils/sound";

export function AvatarPicker({ selected, onChange }) {
  return (
    <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
      {AVATAR_OPTIONS.map((av) => {
        const active = av.id === selected;
        return (
          <button
            key={av.id}
            type="button"
            title={av.label}
            onClick={() => {
              soundEngine.play("click");
              onChange(av.id);
            }}
            className={`group relative h-12 rounded-2xl bg-gradient-to-br ${av.gradient} flex items-center justify-center text-xl transition-all cursor-pointer ${
              active
                ? "ring-2 ring-[#A78BFA] scale-105 shadow-lg shadow-purple-900/40"
                : "ring-1 ring-white/10 opacity-75 hover:opacity-100 hover:scale-105"
            }`}
          >
            <span>{av.emoji}</span>
          </button>
        );
      })}
    </div>
  );
}

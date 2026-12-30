"use client";

import { useEffect } from "react";
import { playFaahSound } from "@/hooks/useFaahSound";

const FAAH_ENABLED = process.env.NEXT_PUBLIC_FAAH_SOUND_ENABLED === "true";

export function FaahSoundProvider() {
  useEffect(() => {
    if (!FAAH_ENABLED) return;

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const isButton =
        target.tagName === "BUTTON" ||
        !!target.closest("button") ||
        target.getAttribute("role") === "button" ||
        !!target.closest("[role='button']");

      if (isButton) {
        playFaahSound();
      }
    };

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  return null;
}

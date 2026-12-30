"use client";

import { Howl } from "howler";

let sound: Howl | null = null;

function getSound() {
  if (!sound) {
    sound = new Howl({
      src: ["/sounds/fahhhhh.mp3", "/sounds/fahhhhh.wav"],
      preload: true,
      onloaderror: (_id, err) => console.error("[FaahSound] load error:", err),
      onplayerror: (_id, err) => console.error("[FaahSound] play error:", err),
    });
  }
  return sound;
}

export function playFaahSound() {
  getSound().play();
}

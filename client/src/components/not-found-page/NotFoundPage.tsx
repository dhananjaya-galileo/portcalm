"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Wrench, Home, Zap, Sparkles } from "lucide-react";

const smoothEase = [0.25, 0.46, 0.45, 0.94];
const floatEase = [0.4, 0, 0.2, 1];

const floatingDots = [
  { size: 6, x: "15%", y: "25%", delay: 0, duration: 5 },
  { size: 4, x: "88%", y: "20%", delay: 0.8, duration: 6 },
  { size: 8, x: "8%", y: "75%", delay: 0.4, duration: 5.5 },
  { size: 5, x: "92%", y: "82%", delay: 0.2, duration: 6.5 },
  { size: 6, x: "48%", y: "12%", delay: 0.6, duration: 5 },
  { size: 4, x: "72%", y: "55%", delay: 0.3, duration: 5.8 },
  { size: 7, x: "25%", y: "88%", delay: 0.5, duration: 6 },
  { size: 5, x: "60%", y: "35%", delay: 0.7, duration: 5.2 },
];

export default function NotFoundPage() {
  return (
    <div className="min-h-screen w-full overflow-hidden bg-white flex flex-col items-center justify-center relative">
      {/* Layered light background */}
      <div className="absolute inset-0">
        {/* Soft gradient washes */}
        <div className="absolute inset-0 bg-linear-to-br from-amber-50/80 via-white to-rose-50/60" />
        <div className="absolute inset-0 bg-linear-to-tl from-indigo-50/40 via-transparent to-amber-50/30" />
        {/* Subtle dot grid */}
        <div
          className="absolute inset-0 opacity-[0.4]"
          style={{
            backgroundImage: `radial-gradient(circle at center, #d4a574 1px, transparent 1px)`,
            backgroundSize: "32px 32px",
          }}
        />
        {/* Decorative blurred orbs */}
        <motion.div
          className="absolute -top-20 -right-20 w-125 h-125 rounded-full bg-amber-200/30 blur-[100px]"
          animate={{
            opacity: [0.2, 0.4, 0.2],
            scale: [1, 1.1, 1],
          }}
          transition={{
            duration: 10,
            repeat: Infinity,
            ease: smoothEase,
          }}
        />
        <motion.div
          className="absolute -bottom-20 -left-20 w-100 h-100 rounded-full bg-rose-200/25 blur-[80px]"
          animate={{
            opacity: [0.15, 0.35, 0.15],
            scale: [1.1, 1, 1.1],
          }}
          transition={{
            duration: 12,
            repeat: Infinity,
            ease: smoothEase,
            delay: 2,
          }}
        />
      </div>

      {/* Floating dots - soft bobbing */}
      {floatingDots.map((dot, i) => (
        <motion.div
          key={i}
          className="absolute rounded-full bg-amber-400/20"
          style={{
            width: dot.size,
            height: dot.size,
            left: dot.x,
            top: dot.y,
          }}
          animate={{
            y: [0, -12, 0],
            opacity: [0.15, 0.35, 0.15],
          }}
          transition={{
            duration: dot.duration,
            delay: dot.delay,
            repeat: Infinity,
            ease: floatEase,
          }}
        />
      ))}

      {/* Main content */}
      <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center max-w-2xl">
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: smoothEase }}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-amber-300/50 bg-amber-50/80 shadow-sm mb-10"
        >
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span className="text-sm font-medium text-amber-800/90">
            Oops! You&apos;ve wandered off
          </span>
        </motion.div>

        {/* 404 - smooth staggered pill design */}
        <div className="flex items-center justify-center gap-3 md:gap-5 mb-4">
          {[
            { char: "4", type: "amber" },
            { char: "0", type: "center" },
            { char: "4", type: "rose" },
          ].map((item, i) => (
            <motion.div
              key={i}
              className="relative flex items-center justify-center min-w-20 md:min-w-26 h-20 md:h-24 rounded-2xl shadow-lg overflow-visible"
              initial={{ opacity: 0, scale: 0.75, y: 40 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{
                type: "spring",
                stiffness: 55,
                damping: 20,
                delay: i * 0.1,
              }}
              style={
                item.type === "center"
                  ? {
                      background:
                        "linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)",
                      boxShadow:
                        "0 10px 40px -10px rgba(245, 158, 11, 0.3), 0 0 0 1px rgba(251, 191, 36, 0.2)",
                    }
                  : item.type === "amber"
                    ? {
                        background:
                          "linear-gradient(145deg, #fffbeb 0%, #fef3c7 100%)",
                        boxShadow:
                          "0 10px 40px -10px rgba(245, 158, 11, 0.25), 0 0 0 1px rgba(251, 191, 36, 0.15)",
                      }
                    : {
                        background:
                          "linear-gradient(145deg, #fff1f2 0%, #ffe4e6 100%)",
                        boxShadow:
                          "0 10px 40px -10px rgba(244, 63, 94, 0.2), 0 0 0 1px rgba(253, 164, 175, 0.2)",
                      }
              }
            >
              {item.type === "center" ? (
                <>
                  <span className="text-5xl md:text-6xl font-extrabold bg-linear-to-r from-amber-600 via-rose-500 to-amber-600 bg-clip-text text-transparent relative z-10">
                    0
                  </span>
                  {/* Smooth rotating gradient ring */}
                  <motion.svg
                    className="absolute w-[110%] h-[110%] text-amber-400/40 z-0"
                    viewBox="0 0 100 100"
                    style={{ left: "-5%", top: "-5%" }}
                    animate={{ rotate: 360 }}
                    transition={{
                      duration: 12,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="45"
                      fill="none"
                      stroke="url(#ring-404)"
                      strokeWidth="2"
                      strokeDasharray="6 18"
                      strokeLinecap="round"
                    />
                    <defs>
                      <linearGradient id="ring-404" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#d97706" />
                        <stop offset="50%" stopColor="#e11d48" />
                        <stop offset="100%" stopColor="#d97706" />
                      </linearGradient>
                    </defs>
                  </motion.svg>
                </>
              ) : (
                <span
                  className={`text-5xl md:text-6xl font-extrabold tracking-tight ${
                    item.type === "amber" ? "text-amber-600" : "text-rose-600"
                  }`}
                >
                  {item.char}
                </span>
              )}
            </motion.div>
          ))}
        </div>

        {/* Copy */}
        <motion.h1
          className="text-2xl md:text-3xl font-bold text-slate-800 mb-2"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3, duration: 0.6, ease: smoothEase }}
        >
          Page not found
        </motion.h1>
        <motion.p
          className="text-slate-500 text-base md:text-lg mb-12 max-w-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.45, duration: 0.6, ease: smoothEase }}
        >
          This page doesn&apos;t exist or is still under construction.
        </motion.p>

        {/* Working on it card */}
        <motion.div
          className="w-full max-w-md mb-12"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.55, duration: 0.7, ease: smoothEase }}
        >
          <div className="relative overflow-hidden rounded-2xl border border-amber-200/80 bg-white/90 shadow-lg shadow-amber-100/50 p-6 backdrop-blur-sm">
            <div className="absolute top-0 right-0 w-28 h-28 bg-amber-200/20 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2" />
            <div className="relative flex items-center gap-5">
              <motion.div
                className="shrink-0 flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-100 border border-amber-200/60"
                animate={{
                  y: [0, -4, 0],
                  rotate: [0, 2, -2, 0],
                }}
                transition={{
                  duration: 5,
                  repeat: Infinity,
                  ease: floatEase,
                }}
              >
                <Wrench className="w-7 h-7 text-amber-600" />
              </motion.div>
              <div className="text-left">
                <p className="font-semibold text-slate-800 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-500" />
                  Working on it...
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  We&apos;re building something great. Check back soon!
                </p>
              </div>
            </div>
            {/* Progress bar - smooth fill */}
            <motion.div
              className="mt-5 h-1.5 rounded-full bg-amber-100 overflow-hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.9, duration: 0.5 }}
            >
              <motion.div
                className="h-full rounded-full bg-linear-to-r from-amber-500 to-rose-500"
                initial={{ width: "0%" }}
                animate={{
                  width: ["0%", "75%", "75%", "0%"],
                }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  repeatDelay: 1,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />
            </motion.div>
          </div>
        </motion.div>

        {/* CTA buttons */}
        <motion.div
          className="flex flex-col sm:flex-row gap-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.65, duration: 0.6, ease: smoothEase }}
        >
          <Link
            href="/"
            className="group inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-linear-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-white font-semibold shadow-lg shadow-amber-200/50 hover:shadow-xl hover:shadow-amber-200/60 transition-all duration-300 ease-out hover:scale-[1.02] active:scale-[0.98]"
          >
            <Home className="w-4 h-4 transition-transform duration-300 group-hover:scale-110" />
            Back to home
          </Link>
          <Link
            href="/"
            className="group inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl border-2 border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50/50 text-slate-700 hover:text-amber-800 font-medium transition-all duration-300 ease-out hover:scale-[1.02] active:scale-[0.98]"
          >
            <span className="transition-transform duration-300 group-hover:-translate-x-0.5">
              ←
            </span>
            Go back
          </Link>
        </motion.div>
      </div>
    </div>
  );
}

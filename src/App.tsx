import React, { useCallback, useEffect, useRef, useState } from "react";

const TOTAL_BACKGROUNDS = 14;

// Order matches room index 1..10
const TRACKS: { src: string; title: string }[] = [
  {
    src: "/bgm/good-night-lofi-cozy-cafe-1.mp3",
    title: "Good Night Lofi — Cozy Cafe",
  },
  {
    src: "/bgm/lofi-relax-music-lofium-2.mp3",
    title: "Lofi Relax Music — Lofium",
  },
  { src: "/bgm/lofi-295209.mp3", title: "Lofi 295209" },
  { src: "/bgm/nature-wispers-4.mp3", title: "In the Forest - Nature" },
  { src: "/bgm/spring-lofi-vibes-lofi-5.mp3", title: "Spring Lofi Vibes" },
  {
    src: "/bgm/walking-dreaming-chill-lofi-6.mp3",
    title: "Walking Dreaming Chill Lofi",
  },
  {
    src: "/bgm/focus-zone-relax-mellow-lofi-7.mp3",
    title: "Focus Zone — Relax & Mellow",
  },
  { src: "/bgm/lofi-background-music-8.mp3", title: "Lofi Background Music" },
  { src: "/bgm/rainy-lofi-city-lofi-9.mp3", title: "Rainy Lofi City" },
  { src: "/bgm/lofi-girl-lofi-ambient-10.mp3", title: "Lofi Girl — Ambient" },
  { src: "/bgm/lofi-relax-lofi-11.mp3", title: "Lofi Relax" },
];

const IMAGE_FADE_MS = 700;
const AUDIO_CROSSFADE_MS = 800;
const VOLUME_FADE_MS = 300;
const AUTO_ROTATE_INTERVAL_MS = 20000;

function getBgSrc(index: number): string {
  return `/wallpapers/bg${index + 1}.gif`;
}

function getMusicSrc(index: number): string {
  const track = TRACKS[index];
  return track ? track.src : `/bgm/music${index + 1}.mp3`;
}

export default function App() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeLayer, setActiveLayer] = useState<0 | 1>(0);
  const [layerSrcs, setLayerSrcs] = useState<[string, string]>([
    getBgSrc(0),
    getBgSrc(0),
  ]);

  const [isMuted, setIsMuted] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [isAutoRotate, _setIsAutoRotate] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [volume, setVolume] = useState(1);
  const [displayVolume, setDisplayVolume] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [autoRotateMs, setAutoRotateMs] = useState(AUTO_ROTATE_INTERVAL_MS);
  const [xfadeMs, setXfadeMs] = useState(800);
  const [rainVol, setRainVol] = useState(0);
  const [isPlayerExpanded, setIsPlayerExpanded] = useState(false);
  const [showVisualizer, setShowVisualizer] = useState(false);
  const rainRef = useRef<HTMLAudioElement | null>(null);
  const [roomTitles, setRoomTitles] = useState<string[]>(
    TRACKS.map((t, i) => `${t.title} — room ${i + 1}`)
  );

  const currentAudioRef = useRef<HTMLAudioElement | null>(null);
  const nextAudioRef = useRef<HTMLAudioElement | null>(null);
  const fadeIntervalRef = useRef<number | null>(null);

  // Show welcome modal to first-time visitors
  useEffect(() => {
    try {
      const seen = localStorage.getItem("lofi_welcome_seen");
      if (!seen) {
        setShowWelcome(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissWelcome = (persist = false) => {
    try {
      if (persist) localStorage.setItem("lofi_welcome_seen", "1");
    } catch {
      // ignore
    }
    setShowWelcome(false);
  };

  const welcomePrimaryRef = useRef<HTMLButtonElement | null>(null);

  // Custom cursor state for desktop: position and pointer variant
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const cursorVisibleRef = useRef(true);
  const mouseMoveHandler = useRef<((e: MouseEvent) => void) | null>(null);
  const [cursorEnabled, setCursorEnabled] = useState(false);

  // Focus the primary action and allow Esc to dismiss when modal open
  useEffect(() => {
    if (!showWelcome) return;
    welcomePrimaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismissWelcome(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showWelcome]);

  // Enable JS-driven cursor on desktop devices
  useEffect(() => {
    const canHover = window.matchMedia?.(
      "(hover: hover) and (pointer: fine)"
    ).matches;
    if (!canHover) return;
    setCursorEnabled(true);

    mouseMoveHandler.current = (e: MouseEvent) => {
      const el = cursorRef.current;
      if (!el) return;
      el.style.left = `${e.clientX}px`;
      el.style.top = `${e.clientY}px`;
    };
    window.addEventListener("mousemove", mouseMoveHandler.current);

    // pointer state on interactive elements
    const onPointerOver = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!cursorRef.current) return;
      if (
        target &&
        (target.closest("button") ||
          target.closest("a") ||
          target.closest("[role=button]") ||
          target.closest(".pointer-events-auto"))
      ) {
        cursorRef.current.classList.add("pointer");
        cursorRef.current.style.backgroundImage = "url('/pointer.png')";
      } else {
        cursorRef.current.classList.remove("pointer");
        cursorRef.current.style.backgroundImage = "url('/cursor.png')";
      }
    };
    window.addEventListener("mouseover", onPointerOver, true);

    return () => {
      if (mouseMoveHandler.current)
        window.removeEventListener("mousemove", mouseMoveHandler.current);
      window.removeEventListener("mouseover", onPointerOver, true);
    };
  }, []);

  // Ensure both layers start with the initial background
  useEffect(() => {
    setLayerSrcs([getBgSrc(currentIndex), getBgSrc(currentIndex)]);
  }, []);

  // Load optional titles from public/rooms.json
  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch("/rooms.json", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data)) {
          if (
            data.every((t) => typeof t === "string") &&
            data.length === TOTAL_BACKGROUNDS
          ) {
            setRoomTitles(data as string[]);
          } else if (
            data.every((t: any) => typeof t?.title === "string") &&
            data.length === TOTAL_BACKGROUNDS
          ) {
            setRoomTitles((data as { title: string }[]).map((x) => x.title));
          }
        }
      } catch {
        /* ignore */
      }
    };
    void load();
  }, []);

  const getRoomTitle = (index: number): string =>
    roomTitles[index] ?? TRACKS[index]?.title ?? `Room ${index + 1}`;

  // Clear any running fade interval on unmount
  useEffect(() => {
    return () => {
      if (fadeIntervalRef.current) {
        window.clearInterval(fadeIntervalRef.current);
      }
      if (currentAudioRef.current) {
        currentAudioRef.current.pause();
      }
      if (nextAudioRef.current) {
        nextAudioRef.current.pause();
      }
    };
  }, []);

  // Auto-rotate backgrounds when enabled
  useEffect(() => {
    if (!isAutoRotate) return;
    const id = window.setInterval(() => {
      const newIndex = (currentIndex + 1) % TOTAL_BACKGROUNDS;
      switchBackgroundTo(newIndex);
    }, autoRotateMs);
    return () => window.clearInterval(id);
  }, [isAutoRotate, currentIndex, autoRotateMs]);

  const clearFadeInterval = () => {
    if (fadeIntervalRef.current) {
      window.clearInterval(fadeIntervalRef.current);
      fadeIntervalRef.current = null;
    }
  };

  const startAudioIfAllowed = async (audio: HTMLAudioElement) => {
    if (!hasInteracted || !isPlaying) return;
    try {
      await audio.play();
      setDisplayVolume(audio.volume);
    } catch {
      // Ignore autoplay rejections
    }
  };

  const crossfadeToIndex = useCallback(
    async (newIndex: number) => {
      const targetVolume = isMuted ? 0 : volume;
      const newSrc = getMusicSrc(newIndex);

      if (!currentAudioRef.current) {
        const a = new Audio(newSrc);
        a.loop = true;
        a.volume = targetVolume;
        currentAudioRef.current = a;
        setDisplayVolume(a.volume);
        await startAudioIfAllowed(a);
        return;
      }

      const current = currentAudioRef.current;
      if (!current) return;

      if (current.src.endsWith(newSrc)) {
        return;
      }

      const next = new Audio(newSrc);
      next.loop = true;
      next.volume = 0;
      nextAudioRef.current = next;
      await startAudioIfAllowed(next);

      clearFadeInterval();
      const intervalMs = 50;
      const steps = Math.max(
        1,
        Math.round((xfadeMs || AUDIO_CROSSFADE_MS) / intervalMs)
      );
      let step = 0;
      const startVolCurrent = current.volume;

      fadeIntervalRef.current = window.setInterval(() => {
        step += 1;
        const t = Math.min(1, step / steps);

        current.volume = Math.max(0, startVolCurrent * (1 - t));
        next.volume = Math.min(targetVolume, targetVolume * t);
        setDisplayVolume(Math.max(current.volume, next.volume));

        if (t >= 1) {
          clearFadeInterval();
          current.pause();
          try {
            current.src = "";
          } catch {
            // ignore
          }
          currentAudioRef.current = next;
          nextAudioRef.current = null;
          setDisplayVolume(currentAudioRef.current.volume);
        }
      }, intervalMs);
    },
    [isMuted, volume, xfadeMs]
  );

  const fadeCurrentVolumeTo = (toVolume: number, durationMs: number) => {
    const audio = currentAudioRef.current;
    if (!audio) return;
    clearFadeInterval();
    const intervalMs = 50;
    const steps = Math.max(1, Math.round(durationMs / intervalMs));
    let step = 0;
    const start = audio.volume;

    fadeIntervalRef.current = window.setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      audio.volume = start + (toVolume - start) * t;
      setDisplayVolume(audio.volume);
      if (t >= 1) {
        clearFadeInterval();
      }
    }, intervalMs);
  };

  const switchBackgroundTo = useCallback(
    (newIndex: number) => {
      const inactive = (activeLayer === 0 ? 1 : 0) as 0 | 1;
      const newSrc = getBgSrc(newIndex);

      const img = new Image();
      img.onload = () => {
        setLayerSrcs((prev) => {
          const next = [...prev] as [string, string];
          next[inactive] = newSrc;
          return next;
        });

        requestAnimationFrame(() => {
          setActiveLayer(inactive);
        });
      };
      img.src = newSrc;

      void crossfadeToIndex(newIndex);
      setCurrentIndex(newIndex);
    },
    [activeLayer, crossfadeToIndex]
  );

  const handlePrev = () => {
    const newIndex = (currentIndex - 1 + TOTAL_BACKGROUNDS) % TOTAL_BACKGROUNDS;
    switchBackgroundTo(newIndex);
  };

  const handleNext = () => {
    const newIndex = (currentIndex + 1) % TOTAL_BACKGROUNDS;
    switchBackgroundTo(newIndex);
  };

  const handleToggleMute = () => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    const target = newMuted ? 0 : volume;
    fadeCurrentVolumeTo(target, VOLUME_FADE_MS);
  };

  const handlePlayPause = async () => {
    const audio = currentAudioRef.current;
    if (isPlaying) {
      fadeCurrentVolumeTo(0, 250);
      setTimeout(() => {
        currentAudioRef.current?.pause();
      }, 260);
      setIsPlaying(false);
      return;
    }

    setIsPlaying(true);
    if (!audio) {
      await crossfadeToIndex(currentIndex);
    } else {
      audio.volume = isMuted ? 0 : volume;
      try {
        await audio.play();
        setDisplayVolume(audio.volume);
      } catch {
        // ignore
      }
    }
  };

  const openPicker = () => setIsPickerOpen(true);
  const closePicker = () => setIsPickerOpen(false);
  const handleSelectIndex = (index: number) => {
    switchBackgroundTo(index);
    setIsPickerOpen(false);
  };

  const handleFirstInteraction = () => {
    if (!hasInteracted) {
      setHasInteracted(true);
      void crossfadeToIndex(currentIndex);
    }
  };

  const filledBars = Math.max(0, Math.min(12, Math.round(displayVolume * 12)));

  const setVolumeByFraction = (fraction: number) => {
    const next = Math.max(0, Math.min(1, fraction));
    setVolume(next);
    const audio = currentAudioRef.current;
    if (audio) {
      if (isMuted) {
        setIsMuted(false);
        audio.volume = 0;
        fadeCurrentVolumeTo(next, 150);
      } else {
        audio.volume = next;
        setDisplayVolume(next);
      }
    } else {
      setDisplayVolume(next);
    }
  };

  // Fullscreen
  useEffect(() => {
    const onFsChange = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // ignore
    }
  };

  // Ambient rain loop
  useEffect(() => {
    if (!rainRef.current) {
      const a = new Audio("/ambient/rain.mp3");
      a.loop = true;
      a.volume = rainVol;
      rainRef.current = a;
      if (rainVol > 0) {
        void a.play().catch(() => {});
      }
      return;
    }
    const a = rainRef.current;
    a.volume = rainVol;
    if (rainVol > 0) {
      void a.play().catch(() => {});
    } else {
      a.pause();
    }
  }, [rainVol]);

  return (
    <div
      className={`relative min-h-screen w-full select-none overflow-hidden bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 ${
        cursorEnabled ? "custom-cursor-enabled" : ""
      }`}
      onClickCapture={handleFirstInteraction}
    >
      {/* Custom cursor for desktop */}
      {cursorEnabled && (
        <div
          ref={cursorRef}
          className="fixed pointer-events-none z-[9999] w-6 h-6 transition-transform duration-75 ease-out"
          style={{
            backgroundImage: "url('/cursor.png')",
            backgroundSize: "contain",
            backgroundRepeat: "no-repeat",
            transform: "translate(-50%, -50%)",
          }}
        />
      )}
      {/* Background layers with enhanced overlay */}
      <img
        src={layerSrcs[0]}
        alt=""
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out ${
          activeLayer === 0 ? "opacity-100" : "opacity-0"
        }`}
      />
      <img
        src={layerSrcs[1]}
        alt=""
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out ${
          activeLayer === 1 ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Enhanced overlay with lofi aesthetic */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/40" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-purple-900/10 via-transparent to-blue-900/10" />

      {/* Subtle noise texture */}
      <div className="pointer-events-none absolute inset-0 opacity-5 mix-blend-overlay noise-texture" />

      {/* Floating Visualizer/Album Art Center */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          className={`transition-all duration-1000 ease-out ${
            showVisualizer ? "scale-100 opacity-100" : "scale-75 opacity-0"
          }`}
        >
          <div className="relative w-64 h-64 rounded-full bg-gradient-to-br from-purple-500/20 to-blue-500/20 backdrop-blur-sm border border-white/10 shadow-2xl">
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-purple-400/10 to-blue-400/10 animate-pulse" />
            <div className="absolute inset-4 rounded-full bg-gradient-to-br from-purple-300/5 to-blue-300/5" />

            {/* Audio visualizer bars */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex items-end gap-1 h-32">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className={`w-2 rounded-full transition-all duration-300 ${
                      isPlaying ? "animate-pulse" : ""
                    }`}
                    style={{
                      height: `${Math.random() * 60 + 20}%`,
                      backgroundColor: `hsl(${240 + i * 15}, 70%, 60%)`,
                      boxShadow: `0 0 10px hsl(${240 + i * 15}, 70%, 60%)`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Track Info Display */}
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10">
        <div
          className={`text-center transition-all duration-1000 ease-out ${
            showVisualizer
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-4"
          }`}
        >
          <h1 className="text-2xl font-light text-white/90 mb-2 tracking-wider">
            {getRoomTitle(currentIndex)}
          </h1>
          <div className="text-sm text-white/60 font-light tracking-wide">
            Room {currentIndex + 1} of {TOTAL_BACKGROUNDS}
          </div>
        </div>
      </div>

      {/* Floating Mini Player */}
      <div
        className={`fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50 transition-all duration-500 ease-out ${
          isPlayerExpanded ? "w-96" : "w-80"
        }`}
      >
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
          {/* Progress Bar */}
          <div className="h-1 bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-purple-400 to-blue-400 transition-all duration-300 ease-out"
              style={{ width: `${(currentIndex / TOTAL_BACKGROUNDS) * 100}%` }}
            />
          </div>

          <div className="p-4">
            {/* Track Info */}
            <div className="text-center mb-4">
              <div className="text-sm text-white/70 font-light tracking-wide mb-1">
                Now Playing
              </div>
              <div className="text-white/90 font-medium truncate">
                {getRoomTitle(currentIndex)}
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-4 mb-4">
              <button
                onClick={handlePrev}
                className="p-3 rounded-full bg-white/10 hover:bg-white/20 transition-all duration-200 hover:scale-110 group"
                aria-label="Previous"
              >
                <svg
                  className="w-5 h-5 text-white/80 group-hover:text-white transition-colors"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M6 6h2v12H6zM20 6v12L9 12z" />
                </svg>
              </button>

              <button
                onClick={handlePlayPause}
                className="p-4 rounded-full bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 transition-all duration-200 hover:scale-110 shadow-lg hover:shadow-purple-500/25"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? (
                  <svg
                    className="w-6 h-6 text-white"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
                  </svg>
                ) : (
                  <svg
                    className="w-6 h-6 text-white ml-1"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>

              <button
                onClick={handleNext}
                className="p-3 rounded-full bg-white/10 hover:bg-white/20 transition-all duration-200 hover:scale-110 group"
                aria-label="Next"
              >
                <svg
                  className="w-5 h-5 text-white/80 group-hover:text-white transition-colors"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M16 6h2v12h-2zM4 6l11 6-11 6z" />
                </svg>
              </button>
            </div>

            {/* Volume Control */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleToggleMute}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-all duration-200"
                aria-label={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? (
                  <svg
                    className="w-4 h-4 text-white/80"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M5 9v6h4l5 5V4L9 9H5zm12.59.59L16.17 11l1.42 1.41L19.41 11l1.41 1.41 1.41-1.41L20.83 9.59l1.4-1.41-1.41-1.41L19.41 8.17l-1.41-1.4-1.41 1.41 1.41 1.41z" />
                  </svg>
                ) : (
                  <svg
                    className="w-4 h-4 text-white/80"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.06c1.48-.74 2.5-2.26 2.5-4.03zM14 3.23v2.06c2.89 1.09 5 3.9 5 7.71s-2.11 6.62-5 7.71v2.06c4.01-1.17 7-4.93 7-9.77s-2.99-8.6-7-9.77z" />
                  </svg>
                )}
              </button>

              <div className="flex-1 flex items-center gap-1">
                {Array.from({ length: 12 }).map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setVolumeByFraction((i + 1) / 12)}
                    className={`h-2 rounded-full transition-all duration-200 hover:scale-y-125 ${
                      isMuted
                        ? "bg-white/20"
                        : i < filledBars
                        ? "bg-gradient-to-t from-purple-400 to-blue-400 shadow-sm"
                        : "bg-white/30"
                    }`}
                    style={{
                      width: `${(i + 1) * 2}px`,
                      boxShadow:
                        i < filledBars && !isMuted
                          ? "0 0 4px rgba(147, 51, 234, 0.3)"
                          : "none",
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Expand/Collapse Button */}
            <div className="flex justify-center mt-4">
              <button
                onClick={() => setIsPlayerExpanded(!isPlayerExpanded)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-all duration-200"
                aria-label={
                  isPlayerExpanded ? "Collapse player" : "Expand player"
                }
              >
                <svg
                  className={`w-4 h-4 text-white/80 transition-transform duration-300 ${
                    isPlayerExpanded ? "rotate-180" : ""
                  }`}
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M7 10l5 5 5-5z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Action Buttons */}
      <div className="fixed top-6 right-6 z-50 flex flex-col gap-3">
        <button
          onClick={() => setShowVisualizer(!showVisualizer)}
          className="p-3 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 hover:bg-white/20 transition-all duration-200 hover:scale-110 shadow-lg"
          aria-label={showVisualizer ? "Hide visualizer" : "Show visualizer"}
        >
          <svg
            className="w-5 h-5 text-white/80"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
          </svg>
        </button>

        <button
          onClick={openPicker}
          className="p-3 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 hover:bg-white/20 transition-all duration-200 hover:scale-110 shadow-lg"
          aria-label="Choose room"
        >
          <svg
            className="w-5 h-5 text-white/80"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
          </svg>
        </button>

        <button
          onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          className="p-3 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 hover:bg-white/20 transition-all duration-200 hover:scale-110 shadow-lg"
          aria-label="Settings"
        >
          <svg
            className="w-5 h-5 text-white/80"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M19.14,12.94a7.43,7.43,0,0,0,.05-.94,7.43,7.43,0,0,0-.05-.94l2.11-1.65a.5.5,0,0,0,.12-.64l-2-3.46a.5.5,0,0,0-.6-.22l-2.49,1a7.28,7.28,0,0,0-1.63-.94l-.38-2.65A.5.5,0,0,0,13.67,2H10.33a.5.5,0,0,0-.49.42L9.46,5.07a7.28,7.28,0,0,0-1.63.94l-2.49-1a.5.5,0,0,0-.6.22l-2,3.46a.5.5,0,0,0,.12.64L4.86,11.06a7.43,7.43,0,0,0-.05.94,7.43,7.43,0,0,0,.05.94L2.75,14.59a.5.5,0,0,0-.12.64l2,3.46a.5.5,0,0,0,.6.22l2.49-1a7.28,7.28,0,0,0,1.63.94l.38,2.65a.5.5,0,0,0,.49.42h3.34a.5.5,0,0,0,.49-.42l.38-2.65a7.28,7.28,0,0,0,1.63-.94l2.49,1a.5.5,0,0,0,.6-.22l2-3.46a.5.5,0,0,0-.12-.64ZM12,15.5A3.5,3.5,0,1,1,15.5,12,3.5,3.5,0,0,1,12,15.5Z" />
          </svg>
        </button>

        <button
          onClick={toggleFullscreen}
          className="p-3 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 hover:bg-white/20 transition-all duration-200 hover:scale-110 shadow-lg"
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        >
          {isFullscreen ? (
            <svg
              className="w-5 h-5 text-white/80"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M7 14H5v5h5v-2H7v-3zm0-4h3V7h2v5H7V7zm10 7h-3v2h5v-5h-2v3zm0-11h-5v2h3v3h2V6z" />
            </svg>
          ) : (
            <svg
              className="w-5 h-5 text-white/80"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <path d="M7 7h3V5H5v5h2V7zm7-2v2h3v3h2V5h-5zm3 12h-3v2h5v-5h-2v3zM7 14H5v5h5v-2H7v-3z" />
            </svg>
          )}
        </button>
      </div>

      {/* Settings Panel */}
      {isSettingsOpen && (
        <div className="fixed top-20 right-6 z-50 w-80 bg-black/60 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-white/90 font-medium">Settings</h3>
            <button
              onClick={() => setIsSettingsOpen(false)}
              className="p-1 rounded-full hover:bg-white/10 transition-colors"
            >
              <svg
                className="w-4 h-4 text-white/60"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
              </svg>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm text-white/70 mb-2">
                Volume: {Math.round(volume * 100)}%
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(volume * 100)}
                onChange={(e) => {
                  const next = Math.max(
                    0,
                    Math.min(1, Number(e.target.value) / 100)
                  );
                  setVolume(next);
                  const audio = currentAudioRef.current;
                  if (audio && !isMuted) {
                    audio.volume = next;
                    setDisplayVolume(next);
                  } else if (isMuted) {
                    setDisplayVolume(0);
                  } else {
                    setDisplayVolume(next);
                  }
                }}
                className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>

            <div>
              <label className="block text-sm text-white/70 mb-2">
                Crossfade: {xfadeMs}ms
              </label>
              <input
                type="range"
                min={200}
                max={2000}
                step={50}
                value={xfadeMs}
                onChange={(e) => setXfadeMs(Number(e.target.value))}
                className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>

            <div>
              <label className="block text-sm text-white/70 mb-2">
                Auto Rotate: {Math.round(autoRotateMs / 1000)}s
              </label>
              <input
                type="range"
                min={5}
                max={60}
                step={1}
                value={Math.round(autoRotateMs / 1000)}
                onChange={(e) => setAutoRotateMs(Number(e.target.value) * 1000)}
                className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>

            <div>
              <label className="block text-sm text-white/70 mb-2">
                Ambient Rain: {Math.round(rainVol * 100)}%
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(rainVol * 100)}
                onChange={(e) =>
                  setRainVol(
                    Math.max(0, Math.min(1, Number(e.target.value) / 100))
                  )
                }
                className="w-full h-2 bg-white/10 rounded-lg appearance-none cursor-pointer slider"
              />
            </div>
          </div>
        </div>
      )}

      {/* Room Picker Modal */}
      {isPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
          <div className="w-full max-w-6xl bg-black/60 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-light text-white/90">
                Choose Your Room
              </h2>
              <button
                onClick={closePicker}
                className="p-2 rounded-full hover:bg-white/10 transition-colors"
              >
                <svg
                  className="w-6 h-6 text-white/60"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                </svg>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {Array.from({ length: TOTAL_BACKGROUNDS }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => handleSelectIndex(i)}
                  className={`group overflow-hidden rounded-xl border transition-all duration-300 hover:scale-105 ${
                    i === currentIndex
                      ? "border-purple-400/50 bg-purple-500/10 ring-2 ring-purple-400/30"
                      : "border-white/10 hover:border-white/20 bg-white/5"
                  }`}
                >
                  <div className="relative">
                    <img
                      src={getBgSrc(i)}
                      alt={`${getRoomTitle(i)} — room ${i + 1}`}
                      className="h-32 w-full object-cover transition-transform duration-300 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    <div className="absolute bottom-2 left-2 right-2">
                      <div className="text-xs text-white/90 font-medium truncate">
                        {getRoomTitle(i)}
                      </div>
                      <div className="text-xs text-white/60">Room {i + 1}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Welcome Modal */}
      {showWelcome && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
          <div className="w-full max-w-lg bg-black/60 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-8 text-center">
            <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-gradient-to-r from-purple-500 to-blue-500 flex items-center justify-center">
              <svg
                className="w-8 h-8 text-white"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" />
              </svg>
            </div>

            <h2 className="text-2xl font-light text-white/90 mb-4">
              Welcome to Lofi Space
            </h2>
            <p className="text-white/70 mb-6 leading-relaxed">
              Relax, pick a room, and press play to start the ambient lofi
              music. Click anywhere to start playback if it doesn't start
              automatically.
            </p>

            <label className="flex items-center justify-center gap-3 text-sm text-white/70 mb-6">
              <input
                type="checkbox"
                className="h-4 w-4 rounded bg-white/10 text-purple-400"
                onChange={(e) => {
                  if (e.target.checked) {
                    try {
                      localStorage.setItem("lofi_welcome_seen", "1");
                    } catch {}
                  } else {
                    try {
                      localStorage.removeItem("lofi_welcome_seen");
                    } catch {}
                  }
                }}
              />
              Don't show again
            </label>

            <div className="flex justify-center gap-3">
              <button
                onClick={() => dismissWelcome(false)}
                className="px-6 py-2 rounded-full bg-white/10 text-white/80 hover:bg-white/20 transition-colors"
              >
                Close
              </button>
              <button
                ref={welcomePrimaryRef}
                onClick={() => dismissWelcome(true)}
                className="px-6 py-2 rounded-full bg-gradient-to-r from-purple-500 to-blue-500 text-white hover:from-purple-600 hover:to-blue-600 transition-all duration-200"
              >
                Get Started
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

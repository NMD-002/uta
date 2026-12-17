"use client";

import { useEffect, useRef } from "react";

// The few parts of YouTube's IFrame Player API this app uses
type YTPlayer = {
  getCurrentTime(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  getPlayerState(): number; // 1 means playing
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  destroy(): void;
};

declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, options: object) => YTPlayer };
    onYouTubeIframeAPIReady?: () => void;
  }
}

// Loads YouTube's player script once per page
let apiReady: Promise<void> | null = null;
function loadApi() {
  apiReady ??= new Promise((resolve) => {
    if (window.YT?.Player) return resolve();
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return apiReady;
}

export type PlayerHandle = { seek: (ms: number) => void; play: () => void; pause: () => void };

// Embeds the video and reports the playback position about four times a second
export default function YouTubePlayer({
  videoId,
  onTime,
  onPlaying,
  onBlocked,
  handleRef,
}: {
  videoId: string;
  onTime: (ms: number) => void;
  onPlaying: (playing: boolean) => void;
  onBlocked?: (code: number) => void; // YouTube refused to play this video here
  handleRef: React.RefObject<PlayerHandle | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const onTimeRef = useRef(onTime);
  const onPlayingRef = useRef(onPlaying);
  const onBlockedRef = useRef(onBlocked);

  useEffect(() => {
    onTimeRef.current = onTime;
    onPlayingRef.current = onPlaying;
    onBlockedRef.current = onBlocked;
  }, [onTime, onPlaying, onBlocked]);

  useEffect(() => {
    let player: YTPlayer | null = null;
    let timer: number | undefined;
    let cancelled = false;
    let lastSeconds = 0; // where the video was, so a failed stream can pick up from there
    let retries = 0;

    loadApi().then(() => {
      if (cancelled || !box.current || !window.YT) return;
      const el = document.createElement("div");
      box.current.appendChild(el);
      player = new window.YT.Player(el, {
        videoId,
        width: "100%",
        height: "100%",
        // origin tells YouTube which site is controlling the player, as its docs recommend
        playerVars: { playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          // Shows in the browser console why YouTube stopped, e.g. 150 = the owner blocks embedding
          onError: (e: { data: number }) => {
            console.warn("YouTube player error", e.data);
            // 5 means the stream broke mid-play: reload the video at the same spot, a few times at most
            if (e.data === 5 && retries < 3) {
              retries++;
              player?.loadVideoById({ videoId, startSeconds: lastSeconds });
            } else if (e.data !== 5) {
              // 100: removed or private; 101/150: owner blocks embedding; 152/153: YouTube rejected the page's address
              onBlockedRef.current?.(e.data);
            }
          },
        },
      });
      handleRef.current = {
        seek: (ms) => {
          player?.seekTo(Math.max(0, ms) / 1000, true);
          player?.playVideo();
        },
        play: () => player?.playVideo(),
        pause: () => player?.pauseVideo(),
      };
      timer = window.setInterval(() => {
        const t = player?.getCurrentTime?.();
        if (typeof t === "number") {
          onTimeRef.current(t * 1000);
          if (t > 0) lastSeconds = t;
        }
        const state = player?.getPlayerState?.();
        if (typeof state === "number") onPlayingRef.current(state === 1);
      }, 100); // often enough to follow single words
    });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      player?.destroy();
      handleRef.current = null;
    };
  }, [videoId, handleRef]);

  return <div ref={box} className="aspect-video w-full overflow-hidden rounded-xl bg-black" />;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { BILLBOARD } from "./content";
import { faultyTube, neonSign } from "./lights";
import { Scene, TRAIN_LENGTH } from "./scene";
import { TrainSound } from "./sound";

export function Metro({ font, neonFont }: { font: string; neonFont: string }) {
  const track = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const audio = useRef<TrainSound | null>(null);
  const [failed, setFailed] = useState(false);
  const [sound, setSound] = useState(true);

  useEffect(() => {
    // Sound is on from the start. Where the browser holds it back, the first click, tap or key lets it through.
    const train = new TrainSound();
    audio.current = train;
    const events = ["pointerup", "click", "keydown"] as const;
    const stop = () => events.forEach((e) => window.removeEventListener(e, unlock));
    const unlock = () => {
      if (train.unlock()) stop();
    };
    events.forEach((e) => window.addEventListener(e, unlock));
    unlock();
    return () => {
      stop();
      train.close();
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    // A fresh canvas per mount: a released WebGL context can't be reused.
    const canvas = document.createElement("canvas");
    canvas.className = "block h-full w-full";
    const host = holder.current!;
    host.append(canvas);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scene: Scene | null = null;
    let raf = 0;
    let last = 0;
    let pos = NaN;
    let still = 0;
    let gone = false;
    const tube = faultyTube(() => wake());
    const neon = neonSign(() => wake());
    /** Scroll 0: train standing in front of the board. Scroll 1: it has left. */
    const target = () => {
      const r = track.current!.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      const start = -TRAIN_LENGTH + scene!.half + 1.6;
      return start + p * (TRAIN_LENGTH + 1.4);
    };

    const frame = (now: number) => {
      raf = 0;
      if (!scene) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const goal = target();
      if (Number.isNaN(pos)) pos = goal;
      const before = pos;
      // The train has weight: it eases towards the scroll position.
      pos = calm.matches ? goal : goal + (pos - goal) * Math.exp(-dt * 7);
      if (Math.abs(goal - pos) < 0.0008) pos = goal;
      const speed = (pos - before) / dt;
      if (pos === goal) audio.current?.rest();
      else audio.current?.update(speed);
      // Seen from the platform, the train clears each light at the same angle it leaves the view.
      const cleared = (x: number) => pos > (x * 3.4) / 6.95;
      tube.watch(cleared(scene.badTube + 0.6), calm.matches);
      neon.watch(cleared(scene.signEnd), calm.matches);
      const blowing = !calm.matches && scene.litter.step(dt, speed);
      scene.draw(pos, calm.matches ? 0 : Math.min(0.42, Math.abs(speed) * 0.017), tube.level, neon.level);
      still = pos === goal && !blowing ? still + 1 : 0;
      if (still < 3) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      still = 0;
      if (!raf && scene) {
        last = performance.now() - 16;
        raf = requestAnimationFrame(frame);
      }
    };
    const fit = () => {
      if (!scene) return;
      scene.resize(host.clientWidth, host.clientHeight, window.devicePixelRatio);
      wake();
    };

    const ro = new ResizeObserver(fit);
    const fonts = [font, neonFont].map((f) => document.fonts.load(`400 40px ${f}`, BILLBOARD.headline));
    Promise.allSettled(fonts).then(() => {
      if (gone) return;
      try {
        scene = new Scene(canvas, font, neonFont);
      } catch (e) {
        console.error(e);
        setFailed(true);
        return;
      }
      ro.observe(host);
      window.addEventListener("scroll", wake, { passive: true });
    });

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      tube.stop();
      neon.stop();
      ro.disconnect();
      window.removeEventListener("scroll", wake);
      scene?.dispose();
      canvas.remove();
    };
  }, [font, neonFont]);

  return (
    <main ref={track} className="relative h-[420vh] bg-[#07080a]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <h1 className="sr-only">{`${BILLBOARD.headline} ${BILLBOARD.note}. ${BILLBOARD.neon}.`}</h1>
        <div ref={holder} aria-hidden="true" className="h-full w-full" />
        <button
          type="button"
          aria-pressed={sound}
          onClick={() => {
            audio.current?.enable(!sound);
            setSound(!sound);
          }}
          className="absolute right-4 bottom-4 rounded-full bg-black/70 px-4 py-2.5 text-sm text-white/90 transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {sound ? "Sound on" : "Sound off"}
        </button>
        {failed && (
          <p
            className="absolute inset-x-6 top-1/3 p-8 text-4xl text-balance"
            style={{ background: BILLBOARD.color, color: BILLBOARD.ink, fontFamily: font }}
          >
            {BILLBOARD.headline}
          </p>
        )}
      </div>
    </main>
  );
}

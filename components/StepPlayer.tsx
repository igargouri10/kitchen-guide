"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { RecipeStep } from "@/lib/recipes";

const noopSubscribe = () => () => {};

// Step-by-step player (design 4.4): text, optional photo, read-aloud via the browser's
// speechSynthesis, an optional YouTube clip that loads only when asked (youtube-nocookie,
// unmodified player, nothing overlaid), and a countdown for timed steps.
// Keys while the player has focus: Space = read aloud / stop, Right = next, Left = previous.

function useSpeech() {
  const [speaking, setSpeaking] = useState(false);
  // false on the server and during hydration, then the real value: avoids a hydration mismatch
  const supported = useSyncExternalStore(noopSubscribe, () => "speechSynthesis" in window, () => false);
  const stop = useCallback(() => {
    if (supported) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);
  const speak = useCallback((text: string) => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  }, [supported]);
  useEffect(() => stop, [stop]);
  return { supported, speaking, speak, stop };
}

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function Timer({ minutes }: { minutes: number }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const id = setTimeout(() => setLeft((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [left]);
  if (left === null) {
    return <button type="button" onClick={() => setLeft(Math.round(minutes * 60))}>Start {fmt(Math.round(minutes * 60))} timer</button>;
  }
  return (
    <span className="timer">
      <span role="timer" aria-live={left === 0 ? "assertive" : "off"}>{left === 0 ? "Time's up" : fmt(left)}</span>{" "}
      <button type="button" onClick={() => setLeft(null)}>Reset</button>
    </span>
  );
}

export default function StepPlayer({ steps, recipeTitle }: { steps: RecipeStep[]; recipeTitle: string }) {
  const [index, setIndex] = useState(0);
  const [showVideo, setShowVideo] = useState(false);
  const { supported, speaking, speak, stop } = useSpeech();
  const regionRef = useRef<HTMLElement>(null);
  const step = steps[index];

  const go = useCallback((delta: number) => {
    stop();
    setShowVideo(false);
    setIndex((i) => Math.min(steps.length - 1, Math.max(0, i + delta)));
  }, [steps.length, stop]);

  const toggleSpeech = useCallback(() => {
    if (speaking) stop();
    else if (step) speak(`Step ${step.step_no}. ${step.body}`);
  }, [speaking, stop, speak, step]);

  function onKeyDown(e: React.KeyboardEvent) {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "BUTTON" && e.key === " ") return; // let buttons handle their own Space
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    else if (e.key === " ") { e.preventDefault(); toggleSpeech(); }
  }

  if (!step) return null;
  const hasVideo = Boolean(step.yt_video_id && step.yt_start_s !== null);

  return (
    <section ref={regionRef} aria-labelledby="steps-title" className="player" tabIndex={0} onKeyDown={onKeyDown}>
      <h2 id="steps-title">Steps</h2>
      <p className="hint">Tip: focus this panel, then use ← → to move between steps and Space to read aloud.</p>
      <ol className="step-dots" aria-label="Jump to step">
        {steps.map((s, i) => (
          <li key={s.step_no}>
            <button type="button" aria-current={i === index ? "step" : undefined}
              aria-label={`Step ${s.step_no}`} onClick={() => go(i - index)}>{s.step_no}</button>
          </li>
        ))}
      </ol>

      <div className="step" aria-live="polite">
        <h3>Step {step.step_no} of {steps.length}</h3>
        <p className="step-body">{step.body}</p>
        {step.photo_url && step.photo_alt && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={step.photo_url} alt={step.photo_alt} className="step-photo" />
        )}
      </div>

      <div className="step-actions">
        {supported && (
          <button type="button" onClick={toggleSpeech} aria-pressed={speaking}>
            {speaking ? "Stop reading" : "Read aloud"}
          </button>
        )}
        {step.timer_minutes && <Timer key={`${index}`} minutes={step.timer_minutes} />}
        {hasVideo && !showVideo && (
          <button type="button" onClick={() => setShowVideo(true)}>Watch this step</button>
        )}
      </div>

      {hasVideo && showVideo && (
        <div className="video">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${step.yt_video_id}?start=${step.yt_start_s}&rel=0`}
            title={`${recipeTitle}, step ${step.step_no} video`}
            allow="encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      )}

      <div className="step-nav">
        <button type="button" onClick={() => go(-1)} disabled={index === 0}>← Previous</button>
        <button type="button" onClick={() => go(1)} disabled={index === steps.length - 1}>Next →</button>
      </div>
    </section>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Icon } from "@astryxdesign/core/Icon";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { ChevronLeft, ChevronRight, Timer as TimerIcon, Volume2, VolumeX, Play } from "lucide-react";
import SlideSwitch from "@/components/motion/SlideSwitch";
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
    return <Button icon={<TimerIcon />} label={`Start ${fmt(Math.round(minutes * 60))} timer`}
      onClick={() => setLeft(Math.round(minutes * 60))} />;
  }
  return (
    <HStack gap={2} vAlign="center">
      <Text type="large" weight="semibold" role="timer" aria-live={left === 0 ? "assertive" : "off"}>
        {left === 0 ? "Time's up" : fmt(left)}
      </Text>
      <Button label="Reset timer" size="sm" variant="ghost" onClick={() => setLeft(null)} />
    </HStack>
  );
}

export default function StepPlayer({
  steps,
  recipeTitle,
  allowVideo,
}: {
  steps: RecipeStep[];
  recipeTitle: string;
  /** Only recipes whose clips a person has checked against our steps show video. */
  allowVideo: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [showVideo, setShowVideo] = useState(false);
  const { supported, speaking, speak, stop } = useSpeech();
  const regionRef = useRef<HTMLElement>(null);
  const step = steps[index];

  const go = useCallback((delta: number) => {
    stop();
    setShowVideo(false);
    if (delta !== 0) setDirection(delta < 0 ? -1 : 1);
    setIndex((i) => Math.min(steps.length - 1, Math.max(0, i + delta)));
  }, [steps.length, stop]);

  const toggleSpeech = useCallback(() => {
    if (speaking) stop();
    else if (step) speak(`Step ${step.step_no}. ${step.body}`);
  }, [speaking, stop, speak, step]);

  function onKeyDown(e: React.KeyboardEvent) {
    const tag = (e.target as HTMLElement).tagName;
    if ((tag === "BUTTON" || tag === "A") && e.key === " ") return; // let controls handle their own Space
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    else if (e.key === " ") { e.preventDefault(); toggleSpeech(); }
  }

  if (!step) return null;
  const hasVideo = allowVideo && Boolean(step.yt_video_id && step.yt_start_s !== null);

  return (
    <section ref={regionRef} aria-label="Cook it step by step" tabIndex={0} onKeyDown={onKeyDown}>
      <Card padding={6}>
        <VStack gap={5}>
          <VStack gap={1}>
            <Heading level={2}>Cook it step by step</Heading>
            <Text type="supporting" color="secondary">
              Keyboard: click inside this box, then use ← → to move between steps and Space to read aloud.
            </Text>
          </VStack>

          <HStack gap={1} wrap="wrap" role="group" aria-label="Jump to step">
            {steps.map((s, i) => (
              <Button key={s.step_no} size="sm" label={String(s.step_no)}
                variant={i === index ? "primary" : "secondary"}
                aria-current={i === index ? "step" : undefined}
                aria-label={`Step ${s.step_no}`} onClick={() => go(i - index)} />
            ))}
          </HStack>

          <SlideSwitch id={String(step.step_no)} direction={direction}>
          <VStack gap={2} aria-live="polite">
            <Text type="supporting" color="secondary" weight="semibold">Step {step.step_no} of {steps.length}</Text>
            <Text as="p" type="large">{step.body}</Text>
            {step.photo_url && step.photo_alt && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={step.photo_url} alt={step.photo_alt} style={{ maxWidth: "100%", height: "auto", borderRadius: "var(--radius-element)" }} />
            )}
          </VStack>
          </SlideSwitch>

          <HStack gap={2} wrap="wrap" vAlign="center">
            {supported && (
              <Button icon={speaking ? <VolumeX /> : <Volume2 />} label={speaking ? "Stop reading" : "Read aloud"}
                aria-pressed={speaking} onClick={toggleSpeech} />
            )}
            {step.timer_minutes && <Timer key={`${index}`} minutes={step.timer_minutes} />}
            {hasVideo && !showVideo && (
              <Button icon={<Play />} label="Watch this step" onClick={() => setShowVideo(true)} />
            )}
          </HStack>

          {hasVideo && showVideo && (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${step.yt_video_id}?start=${step.yt_start_s}&rel=0`}
              title={`${recipeTitle}, step ${step.step_no} video`}
              allow="encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              style={{ width: "100%", aspectRatio: "16 / 9", border: 0, borderRadius: "var(--radius-element)" }}
            />
          )}

          <HStack gap={2} hAlign="between">
            <Button icon={<ChevronLeft />} label="Previous step" onClick={() => go(-1)} isDisabled={index === 0} />
            <Button endContent={<Icon icon={ChevronRight} />} label="Next step" variant="primary" onClick={() => go(1)}
              isDisabled={index === steps.length - 1} />
          </HStack>
        </VStack>
      </Card>
    </section>
  );
}

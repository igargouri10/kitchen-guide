"use client";

import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { CheckCircle2, Star } from "lucide-react";
import { useCooked, type CookedNote } from "@/lib/planStore";

const EMPTY: CookedNote = { cookedAt: null, rating: 0, notes: "" };

/** "I cooked this", a 1–5 star rating and private notes, kept in this browser. */
export default function CookedPanel({ slug, title }: { slug: string; title: string }) {
  const [all, setAll] = useCooked();
  const note = all[slug] ?? EMPTY;
  const save = (patch: Partial<CookedNote>) => setAll({ ...all, [slug]: { ...note, ...patch } });
  const when = note.cookedAt ? new Date(note.cookedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;

  return (
    <Card padding={6}>
      <VStack gap={4}>
        <Heading level={2}>How did it go?</Heading>
        <HStack gap={3} wrap="wrap" vAlign="center">
          <Button label={note.cookedAt ? "Cooked" : "Mark as cooked"} icon={<CheckCircle2 size={16} />}
            variant={note.cookedAt ? "secondary" : "primary"}
            onClick={() => save({ cookedAt: note.cookedAt ? null : new Date().toISOString() })} />
          {when && <Text color="secondary">Cooked {when}. Tap again to undo.</Text>}
        </HStack>
        <VStack gap={1}>
          <Text type="label" id={`rate-${slug}`}>Your rating</Text>
          <HStack gap={1} role="group" aria-labelledby={`rate-${slug}`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <ToggleButton key={n} label={`${n} ${n === 1 ? "star" : "stars"} for ${title}`} isIconOnly size="sm"
                icon={<Star size={18} fill={n <= note.rating ? "currentColor" : "none"} />}
                isPressed={n <= note.rating} onPressedChange={() => save({ rating: note.rating === n ? 0 : n })} />
            ))}
          </HStack>
        </VStack>
        <TextArea label="Your notes" description="Only you see these. They stay in this browser."
          placeholder="e.g. less chili next time; great with rice" value={note.notes} maxLength={2000}
          onChange={(notes) => save({ notes })} />
      </VStack>
    </Card>
  );
}

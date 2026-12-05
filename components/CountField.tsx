"use client";

import { NumberInput } from "@astryxdesign/core/NumberInput";
import { IconButton } from "@astryxdesign/core/IconButton";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { Minus, Plus } from "lucide-react";

/** A number you can type or nudge with − / + (people, budget). */
export default function CountField({
  label, value, onChange, min, max, step = 1, prefix,
}: {
  label: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number; prefix?: string;
}) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Math.round(n))));
  return (
    <VStack gap={1}>
      <Text type="label">{label}</Text>
      <HStack gap={1} vAlign="center">
        <IconButton label={`${label}: less`} icon={<Minus />} isDisabled={value <= min} onClick={() => set(value - step)} />
        {prefix && <Text type="large" aria-hidden>{prefix}</Text>}
        <NumberInput label={label} isLabelHidden isIntegerOnly isWheelEnabled={false}
          min={min} max={max} value={value} onChange={set} width={96} />
        <IconButton label={`${label}: more`} icon={<Plus />} isDisabled={value >= max} onClick={() => set(value + step)} />
      </HStack>
    </VStack>
  );
}

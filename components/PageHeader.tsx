import { Heading, Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/Stack";
import type { ReactNode } from "react";

/** Page title plus one or two plain sentences saying what the page is for. */
export default function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <VStack gap={2}>
      <Heading level={1}>{title}</Heading>
      {children && <Text type="large" color="secondary">{children}</Text>}
    </VStack>
  );
}

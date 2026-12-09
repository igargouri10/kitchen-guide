import type { Metadata } from "next";
import { Heading, Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/Stack";
import PageHeader from "@/components/PageHeader";

export const metadata: Metadata = { title: "Privacy" };

// Draft for the owner to review. Describes the demo as built: no accounts, no uploads, no analytics.
export default function Privacy() {
  return (
    <VStack gap={6}>
      <PageHeader title="Privacy">Short version: this site does not collect personal data.</PageHeader>
      <VStack gap={2}>
        <Heading level={2}>What stays in your browser</Heading>
        <Text as="p">
          The ingredients you type on “Cook from what I have” and your choice of units are saved in your
          browser&apos;s local storage so they are still there next time. They are never sent to our server.
          Clearing your browser data removes them.
        </Text>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>What our server sees</Heading>
        <Text as="p">
          When you search prices, the search words go to our server, which looks them up in our price
          database. There are no accounts, no cookies, no analytics and no advertising.
        </Text>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>Services we use</Heading>
        <Text as="p">
          Vercel hosts the site and Supabase hosts the database. Prices come from the Kroger Public API;
          your searches are not sent to Kroger. When you scan or type a barcode, the number is sent from
          our server to Open Food Facts (data under the ODbL license) and, if that has nothing, to USDA
          FoodData Central. The camera image never leaves your device, and we don&apos;t store lookups.
          If you use &quot;Find more recipes online&quot;, your search words go from our server to Spoonacular,
          which returns recipe titles, pictures and links; we keep them only briefly in a server cache and never in our database or tied to you.
        </Text>
      </VStack>
    </VStack>
  );
}

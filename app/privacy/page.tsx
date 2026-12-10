import type { Metadata } from "next";
import { Heading, Text } from "@astryxdesign/core/Text";
import { Link } from "@astryxdesign/core/Link";
import { VStack } from "@astryxdesign/core/Stack";
import PageHeader from "@/components/PageHeader";
import { GEMINI_CONSENT_TEXT } from "@/lib/receipt/consent";

export const metadata: Metadata = { title: "Privacy" };

// Draft for the owner to review. Describes the site as built, including optional accounts and receipts.
export default function Privacy() {
  return (
    <VStack gap={6}>
      <PageHeader title="Privacy">
        Short version: browsing needs no account and collects nothing. If you sign in to upload receipts,
        this page says exactly what we keep, who sees it, and how to delete it.
      </PageHeader>
      <VStack gap={2}>
        <Heading level={2}>What stays in your browser</Heading>
        <Text as="p">
          The ingredients you type on “Cook from what I have” and your choice of units are saved in your
          browser&apos;s local storage so they are still there next time. They are never sent to our server.
          Clearing your browser data removes them.
        </Text>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>What our server sees when you just browse</Heading>
        <Text as="p">
          When you search prices, the search words go to our server, which looks them up in our price
          database. There are no analytics, no advertising and no session recording. Without an account we
          set no cookies.
        </Text>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>Accounts</Heading>
        <Text as="p">
          You only need an account to upload receipts. You sign in with your email address: we send a
          one-time sign-in link and there is no password. We keep your email address and the sign-in session. When
          you create an account you confirm you are 13 or older; we do not store your date of birth and the
          site is not directed to children. The only cookies are the essential ones that keep you signed in,
          so there is no cookie banner.
        </Text>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>Receipts</Heading>
        <Text as="p">
          When you upload a receipt photo, our server checks that it is really an image, re-saves it as a
          JPEG without its location, camera and time information, and keeps it in a private storage bucket
          that only our server can open. The photo is deleted as soon as you confirm the receipt, and in any
          case within 24 hours. We keep only a fingerprint of the image (a SHA-256 hash) so the same photo
          cannot be uploaded twice.
        </Text>
        <Text as="p">
          The photo is sent to Google Gemini (free tier) to read the store, date and items. Before upload you
          tick a box that says: “{GEMINI_CONSENT_TEXT}” Please do not upload receipts that show card numbers
          or other sensitive details.
        </Text>
        <Text as="p">
          You check and correct every line. What you confirm (store, city, state, date, item text,
          quantity, price and the product you matched) is saved under your account. A price you submit is
          not shown to anyone until at least two independent shoppers, or one shopper and a Kroger price,
          agree within 15 percent. Shared prices never show who submitted them. You can upload at most 20
          receipts a day.
        </Text>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>Your data, your choice</Heading>
        <Text as="p">
          On the <Link href="/account">account page</Link> you can download everything we hold about you as a
          JSON file, or delete your account. Deleting removes your account, your receipts and their lines,
          and any receipt image still in storage. Prices that other shoppers confirmed are not affected.
        </Text>
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>Services we use</Heading>
        <Text as="p">
          Vercel hosts the site. Supabase hosts the database, sign-in and private file storage. Google Gemini
          reads receipt photos you upload. Prices come from the Kroger Public API; your searches are not sent
          to Kroger. When you scan or type a barcode, the number is sent from our server to Open Food Facts
          (data under the ODbL license) and, if that has nothing, to USDA FoodData Central. The camera image
          never leaves your device, and we don&apos;t store lookups. Recipe videos are embedded from YouTube
          (privacy-enhanced mode). If you use &quot;Find more recipes online&quot;, your search words go from our
          server to Spoonacular, which returns recipe titles, pictures and links; we keep them only briefly in a
          server cache and never in our database or tied to you.
        </Text>
      </VStack>
    </VStack>
  );
}

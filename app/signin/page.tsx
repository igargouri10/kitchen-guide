import type { Metadata } from "next";
import { VStack } from "@astryxdesign/core/Stack";
import PageHeader from "@/components/PageHeader";
import SignInForm from "@/components/SignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <VStack gap={6}>
      <PageHeader title="Sign in">
        Accounts are only needed to upload receipts. Everything else works without one.
      </PageHeader>
      <SignInForm linkFailed={error === "link"} />
    </VStack>
  );
}

import type { Metadata } from "next";
import { VStack } from "@astryxdesign/core/Stack";
import PageHeader from "@/components/PageHeader";
import SignInForm from "@/components/SignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <VStack gap={6}>
      <PageHeader title="Sign in">
        Accounts are only needed to upload receipts. Everything else works without one.
      </PageHeader>
      <SignInForm />
    </VStack>
  );
}

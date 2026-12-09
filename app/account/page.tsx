import type { Metadata } from "next";
import { VStack } from "@astryxdesign/core/Stack";
import AccountPanel from "@/components/AccountPanel";
import PageHeader from "@/components/PageHeader";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <VStack gap={6}>
      <PageHeader title="Account">Download your data or delete your account at any time.</PageHeader>
      <AccountPanel />
    </VStack>
  );
}

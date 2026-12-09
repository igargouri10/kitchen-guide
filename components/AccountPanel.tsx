"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/Stack";
import { browserDb } from "@/lib/supabaseBrowser";
import { useUser } from "@/lib/useUser";

export default function AccountPanel() {
  const user = useUser();
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (user === undefined) return <Text role="status">Loading…</Text>;
  if (user === null) {
    return (
      <VStack gap={3}>
        <Text>You are not signed in.</Text>
        <Button label="Sign in" href="/signin" variant="primary" />
      </VStack>
    );
  }

  async function signOut() {
    await browserDb()?.auth.signOut();
    router.push("/");
    router.refresh();
  }

  async function deleteAccount() {
    setError(null);
    const res = await fetch("/api/account/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return setError(body.error ?? "Could not delete the account.");
    }
    await browserDb()?.auth.signOut({ scope: "local" });
    router.push("/");
    router.refresh();
  }

  return (
    <VStack gap={8}>
      <VStack gap={2}>
        <Text>Signed in as <strong>{user.email}</strong>.</Text>
        <Button label="Sign out" variant="secondary" onClick={signOut} />
      </VStack>
      <VStack gap={2}>
        <Heading level={2}>Download my data</Heading>
        <Text as="p">Everything we hold about you (profile, receipts and their lines) as one JSON file.</Text>
        <Button label="Download JSON" href="/api/account/export" variant="secondary" />
      </VStack>
      <VStack gap={3}>
        <Heading level={2}>Delete my account</Heading>
        <Text as="p">
          This removes your account, your receipts and every line you confirmed, and any receipt image
          still in storage. It cannot be undone. Prices other people confirmed are not affected.
        </Text>
        {error && <Banner status="error" title={error} collapsible={false} />}
        <TextInput label="Type DELETE to confirm" value={confirm} onChange={setConfirm} autoComplete="off" />
        <Button label="Delete my account" variant="destructive" isDisabled={confirm !== "DELETE"} clickAction={deleteAccount} />
      </VStack>
    </VStack>
  );
}

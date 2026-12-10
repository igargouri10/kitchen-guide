"use client";

import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { browserDb } from "@/lib/supabaseBrowser";

// Email link sign-in (no passwords): Supabase's built-in email sends a link, which lands on
// /auth/callback in the same browser. The 13+ box starts unticked and is required; the database
// also refuses a new account that does not carry it.
export default function SignInForm({ linkFailed = false }: { linkFailed?: boolean }) {
  const [email, setEmail] = useState("");
  const [ageOk, setAgeOk] = useState(false);
  const [step, setStep] = useState<"email" | "sent">("email");
  const [error, setError] = useState<string | null>(
    linkFailed ? "That sign-in link didn't work. It may have expired or been opened in another browser: request a new one here." : null,
  );
  const db = browserDb();

  async function sendLink() {
    setError(null);
    if (!db) return setError("Sign-in is not available right now.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (!ageOk) return setError("Please confirm you are 13 or older.");
    const { error: e } = await db.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: true,
        data: { age_13_plus: "true" },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/receipts`,
      },
    });
    if (e) return setError("We couldn't send the email. Wait a minute, check the address, and try again.");
    setStep("sent");
  }

  return (
    <VStack gap={4}>
      {error && <Banner status="error" title={error} collapsible={false} />}
      {step === "email" ? (
        <VStack gap={4}>
          <TextInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="email"
            isRequired onEnter={sendLink} />
          <CheckboxInput label="I am 13 or older" value={ageOk} onChange={setAgeOk} isRequired
            description="Kitchen Guide is not directed to children under 13. We don't store your date of birth." />
          <HStack gap={3}>
            <Button label="Email me a sign-in link" variant="primary" clickAction={sendLink} />
          </HStack>
          <Text type="supporting" color="secondary">
            We email a one-time sign-in link. There is no password. By signing in you agree to the{" "}
            <Link href="/terms">terms</Link> and the <Link href="/privacy">privacy notice</Link>.
          </Text>
        </VStack>
      ) : (
        <VStack gap={4}>
          <Text role="status">
            We sent a sign-in link to {email.trim()}. Open it in this browser on this device. It can take a
            minute to arrive; check your spam folder too.
          </Text>
          <HStack gap={3}>
            <Button label="Send it again" variant="secondary" clickAction={sendLink} />
            <Button label="Use a different email" variant="ghost" onClick={() => { setStep("email"); setError(null); }} />
          </HStack>
        </VStack>
      )}
    </VStack>
  );
}

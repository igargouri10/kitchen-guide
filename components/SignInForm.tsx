"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { browserDb } from "@/lib/supabaseBrowser";

// Email code sign-in (no passwords). The 13+ box starts unticked and is required; the database
// also refuses a new account that does not carry it.
export default function SignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [ageOk, setAgeOk] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const db = browserDb();

  async function sendCode() {
    setError(null);
    if (!db) return setError("Sign-in is not available right now.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (!ageOk) return setError("Please confirm you are 13 or older.");
    const { error: e } = await db.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true, data: { age_13_plus: "true" } },
    });
    if (e) return setError("We couldn't send a code. Wait a minute, check the address, and try again.");
    setStep("code");
  }

  async function verify() {
    setError(null);
    if (!db) return setError("Sign-in is not available right now.");
    const token = code.replace(/\s+/g, "");
    if (!/^\d{6,8}$/.test(token)) return setError("Enter the code from the email (6 to 8 digits).");
    const { error: e } = await db.auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (e) return setError("That code didn't work. It may have expired: request a new one.");
    router.push("/receipts");
    router.refresh();
  }

  return (
    <VStack gap={4}>
      {error && <Banner status="error" title={error} collapsible={false} />}
      {step === "email" ? (
        <VStack gap={4}>
          <TextInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="email"
            isRequired onEnter={sendCode} />
          <CheckboxInput label="I am 13 or older" value={ageOk} onChange={setAgeOk} isRequired
            description="Kitchen Guide is not directed to children under 13. We don't store your date of birth." />
          <HStack gap={3}>
            <Button label="Email me a code" variant="primary" clickAction={sendCode} />
          </HStack>
          <Text type="supporting" color="secondary">
            We email a one-time code. There is no password. By signing in you agree to the{" "}
            <Link href="/terms">terms</Link> and the <Link href="/privacy">privacy notice</Link>.
          </Text>
        </VStack>
      ) : (
        <VStack gap={4}>
          <Text role="status">We sent a code to {email.trim()}. It can take a minute to arrive.</Text>
          <TextInput label="Code from your email" value={code} onChange={setCode} inputMode="numeric"
            autoComplete="one-time-code" isRequired onEnter={verify} />
          <HStack gap={3}>
            <Button label="Sign in" variant="primary" clickAction={verify} />
            <Button label="Use a different email" variant="ghost" onClick={() => { setStep("email"); setCode(""); setError(null); }} />
          </HStack>
        </VStack>
      )}
    </VStack>
  );
}

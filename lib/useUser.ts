"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { browserDb } from "@/lib/supabaseBrowser";

/** The signed-in user for display only (the server re-verifies every request). undefined = still loading. */
export function useUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(() => (browserDb() ? undefined : null));
  useEffect(() => {
    const db = browserDb();
    if (!db) return;
    let live = true;
    db.auth.getSession().then(({ data }) => live && setUser(data.session?.user ?? null));
    const { data } = db.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return user;
}

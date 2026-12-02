import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "./env";

export async function createClient() {
  const { url, key } = getSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. The root Proxy refreshes
          // sessions before rendering; Route Handlers and Server Actions can
          // persist cookie updates here.
        }
      },
    },
  });
}

/**
 * Anonymous-only client for public customer routes.
 * It deliberately ignores Auth cookies so guest RPC grants remain anon-only
 * even when an owner is signed in in the same browser.
 */
export function createPublicClient() {
  const { url, key } = getSupabasePublicConfig();
  return createSupabaseClient<Database>(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

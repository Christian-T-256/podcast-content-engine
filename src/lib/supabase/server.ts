import { createClient } from "@supabase/supabase-js";

// Server-side client with service role key (bypasses RLS)
// Used by Trigger.dev jobs and API routes that need full access
export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// Server-side client with anon key (respects RLS)
// Used by API routes that should respect user permissions
export function createAnonClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

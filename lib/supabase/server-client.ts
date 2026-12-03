import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { DeliveryRequestsClient } from "../delivery-requests/store";

// Server only. The `server-only` import makes the build fail if this module is
// ever pulled into a client component.
//
// The app uses the publishable key, which maps to the database's `anon` role.
// That role can insert the five customer columns and nothing else. The secret
// key is never read here or anywhere else in the app.

/**
 * A database client for one request, or `null` when the two environment
 * variables are not set. No session is stored: customers do not sign in.
 */
export function createDeliveryRequestsClient(): DeliveryRequestsClient | null {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;

  const supabase = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  // Expose only the one operation the app needs.
  return {
    from: (table) => ({
      insert: (row) => supabase.from(table).insert(row),
    }),
  };
}

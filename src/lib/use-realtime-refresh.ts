import * as React from "react";

import { isSupabaseClientConfigured, supabase } from "@/integrations/supabase/client";

/**
 * Subscribes to Supabase Realtime changes on the given public tables and calls `onChange`
 * for each event. Returns true while the channel is live so callers can relax their polling.
 * Without a configured Supabase client this is a no-op and polling stays authoritative.
 */
export function useRealtimeRefresh(tables: readonly string[], onChange: () => void): boolean {
  const [live, setLive] = React.useState(false);
  const onChangeRef = React.useRef(onChange);
  const tableKey = tables.join(",");

  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  React.useEffect(() => {
    if (!isSupabaseClientConfigured()) return;

    const channel = supabase.channel(`tellio-${tableKey}-${Math.random().toString(36).slice(2)}`);
    for (const table of tableKey.split(",")) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        onChangeRef.current();
      });
    }
    channel.subscribe((status) => setLive(status === "SUBSCRIBED"));

    return () => {
      setLive(false);
      void supabase.removeChannel(channel);
    };
  }, [tableKey]);

  return live;
}

'use client';
import { useEffect, useState } from 'react';

// Channels mapped to a publish tool on a Bring your own MCP server.
export function useMcpMappedChannels(): string[] {
  const [mapped, setMapped] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch('/api/v1/byo-mcp')
        .then((r) => (r.ok ? r.json() : null))
        .then((value: unknown) => {
          const data = value as { mappedChannels?: string[] } | null;
          if (!cancelled && data?.mappedChannels) setMapped(data.mappedChannels);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener('byo-mcp-changed', load);
    return () => {
      cancelled = true;
      window.removeEventListener('byo-mcp-changed', load);
    };
  }, []);
  return mapped;
}

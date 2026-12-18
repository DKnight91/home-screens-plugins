import { useEffect, useState } from 'react';
import { hostFrameStyle, scalePx } from '../../../shared/host-style';
import type { ModuleStyle } from '@/types/config';
import { selectParts, remainingText, dueText, type HAState, type Level, type Part } from './parts';

const PLUGIN_ID = 'roomba-care';
const FETCH_TIMEOUT_MS = 30_000;

interface RoombaCareConfig {
  title?: string;
  showTitle?: boolean;
  entities?: string;
  entityFilter?: string;
  soonPercent?: number;
  showDueDate?: boolean;
  refreshMinutes?: number;
}

interface Props {
  config: RoombaCareConfig;
  style: ModuleStyle;
  settings?: Record<string, unknown>;
}

const LEVEL_COLOR: Record<Level, string> = {
  ok: '#22c55e',
  soon: '#f59e0b',
  due: '#ef4444',
  overdue: '#ef4444',
};

function haUrlFrom(settings?: Record<string, unknown>): string {
  const fromProp = settings?.haUrl;
  const fromSdk = (() => {
    try {
      return window.__HS_SDK__?.getPluginSettings?.(PLUGIN_ID)?.haUrl;
    } catch {
      return undefined;
    }
  })();
  const v = typeof fromProp === 'string' && fromProp.trim() ? fromProp : fromSdk;
  return typeof v === 'string' ? v.trim().replace(/\/+$/, '') : '';
}

async function fetchStates(haUrl: string): Promise<HAState[]> {
  const sdk = window.__HS_SDK__;
  if (!sdk?.pluginFetch) throw new Error('Home Screens SDK unavailable');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Home Assistant did not answer')), FETCH_TIMEOUT_MS);
  });
  try {
    const res = await Promise.race([
      sdk.pluginFetch(PLUGIN_ID, {
        url: `${haUrl}/api/states`,
        method: 'GET',
        secretInjections: { header: { Authorization: 'Bearer {{ha_token}}' } },
        cacheTtlMs: 30_000,
      }),
      timeout,
    ]);
    if (res.status === 401 || res.status === 403) throw new Error('Home Assistant refused the access token. Check it in this module’s Secrets.');
    if (!res.ok) throw new Error(`Home Assistant returned HTTP ${res.status}`);
    return (await res.json()) as HAState[];
  } finally {
    clearTimeout(timer);
  }
}

function Message({ style, text }: { style: ModuleStyle; text: string }) {
  return (
    <div style={{
      ...hostFrameStyle(style as never), width: '100%', height: '100%',
      display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
    }}>
      <p style={{ opacity: 0.6, margin: 0 }}>{text}</p>
    </div>
  );
}

function PartRow({ part, showDue }: { part: Part; showDue: boolean }) {
  const color = LEVEL_COLOR[part.level];
  const urgent = part.level !== 'ok';
  const due = showDue ? dueText(part) : null;
  const pct = part.fraction == null ? null : Math.round(part.fraction * 100);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: scalePx(5) }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: scalePx(8) }}>
        <span style={{
          flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          fontWeight: 500,
        }}>
          {part.name}
        </span>
        <span style={{
          fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
          color: urgent ? color : undefined, opacity: urgent ? 1 : 0.75,
          fontWeight: urgent ? 600 : 400,
        }}>
          {remainingText(part)}
        </span>
      </div>
      <div style={{
        height: scalePx(6), borderRadius: scalePx(3), overflow: 'hidden',
        background: 'rgba(255,255,255,0.12)',
      }}>
        <div style={{
          height: '100%', borderRadius: scalePx(3), background: color,
          width: `${pct == null ? (part.level === 'ok' ? 100 : 0) : Math.max(pct, part.remaining > 0 ? 3 : 0)}%`,
          opacity: pct == null ? 0.35 : 1,
        }} />
      </div>
      {due && (
        <span style={{ fontSize: '0.75em', opacity: 0.55 }}>
          {pct != null ? `${pct}% left · ` : ''}{due}
        </span>
      )}
    </div>
  );
}

export default function RoombaCareModule({ config, style, settings }: Props) {
  const haUrl = haUrlFrom(settings);
  const refreshMs = Math.max(1, Number(config.refreshMinutes) || 10) * 60_000;
  const [states, setStates] = useState<HAState[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!haUrl) return;
    let alive = true;
    const load = () => {
      fetchStates(haUrl)
        .then((s) => { if (alive) { setStates(s); setError(null); } })
        .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    };
    load();
    const id = setInterval(load, refreshMs);
    return () => { alive = false; clearInterval(id); };
  }, [haUrl, refreshMs]);

  if (!haUrl) {
    return <Message style={style} text="Add your Home Assistant URL in Plugins > Installed > Roomba care, and the access token under this module’s Secrets." />;
  }
  if (!states) return <Message style={style} text={error ?? 'Loading Roomba parts…'} />;

  const parts = selectParts(states, {
    entities: config.entities,
    entityFilter: config.entityFilter,
    soonPercent: config.soonPercent,
  });
  if (parts.length === 0) {
    return <Message style={style} text="No Roomba part sensors found in Home Assistant. They come from the Roomba+ integration." />;
  }

  return (
    <div style={{
      ...hostFrameStyle(style as never), width: '100%', height: '100%', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', gap: scalePx(12),
    }}>
      {config.showTitle !== false && (
        <div style={{
          fontSize: '0.75em', fontWeight: 600, letterSpacing: '0.08em',
          textTransform: 'uppercase', opacity: 0.6,
        }}>
          {config.title || 'Roomba care'}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: scalePx(12), overflow: 'hidden' }}>
        {parts.map((p) => <PartRow key={p.id} part={p} showDue={config.showDueDate !== false} />)}
      </div>
      {error && <div style={{ fontSize: '0.7em', opacity: 0.45 }}>Not updated: {error}</div>}
    </div>
  );
}

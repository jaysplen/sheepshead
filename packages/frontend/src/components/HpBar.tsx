export interface HpBarProps {
  current: number;
  max?: number;
  label: string;
}

export function HpBar({ current, max = 30, label }: HpBarProps) {
  const pct = Math.max(0, Math.min(100, (current / max) * 100));
  return (
    <div role="group" aria-label={`${label} hit points`}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
        <span>{label}</span>
        <span>
          {current}/{max}
        </span>
      </div>
      <div
        style={{
          height: 10,
          background: "var(--ash)",
          border: "1px solid var(--brass)",
          marginTop: 4
        }}
      >
        <div
          data-testid="hp-bar-fill"
          style={{
            height: "100%",
            width: `${pct}%`,
            background: "var(--blood)",
            transition: "width 0.35s ease",
            maxWidth: "100%"
          }}
        />
      </div>
    </div>
  );
}

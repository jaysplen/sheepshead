import type { Card as CardModel, Trick } from "@sheepshead/shared";

import { Card } from "@/components/Card";

export interface TrickAreaProps {
  trick: Trick | undefined;
  youAre: string;
  scale?: 1 | 2 | 3 | 4;
}

export function TrickArea({ trick, youAre, scale = 2 }: TrickAreaProps) {
  const plays = trick?.plays ?? [];
  const first = plays[0];
  const second = plays[1];
  const leaderId = trick?.leaderId;

  return (
    <div
      role="group"
      aria-label="Current trick"
      style={{
        display: "flex",
        gap: "1rem",
        justifyContent: "center",
        alignItems: "center",
        minHeight: 120
      }}
    >
      <TrickSlot
        label={first ? (first.playerId === youAre ? "You" : "Opponent") : "Slot 1"}
        card={first?.card}
        empty={!first}
        leader={!!leaderId && first?.playerId === leaderId}
        scale={scale}
      />
      <TrickSlot
        label={second ? (second.playerId === youAre ? "You" : "Opponent") : "Slot 2"}
        card={second?.card}
        empty={!second}
        leader={!!leaderId && second?.playerId === leaderId}
        scale={scale}
      />
    </div>
  );
}

function TrickSlot({
  label,
  card,
  empty,
  leader,
  scale
}: {
  label: string;
  card?: CardModel;
  empty: boolean;
  leader: boolean;
  scale: 1 | 2 | 3 | 4;
}) {
  return (
    <div
      style={{
        border: leader ? "2px solid var(--gaslamp)" : "2px solid var(--brass)",
        padding: "0.35rem",
        minWidth: 40 * scale,
        minHeight: 56 * scale
      }}
    >
      <div className="visually-hidden">{label}</div>
      {empty || !card ? (
        <div
          role="img"
          aria-label="empty trick slot"
          style={{
            width: 32 * scale,
            height: 48 * scale,
            border: "1px dashed var(--ash)"
          }}
        />
      ) : (
        <Card card={card} scale={scale} disabled />
      )}
    </div>
  );
}

import type { Card as CardModel } from "@sheepshead/shared";

import { Card } from "@/components/Card";

export interface HandProps {
  cards: CardModel[];
  legalIds: string[];
  onPlay?: (card: CardModel) => void;
  disabled?: boolean;
  scale?: 1 | 2 | 3 | 4;
}

export function Hand({ cards, legalIds, onPlay, disabled = false, scale = 2 }: HandProps) {
  return (
    <div
      role="list"
      aria-label="Your hand"
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "0.35rem",
        alignItems: "flex-end"
      }}
    >
      {cards.map((card) => {
        const legal = legalIds.includes(card.id);
        return (
          <div key={card.id} role="listitem">
            <Card
              card={card}
              legal={legal}
              disabled={disabled || !legal}
              scale={scale}
              tabIndex={0}
              onActivate={onPlay}
            />
          </div>
        );
      })}
    </div>
  );
}

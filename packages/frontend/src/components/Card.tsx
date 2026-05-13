import type { Card as CardModel } from "@sheepshead/shared";

import { cardSpriteUrl } from "@/lib/cardSprites";

export interface CardProps {
  card: CardModel;
  faceDown?: boolean;
  selected?: boolean;
  disabled?: boolean;
  legal?: boolean;
  scale?: 1 | 2 | 3 | 4;
  onActivate?: (card: CardModel) => void;
  tabIndex?: number;
}

const W = 32;
const H = 48;

export function Card({
  card,
  faceDown = false,
  selected = false,
  disabled = false,
  legal = true,
  scale = 2,
  onActivate,
  tabIndex = 0
}: CardProps) {
  const url = !faceDown && !card.id.startsWith("redacted") ? cardSpriteUrl(card) : undefined;
  const label = faceDown || card.id.startsWith("redacted") ? "Hidden card" : `${card.suit} ${card.rank}`;

  return (
    <button
      type="button"
      data-testid={`card-${card.id}`}
      className={`pixelated card-btn ${selected ? "card-btn--selected" : ""} ${legal ? "" : "card-btn--illegal"}`}
      style={{
        width: W * scale,
        height: H * scale,
        padding: 0,
        position: "relative",
        overflow: "hidden",
        background: "transparent",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.45 : 1
      }}
      aria-label={label}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : tabIndex}
      disabled={disabled}
      onClick={() => !disabled && onActivate?.(card)}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onActivate?.(card);
        }
      }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          width={W * scale}
          height={H * scale}
          className="pixelated"
          style={{ display: "block", imageRendering: "pixelated" }}
          draggable={false}
        />
      ) : faceDown || card.id.startsWith("redacted") ? (
        <span className="pixelated card-back" style={{ display: "block", width: W * scale, height: H * scale }} />
      ) : (
        <span
          className={`pixelated card-fallback card-fallback--${card.suit}`}
          style={{ width: W * scale, height: H * scale }}
        >
          {card.rank}
        </span>
      )}
    </button>
  );
}

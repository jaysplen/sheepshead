import type { Suit } from "@sheepshead/shared";

const SUITS: Suit[] = ["eichel", "gras", "herz", "schellen"];

export interface TrumpPickerProps {
  onPick: (suit: Suit) => void;
  disabled?: boolean;
}

export function TrumpPicker({ onPick, disabled = false }: TrumpPickerProps) {
  return (
    <fieldset className="panel" disabled={disabled} style={{ marginTop: "0.75rem" }}>
      <legend>Choose trump suit</legend>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.5rem" }}>
        {SUITS.map((suit) => (
          <button
            key={suit}
            type="button"
            data-testid={`trump-suit-${suit}`}
            className="btn"
            aria-pressed={false}
            onClick={() => onPick(suit)}
          >
            {suit}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Hand } from "@/components/Hand";
import { makeFullDeck } from "@/lib/deck";

describe("Hand full deck grid", () => {
  it("renders 32 selectable roles for a full deck", () => {
    const deck = makeFullDeck();
    const legalIds = deck.map((c) => c.id);
    render(
      <Hand
        cards={deck}
        legalIds={legalIds}
        scale={1}
        onPlay={() => {
          /* noop */
        }}
      />
    );
    expect(screen.getAllByRole("button")).toHaveLength(32);
  });
});

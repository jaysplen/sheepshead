import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Card } from "@/components/Card";
import { makeCard } from "@/lib/deck";

describe("Card", () => {
  it("invokes onActivate when clicked", async () => {
    const onActivate = vi.fn();
    const card = makeCard("herz", "O");
    const user = userEvent.setup();
    render(<Card card={card} legal onActivate={onActivate} scale={1} />);
    await user.click(screen.getByRole("button", { name: /herz o/i }));
    expect(onActivate).toHaveBeenCalledWith(card);
  });

  it("does not invoke when disabled", async () => {
    const onActivate = vi.fn();
    const card = makeCard("schellen", "7");
    const user = userEvent.setup();
    render(<Card card={card} legal={false} disabled onActivate={onActivate} scale={1} />);
    await user.click(screen.getByRole("button", { name: /schellen 7/i }));
    expect(onActivate).not.toHaveBeenCalled();
  });
});

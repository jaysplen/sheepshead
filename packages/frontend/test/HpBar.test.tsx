import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HpBar } from "@/components/HpBar";

describe("HpBar", () => {
  it("renders 0% width when hp is 0", () => {
    const { container } = render(<HpBar label="Knight" current={0} max={30} />);
    const fill = container.querySelector('[data-testid="hp-bar-fill"]');
    expect(fill).toHaveStyle({ width: "0%" });
  });

  it("renders full width at max hp", () => {
    const { container } = render(<HpBar label="Knight" current={30} max={30} />);
    const fill = container.querySelector('[data-testid="hp-bar-fill"]');
    expect(fill).toHaveStyle({ width: "100%" });
  });
});

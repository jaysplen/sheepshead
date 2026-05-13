import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import Login from "@/screens/Login";

const joinLobby = vi.fn();

vi.mock("@/store/socket", () => ({
  useSocketStore: (sel: (s: Record<string, unknown>) => unknown) =>
    sel({
      connect: vi.fn(),
      connectionStatus: "connected",
      joinLobby
    })
}));

afterEach(() => {
  cleanup();
});

describe("Login", () => {
  it("shows validation error for short nickname", async () => {
    joinLobby.mockClear();
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );
    await user.type(screen.getByLabelText(/nickname/i), "a");
    await user.click(screen.getByRole("button", { name: /enter tavern/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/2–16/);
    expect(joinLobby).not.toHaveBeenCalled();
  });

  it("calls joinLobby for valid nickname", async () => {
    joinLobby.mockResolvedValue({ ok: true, you: { socketId: "x", nickname: "valid_nick", status: "idle", joinedAt: 0 } });
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );
    await user.type(screen.getByLabelText(/nickname/i), "valid_nick");
    await user.click(screen.getByRole("button", { name: /enter tavern/i }));
    expect(joinLobby).toHaveBeenCalledWith("valid_nick");
  });
});

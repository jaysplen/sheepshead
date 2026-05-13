import type { Card } from "@sheepshead/shared";

const modules = import.meta.glob<string>("../assets/sprites/cards/*.png", {
  eager: true,
  import: "default"
});

export function cardSpriteUrl(card: Card): string | undefined {
  const rel = `../assets/sprites/cards/${card.suit}-${card.rank}.png`;
  return modules[rel];
}

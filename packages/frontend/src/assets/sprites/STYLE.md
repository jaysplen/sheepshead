# Sheep's Head Sprite Style Guide

This placeholder pack follows a grim-dark 16-bit-inspired pixel style with transparent backgrounds and native (unscaled) sprite resolutions.

## Palette

Core tones used across cards, UI, and effects:

- `ink` `#0f0d12`
- `ash` `#2c3138`
- `blood` `#7e1f24`
- `deepred` `#4f1218`
- `brass` `#b38c47`
- `bone` `#d7ccb3`
- `gaslamp` `#f0d166`
- `brown` `#5b3e2a`
- `grey` `#5a616b`

Guidelines:

- Keep contrast high: dark framing + bright highlight pixels.
- Reserve `gaslamp` for focal highlights and signal effects.
- Use `blood`/`deepred` for danger, damage, and card-back motifs.

## Silhouette Rules

Cards (`32x48`):

- Outer frame is heavy and dark for readability on noisy boards.
- Interior symbol mass must stay centered in roughly a `12x22` area.
- Face cards should read by shape first, details second:
  - `O` (Ober): broad upper torso / heavier armor silhouette.
  - `U` (Unter): lighter, narrower body silhouette.
  - `K`: blocky regal form.
  - `A`: strong rune-like diamond spearhead.
- Number cards use compact pips with stable placement patterns.

UI:

- `hp-pip` is circular and bold for quick peripheral recognition.
- `turn-marker` points aggressively to communicate active turn.
- `trump-<suit>` icons are rune-badge silhouettes with suit tint.
- `pennant` uses a tattered wedge silhouette for challenge flavor.

Effects:

- `glow` is a radial halo with a crisp center cross.
- `damage-burst` expands then contracts over 4 strip frames.

## Do / Don't

Do:

- Keep 1-pixel clean edges and readable silhouettes at 1x.
- Favor clusters over single-pixel noise.
- Preserve alpha transparency outside intentional shapes.

Don't:

- Blur, anti-alias, or pre-scale source sprites.
- Use soft gradients that break pixel readability.
- Change naming away from suit-rank or the established UI/effects keys.

## Naming Convention

- Cards: `cards/<suit>-<rank>.png`
  - Suits: `eichel`, `gras`, `herz`, `schellen`
  - Ranks: `7`, `8`, `9`, `U`, `O`, `K`, `10`, `A`
- Card back: `cards/back.png`
- UI: `ui/hp-pip.png`, `ui/turn-marker.png`, `ui/trump-<suit>.png`, `ui/pennant.png`
- Effects: `effects/glow.png`, `effects/damage-burst.png`

All files are PNG with transparent backgrounds at native resolution.

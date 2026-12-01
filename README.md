# DRAWSTONE

A first-person voxel climb with one bent rule: **you build only with the cards you draw.**

You climb a hollow 120-block rune tower. You can mine any block, but you cannot place freely. Every block you place comes from a hand of three cards drawn from your deck:

- **Stone** places one block.
- **Beam** lays a 3-plank bridge.
- **Spring** places a bounce pad.
- **Grip** places a wall hold.
- **Blast** clears a 3x3x3 space.
- **Anchor** catches one fall.

Mining glowing rune ore adds a card to your deck. Altars every 15 blocks of height offer a pick of three cards. A fall of more than six blocks costs a heart, and losing all three hearts ends the climb.

![cover](screenshots/1-cover.jpg)

## Play

```bash
node serve.ts   # then open http://localhost:8080
```

| Control | Action |
|---|---|
| WASD | walk |
| Space | jump |
| Shift | run |
| Mouse | look |
| Left click | mine |
| Right click | play the selected card |
| 1 2 3 | pick a card, or take an altar card |
| B | burn a card at an altar |
| R | restart |

Plain three.js and ES modules, no build step. `three` is vendored under `game/vendor/`.

## Contest

This was an entry to make.fun's "Make Minecraft (with a twist!)" bounty, which required the code to be written by the Freebuff agent under `makefun record`. Placements:

| Round | Place |
|---|---|
| Round 2 | 86 / 723 |
| Round 3 | 54 / 871 |
| Final | 177 / 1041 |

What went wrong and what to do next time is in [POSTMORTEM.md](POSTMORTEM.md) (Vietnamese).

## License

MIT

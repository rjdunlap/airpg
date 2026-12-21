# airpg

A chat-based magic-academy RPG with an AI dungeon master that has to follow the rules. A deterministic engine owns stats, path XP, time and unlocks; the AI only narrates what the engine decided. Progress comes from training and achievements, and harder paths take much more work.

- **Design**: [docs/DESIGN.md](docs/DESIGN.md)
- **World bible**: [docs/world/WORLD.md](docs/world/WORLD.md) (data in [content/world/](content/world/)), opening: [docs/world/OPENING.md](docs/world/OPENING.md)
- **Research report**: [reports/AI DM academy RPG design.md](reports/AI%20DM%20academy%20RPG%20design.md)
- **Research notes**: [research_notes/](research_notes/)

## Run the engine tests

```sh
npm install
npm test
```

Requires Node 20+.

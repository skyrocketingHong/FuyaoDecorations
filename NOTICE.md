# FuyaoDecorations notices

The decorations and accompanying artwork (including illustrated transparent PNG plates and SVG scenes) were maintained and created in the robot-platform, FuyaoManager, Monitor, and FuyaoDecorations workspaces. The fireworks effect uses its own drawing and timing and references [Firework Simulator](https://github.com/NianBroken/Firework_Simulator) for visual direction.

The evergreen and star tile is original vector artwork inspired by the supplied seasonal background reference.

The snowfall timing, drift and rotation reference [Home Assistant's ha-snowflakes](https://github.com/home-assistant/frontend/blob/1d5e56a5cdcb846b35440b9aa3ab1341accd23a2/src/components/ha-snowflakes.ts) ([Apache 2.0](https://github.com/home-assistant/frontend/blob/1d5e56a5cdcb846b35440b9aa3ab1341accd23a2/LICENSE.md)). FuyaoDecorations implements the motion with its own crystals, drag handling and snowbank.

The package depends on [tyme4ts](https://github.com/6tail/tyme4ts), [@js-temporal/polyfill](https://github.com/js-temporal/temporal-polyfill) and its dependency [JSBI](https://github.com/GoogleChromeLabs/jsbi). Their license texts are in [licenses](licenses/).

---
title: Slingshot
date: 2026-06-07
year: 2
summary: A 2D physics puzzle game with twelve levels. Pull back the slingshot, knock down the blocks and get every pig before you run out of birds.
tags: Unity, Solo
role: Everything except the physics engine
team: Just me
tools: Unity, C#
madefor: Game physics, year 2
image: images/work/slingshot.webp
play: slingshot
---

Each level is built around something different, like wind, a see-saw or a bird that walks.

## What I made

- **The slingshot.** It works out how far you've pulled back and turns that into launch force. The dots show where the bird will go.
- **Four kinds of bird.** Two are thrown, one heavy and one light. The third opens a black hole that pulls everything towards it. The fourth walks, jumps and swings on a rope, so its levels play like a platformer.
- **Blocks that break.** Damage depends on how hard something hits. Wood and stone have different health, so the same shot can go through one and bounce off the other.
- **Things to work around.** There's TNT, a conveyor belt, a hanging chain and water as well.

## The browser version

All twelve levels are here, with the masses, forces and block health from my Unity scenes. It runs on Planck.js, a port of Box2D, which is the engine behind Unity's 2D physics. The drawings are new, and you can aim from anywhere on the screen.

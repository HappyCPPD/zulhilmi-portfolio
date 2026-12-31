---
title: Obstacle race
date: 2026-07-29
year: 2
summary: A race through a valley full of soft crates, cannons, walls you can shoot down and four-legged walkers that follow you.
tags: Unity, Solo
role: Code and level
team: Just me
tools: Unity, C#
madefor: Game physics, year 2
image: images/work/obstacle-race.webp
play: race
---

You drive from one end of the valley to the other as fast as you can. I sculpted the terrain in Unity and gave each part of the track its own physics problem.

## What gets in your way

- **Soft crates.** Their corners are joined by springs, so they squash when you hit them and slowly get their shape back.
- **Walkers.** Each leg is solved with inverse kinematics. A foot stays where it is until the body has moved too far from it, then it takes a step.
- **Robots.** They're standing at the finish line and turn into ragdolls when you drive into them.
- **Cannons and walls.** The cannons aim at you. The walls block the way until you shoot them.
- **A lift and a ramp.** You ride the platform up near the start, and the car has to move along with it.

## The browser version

The terrain, the obstacles and the car's numbers come from my Unity scene. The physics was written again for this page, and the ragdolls and cannons are simpler than the originals. I also made it night, added arrows for the best line and gave you a button to get back on the track.

The car model is from Kenney's free car kit.

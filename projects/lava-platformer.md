---
title: Lava platformer
date: 2026-08-11
year: 2
summary: A C++ platformer where the kick from your gun is how you get over the lava. Every shot moves you, and you can run out of bullets.
tags: C++, OpenGL, Solo
role: Everything on top of the school's framework
team: Just me
tools: C++, OpenGL
madefor: Gameplay programming, year 2
image: images/work/lava-platformer.webp
video: video/lava-one.mp4
---

Your jump isn't enough to get across. You have to shoot down to stay in the air, so bullets are for moving as much as for fighting.

<video src="video/lava-one.mp4" autoplay muted loop playsinline controls></video>

## The first version

I made three levels out of tiles, with lava, checkpoints and blocks you can break. You collect scrap, fabric and cash along the way. The crafting table turns scrap into ammo and fabric into bandages, and a trader called Nonsuspicious dude sells armour and bullets.

## Adding enemies

The second version added a menu, a pause screen and three enemies.

<video src="video/lava-two.mp4" autoplay muted loop playsinline controls></video>

- **Bravado** walks its patrol until it sees you, then comes after you and shoots.
- **Fly** hovers above you and shoots, then backs off once it's hurt.
- **Coward** fights until it's down to 20 health, then runs to a plant that heals it and comes back.

Each one is a state machine, and they use A* on the tile map to find their way.

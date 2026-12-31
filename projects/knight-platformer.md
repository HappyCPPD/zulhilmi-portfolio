---
title: Knight platformer
date: 2026-08-12
year: 2
summary: A side-scroller where you can grapple onto your enemies. Three levels, with bats, evil knights and a boss at the end.
tags: Unity, Solo
role: All the gameplay code and the levels
team: Just me
tools: Unity, C#
madefor: 2D game development, year 2
image: images/work/knight-platformer.webp
---

You fight through a forest to reach the boss knight. The grapple pulls you towards an enemy, so you can use one to cross a gap and then hit them when you land.

![The second level, a forest with a waterfall, a floating platform and an axe to pick up](images/work/knight-level.webp)

## The knight

- **Movement.** You can sprint, double tap to dash, and hold jump longer to go higher.
- **The grapple.** It picks the enemy closest to your mouse and pulls you towards them until you're within reach.
- **Fighting.** There's a sword for close range and a spell for further away. You can find an axe in the second level.
- **Items.** Potions go in your inventory. They heal you or make you stronger for a while.

## The enemies

Bats, evil knights and the boss all switch between waiting, chasing and attacking. The bats fly, so they use A* to find a way around the level.

## What I didn't make

The forest and character art are from asset packs, and the pathfinding is Aron Granberg's A* Pathfinding Project. These pictures are drawn from my Unity level files.

---
title: RPG Pinball
date: 2026-02-08
year: 1
summary: Pinball where the bumpers aren't the target. Hit the falling enemies before they reach the bottom, and collect upgrades for more balls and more damage.
tags: C++, OpenGL, Solo
role: Everything on top of the school's framework
team: Just me
tools: C++, OpenGL
madefor: A physics assignment
image: images/work/pinball.webp
video: video/pinball.mp4
link: index.html#pinball-section
linkLabel: Play it in your browser
---

Enemies fall towards the flippers with a health bar over their heads. You lose a life each time one gets through, and you have three. Every 30 seconds another enemy joins and they all get tougher.

<video src="video/pinball.mp4" autoplay muted loop playsinline controls></video>

## My part

I built the table, the enemies, the upgrades and the collision code. My school provided the OpenGL framework that opens the window and draws the shapes.

There's no physics engine in it. The ball can hit circles, rotated boxes, upright boxes and lines, and each one has its own test:

- The flippers and the spinner are rotated boxes, and their spin adds to the speed of the hit.
- The bumpers and round enemies are circles.
- Square enemies are upright boxes.
- The launch lane is made of lines.

## How a hit works

When the ball touches something, the code pushes the two apart, works out how fast they were moving towards each other, and bounces them along the direction of the hit. A heavier ball moves less. Anything with no mass, like a wall, doesn't move at all.

Each part of the table has its own bounciness. The flippers and bumpers use 1.4, so the ball leaves faster than it arrived. The walls use 0.75, so it slows down.

## Upgrades

An orb drops in every 20 seconds. The first four give you an extra ball each, and after that they add 25% damage. The orb gets half as big every time, so each one is harder to catch.

## The browser version

The version on the homepage uses the same table, numbers and collision steps, moved from C++ to JavaScript, with new colours. Press "Show the physics" there to see the shapes and the direction of every hit.

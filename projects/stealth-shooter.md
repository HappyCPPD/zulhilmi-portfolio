---
title: Stealth shooter
date: 2025-08-13
year: 1
summary: A top-down shooter where guards patrol the building and can only see what's in front of them. Stay out of their view, grab the objective and get out.
tags: C++, OpenGL, Solo
role: Everything on top of the school's framework
team: Just me
tools: C++, OpenGL
madefor: A graphics assignment
image: images/work/stealth-shooter.webp
video: video/stealth.mp4
play: stealth
---

You're trying to get in, take the gold and get out again. The light on the floor shows what each guard can see.

## The guards

- **They patrol.** Each guard walks between two or three points and turns around at the end of the route.
- **They see in a cone.** A guard notices you if you're within 30 degrees of where they're facing and close enough. Get too close and they notice you from any side.
- **They keep their distance.** Once a guard has seen you, they move in while shooting, then back away if you get too near.
- **They're not all the same.** Some guards wear heavy armour and take twice as many hits. Picking up the objective brings in one more with a shotgun.

## The C++ version

<video src="video/stealth.mp4" autoplay muted loop playsinline controls></video>

Everything on screen, including the guards and their guns, is drawn from simple shapes in code.

## The browser version

It uses the same map, guards and routes, with new colours. I made it a bit easier too. Walls block the guards' view, their hits do less damage, and you get your health back when you take the gold.

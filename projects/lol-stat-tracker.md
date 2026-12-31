---
title: League of Legends stat tracker
date: 2026-12-04
year: 2
summary: An Android app that looks up a League of Legends player and shows their rank, their most played champions and the match they're in.
tags: Android, Team
role: API calls, Ranked and Champions tabs
team: Two people
tools: Kotlin, Jetpack Compose
madefor: Mobile programming, year 2
image: images/work/lol-stat-tracker.webp
---

Type in a Riot ID, pick a region and the app gets the rest from Riot's API.

<div class="phones">
<img src="images/work/lol-ranked.webp" width="350" height="760" alt="The Ranked tab, showing a Master rank emblem with league points, wins and losses" loading="lazy">
<img src="images/work/lol-champions.webp" width="350" height="760" alt="The Champions tab, listing three champions with the number of games played on each" loading="lazy">
<img src="images/work/lol-loading.webp" width="350" height="760" alt="Grey placeholder boxes while the Champions tab loads" loading="lazy">
</div>

## My part

- **The API calls** that every tab is built on.
- **The Ranked tab.** It shows the rank emblem, points, wins and losses for solo and flex. If someone hasn't played a queue it says they're unranked.
- **The Champions tab.** It lists who they've played and how often, with pictures from Riot's Data Dragon.
- **Loading.** Grey boxes hold the layout while the data comes in, so nothing jumps around.
- **The transition** when you switch tabs.

My partner made the Profile and Live Match tabs, the error messages and a lot of the helper functions. The empty four-tab app we started from was given to us by our lecturer.

I used AI to help me understand Kotlin and fix mistakes.

This app isn't made or endorsed by Riot Games.

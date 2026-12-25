---
id: OD-005
type: open-decision
status: open
owner: architecture
summary: How a phone application shows the views of plugins that were installed after its release.
related:
  - ADR-0026
  - OD-004
---

# OD-005: Installed Plugins On A Phone

## Question

A plugin from another author is installed while the phone application is already in the store.
How does its view appear on the phone?

Plugins built into the application are not part of the question. The author writes the same
view from standard components for every option; see
[phone](../architecture/plugin-platform/interface-and-places.md#phone). So a later choice does
not require rewriting plugins.

## Provisional choice

On 2026-12-25 the owner chose the first option for planning. It is not final.

## Options

| Option | For | Against |
| --- | --- | --- |
| View runs in the Host on a server or desktop, the phone draws its description (provisional) | No code is loaded on the phone; the description also serves a terminal and isolation | Needs a connection; each press goes to the Host and back; open views use memory there |
| The phone loads the view's code and runs it with its own React | Quick answer, possible work without a connection | Store rules; same major version of React; foreign code inside the application |
| The view as a web page inside the application | HTML works; Apple's guideline 4.7 names HTML5 and JavaScript plug-ins | Looks less native; another bridge; its own conditions in 4.7 |
| Only built-in plugins | Simplest | No plugins of other authors on a phone |

Size in lines, days and the three scores for each option are added when the choice is prepared.

## Known

- A probe on an iPhone simulator (iOS 26.3, Expo 58, React Native 0.88, Hermes) showed one view
  by the first and the second option with equal results. The third was not tried on a phone.
- Apple's [guidelines 2.5.2 and 4.7](https://developer.apple.com/app-store/review/guidelines/)
  restrict loaded code. Whether 4.7 covers views drawn with native components is not clear.
- [Google Play](https://support.google.com/googleplay/android-developer/answer/16559646) forbids
  downloaded native code and sets conditions for interpreted code.

## Needed before a decision

1. The first option on real devices with iOS and Android: delay of a press on a slow network,
   lost connection, long lists, typing, screen readers.
2. Memory and cost of open views in the Host with 100 and 1,000 users.
3. What must work without a connection, and whether an application without a server needs this.
4. The second option in a store build, not only in Expo Go, and its isolation together with
   [OD-004](OD-004-isolated-execution-of-plugins.md).
5. The third option on a phone: look, speed, keyboard.
6. How existing applications with plugins or mini apps pass the stores, and an answer from Apple
   and Google for the chosen way, including descriptions.

## When to decide

Before the first phone application accepts plugins of other authors. Until then the first
option is built and measured on fixtures only.

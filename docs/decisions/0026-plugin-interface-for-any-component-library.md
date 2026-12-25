---
id: ADR-0026
type: adr
status: accepted
owner: architecture
summary: Plugins use abstract standard components inside their own layout, each application implements them, and one view works on web, desktop and phone.
related:
  - ADR-0024
  - ADR-0029
  - OD-005
approved_by: product-owner
accepted_at: 2026-12-25
---

# ADR-0026: Plugin Interface For Any Component Library

<!-- cspell:words Tamagui -->

## Context

Applications use different component libraries, and plugin authors bring their own.
A list of blocks that every application must draw would break applications at each new
block. A small set drawn only from data takes the layout away from authors. Components placed directly on a page change the page: in a probe with five
libraries two changed the application's own elements.

## Decision

1. Questions, permissions, plugins, places and relations are state and commands in
   `host/client`. The application draws them.
2. The contract defines a small set of standard components: names and properties that describe
   meaning, not styling. A plugin places them inside any layout of its own. Each application
   implements them. The plugin and the application depend on the contract, not on each other,
   and may use different frameworks and versions. The web has a simple default look.
   The set includes layout and a limited choice of colors and sizes, so one view can work on
   web, desktop and phone. Outside the web six base kinds are required; every other kind unfolds
   into them.
3. Form text, selection and focus belong to the client, not to the plugin.
4. An application may declare special components in the same way: the declaration is public, the
   code is not. A view is a React component by default or `mount(element, ctx)`. One source of a
   component gives two files: one with its own React for any web application, one with React from
   outside for a phone, a description and an application's own tree. The manifest has the accepted
   range of React. It reaches styles, overlays, theme and
   windows only through `ctx.ui`.
5. The author chooses how styles meet, and the application may forbid some ways: `shared`
   (the application's styles apply, the plugin's stay in its place), `own` (a shadow root
   without a box) or `frame`. `shared` is the default. The packer prepares the plugin's
   styles so that they reach the author's content, also inside standard components, and not the
   application, wrapped elements or other plugins. Without `@scope` in the browser `own` is used. None
   of the ways is a safety claim.
6. An own component can show its plugin's places inside itself, so plugins extend each
   other's components to any depth. Inside a frame only described views can be shown.
7. The platform packages import no component library. React is an optional entry. A
   second framework, Vue, is proved in a fixture.
8. On a phone plugins built into the application run there. How views of installed plugins get to
   a phone is open in [OD-005](../open-decisions/OD-005-installed-plugins-on-a-phone.md). The
   provisional choice is that the view runs in the Host on a server or desktop, and the phone
   draws its description with its own components.
9. An application may mark its own elements. A plugin then adds something before, after or
   around such an element, or replaces it where the application allows this and the user
   chooses it. The application's element is the default and returns after a failure. Plugins do not select elements by CSS selectors.
10. Menus, windows and panels open through the Host, which owns their order and focus.

## Consequences

- An application starts with no components on the web, or six on a phone, and adds more when it
  wants a better look.
- Plugin authors connect their library with a few generated lines.
- Each installed plugin with an own component carries its framework.
- One view fits all web applications, and a redesign of an application reaches all plugins.
- The set grows slowly, because each kind is work for every application. What is missing is
  written in HTML.
- Each framework needs a thin adapter on both sides.

## Rejected alternatives

- Plain `@scope` as the border: in a probe it changed wrapped elements and other plugins.
  The packer adds the missing rules.
- One way for styles: a small button wants the application's styles, a component library
  must not have them.
- A frame for everything: it is always a rectangle, and menus and windows stay inside.
- Extension at any element by CSS selector: no work for the application, but each redesign
  silently breaks plugins.
- Tamagui as the platform's component layer: it suits our applications, not every one.
- HTML layout as the default: it gives up the phone, while our applications share one interface
  for web, desktop and phone.
- Free CSS on standard components: a phone has no CSS, and applications would depend on it.
- A2UI as the description format now: its libraries still change often; an adapter remains
  possible.
- Only web components: they do not cover React Native and still need all rules above.
- Ready components imported from each application with one shared React copy: a view for each
  application, and a new React version breaks plugins.
- Only data without the author's layout: too little freedom for normal screens.

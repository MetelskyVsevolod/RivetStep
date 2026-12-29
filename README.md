# RivetStep
A small C++20 grid engine for reproducible, turn-based simulations. [KilnShift](https://github.com/MetelskyVsevolod/KilnShift) is its first game. The engine currently provides cells, bounded tile storage, seeded randomness and shortest-path steering. Games control their own rendering and rules.

Run `./check.sh` with a C++20 compiler and Node.js 18+. No window system or package manager required. Add `include` to the consumer's include path.

```cpp
#include <rivet/grid.hpp>
rivet::Grid<15, 9> floorPlan;
auto next = floorPlan.step({1,1}, {13,7}, [&](rivet::Cell p) {
    return floorPlan.get(p) != '#';
});
```

Coordinates start at the top left. A read outside the grid returns zero. A failed write returns false. Pathfinding checks north, east, south and west in order, including the destination in the passability test. It returns the origin for invalid or unreachable goals. Scratch space scales with area on the stack. Use small boards.

## 日本語
ターン制ゲーム向けの C++20 製グリッドエンジンです。タイル管理、シード付き乱数、最短経路探索を提供します。左上が原点で、探索順は上・右・下・左です。到達できない場合は現在地を返します。描画やゲームルールは利用側で実装します。C++20 対応の環境で `./check.sh` を実行してください。

## Browser presentation

Load `web/presentation.js` as a classic script before the game. Pass elapsed milliseconds to
`Rivet.tween(from, to, elapsed, duration)` and use the same clock for
`new Rivet.Sparks().burst(x, y, color, now)` and the instance's `draw(ctx, now)`.
Call `enable(true)` on a `new Rivet.Sound()` instance from a user gesture before
`play(startHz, endHz, seconds, waveform)`. Use positive frequencies and durations over 4 ms.
Mute with `enable(false)`. Bursts and voices each have a limit of eight.

`Rivet.drawCrystal(ctx, x, y, radius, radians, cssPixelsPerUnit, fourColors)` projects
a rotating 3D mesh onto a 2D canvas in identity coordinates. It returns the submitted
triangle count. The renderer skips offscreen objects and rear faces, using four visible
triangles below a 10 CSS pixel radius and twelve otherwise. This is a specialized
convex mesh example. It has no depth buffer or general mesh streaming.

ブラウザ用のアニメーション、火花、効果音、結晶の3D描画は任意です。
ゲームの進行とは独立しており、音声はユーザー操作で有効にします。

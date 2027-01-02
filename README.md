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

### Animation and sound

Use `Rivet.timeline([[0,0],[60,4],[140,0]], elapsedMs, false)` for an eased arc.
Supply ordered finite keyframes starting at zero. The last argument enables looping.
`Rivet.sprite(ctx, image, width, height, frame, x, y)` draws a zero-based row-major frame.
Bursts accept an optional fifth argument `{count:24, gravity:30, lifetime:360}`
with at most 64 particles per burst. Set levels with `sound.mix('master', .6)`.
Route play calls to 'fx' (default) or 'ui' via the fifth argument. Both feed 'master'.

## Harbor 07 • WebGL 2 lab

From `lab/`, run `npm ci && npm test && npm run build` with Node 20+ and open
`dist/Harbor.html`. The standalone HTML includes Three.js and meshoptimizer with their MIT notices.
Drag to orbit, pinch or scroll to zoom. Scene settings accepts JSON and a trusted,
self-contained uncompressed glTF or GLB model up to 8 MiB for the central roof.
Reset restores camera, light and detail settings. Reload to clear the model.

### Compare geometry at a fixed camera

Wait for the FPS reading, then press **Adaptive LOD**. The highlighted row is
live and the other holds the last reading for this view. Orbiting, zooming,
resizing or changing the scene clears the comparison. Both modes render continuously
and share frustum culling, lighting, resolution and instancing. Full detail bypasses
the detail budget. The water, beacon and optional roof model stay unchanged.

FPS counts animation-frame intervals over at least one second and three intervals
after page loads and two warm-up frames. It includes browser scheduling and may
be capped by display refresh. Compare on the same device with the tab visible.
Fewer submitted triangles may still require more draw calls.

At startup meshoptimizer reduces the original 1,316-triangle platform to 526
and 196 triangles using attribute-aware edge collapse and component pruning.
The engine compacts vertex buffers and preserves the surviving normals and colors.
Each of 81 clusters has a quadtree of 4×4, 2×2 and single-platform nodes.
Distance to the nearest point of each node's bounds determines a screen-size
estimate. Below 45% of detailPixels a whole subtree draws at low detail.
Nearer nodes split until individual platforms can use medium or full geometry.
The nearest eligible clusters share four locally packed full-detail pages.
Decoded pages are released when unused. This operates on platform instances,
without network streaming or per-triangle occlusion.

Agents can read `window.harbor.inspect()`, modify camera, target, sun, detailPixels
or budget, and pass the full object to `window.harbor.apply(state)`. Call
`window.harbor.setLOD(false)` for full detail or pass true for adaptive detail.
Wait for the next frame, matching stats.optimized, zero pending pages and a
positive stats.fps. stats.instances lists low, medium and full counts.
residentBytes covers decoded full-detail pages only. cpuMs measures CPU submission.
Run `python3 test.py` with Playwright, Chromium and Pillow installed for offline
WebGL checks and screenshots in dist/near.png and dist/compare.png.

### 日本語
lab で `npm ci && npm test && npm run build` を実行して dist/Harbor.html を開きます。
ドラッグで回転、ホイールでズームできます。Scene settings ではカメラや光源、
詳細表示の上限を変更できます。近くの設備だけ詳細データを展開します。

FPS が表示されたら「Adaptive LOD」を押すと、自動簡略化と最高画質を切り替えられます。
同じ視点で FPS と三角形数を比較できます。視点を変えると比較値はリセットされます。

## Room reachability / 到達可能性

For multiple queries from one spawn, use a single breadth-first traversal.

```cpp
auto field = floorPlan.distances({1,1}, [&](rivet::Cell p) {
    return floorPlan.get(p) != '#';
});
int stepsToExit = field.at({13,7});
int accessibleTiles = field.reachable;
```

The origin counts as one accessible tile at distance zero. A blocked or invalid
origin yields an empty field. Outside, blocked and disconnected cells return
−1. Recompute after changing terrain or passability. This measures walking
distance on a static grid and does not account for enemies or inventory.

開始地点から各マスへの最短歩数を一度の探索で求めます。通行不能な開始地点では
到達数はゼロです。範囲外・通行不能・未到達のマスは −1 を返します。
地形や通行条件を変更した場合は再計算してください。

### Steering toward a shared goal / 共通の目的地への移動

Build a field from the destination once. For example, with the field above,
`field.towardOrigin({13,7})` returns the next cell toward `{1,1}`. Each call
checks at most four neighbors in north, east, south, west order. It stays
put at the goal and on blocked, disconnected or invalid starts. Use
`Grid::step` if an actor must leave a blocked start. Share a field only
among actors with identical passability rules.

目的地を起点に一度探索すると、同じ通行条件の複数のキャラクターが
`field.towardOrigin(現在地)` で次のマスを取得できます。北・東・南・西の順で
調べ、目的地や範囲外、通行不能、未到達のマスでは現在地を返します。

## Loading text layouts / テキストマップの読み込み

```cpp
constexpr char room[] = "#..\n..#";
rivet::Grid<3, 2> grid;
auto result = grid.load(room, sizeof(room) - 1, [](char tile) {
    return tile == '.' || tile == '#';
});
```

Pass the byte count excluding the terminating NUL. The grid accepts LF or CRLF
between rows and one optional final newline. A failed load leaves the previous
board intact. Inspect `result.error` and `result.where` for the first failure.
Coordinates are zero-based. An extra column or row points just beyond the grid.
The caller defines valid single-byte tiles and checks game-specific spawn counts.

行末は LF と CRLF に対応し、最終行の改行は任意です。終端の NUL を除いた
バイト数を指定してください。失敗時は元のマップを保持し、最初のエラーと
左上を原点とする座標を返します。タイルは 1 バイト単位で判定します。

## Editing a room / マップの一括編集

Each edit names a cell, the tile the agent last saw and its replacement.
For the example room above, move the top-left wall one cell right.

```cpp
rivet::Grid<3, 2>::Edit edits[] = {{{0, 0}, '#', '.'}, {{1, 0}, '.', '#'}};
auto change = grid.apply(edits, 2, [](char tile) {
    return tile == '.' || tile == '#';
});
```

On failure, `change.position` is the zero-based index of the first rejected
edit. Check `change.error` for missing input, out-of-bounds coordinates,
a repeated cell, a stale tile or an invalid replacement. The board stays
unchanged. On success the position equals the edit count. Supply a pure tile
predicate. For game-specific checks such as exit reachability, apply edits
to a copy and validate it before replacing the live board.

各編集には座標、読み取り時のタイル、変更後のタイルを指定します。
範囲外、座標の重複、元のタイルの不一致、不正なタイルがあれば全変更を
取り消し、最初の失敗位置を0始まりの `change.position` で返します。
出口までの経路などを確認する場合はコピーに適用してから置き換えてください。

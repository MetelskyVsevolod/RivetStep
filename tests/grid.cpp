#include <cassert>
#include <cstdio>
#include <rivet/grid.hpp>
using namespace rivet;
int main() {
  Grid<5, 4> g;
  assert(!g.set({-1, 1}, '#') && !g.get({5, 1}));
  auto open = [&](Cell p) {
    assert(g.inside(p));
    return g.get(p) != '#';
  };
  Cell start{0, 0}, goal{4, 3}, east{1, 0}, south{0, 1};
  assert(g.step(start, goal, open) == east);
  g.set(east, '#');
  assert(g.step(start, goal, open) == south);
  g.set(south, '#');
  assert(g.step(start, goal, open) == start);
  assert(g.step(start, {-1, 0}, open) == start);
  assert(g.step(goal, goal, open) == goal);
  Random rng{1};
  assert(rng.next() == 1015568748u);
  // Every pair on an empty rectangular board must converge in Manhattan
  // distance.
  Grid<5, 4> board;
  for (int i = 0; i < 20; i++)
    for (int j = 0; j < 20; j++) {
      Cell a{i % 5, i / 5}, b{j % 5, j / 5};
      auto next = board.step(a, b, [](Cell) { return true; });
      assert(next.distance(a) == (i != j));
      assert(next.distance(b) == a.distance(b) - (i != j));
    }
  puts("Grid checks passed including 400 start/goal pairs");
}

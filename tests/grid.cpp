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
  auto isolated = g.distances(start, open);
  assert(isolated.reachable == 1 && isolated.at(goal) == -1);
  assert(isolated.at(start) == 0 && isolated.at({5, 0}) == -1);
  assert(g.distances(east, open).reachable == 0);
  assert(g.distances({-1, 0}, open).reachable == 0);
  g.set(south, '.');
  auto detour = g.distances(start, open);
  assert(detour.reachable == 19 && detour.at({2, 0}) == 4);
  assert(isolated.at(south) == -1);
  // Following the field downhill must agree with the existing tie order.
  for (int i = 0; i < 20; ++i) {
    Cell a{i % 5, i / 5};
    if (detour.at(a) <= 0)
      continue;
    Cell next = g.step(a, start, open);
    assert(detour.at(next) == detour.at(a) - 1);
    for (Cell d : directions) {
      if (a + d == next)
        break;
      assert(detour.at(a + d) != detour.at(next));
    }
  }
  Random rng{1};
  assert(rng.next() == 1015568748u);
  // Every pair on an empty rectangular board must converge in Manhattan
  // distance.
  Grid<5, 4> board;
  for (int i = 0; i < 20; i++)
    for (int j = 0; j < 20; j++) {
      Cell a{i % 5, i / 5}, b{j % 5, j / 5};
      auto field = board.distances(a, [](Cell) { return true; });
      assert(field.reachable == 20 && field.at(b) == a.distance(b));
      auto next = board.step(a, b, [](Cell) { return true; });
      assert(next.distance(a) == (i != j));
      assert(next.distance(b) == a.distance(b) - (i != j));
    }
  puts("Grid checks passed including 400 start/goal pairs");
}

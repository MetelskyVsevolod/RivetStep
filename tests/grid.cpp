#include <cassert>
#include <cstdio>
#include <rivet/grid.hpp>
using namespace rivet;
constexpr bool loadRoom() {
  using Room = Grid<3, 2>;
  using Error = Room::LayoutError;
  Room room;
  auto valid = [](char c) { return c == '.' || c == '#'; };
  if (!room.load("#..\r\n..#\r\n", 10, valid))
    return false;
  auto rejects = [&](const char *data, unsigned size, Error error, Cell pos) {
    auto result = room.load(data, size, valid);
    return !result && result.error == error && result.where == pos &&
           room.get({0, 0}) == '#' && room.get({2, 1}) == '#';
  };
  return rejects(nullptr, 0, Error::missingRow, {0, 0}) &&
         rejects("...", 3, Error::missingRow, {0, 1}) &&
         rejects("...\n..", 6, Error::shortRow, {2, 1}) &&
         rejects("...\n....", 8, Error::longRow, {3, 1}) &&
         rejects("...\n..?", 7, Error::invalidTile, {2, 1}) &&
         rejects("...\n..\0", 7, Error::invalidTile, {2, 1}) &&
         rejects("...\n...\n\n", 9, Error::extraRow, {0, 2}) &&
         rejects("...\r...", 7, Error::longRow, {3, 0}) &&
         room.load("...\n...", 7, valid) && room.get({0, 0}) == '.' &&
         room.load("...\n#..\n", 8, valid) && room.get({0, 1}) == '#';
}
static_assert(loadRoom());

constexpr bool editRoom() {
  using Room = Grid<3, 1>;
  using Error = Room::EditError;
  Room room;
  auto valid = [](char c) { return c == '.' || c == '#'; };
  if (!room.load("#..", 3, valid) || !room.apply(nullptr, 0, valid) ||
      room.apply(nullptr, 1, valid).error != Error::missingInput)
    return false;
  Room::Edit move[] = {{{0, 0}, '#', '.'}, {{2, 0}, '.', '#'}};
  auto rejects = [&](Room::Edit last, Error expected) {
    Room::Edit edits[] = {move[0], last};
    auto result = room.apply(edits, 2, valid);
    return !result && result.position == 1 && result.error == expected &&
           room.get({0, 0}) == '#' && room.get({1, 0}) == '.' && room.get({2, 0}) == '.';
  };
  if (!rejects({{-1, 0}, '.', '#'}, Error::outside) ||
      !rejects({{3, 0}, '.', '#'}, Error::outside) ||
      !rejects({{0, 0}, '.', '#'}, Error::duplicate) ||
      !rejects({{2, 0}, '#', '.'}, Error::stale) ||
      !rejects({{2, 0}, '.', '?'}, Error::invalidTile))
    return false;
  auto result = room.apply(move, 2, valid);
  auto retry = room.apply(move, 2, valid);
  return result && result.position == 2 && retry.error == Error::stale &&
         retry.position == 0 && room.get({0, 0}) == '.' && room.get({2, 0}) == '#';
}
static_assert(editRoom());

// Compare independent searches against shared fields on all 3x3 wall layouts.
void checkSteering() {
  Grid<3, 3> board;
  auto cell = [](int n) { return Cell{n % 3, n / 3}; };
  for (int walls = 0; walls < 512; ++walls) {
    auto open = [walls](Cell p) { return !(walls & (1 << (p.y * 3 + p.x))); };
    for (int i = 0; i < 9; ++i) {
      Cell goal = cell(i);
      auto field = board.distances(goal, open);
      for (int j = 0; j < 9; ++j) {
        Cell from = cell(j);
        // step() can leave a blocked start. A field only covers passable starts.
        Cell expected = open(from) ? board.step(from, goal, open) : from;
        assert(field.towardOrigin(from) == expected);
      }
    }
  }
}

int main() {
  checkSteering();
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
  assert(isolated.towardOrigin(south) == south);
  assert(detour.towardOrigin(south) == start);
  Cell outside{-1, 0};
  assert(detour.towardOrigin(outside) == outside);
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

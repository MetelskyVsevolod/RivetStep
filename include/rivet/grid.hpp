#pragma once
namespace rivet {
struct Cell {
  int x, y;
  constexpr bool operator==(const Cell &) const = default;
  constexpr Cell operator+(Cell b) const { return {x + b.x, y + b.y}; }
  constexpr int distance(Cell b) const {
    int dx = x - b.x, dy = y - b.y;
    return (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy);
  }
};
inline constexpr Cell directions[] = {{0, -1}, {1, 0}, {0, 1}, {-1, 0}};

struct Random {
  unsigned state;
  constexpr unsigned next() {
    state = state * 1664525u + 1013904223u;
    return state;
  }
};

// Fixed storage and stable neighbor order for headless and browser builds.
template <int W, int H> class Grid {
  static_assert(W > 0 && H > 0);
  char tiles[W * H]{};
  static constexpr int index(Cell p) { return p.y * W + p.x; }

public:
  static constexpr int width = W, height = H;
  static constexpr bool inside(Cell p) {
    return p.x >= 0 && p.y >= 0 && p.x < W && p.y < H;
  }
  constexpr char get(Cell p) const { return inside(p) ? tiles[index(p)] : 0; }
  constexpr bool set(Cell p, char value) {
    if (!inside(p))
      return false;
    tiles[index(p)] = value;
    return true;
  }
  struct Edit {
    Cell where;
    char expected, replacement;
  };
  enum class EditError { none, missingInput, outside, duplicate, stale, invalidTile };
  struct EditResult {
    EditError error;
    unsigned position;
    constexpr explicit operator bool() const { return error == EditError::none; }
  };

  // Validate against one board snapshot before writing any tile.
  template <class Allowed>
  constexpr EditResult apply(const Edit *edits, unsigned count, Allowed allowed) {
    if (count == 0)
      return {EditError::none, 0};
    if (!edits)
      return {EditError::missingInput, 0};
    bool seen[W * H]{};
    for (unsigned i = 0; i < count; ++i) {
      const Edit &edit = edits[i];
      if (!inside(edit.where))
        return {EditError::outside, i};
      if (seen[index(edit.where)])
        return {EditError::duplicate, i};
      seen[index(edit.where)] = true;
      if (get(edit.where) != edit.expected)
        return {EditError::stale, i};
      if (!allowed(edit.replacement))
        return {EditError::invalidTile, i};
    }
    for (unsigned i = 0; i < count; ++i)
      set(edits[i].where, edits[i].replacement);
    return {EditError::none, count};
  }

  enum class LayoutError { none, missingRow, shortRow, longRow, invalidTile, extraRow };
  struct LayoutResult {
    LayoutError error;
    Cell where;
    constexpr explicit operator bool() const { return error == LayoutError::none; }
  };

  // Parse exactly H rows of W single-byte tiles. Commit only a complete board.
  template <class Allowed>
  constexpr LayoutResult load(const char *text, unsigned length, Allowed allowed) {
    Grid candidate;
    unsigned i = 0;
    for (int y = 0; y < H; ++y) {
      if (!text || i == length)
        return {LayoutError::missingRow, {0, y}};
      for (int x = 0; x < W; ++x) {
        if (i == length || text[i] == '\n' || text[i] == '\r')
          return {LayoutError::shortRow, {x, y}};
        if (!allowed(text[i]))
          return {LayoutError::invalidTile, {x, y}};
        candidate.set({x, y}, text[i++]);
      }
      if (i == length)
        continue;
      if (text[i] == '\r' && i + 1 < length && text[i + 1] == '\n')
        ++i;
      if (text[i] != '\n')
        return {LayoutError::longRow, {W, y}};
      ++i;
    }
    if (i != length)
      return {LayoutError::extraRow, {0, H}};
    *this = candidate;
    return {LayoutError::none, {-1, -1}};
  }

  // Snapshot of shortest distances for one terrain and passability policy.
  struct Distances {
    int steps[W * H];
    int reachable = 0;
    constexpr Distances() {
      for (int &n : steps)
        n = -1;
    }
    constexpr int at(Cell p) const { return inside(p) ? steps[index(p)] : -1; }

    // Build the field from the shared goal. Each reachable start can then
    // follow a shortest route without allocating another search queue.
    constexpr Cell towardOrigin(Cell from) const {
      int remaining = at(from);
      if (remaining > 0)
        for (Cell d : directions)
          if (at(from + d) == remaining - 1)
            return from + d;
      return from;
    }
  };

  template <class Passable>
  constexpr Distances distances(Cell origin, Passable passable) const {
    Distances result;
    if (!inside(origin) || !passable(origin))
      return result;
    Cell queue[W * H];
    queue[result.reachable++] = origin;
    result.steps[index(origin)] = 0;
    for (int head = 0; head < result.reachable; ++head) {
      Cell p = queue[head];
      for (Cell d : directions) {
        Cell q = p + d;
        if (!inside(q) || result.at(q) >= 0 || !passable(q))
          continue;
        result.steps[index(q)] = result.at(p) + 1;
        queue[result.reachable++] = q;
      }
    }
    return result;
  }

  // Return the first step of a shortest path or stay put if no path exists.
  template <class Passable>
  Cell step(Cell from, Cell goal, Passable passable) const {
    if (!inside(from) || !inside(goal) || from == goal)
      return from;
    Cell queue[W * H], first[W * H];
    bool seen[W * H]{};
    int head = 0, tail = 0;
    seen[index(from)] = true;
    queue[tail++] = from;
    while (head < tail) {
      Cell p = queue[head++];
      for (Cell d : directions) {
        Cell q = p + d;
        if (!inside(q) || seen[index(q)] || !passable(q))
          continue;
        seen[index(q)] = true;
        first[index(q)] = p == from ? q : first[index(p)];
        if (q == goal)
          return first[index(q)];
        queue[tail++] = q;
      }
    }
    return from;
  }
};
} // namespace rivet

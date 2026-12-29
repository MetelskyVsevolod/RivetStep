# Working on RivetStep
- Start with ./check.sh. Edit include/rivet and add behavioral tests in tests/grid.cpp.
- Keep this core independent of windowing, wall time, file I/O and game rules. Preserve direction order and unsigned RNG sequences unless documenting a replay break.
- For downstream verification run the sibling KilnShift checks with RIVET_ROOT set to this checkout. Do not update the consumer pin without reviewing its replay tests.
- Finish with ./check.sh and git diff --check. Report the commands actually run.

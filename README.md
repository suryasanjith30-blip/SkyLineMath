# Keen + Towers — Advanced Multiplayer and Algorithm Intelligence Platform

Upgrade the existing Keen + Towers project into a modular, scalable, secure and visually polished puzzle gaming and algorithm analysis platform.

## 1. Existing Architecture Preservation

Retain the existing technology stack:

- Frontend: React, TypeScript, Vite and Three.js.
- Backend: Spring Boot 3, Java, REST APIs and WebSocket/STOMP.
- Database: MySQL 8.0 and Flyway.
- Existing Keen, Towers and Combined puzzle modes.
- Existing Single Player, VS AI, Local Multiplayer and Online Multiplayer functionality.

Inspect the complete existing codebase before making modifications. Preserve working functionality, existing API contracts, database records and game rules. Avoid unnecessary rewrites, duplicate components and hardcoded values.

## 2. Advanced Algorithm Engine

Implement a modular algorithm engine supporting:

- Recursive Backtracking.
- Branch and Bound with an explicitly defined optimization objective and valid bounds.
- Dynamic Programming and memoization.
- Greedy heuristics.
- Divide and Conquer for partitionable search workloads.
- Minimum Remaining Values.
- Forward checking.
- Constraint propagation.

Provide a common solver interface so that algorithms can be independently selected, executed, tested and compared.

Ensure all algorithms preserve the original puzzle constraints and produce correct results. Do not mislabel ordinary constraint pruning as Branch and Bound.

## 3. Algorithm Battle Arena

Create a dedicated Algorithm Battle page where users can select two algorithms to solve the same puzzle simultaneously.

Display:

- Execution time.
- Nodes explored.
- Recursive calls.
- Backtracking count.
- Pruned branches.
- Maximum search depth.
- Memory usage or clearly labelled memory estimates.
- Solution correctness.
- Algorithm completion status.
- Theoretical time and space complexity.

Provide Play, Pause, Resume, Reset, Step Forward and Speed Control options.

Visualize candidate selection, constraint violations, recursive exploration and branch pruning using distinct colors.

Run computationally intensive frontend algorithms in Web Workers to prevent UI freezing. Separate visualization timing from actual benchmark execution timing.

## 4. Intelligent Puzzle Generation

Extend the server-side puzzle generator to support:

- Easy, Medium, Hard and Expert difficulty levels.
- Configurable board sizes from 4×4 to 9×9 where supported by the puzzle rules.
- Seed-based reproducible puzzle generation.
- Unique solution verification.
- Difficulty estimation using solver statistics.
- Configurable Keen cage sizes and arithmetic operations.
- Valid Towers visibility clues.
- Combined Keen and Towers constraints.
- Daily seeded puzzles.
- Bounded generation attempts and execution timeouts.

Never expose complete solutions through public APIs or multiplayer WebSocket messages.

## 5. Intelligent Hint System

Implement a progressive hint system with three levels:

1. Highlight a cell that can be solved.
2. Display possible candidates and explain relevant constraints.
3. Reveal a correct value with an explanation.

Allow users to configure hint limits.

Disable hints or apply predefined penalties in ranked multiplayer matches.

## 6. Enhanced Multiplayer

Extend existing multiplayer functionality with:

- Public and private rooms.
- Casual and ranked matches.
- Cooperative puzzle solving.
- Spectator mode.
- Tournament mode.
- Room invitations.
- Ready status.
- Configurable match rules.
- Rematch voting.
- Player surrender.
- Draw handling.
- Server-authoritative match timers.
- Disconnect grace periods.
- Automatic reconnection.
- Complete board-state recovery.
- Live opponent progress.
- Match history.
- Elo-based player rankings.

Ensure both competitive players receive identical puzzle configurations.

Prevent competitive players from viewing opponents' actual cell values during active matches.

## 7. Timer Enhancements

Support the following timer configurations:

- Without Timer.
- 5 minutes.
- 10 minutes.
- 15 minutes.
- 20 minutes.
- 30 minutes.
- Custom duration.
- Stopwatch mode.
- Optional per-move time limits.

Use server-authoritative timestamps for online matches.

Allow pausing only in eligible game modes. Prevent individual players from pausing competitive matches to gain an advantage.

## 8. Interactive 3D City Visualization

Upgrade TowerMap3D into a fully interactive city visualization.

Implement:

- Dynamic building heights based on board values.
- Smooth building construction animations.
- Valid and invalid cell indicators.
- Towers clue visibility visualization.
- Interactive camera rotation, zoom and pan.
- Day and night themes.
- Responsive layouts.
- Side-by-side multiplayer city comparison.
- Puzzle completion animations.
- Adjustable graphics quality.
- Reduced-motion accessibility settings.
- Proper disposal of Three.js geometries, materials and textures.

Use instanced meshes where appropriate to improve rendering performance.

## 9. Player Profiles and Achievements

Create player profiles containing:

- Username and avatar.
- Current rating.
- Total matches.
- Wins, losses and draws.
- Win percentage.
- Average solving time.
- Fastest completion.
- Favorite puzzle mode.
- Match history.
- Current winning streak.
- Achievements.

Add achievements such as Speed Solver, Perfect Puzzle, No Hint Master, Towers Architect, Keen Expert and Algorithm Champion.

## 10. Match Replay System

Record accepted gameplay events with:

- Player identifier.
- Match identifier.
- Cell coordinates.
- Previous value.
- Updated value.
- Server timestamp.
- Event sequence number.

Allow completed matches to be replayed with timeline navigation, pause, resume and adjustable playback speed.

Restrict replay access according to match visibility and player permissions.

## 11. Database Improvements

Preserve the existing five multiplayer tables.

Introduce incremental Flyway migrations for additional tables where required:

- users
- player_statistics
- player_ratings
- match_events
- puzzle_library
- algorithm_benchmarks
- achievements
- player_achievements
- daily_challenges
- tournaments
- tournament_participants

Implement foreign keys, unique constraints, appropriate indexes, transaction boundaries and data retention policies.

Do not modify previously applied Flyway migrations. Do not delete existing user data.

## 12. Security and Anti-Cheat

Implement:

- Secure authentication and authorization.
- Room membership verification.
- WebSocket subscription authorization.
- Server-side puzzle validation.
- Input sanitization and validation.
- REST and WebSocket rate limiting.
- Replay attack prevention.
- Duplicate move detection.
- Idempotent match completion.
- Event sequence validation.
- Secure room tokens.
- Configurable CORS.
- HTTPS/WSS deployment support.
- Suspicious gameplay monitoring.
- Security audit logging.

Never trust client-reported scores, timers, puzzle completion or match results.

Avoid storing plaintext passwords, authentication tokens or sensitive credentials in logs.

## 13. Modern User Interface

Create a professional gaming interface featuring:

- Animated landing page.
- Central game-mode selection dashboard.
- Dark and light themes.
- Responsive navigation.
- Player profile cards.
- Live multiplayer status indicators.
- Leaderboards.
- Algorithm performance charts.
- Toast notifications.
- Loading skeletons.
- Accessible keyboard navigation.
- Mobile-friendly layouts.
- Configurable sound effects.

Use consistent typography, spacing, colors and reusable UI components.

Avoid excessive animations that negatively affect gameplay performance.

## 14. Analytics Dashboard

Create a dedicated algorithm analytics page containing:

- Execution time comparison.
- Nodes explored comparison.
- Search depth analysis.
- Pruning efficiency.
- Memory usage analysis.
- Board size versus execution time.
- Difficulty versus solving time.
- Algorithm success rate.
- Historical benchmark results.

Run repeated benchmarks using identical puzzle inputs and controlled execution conditions.

Clearly distinguish theoretical complexity from experimentally observed performance.

Support CSV and JSON export of benchmark results.

## 15. Testing and Reliability

Add comprehensive tests for:

- Puzzle generation.
- Unique solution verification.
- Keen cage constraints.
- Towers visibility constraints.
- Combined puzzle validation.
- Solver correctness.
- Timer synchronization.
- Simultaneous multiplayer moves.
- Duplicate requests.
- Unauthorized room access.
- Reconnection.
- Match completion.
- Database persistence.
- Frontend component behavior.

Use JUnit, Mockito, Spring Boot integration tests, Testcontainers, Vitest and Playwright where appropriate.

## 16. Deployment and Documentation

Provide:

- Dockerfiles for frontend and backend.
- Docker Compose configuration.
- MySQL container configuration.
- Environment variable templates.
- Health-check endpoints.
- Structured application logging.
- GitHub Actions CI pipeline.
- Production build instructions.
- REST API documentation.
- WebSocket event documentation.
- Database ER diagram.
- System architecture diagram.
- Algorithm pseudocode.
- Time and space complexity analysis.
- Individual contribution documentation.
- Viva questions and answers.
- Demonstration instructions.

## 17. Implementation Requirements

Implement changes incrementally in logical phases.

After each phase:

1. List all created and modified files.
2. Explain the purpose of each modification.
3. Run relevant tests.
4. Verify that existing functionality remains operational.
5. Report actual test results and unresolved issues.

Do not introduce placeholder functionality, fake analytics, hardcoded match results or simulated backend responses.

Do not claim that a feature is implemented or tested unless its implementation and verification have actually been completed.

The final application should be suitable for an academic DAA demonstration while following professional full-stack software engineering practices.
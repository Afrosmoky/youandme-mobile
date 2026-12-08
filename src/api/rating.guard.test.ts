// Node types are pulled in for this file alone. tsconfig narrows `types` to
// ["jest"] on purpose — app code must not typecheck against APIs React Native
// does not have — but this guard genuinely reads the source tree from disk.
/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

// Guard against the P6 rating reward coming back.
//
// From P6 the app gave cards for rating it: POST /rating-reward after the
// review prompt, "+5 kart" under the button. Rewarding reviews breaks both App
// Store and Google Play rules, so build 8 removed every trace of it. Rating
// stays, as a plain link to the store page in the profile (src/config/store.ts).
//
// Over the source tree rather than over behaviour, for the reason given in
// ads.guard.test.ts: what is prevented is code EXISTING, and no runtime test can
// notice a call that a future screen makes but today's tests never exercise.
const SRC = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }
    return /\.tsx?$/.test(entry) ? [path] : [];
  });
}

describe('the P6 rating reward stays removed', () => {
  // types.ts and rewards.test.ts name the field once, to say it is ignored.
  const files = sourceFiles(SRC).filter(
    path =>
      !path.endsWith('rating.guard.test.ts') &&
      !path.endsWith('domain/types.ts') &&
      !path.endsWith('api/rewards.test.ts'),
  );

  test('finds source files to scan (the scan itself is not vacuous)', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  test.each([
    'claimRatingReward',
    'rating-reward',
    'rating_reward',
    'ratingReward',
    'RATING_REWARD',
  ])('no module mentions %s', needle => {
    const offenders = files.filter(path =>
      readFileSync(path, 'utf8').includes(needle),
    );

    expect(offenders).toEqual([]);
  });

  // The two files allowed to name the field may only do so to ignore it: no
  // schema entry that would parse it into the app.
  test('the rewards schema does not read rating_reward_claimed', () => {
    const types = readFileSync(join(SRC, 'domain', 'types.ts'), 'utf8');

    expect(types).not.toMatch(/rating_reward_claimed\s*:/);
    expect(types).not.toMatch(/ratingRewardClaimed/);
  });

});

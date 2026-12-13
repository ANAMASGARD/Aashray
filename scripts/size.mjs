// Measure files and a prospective Git pack in a temporary object store.
// Never write the user's index, refs, commits or .git/objects.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const temp = mkdtempSync(join(tmpdir(), "aashray-size-"));
const env = { ...process.env };
function git(args, input) {
  return execFileSync("git", args, { env, input, maxBuffer: 64 * 1024 * 1024 });
}
try {
  env.GIT_ALTERNATE_OBJECT_DIRECTORIES = resolve(
    git(["rev-parse", "--git-path", "objects"]).toString().trim(),
  );
  env.GIT_INDEX_FILE = join(temp, "index");
  env.GIT_OBJECT_DIRECTORY = join(temp, "objects");
  mkdirSync(env.GIT_OBJECT_DIRECTORY);
  git(["read-tree", "HEAD"]);
  git(["add", "-A", "--", "."]);
  const tree = git(["write-tree"]).toString().trim();
  const sizes = git(["ls-tree", "-rlz", tree])
    .toString()
    .split("\0")
    .filter(Boolean)
    .map((line) => Number(line.split("\t")[0].trim().split(/\s+/)[3]));
  const bytes = sizes.reduce((a, b) => a + b, 0);
  const pack = git(
    ["pack-objects", "--revs", "--stdout"],
    "HEAD\n" + tree + "\n",
  ).length;
  console.log({ files: sizes.length, bytes, packBytes: pack, limit: 10000000 });
  if (!Number.isFinite(bytes) || Math.max(bytes, pack) >= 10000000)
    process.exitCode = 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}

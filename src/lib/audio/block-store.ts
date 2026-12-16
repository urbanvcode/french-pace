// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { createHash } from "node:crypto";
import {
  mkdir,
  open,
  readFile,
  readdir,
  rmdir,
  stat,
  unlink,
} from "node:fs/promises";
import path from "node:path";
import { writeFileAtomic } from "../server/atomic-file";
import type { AudioBlock, PaidReply } from "./types";

/** What a block was made from. A saved block is used only when its key still matches. */
export const audioBlockKey = (parts: unknown) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");

export type SavedBlock = Pick<
  AudioBlock,
  "pcm" | "duration" | "segments" | "requestId" | "chargedCredits"
>;
type BlockRecord = Omit<SavedBlock, "pcm"> & {
  key: string;
  bytes: number;
  sha256: string;
};
type PaidRecord = {
  key: string;
  requestId: string;
  chargedCredits?: number;
  /** True once the owner has added this charge to its own totals. */
  counted: boolean;
};
export type SavedReply = {
  reply: unknown;
  requestId: string;
  chargedCredits?: number;
  counted: boolean;
};

const sha = (value: Buffer) => createHash("sha256").update(value).digest("hex");
const readJson = async <T>(file: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
};
const OWN_FILE = /^\d+\.(pcm|block\.json|paid\.json|sending\.json|reply\.json)$/;
const LOCK = "lock.json";
/** A dead process's lock whose number was reused would otherwise block a retry for good. */
const LOCK_MAX_AGE_MS = 30 * 60 * 1000;
/** A lock is created, then filled: a reader in between must not take it for abandoned. */
const UNFILLED_LOCK_MAX_AGE_MS = 10 * 1000;
type Lock = { pid: number; at: number };

function processIsAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * One job's blocks on disk. It knows nothing of who owns the job: the caller gives it a folder.
 * For each block, in the order things happen:
 *
 *   N.sending.json  a paid request is about to leave. Still there after a crash or an unconfirmed
 *                   failure, it means this block may already be paid for.
 *   N.paid.json     the charge and the key of the reply below, written first, so a reply file
 *                   with no record beside it can only come from before this store existed.
 *   N.reply.json    the paid reply, raw, before any check (`replyFile` can place it elsewhere).
 *   N.pcm           the block's sound.
 *   N.block.json    the commit: its segments, plus the size and hash of the sound.
 */
export function audioBlockStore(options: {
  directory: string;
  /** Where a reply is kept, for an owner whose saved replies already have names. */
  replyFile?: (index: number) => string;
}) {
  const { directory } = options;
  const named = (index: number, suffix: string) =>
    path.join(directory, `${index}.${suffix}`);
  const replyFile =
    options.replyFile ?? ((index: number) => named(index, "reply.json"));
  const lock = path.join(directory, LOCK);
  const readLock = async (): Promise<Lock | null> => {
    const saved = await readJson<Lock>(lock);
    if (saved) return saved;
    const info = await stat(lock).catch(() => null);
    return info ? { pid: 0, at: info.mtimeMs } : null;
  };
  const isLockStale = (held: Lock) =>
    held.pid === 0
      ? Date.now() - held.at > UNFILLED_LOCK_MAX_AGE_MS
      : // The owner reserves in its own process first, so its own number is left from a reload.
        held.pid === process.pid ||
        !processIsAlive(held.pid) ||
        Date.now() - held.at > LOCK_MAX_AGE_MS;

  return {
    /** A block ready to use, or null when it is missing, torn, damaged or made from something else. */
    async block(index: number, key: string): Promise<SavedBlock | null> {
      const record = await readJson<BlockRecord>(named(index, "block.json"));
      if (record?.key !== key) return null;
      const pcm = await readFile(named(index, "pcm")).catch(() => null);
      if (!pcm || pcm.length !== record.bytes || sha(pcm) !== record.sha256)
        return null;
      return {
        pcm,
        duration: record.duration,
        segments: record.segments,
        requestId: record.requestId,
        chargedCredits: record.chargedCredits,
      };
    },
    /** The sound first and the record last: a crash between them leaves no usable block. */
    async saveBlock(index: number, key: string, block: SavedBlock) {
      await writeFileAtomic(named(index, "pcm"), block.pcm);
      const record: BlockRecord = {
        key,
        bytes: block.pcm.length,
        sha256: sha(block.pcm),
        duration: block.duration,
        segments: block.segments,
        requestId: block.requestId,
        chargedCredits: block.chargedCredits,
      };
      await writeFileAtomic(named(index, "block.json"), JSON.stringify(record));
    },
    /** Writes the warning that a paid request is leaving. */
    async beginSend(index: number, key: string) {
      await writeFileAtomic(named(index, "sending.json"), JSON.stringify({ key }));
    },
    /** Only for a request now known to be finished or known not to have been charged. */
    async endSend(index: number) {
      await unlink(named(index, "sending.json")).catch(() => {});
    },
    async mayAlreadyBePaid(index: number, key: string) {
      const sending = await readJson<{ key: string }>(
        named(index, "sending.json"),
      );
      return sending?.key === key;
    },
    /** True while any block's paid request has no known outcome, whatever made it. */
    async anyUnconfirmed() {
      const names = await readdir(directory).catch(() => [] as string[]);
      return names.some((name) => name.endsWith(".sending.json"));
    },
    async saveReply(index: number, key: string, paid: PaidReply) {
      const record: PaidRecord = {
        key,
        requestId: paid.requestId,
        chargedCredits: paid.chargedCredits,
        counted: false,
      };
      await writeFileAtomic(named(index, "paid.json"), JSON.stringify(record));
      await writeFileAtomic(replyFile(index), JSON.stringify(paid.reply));
    },
    async markCounted(index: number) {
      const record = await readJson<PaidRecord>(named(index, "paid.json"));
      if (record)
        await writeFileAtomic(
          named(index, "paid.json"),
          JSON.stringify({ ...record, counted: true }),
        );
    },
    /**
     * A kept paid reply. One with no record beside it comes from before this store: it can only be
     * trusted because its owner never changes what a saved job sends, and its charge was counted.
     */
    async reply(index: number, key: string): Promise<SavedReply | null> {
      const record = await readJson<PaidRecord>(named(index, "paid.json"));
      if (record && record.key !== key) return null;
      const reply = await readJson<unknown>(replyFile(index));
      if (!reply) return null;
      return {
        reply,
        requestId: record?.requestId ?? "",
        chargedCredits: record?.chargedCredits,
        counted: record?.counted ?? true,
      };
    },
    /**
     * Only one process at a time works on a job. Null means another live process has it. The
     * owner's own process must have reserved the job already (see `isLockStale`).
     */
    async claim(): Promise<(() => Promise<void>) | null> {
      for (let attempt = 0; attempt < 3; attempt++) {
        await mkdir(directory, { recursive: true });
        const handle = await open(lock, "wx").catch((error) => {
          if ((error as NodeJS.ErrnoException).code === "EEXIST") return null;
          throw error;
        });
        if (handle) {
          await handle.writeFile(
            JSON.stringify({ pid: process.pid, at: Date.now() }),
          );
          await handle.close();
          return () => unlink(lock).catch(() => {});
        }
        const held = await readLock();
        if (held && !isLockStale(held)) return null;
        if (held) await unlink(lock).catch(() => {});
      }
      return null;
    },
    /** True while another live process works on this job. */
    async heldElsewhere() {
      const held = await readLock();
      return !!held && !isLockStale(held);
    },
    /**
     * The one way block files are removed: only this store's own names, then the empty folder.
     * `count` is how many replies to look for at `replyFile`.
     */
    async clear(count: number) {
      const names = await readdir(directory).catch(() => [] as string[]);
      for (const name of names)
        if (OWN_FILE.test(name) || name === LOCK)
          await unlink(path.join(directory, name)).catch(() => {});
      for (let index = 0; index < count; index++)
        await unlink(replyFile(index)).catch(() => {});
      await rmdir(directory).catch(() => {});
    },
  };
}

/** True when the file on disk has exactly the size that was meant to be written. */
export async function fileHasSize(file: string, bytes: number) {
  const info = await stat(file).catch(() => null);
  return info?.size === bytes;
}

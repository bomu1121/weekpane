import type { CommitEvidence, EvidenceRef } from '../types'

export function commitKey(commit: CommitEvidence, fallbackPath = ''): string {
  return commit.key || `${commit.repoPath || fallbackPath}::${commit.hash}`
}

export function evidenceKey(item: EvidenceRef): string {
  return item.key || item.hash
}

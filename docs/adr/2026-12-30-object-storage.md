# S3-compatible object storage instead of MinIO

Status: Proposed

## Context

PLAN.md names MinIO.
The MinIO community repository is archived and its public images are no longer distributed, so it gets no security fixes.

## Decision

Use SeaweedFS (Apache-2.0) for development and self-hosting.
Code talks to it only through the S3 API (presigned URLs), so the server can be swapped.

## Consequences

Wherever PLAN.md says MinIO, read "S3-compatible object store".
The `sb-releases` bucket still has to be created when the update service is built.

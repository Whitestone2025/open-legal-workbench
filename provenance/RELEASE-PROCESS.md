# Reproducible release process

Release archives are built from `runtime/profile/distribution-files.json`, the
same allowlist used by the isolated profile installer. User-owned state,
credentials, Git history, private packs and build output are never included.

From a clean signed release-candidate commit. The builder itself checks tracked
and untracked state and refuses to package a dirty tree or accept a caller-
supplied production commit identity:

```bash
node scripts/verify-release.mjs
node scripts/build-release.mjs --output dist/release
git -c gpg.ssh.allowedSignersFile=provenance/release-signers tag -v v0.1.0-rc.7
```

The builder emits a deterministic `tar.gz`, `SHA256SUMS`, a file manifest and a
SLSA-shaped provenance statement. Rebuilding the same commit and source tree
must produce byte-identical archives. The provenance records the Git commit,
distribution digest, SBOM digest, archive digest, builder identity and exact
file hashes.

The tag signs the Git object; release checksums bind the generated archive.
Consumers must verify both and run the profile doctor after installation.

The release signing key fingerprint for this candidate series is
`SHA256:hgT+xV4iKWTlXFvwYsY3qcauMrlLKnK2rRpB6sbhxx4`. The private key is not
stored in this repository or in any Hermes profile.

`rc.4` is preserved as a failed local canary: its source distribution referenced
`.env.template`, but the file was ignored by Git and therefore absent from the
public checkout. `rc.5` adds an explicit tracking exception and makes the
release builder reject every distribution file that is not tracked by Git.

`rc.5` is also preserved as a failed public-CI canary. It proved that the
previous checkout policy allowed CRLF conversion on Windows and that several
path-containment checks assumed POSIX separators. `rc.6` enforces LF source
bytes and uses native relative-path containment checks across platforms.

`rc.6` is preserved as a failed public-CI canary. It reduced Windows failures
to two concurrent lock acquisitions where Windows reported transient `EPERM`
instead of POSIX `EEXIST`. `rc.7` retries only those two documented contention
signals and continues to reject every other filesystem error.

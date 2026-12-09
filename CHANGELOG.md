# Changelog

## [0.1.0] — 2026-12-09

Tagged commit: 8d48b2b

### Added
- feat(start-page): start page that lists and creates tasks (#5)

### Fixed
- fix(security): accept CVE-2026-136270 until distroless ships libc6 deb13u6 (#6)

### Changed
- chore: bootstrap from web-nextjs template

### Accepted vulnerabilities
- CVE-2026-136270 (until 2027-01-08: libc6 2.41-12+deb13u5 in the distroless nodejs24-debian13 base; Debian ships the fix (deb13u6) but no distroless image has it yet; accepted until the base is rebuilt, then pin the patched digest) (reviewed in .trivyignore.yaml; not blocking)


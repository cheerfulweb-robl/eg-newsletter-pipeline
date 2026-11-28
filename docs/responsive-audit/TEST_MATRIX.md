# Automated Responsive Test Matrix

## 1. Viewport Matrix (15 Dimensions)
| Width | Height | Device Category | Tier |
|---|---|---|---|
| 320 | 568 | Small mobile | Smoke / Comprehensive |
| 360 | 800 | Android mobile | Comprehensive |
| 375 | 667 | Smaller iPhone | Comprehensive |
| 390 | 844 | Modern iPhone | Smoke / Comprehensive |
| 393 | 852 | Modern mobile | Comprehensive |
| 414 | 896 | Large mobile | Comprehensive |
| 430 | 932 | Large iPhone | Comprehensive |
| 568 | 320 | Mobile landscape | Comprehensive |
| 844 | 390 | Mobile landscape | Comprehensive |
| 932 | 430 | Mobile landscape | Comprehensive |
| 768 | 1024 | Tablet portrait | Smoke / Comprehensive |
| 1024 | 768 | Tablet landscape | Comprehensive |
| 1280 | 800 | Laptop | Comprehensive |
| 1440 | 900 | Desktop | Smoke / Comprehensive |
| 1920 | 1080 | Large desktop | Comprehensive |

## 2. Browser Coverage
- `chromium` (Desktop Chrome / Edge)
- `webkit` (Desktop & iOS Safari engine)
- `firefox` (Gecko)
- `mobile-chrome` (Pixel 7 emulation)
- `mobile-safari` (iPhone 14 emulation)

## 3. Execution Tiers
- **Smoke (`PW_TIER=smoke`):** 9 critical routes x 4 key viewports + `navigation.spec.ts` + `admin.spec.ts` + `accessibility.spec.ts`. Runs on every PR.
- **Audit (`PW_TIER=audit`):** All 55 routes (`public`, `staticPortals`, `staff`) x 4 key viewports.
- **Comprehensive (default):** All 55 routes x all 15 viewports + `visual-regression.spec.ts`. Runs nightly / pre-release.

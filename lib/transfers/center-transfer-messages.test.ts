import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

// Every `patients.centerTransfer.*` labelKey cmr-be sends (src/modules/facturacion/
// patient-center-transfer*.ts). Written out on purpose: the backend is another repo, and a key missing
// here reaches staff as a raw code («NothingToMove», seen in production 29-dec-2026).
const BACKEND_KEYS = [
  "itemInvalid",
  "pending",
  "nothingToMove",
  "ownerNotSet",
  "notPending",
  "sameCenter",
  "centerNotActive",
  // conflictError sends `patients.centerTransfer.${choice.code}`: the code itself is the key.
  "PATIENT_DUPLICATE_CHARTS_IN_CENTER",
  "PATIENT_POSSIBLE_SAME_PERSON_IN_CENTER",
]

for (const locale of ["es", "en"])
  test(`every center-transfer key the backend sends has its text in ${locale}`, () => {
    const catalogue = JSON.parse(
      readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), "utf8")
    )
    const texts = catalogue.patients.centerTransfer
    const missing = BACKEND_KEYS.filter(
      (k) => typeof texts[k] !== "string" || !texts[k].trim()
    )
    assert.deepEqual(missing, [])
  })

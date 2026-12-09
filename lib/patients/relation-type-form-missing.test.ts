import { test } from "node:test"
import assert from "node:assert/strict"

import {
  defaultLabelKey,
  inverseOptions,
  relationTypeMissing,
  relationTypeReason,
  relationTypeSortOrder,
} from "./relation-type-form-missing.ts"

const full = { isNew: true, slug: "great_aunt", labelKey: "patients.relation.great_aunt", inverseSlug: "great_aunt" }

test("relationTypeMissing: all present gives []", () => {
  assert.deepEqual(relationTypeMissing(full), [])
})

test("relationTypeMissing: on create an empty slug is listed, in screen order", () => {
  assert.deepEqual(relationTypeMissing({ ...full, slug: " ", labelKey: "", inverseSlug: "" }), [
    "slug",
    "labelKey",
    "inverseSlug",
  ])
})

test("relationTypeMissing: on edit the slug is never required", () => {
  assert.deepEqual(relationTypeMissing({ ...full, isNew: false, slug: "" }), [])
})

test("relationTypeMissing: an INVALID slug is not missing (it is a reason)", () => {
  assert.deepEqual(relationTypeMissing({ ...full, slug: "Great Aunt" }), [])
})

test("relationTypeReason: invalid slug says why; valid or empty or edit says nothing", () => {
  assert.equal(relationTypeReason({ isNew: true, slug: "Great Aunt" }), "slug")
  assert.equal(relationTypeReason({ isNew: true, slug: "tía" }), "slug")
  assert.equal(relationTypeReason({ isNew: true, slug: "great_aunt-2" }), null)
  assert.equal(relationTypeReason({ isNew: true, slug: "" }), null)
  assert.equal(relationTypeReason({ isNew: false, slug: "Legacy Slug" }), null)
})

test("relationTypeReason: a sort order that is not a whole number is a reason", () => {
  assert.equal(relationTypeReason({ isNew: false, slug: "x", sortOrder: "1.5" }), "sortOrder")
  assert.equal(relationTypeReason({ isNew: false, slug: "x", sortOrder: "abc" }), "sortOrder")
  assert.equal(relationTypeReason({ isNew: false, slug: "x", sortOrder: "" }), null)
  assert.equal(relationTypeReason({ isNew: false, slug: "x", sortOrder: "-3" }), null)
})

test("relationTypeSortOrder: blank is undefined (the BE default), else the integer", () => {
  assert.equal(relationTypeSortOrder(" "), undefined)
  assert.equal(relationTypeSortOrder("40"), 40)
})

test("defaultLabelKey: patients.relation.<slug>", () => {
  assert.equal(defaultLabelKey(" great_aunt "), "patients.relation.great_aunt")
  assert.equal(defaultLabelKey(""), "")
})

test("inverseOptions: existing slugs plus the one being created, once, sorted", () => {
  assert.deepEqual(inverseOptions(["parent", "child"], "spouse"), ["child", "parent", "spouse"])
  assert.deepEqual(inverseOptions(["parent", "child"], "parent"), ["child", "parent"])
  assert.deepEqual(inverseOptions(["parent"], ""), ["parent"])
  assert.deepEqual(inverseOptions(["parent"], "Bad Slug"), ["parent"])
})

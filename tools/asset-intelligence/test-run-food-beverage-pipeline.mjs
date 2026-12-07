import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyAssetAvailability,
  classifyProductMapping
} from "./run-food-beverage-pipeline.mjs";

test("missing published asset remains pending acquisition", () => {
  assert.equal(classifyAssetAvailability(false), "awaiting_acquisition");
});

test("verified published source remains pending visual review", () => {
  assert.equal(
    classifyAssetAvailability(true, true),
    "acquired_hash_verified_pending_visual_review"
  );
});

test("hash mismatch is a hard integrity state", () => {
  assert.equal(classifyAssetAvailability(true, false), "integrity_mismatch");
});

test("structural analog never becomes product identity or storefront approval", () => {
  const result = classifyProductMapping(
    { published_product_base_status: "no_exact_published_prepared_beverage_model_found" },
    [{ preview_eligible: true }]
  );
  assert.equal(result.status, "candidate_reference_only_no_exact_product_base");
  assert.equal(result.product_identity_confirmed, false);
  assert.equal(result.storefront_eligible, false);
  assert.equal(result.requires_owner_visual_approval, true);
});

test("product with no exact base and no source remains explicitly blocked", () => {
  const result = classifyProductMapping(
    { published_product_base_status: "no_exact_published_prepared_beverage_model_found" },
    []
  );
  assert.equal(result.status, "blocked_no_exact_product_base");
  assert.equal(result.storefront_eligible, false);
});

test("published candidate with possible exact form still requires review", () => {
  const result = classifyProductMapping(
    { published_product_base_status: "published_product_form_candidate" },
    [{ preview_eligible: true }]
  );
  assert.equal(result.status, "candidate_review_required");
  assert.equal(result.storefront_eligible, false);
});

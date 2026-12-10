import http from "k6/http";
import { check, sleep } from "k6";

const base = (__ENV.NODALTRA_BASE_URL || "").replace(/\\/$/, "");
const token = __ENV.NODALTRA_ACCESS_TOKEN || "";
const tenant = __ENV.NODALTRA_TENANT_ID || "";
const location = __ENV.NODALTRA_LOCATION_ID || "";

if (!base || !token || !tenant || !location) {
  throw new Error("Define NODALTRA_BASE_URL, NODALTRA_ACCESS_TOKEN, NODALTRA_TENANT_ID y NODALTRA_LOCATION_ID.");
}

export const options = {
  scenarios: {
    kitchen_read: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { duration: "10s", target: 3 },
        { duration: "20s", target: 3 },
        { duration: "5s", target: 0 }
      ],
      gracefulRampDown: "5s"
    }
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<300", "p(99)<600"],
    checks: ["rate>0.99"]
  }
};

export default function () {
  const response = http.get(base + "/api/kitchen/overview", {
    headers: {
      Authorization: "Bearer " + token,
      "x-nodaltra-tenant-id": tenant,
      "x-nodaltra-location-id": location,
      Accept: "application/json"
    },
    tags: { route: "kitchen-overview" }
  });
  check(response, {
    "overview returns HTTP 200": r => r.status === 200,
    "overview contains both queues": r => {
      try {
        const body = r.json();
        return Array.isArray(body.tickets) && Array.isArray(body.incomingOrders);
      } catch {
        return false;
      }
    }
  });
  sleep(1);
}
